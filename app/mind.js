// The renderer, mouse and future hardware adapters speak in poses, not pixels.
export const feelings=[
 ['auto','自主'],['curious','好奇'],['happy','开心'],['love','喜欢'],['thinking','思考'],
 ['wow','惊讶'],['sad','委屈'],['angry','生气'],['sleep','困倦']
]
export const defaults={speed:100,glow:100,activity:100,follow:22,blink:4,nap:90}
export const limit=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const value=(n,lo,hi,fallback)=>Number.isFinite(n)?limit(n,lo,hi):fallback
const interval=(min,max)=>min+Math.random()*(max-min)
const smooth=(a,b,s,dt)=>a+(b-a)*(1-Math.exp(-s*dt))
const ids=feelings.map(r=>r[0])
const statsDefault={energy:88,mood:82,bond:10}
export class Companion{
  constructor(profile={}){
    const s=profile.settings||{},values=profile.stats||{}
    this.settings={speed:value(s.speed,50,160,100),glow:value(s.glow,50,130,100),
      activity:value(s.activity,30,180,100),follow:value(s.follow,2,40,22),
      blink:value(s.blink,2,9,4),nap:value(s.nap,30,300,90)}
    this.stats={...statsDefault}
    for(const k of Object.keys(this.stats))this.stats[k]=value(values[k],0,100,this.stats[k])
    const rest=limit((Date.now()-value(profile.last,0,Date.now(),Date.now()))/1000,0,43200)
    this.stats.energy=limit(this.stats.energy+rest/96,0,100)
    this.stats.mood+= (78-this.stats.mood)*(1-Math.exp(-rest/3000))
    this.selection='auto';this.emotion='curious';this.t=0;this.quiet=0
    this.until=0;this.temporary='';this.look=[0,0];this.goal=[0,0];this.drift=[0,0]
    this.hasPoint=false;this.nextDrift=2.8;this.nextEvent=10;this.event='';this.endEvent=0
    this.nextBlink=interval(1.8,3);this.close=-10;this.double=false
    this.waveAt=.22;this.jumpAt=-5;this.start=0;this.nextAttention=28
    this.lastTap=-20;this.taps=0;this.lastStroke=-20;this.dirty=false
    this.pose={tilt:-.085,nod:0,leftEar:.32,rightEar:-1.14,wave:.46,reach:0,
      brightness:1,lookX:0,lookY:0,breath:0,bounce:0,blink:0}
    this.weights=Object.fromEntries(ids.slice(1).map(k=>[k,+(k==='curious')]))
  }
  select(id){
    if(!ids.includes(id))return
    this.selection=id;this.temporary='';this.until=0;this.event='';this.endEvent=0
    this.quiet=0;this.nextEvent=this.t+9
    if(['happy','love'].includes(id))this.waveAt=this.t
    if(['happy','wow'].includes(id))this.jumpAt=this.t
    if(id==='sleep')this.waveAt=-8
  }
  point(x,y){
    this.goal=[limit(x,-1,1),limit(y,-1,1)];this.hasPoint=true
    if(this.emotion==='sleep'&&this.selection==='auto')this.waveAt=this.t
    this.quiet=0
  }
  leave(){this.hasPoint=false}
  interact(kind='tap'){
    const now=this.t
    let face='happy',duration=2.5,amount=.5
    if(kind==='stroke'){
      if(now-this.lastStroke<.9)return
      this.lastStroke=now;face='love';amount=.9;duration=3.2
    }else if(kind==='tap'){
      this.taps=now-this.lastTap<.74?this.taps+1:1
      this.lastTap=now
      if(this.taps>=5){face='angry';amount=0}
      else if(this.taps>=3){face='wow';amount=.08}
      else if(this.taps===2){face='love';amount=.15}
    }else if(kind==='wave'){this.taps=0;amount=.2}
    if(this.emotion==='sleep'){
      face='happy';amount=.45
      if(this.selection==='sleep')this.select('auto')
    }
    this.temporary=face;this.until=now+duration;this.quiet=0;this.nextEvent=now+10
    if(face==='happy'||face==='love')this.waveAt=now
    if(face==='wow'||face==='happy')this.jumpAt=now
    this.stats.bond=limit(this.stats.bond+amount,0,100)
    this.stats.mood=limit(this.stats.mood+(face==='angry'?-1:amount*3),0,100)
    this.dirty=true
  }
  react(action){
    const now=this.t
    const table={
      greeting:['happy',2,0],near:['wow',1.5,0],wave:['happy',2.3,.25],
      thumb:['happy',2.2,1],heart:['love',3,1.5],peace:['happy',2.4,.35],
      palm:['curious',1.1,0]
    }
    if(!table[action])return
    const [face,duration,bond]=table[action]
    if(action==='palm'){
      this.waveAt=-8;this.jumpAt=-10;this.until=0;this.endEvent=0
      return
    }
    this.temporary=face;this.until=now+duration;this.endEvent=0;this.nextEvent=now+8
    if(action==='wave'||action==='greeting')this.waveAt=now
    if(action==='near'||action==='thumb')this.jumpAt=now
    if(action==='peace')this.peaceAt=now
    this.stats.bond=limit(this.stats.bond+bond,0,100)
    this.stats.mood=limit(this.stats.mood+bond*2,0,100)
  }
  express(emotion,action='none',duration=4){
    if(this.selection!=='auto'||!ids.slice(1).includes(emotion))return
    this.quiet=0;this.endEvent=0;this.temporary=emotion;this.until=this.t+duration
    this.nextEvent=this.t+9
    if(action==='wave')this.waveAt=this.t
    if(action==='jump')this.jumpAt=this.t
    if(action==='tilt')this.peaceAt=this.t
    if(action==='nod')this.nodAt=this.t
  }
  snapshot(){return {stats:{...this.stats},settings:{...this.settings}}}
  // A snapshot of targets from any future sensor should be normalized to [-1,1].
  tick(seconds){
    const s=this.settings,dt=seconds*s.speed/100,now=this.t+=dt,p=this.pose
    this.quiet+=seconds
    if(now>=this.nextDrift){
      this.nextDrift=now+interval(1.3,3.6)
      this.drift=Math.random()<.34?[0,0]:[interval(-.51,.51),interval(-.34,.24)]
    }
    if(this.selection==='auto'&&now>this.nextEvent&&(!this.visionPhase||this.visionPhase==='tracking'||this.visionPhase==='idle')){
      this.nextEvent=now+interval(8,16)*100/s.activity
      const choices=['thinking','happy','curious','curious','wow',this.stats.bond>25?'love':'happy']
      this.event=this.stats.mood<50&&Math.random()<.45?'sad':choices[Math.floor(Math.random()*choices.length)]
      this.endEvent=now+interval(1.8,3.2)
    }
    if(this.selection==='auto'&&this.quiet>16&&this.quiet<s.nap&&now>this.nextAttention){
      this.nextAttention=now+interval(22,36)*100/s.activity
      this.event=this.stats.bond>35?'love':'happy';this.waveAt=now;this.endEvent=now+2.5
    }
    const baseAuto=this.quiet>=s.nap*(.62+.38*Math.min(this.stats.energy/60,1))?'sleep':(this.event&&now<this.endEvent?this.event:'curious')
    const autoStates={tired:'sleep',sleep:'sleep',search:'thinking',pause:'curious',experiment:'curious',hold:'curious'}
    const automatic=autoStates[this.visionPhase]||baseAuto
    let emotion=now<this.until?this.temporary:(this.selection==='auto'?automatic:this.selection)
    if(emotion!==this.emotion){this.emotion=emotion;this.start=now}
    const sleeping=emotion==='sleep'
    this.stats.energy=limit(this.stats.energy+seconds*(sleeping ? .033 : -.006),0,100)
    this.stats.mood+=seconds*(74-this.stats.mood)*.0004
    if(now>=this.nextBlink){
      this.close=now
      if(!this.double&&Math.random()<.19){this.double=true;this.nextBlink=now+.285}
      else{this.double=false;this.nextBlink=now+s.blink*interval(.68,1.36)}
    }
    const phase=limit((now-this.close)/.193)
    p.blink=Math.pow(Math.max(0,Math.sin(phase*Math.PI)),1.32)
    for(const k in this.weights)this.weights[k]=smooth(this.weights[k],+(k===emotion),10,dt)
    const w=this.weights
    const idle=(!this.hasPoint||this.quiet>3.3)
    const [mx,my]=idle?this.drift:this.goal
    const tracking=-60*Math.log(1-s.follow/100)
    p.lookX=smooth(p.lookX,(mx*(1-.68*w.thinking)+.49*w.thinking)*(1-w.sleep),idle?4:tracking,dt)
    p.lookY=smooth(p.lookY,(my*(1-.72*w.thinking)-.62*w.thinking)*(1-w.sleep),idle?4:tracking,dt)
    const t=now-this.start
    const yawning=sleeping&&t%14<2.6?Math.sin(Math.PI*(t%14)/2.6):0
    p.yawn=yawning*yawning
    p.breath=Math.sin(now*(sleeping?1.43:2.18))
    p.brightness=s.glow/100*(1-w.sleep*.28)
    const wave=now-this.waveAt,j=now-this.jumpAt
    const waving=wave>=0&&wave<2.2?Math.sin(Math.PI*wave/2.2)**.52*(1+.14*Math.sin(wave*10.5)):0
    p.wave=smooth(p.wave,limit(.075+(.49+.166*Math.cos(now*.86))*w.curious+.13*w.happy+.22*w.love-.18*w.sleep+waving,0,1.03),11,dt)
    p.reach=smooth(p.reach,.3*w.happy+.34*w.wow+.09*w.love+.5*w.angry,7,dt)
    p.bounce=j>0&&j<.39?.104*4*(j/.39)*(1-j/.39):0
    p.tilt=smooth(p.tilt,-.116*w.curious+.146*w.thinking-.14*w.love+.068*w.sad+.095*w.sleep+.024*Math.sin(now*1.63)+.035*p.lookX,6,dt)
    const nod=Math.sin(Math.PI*limit((now-(this.nodAt??-5))/.8))**2
    p.nod=smooth(p.nod,.32*nod+.14*w.sleep+.062*w.sad-.08*w.wow+.02*p.breath+.061*w.happy*Math.sin(now*5)-.046*p.yawn,6,dt)
    const sag=.95*w.sleep+.67*w.sad-.19*w.wow
    p.leftEar=smooth(p.leftEar,.31+sag+.1*w.thinking+.07*Math.sin(now*2)+.131*w.happy*Math.sin(12*now),9,dt)
    p.rightEar=smooth(p.rightEar,-1.06-.21*sag+.67*w.wow+.44*w.angry+.52*w.thinking+.18*w.happy+.058*Math.cos(now*2.6),9,dt)
    p.playful=this.peaceAt===undefined?0:Math.sin(Math.PI*limit((now-this.peaceAt)/2.4))
    p.t=now;p.emotion=emotion;p.w=w
    return p
  }
}
