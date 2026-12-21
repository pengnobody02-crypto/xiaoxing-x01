import {limit} from './mind.js'
export const ranges=[
  ['eye','眼睛响应',6,36,1,22,' /s'],['neck','头部响应',2,12,1,5,' /s'],
  ['filter','滤波时间',0,320,10,70,' ms'],['dead','防抖死区',0,10,1,2,'%'],
  ['gain','跟随灵敏度',50,180,5,120,'%'],['threshold','检测置信度',48,90,1,57,'%'],
  ['confirm','确认人物',.2,1.2,.1,.5,' 秒'],['search','开始寻找',1,8,1,3,' 秒'],
  ['idle','回到待机',10,45,1,15,' 秒'],['tired','开始困倦',50,150,5,90,' 秒'],
  ['sleep','进入睡眠',155,360,5,180,' 秒'],['greet','再次问候间隔',5,90,5,15,' 秒']
]
export function preferences(input={}){
  input=input||{}
  const p={mirror:input.mirror!==false,hands:input.hands!==false}
  for(const [k,,a,b,,fallback] of ranges)p[k]=Number.isFinite(input[k])?limit(input[k],a,b):fallback
  return p
}
export const labels={idle:'待机',confirm:'发现目标',tracking:'注视陪伴',hold:'等待重现',search:'寻找目标',tired:'困倦',sleep:'睡眠',greeting:'挥手问候',pause:'手势暂停'}
export class Tracker{
  constructor(config,time=0){this.cfg=config;this.reset(time)}
  reset(now){
    this.lock=null;this.candidate=null;this.first=now;this.last=now;this.since=now
    this.greet=-1e6;this.near=false;this.seenBefore=false;this.current=null
    this.target=[0,0];this.tilt=0;this.phase='idle'
  }
  update(faces,t,aspect=4/3){
    const cfg=this.cfg
    let event=''
    const valid=faces.filter(f=>f.score*100>=cfg.threshold&&f.width>.025&&f.height>.025)
    const distance=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/aspect)
    const cost=(f,other)=>distance(f,other)+.055*Math.abs(Math.log(f.width/other.width))
    const rank=f=>f.width*(.7+f.score*.3)-.085*distance(f,{x:.5,y:.5})
    this.current=null
    if(this.lock){
      const prev=this.lock,missing=t-this.last
      const next=valid.sort((a,b)=>cost(a,prev)-cost(b,prev))[0]
      const gate=Math.max(.09,prev.width*.74)+Math.min(.08,missing*.095)
      if(next&&cost(next,prev)<gate&&missing<1.05)this.current=next
      else if(missing>=.8)this.lock=null
    }
    if(!this.lock){
      const best=valid.sort((a,b)=>rank(b)-rank(a))[0]
      if(best){
        if(!this.candidate||cost(best,this.candidate)>Math.max(best.width*.73,.14)||t-this.pending>.28)this.since=t
        this.candidate=best;this.pending=t
        if(t-this.since>=cfg.confirm){
          this.current=best;this.candidate=null
          if(!this.seenBefore||t-this.last>=cfg.greet){event='greeting';this.greet=t}
          this.seenBefore=true
        }
      }else this.candidate=null
    }
    if(this.current){
      const f=this.current
      const sign=cfg.mirror?-1:1,k=cfg.gain/100
      this.target=[limit(sign*(2*f.x-1)*k,-1,1),limit((2*f.y-1)*k,-1,1)]
      if(f.eyes?.length===2){
        const [[x,y],[x2,y2]]=f.eyes
        const angle=Math.atan((y2-y)/((x2-x)*aspect||.001))
        this.tilt=limit(-sign*angle*.64,-.29,.29)
      }else this.tilt=0
      if(f.width>.46&&!this.near&&t-this.greet>2.7){event='near';this.near=true}
      if(f.width<.36)this.near=false
      this.last=t;this.lock=f
      this.phase=t-this.greet<2?'greeting':'tracking'
    }else{
      const gap=t-this.last
      if(this.candidate)this.phase='confirm'
      else if(gap>=cfg.sleep)this.phase='sleep'
      else if(gap>=cfg.tired)this.phase='tired'
      else if(this.seenBefore&&gap>=cfg.search&&gap<cfg.idle)this.phase='search'
      else if(this.seenBefore&&gap<cfg.search)this.phase='hold'
      else this.phase='idle'
      if(gap>=cfg.search){this.tilt=0;this.near=false}
    }
    return event
  }
}
function motion(current,velocity,dest,k,rate,accel,dt){
  const error=dest-current
  const wanted=limit(k*error,-rate,rate)
  const next=velocity+limit(wanted-velocity,-accel*dt,accel*dt)
  return [limit(current+next*dt,-1,1),next]
}
export class Servo{
  constructor(cfg){this.cfg=cfg;this.reset()}
  reset(){
    this.filtered=[0,0];this.aim=[0,0];this.head=[0,0];this.eyes=[0,0];this.vel=[0,0]
    this.eyeVel=[0,0];this.roll=0
  }
  step(target,tilt,seconds){
    const cfg=this.cfg
    const duration=limit(seconds,0,.15),n=Math.max(1,Math.ceil(duration*120)),dt=duration/n
    for(let loop=0;loop<n;loop++){
      for(let i=0;i<2;i++){
        const delta=target[i]-this.filtered[i]
        this.filtered[i]+=delta*(cfg.filter?1-Math.exp(-dt*1000/cfg.filter):1)
        if(Math.abs(this.filtered[i]-this.aim[i])>cfg.dead/100)this.aim[i]=this.filtered[i]
        const [pos,speed]=motion(this.head[i],this.vel[i],this.aim[i],cfg.neck,1.7,8,dt)
        this.head[i]=pos;this.vel[i]=speed
        const [look,velocity]=motion(this.eyes[i],this.eyeVel[i],this.aim[i],cfg.eye,6,65,dt)
        this.eyes[i]=look;this.eyeVel[i]=velocity
      }
      this.roll+=(tilt-this.roll)*(1-Math.exp(-5*dt))
    }
  }
  apply(p,faceOnly){
    for(let i=0;i<2;i++){
      const eye=i?'lookY':'lookX',neck=i?'headY':'headX'
      const head=this.head[i]
      p[neck]=head
      // Anatomical eye offset relaxes as the slower neck acquires the target.
      p[eye]=faceOnly?this.eyes[i]:limit(this.eyes[i]-.84*head,-1,1)
    }
    p.tilt=.32*p.tilt+this.roll
    return p
  }
}
