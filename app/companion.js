const $=id=>document.getElementById(id)
const minute=60000
const modes={
  quiet:['安静',0,'只响应你的操作和唤醒，不主动发起话题。'],
  daily:['日常',35,'早安、归来问候和偶尔的闲聊，每 50 分钟提醒休息。'],
  study:['学习',50,'专注时只提醒休息和就寝，每 50 分钟提醒休息。'],
  lively:['活泼',15,'更常邀请你聊天和分享进度，每 45 分钟提醒休息。']
}
const clock=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
const valid=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)
const lines={
  morning:['早上好！今天想先完成哪件小事？','早安，伸个懒腰，慢慢开始今天吧。'],
  back:['回来啦！我在这儿。','欢迎回来，准备好继续了吗？'],
  rest:['歇一会儿吧，喝口水，看看远处。','起来活动一下肩膀，给眼睛放个小假吧。'],
  sleep:['时间不早啦，今天就先到这里吧。','快到休息时间了，早点睡，晚安。'],
  chat:['今天有什么小事想分享给我吗？','刚才一直在忙吗？我在这里陪你。','要不要聊点轻松的？'],
  exam:['最近的考研复习还顺利吗？有难题可以一起看。'],
  python:['最近写 Python 时，有没有遇到有意思的问题？'],
  study:['最近的学习进度怎么样？要不要一起理一理？']
}
export function preferences(p={}){
  return {mode:Object.hasOwn(modes,p.mode)?p.mode:'quiet',gap:[0,20,40,60,90].includes(p.gap)?p.gap:0,
    dnd:p.dnd!==false,from:valid(p.from)?p.from:'23:00',to:valid(p.to)?p.to:'08:00',
    bed:valid(p.bed)?p.bed:'22:30',personal:p.personal===true,read:p.read===true,
    last:Number.isSafeInteger(p.last)?p.last:0,morning:p.morning||'',sleep:p.sleep||''}
}
export function quietTime(p,mins){
  const a=clock(p.from),b=clock(p.to)
  return p.dnd&&(a<b?mins>=a&&mins<b:mins>=a||mins<b)
}
export class Planner{
  constructor(p,now=Date.now()){
    this.p=p
    this.since=this.touch=this.boot=now
    this.away=false;this.lastTick=now
  }
  next({now=Date.now(),idle,topic='',busy=false}){
    const c=this.p
    const d=new Date(now),day=d.toLocaleDateString('sv-SE'),mins=d.getHours()*60+d.getMinutes()
    const gap=(c.gap||modes[c.mode][1])*minute
    if(now<this.lastTick||now-this.lastTick>5*minute)this.touch=this.since=now
    this.lastTick=now
    if(idle>=300){this.away=true;this.since=now;return}
    if(idle>60)return
    const returned=this.away
    this.away=false
    if(returned)this.since=this.touch=now
    if(c.mode==='quiet'||quietTime(c,mins)||busy||now-c.last<gap)return
    const focused=c.mode==='study'
    const untilBed=(mins-clock(c.bed)+1440)%1440
    let kind
    if(untilBed<20&&c.sleep!==day)kind='sleep'
    else if(!focused&&mins>=300&&mins<660&&now-this.boot<10*minute&&c.morning!==day)kind='morning'
    else if(!focused&&returned)kind='back'
    else if(now-this.since>=(c.mode==='lively'?45:50)*minute){kind='rest';this.since=now}
    else if(!focused&&now-this.touch>=gap){
      kind=c.personal&&['exam','python','study'].includes(topic)&&this.previous!==topic?topic:'chat'
    }
    if(!kind)return
    if(kind==='sleep'||kind==='morning')c[kind]=day
    this.touch=c.last=now
    const list=lines[kind]
    const text=list[this.previous===kind?(this.variant+1)%list.length:0]
    this.previous=kind;this.variant=list.indexOf(text)
    return {kind,text}
  }
}
export class Care{
  constructor(chat,profile,save){
    this.chat=chat;this.save=save
    this.config=preferences(profile.companion)
    this.plan=new Planner(this.config)
    const controls=['gap','from','to','bed','dnd','personal','read']
    for(const [id,[title]] of Object.entries(modes)){
      const b=document.createElement('button')
      b.textContent=title;b.dataset.care=id
      b.onclick=()=>{this.config.mode=id;this.update()}
      $('careModes').append(b)
    }
    for(const k of controls){
      const control=$('care-'+k)
      control.onchange=()=>{
        const raw=control.type==='checkbox'?control.checked:k==='gap'?+control.value:control.value
        this.config[k]=preferences({[k]:raw})[k]
        this.update()
      }
    }
    this.refresh=()=>{
      const c=this.config
      for(const b of $('careModes').children)b.setAttribute('aria-pressed',b.dataset.care===c.mode)
      $('careTip').textContent=modes[c.mode][2]
      $('care-gap').options[0].textContent=c.mode==='quiet'?'跟随模式':'跟随模式 · '+modes[c.mode][1]+' 分钟'
      for(const k of controls){
        const control=$('care-'+k)
        control[control.type==='checkbox'?'checked':'value']=c[k]
        control.disabled=c.mode==='quiet'||(['from','to'].includes(k)&&!c.dnd)
      }
    }
    this.refresh()
    for(const event of ['pointerdown','keydown'])window.addEventListener(event,()=>this.plan.touch=Date.now())
    if(!profile.testing){
      setTimeout(()=>this.tick(),4500)
      setInterval(()=>this.tick(),15000)
    }
  }
  update(){
    this.refresh();this.save()
  }
  reset(){
    this.chat.voice.wake.off()
    this.config=preferences();this.plan=new Planner(this.config)
    this.refresh()
  }
  async tick(){
    if(this.config.mode==='quiet'||this.checking)return
    this.checking=true
    try{
      const state=await window.star.presence(this.config.personal)
      if(state)this.present(state)
    }finally{this.checking=false}
  }
  present(state){
    const chat=this.chat,v=chat.voice
    const busy=chat.study?.running||chat.busy||chat.sending||v.active||!$('speech').hidden||!!$('question').value||
      !!document.querySelector('aside:not([hidden])')
    const line=this.plan.next({...state,busy})
    if(!line)return
    this.save()
    const {kind,text}=line
    chat.mind.express(kind==='sleep'?'sleep':kind==='rest'?'love':'happy',
      ['morning','back'].includes(kind)?'wave':'nod',5)
    chat.speak(text)
    if(this.config.read){
      v.play={preview:true,queue:[text],done:true}
      v.pump()
    }
    return line
  }
}
