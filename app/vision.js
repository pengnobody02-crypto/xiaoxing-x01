import {Camera} from './camera.js'
import {Tracker,Servo,labels,preferences,ranges} from './tracking.js'
import {Gestures,names} from './gestures.js'
import {Lab} from './lab.js'
const $=id=>document.getElementById(id)
const clock=()=>performance.now()*.001
const stamp={off:'摄像头已关闭',opening:'连接摄像头…',loading:'载入本地模型…',retry:'尝试重新连接…',error:'摄像头未开启'}
const round=n=>Math.round(n*100)+'%'
const visible=el=>!el.hidden
const tips={
  step:'每 2 秒切换一次目标位置。调低头部响应，比较视线和头部到达目标的先后。',
  sine:'目标以 3.25 秒为周期左右移动。增加滤波时间，观察响应滞后。',
  live:'显示最近 6 秒的水平响应。视线为头眼合成方向，误差取归一化位置差的绝对值。'
}
export class VisionSystem{
  constructor(profile,mind,toast,persist){
    this.mind=mind;this.toast=toast;this.persist=persist;this.config=preferences(profile.vision)
    this.tracker=new Tracker(this.config);this.servo=new Servo(this.config);this.gestures=new Gestures()
    this.camera=new Camera($('source'),msg=>this.receive(msg));this.lab=new Lab()
    this.metrics={};this.time=0;this.panel='preview';this.showPreview=true
    this.pauseUntil=0;this.lastPose='';this.poseTime=0;this.lastRender=0
    this.fpsTimes=[];this.batch=null;this.gestureEnabled=false
    this.build()
    this.receive({type:'status',status:'off'})
  }
  get live(){return this.camera.status==='live'}
  get experiment(){return this.lab.source!=='live'}
  get driving(){return this.live||this.experiment}
  get active(){return this.camera.intent}
  updateLayout(){
    document.body.classList.toggle('withVision',visible($('vision')))
    if(!visible($('vision'))&&this.experiment)this.signal('live')
    this.syncPreview()
  }
  build(){
    for(const btn of document.querySelectorAll('[data-page]'))btn.onclick=()=>this.page(btn.dataset.page)
    for(const btn of document.querySelectorAll('[data-test]'))btn.onclick=()=>this.signal(btn.dataset.test)
    $('vToggle').onclick=()=>this.active?this.camera.stop():this.start()
    $('cameraLed').onclick=()=>this.camera.stop()
    $('vSource').onfocus=()=>{
      if(!this.active)this.camera.devices().then(list=>{
        if(!this.active&&list.some(item=>item.deviceId))this.receive({type:'cameras',list,selected:this.camera.device})
      }).catch(()=>{})
    }
    $('vSource').onchange=()=>{this.camera.device=$('vSource').value;if(this.live)this.start()}
    $('vPreview').onclick=()=>{this.showPreview=!this.showPreview;this.syncPreview()}
    $('vMirror').onchange=()=>{
      this.config.mirror=$('vMirror').checked;this.syncPreview();this.persist()
    }
    $('vHands').onchange=()=>{
      this.config.hands=$('vHands').checked
      this.gestures.reset();this.handDots=[];this.poseTime=-10;this.camera.toggleHands(this.config.hands)
      this.persist()
    }
    $('vReset').onclick=()=>{
      Object.assign(this.config,preferences())
      this.camera.toggleHands(true);this.syncControls();this.syncPreview();this.persist()
      this.toast('视觉参数已恢复')
    }
    ranges.forEach(([key,label,min,max,step,,unit],i)=>{
      const l=document.createElement('label');l.className='tuner'
      l.innerHTML='<span class="row">'+label+'<output id="val-'+key+'"></output></span><input type="range" id="vision-'+key+'" min="'+min+'" max="'+max+'" step="'+step+'">'
      const input=l.querySelector('input')
      input.oninput=()=>{
        this.config[key]=input.valueAsNumber;$('val-'+key).value=input.value+unit;this.persist()
      }
      $(i<5?'labControls':'vRanges').append(l)
    })
    this.syncControls()
    window.addEventListener('pagehide',()=>this.camera.stop())
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.active)this.camera.stop()})
  }
  syncControls(){
    for(const [key,,,,,,unit] of ranges){
      $('vision-'+key).value=this.config[key]
      $('val-'+key).value=this.config[key]+unit
    }
    $('vMirror').checked=this.config.mirror;$('vHands').checked=this.config.hands
  }
  page(key){
    for(const b of document.querySelectorAll('[data-page]')){
      const on=b.dataset.page===key
      b.setAttribute('aria-pressed',on);$(b.dataset.page).hidden=!on
    }
    this.panel=key
    if(this.experiment&&key!=='experiment')this.signal('live')
    if(key==='experiment')this.updateHint()
    this.syncPreview()
  }
  signal(source){
    if(source!=='live'&&this.active)this.camera.stop()
    this.lab.reset(source);this.servo.reset();this.updateHint()
    if(!this.live){$('vStatus').textContent=stamp[this.camera.status];$('vDetail').textContent='仅在本机处理 · 不录像'}
    if(source!=='live'){
      this.mind.quiet=0;this.mind.temporary='';this.mind.until=0
    }
  }
  updateHint(){
    $('labNote').textContent=this.lab.source==='live'&&!this.live?
      '相机已关闭。选择阶跃或正弦来驱动小星。横轴为时间，纵轴从左 −1 到右 +1。':
      tips[this.lab.source]+(this.experiment?' 模拟中，摄像头已关闭。':'')
  }
  syncPreview(){
    const on=this.live&&this.showPreview&&visible($('vision'))&&this.panel==='preview'
    $('source').style.visibility=on?'visible':'hidden'
    $('bounds').hidden=!on
    $('noSignal').hidden=on
    $('noSignal').querySelector('span').textContent=this.live?'画面已隐藏，仍在本地检测':'开启后可查看跟踪框'
    $('vPreview').textContent=this.showPreview?'隐藏画面':'显示画面'
    $('vPreview').disabled=!this.live
    $('monitor').classList.toggle('mirror',this.config.mirror)
  }
  start(){
    if(this.experiment)this.signal('live')
    $('vProblem').hidden=true
    return this.camera.open($('vSource').value,this.config.hands)
  }
  receive(msg){
    if(msg.type==='status'){
      const {status,error}=msg
      this.lab.reset('live');this.batch=null;this.handDots=[];this.metrics={};this.fpsTimes=[];this.tracker.reset(clock());this.servo.reset()
      this.gestures.reset();this.pauseUntil=0;this.poseTime=-10;this.lastPose=''
      this.mind.visionPhase=null;this.mind.leave();this.mind.quiet=0
      const active=this.active
      $('cameraLed').hidden=!active;document.body.classList.toggle('cam',active)
      $('cameraLed').querySelector('b').textContent=this.live?'摄像头开启':'正在连接'
      $('vToggle').textContent=active?(this.live?'关闭摄像头':'取消开启'):'开启摄像头'
      $('vSource').disabled=active&&!this.live
      $('vSize').textContent=''
      $('vHands').disabled=active&&!this.live
      $('vStatus').textContent=stamp[status]||'待机'
      $('vDetail').textContent=this.live?'检测运行中 · 本地处理':'仅在本机处理 · 不录像'
      for(const k of ['vCount','vScore','vFps','vCost'])$(k).textContent='—'
      $('vPose').textContent='等待手势'
      if(error){
        $('vProblem').textContent=error;$('vProblem').hidden=false
        if(!visible($('vision')))this.toast(error,4000)
      }
      if(status==='off'){
        $('vProblem').hidden=true
        const c=$('bounds');c.getContext('2d').clearRect(0,0,c.width,c.height)
      }
      this.syncPreview();this.updateHint()
      return
    }
    if(msg.type==='cameras'){
      const list=$('vSource')
      list.replaceChildren(new Option('系统默认摄像头',''))
      msg.list.forEach((item,i)=>list.add(new Option(item.label||'摄像头 '+(i+1),item.deviceId)))
      if(msg.list.some(d=>d.deviceId===msg.selected))list.value=msg.selected
      return
    }
    if(msg.type==='hand-error'){
      this.config.hands=false;$('vHands').checked=false
      $('vProblem').textContent='手势模型暂不可用，人脸跟随继续运行。';$('vProblem').hidden=false
      return
    }
    if(msg.type!=='frame')return
    const t=clock(),ratio=msg.width/msg.height
    this.fpsTimes.push(t)
    while(this.fpsTimes.length>2&&t-this.fpsTimes[0]>1.25)this.fpsTimes.shift()
    const fps=(this.fpsTimes.length-1)/Math.max(t-this.fpsTimes[0],.001)
    const faces=msg.faces
    const signal=this.tracker.update(faces,t,ratio)
    const active=this.tracker.current
    if(this.config.hands&&msg.hands){
      const g=this.gestures.update(msg.hands,t,ratio)
      if(g&&t>=this.pauseUntil){
        this.lastPose=g;this.poseTime=t
        if(g==='palm')this.pauseUntil=t+4
        this.mind.react(g);this.persist()
        if(g!=='palm')this.onSignal?.(g)
        if(!visible($('vision')))this.toast(g==='palm'?'已暂停跟随 4 秒':names[g],1350)
      }
    }
    if(signal&&t>=this.pauseUntil&&t-this.poseTime>2.3&&this.mind.selection==='auto'){
      this.mind.react(signal);this.onSignal?.(signal)
    }
    this.batch=msg
    this.metrics={faces:faces.length,fps,score:active?.score||this.tracker.candidate?.score||0,
      ms:this.metrics.ms ? .8*this.metrics.ms+.2*msg.ms : msg.ms}
    if(!$('bounds').hidden)this.drawBoxes(msg)
  }
  drawBoxes({width,height,faces,hands}){
    const c=$('bounds'),ctx=c.getContext('2d')
    if(c.width!==width||c.height!==height){c.width=width;c.height=height;$('monitor').style.aspectRatio=width+'/'+height}
    ctx.clearRect(0,0,width,height)
    const mx=x=>width*(this.config.mirror?1-x:x)
    for(const f of faces){
      const w=f.width*width,h=f.height*height,x=mx(f.x)-w/2,y=f.y*height-h/2
      ctx.lineWidth=4;ctx.strokeStyle=f===this.tracker.current?'#62ffcf':'#e2f1ff'
      ctx.beginPath();ctx.roundRect(x,y,w,h,13);ctx.stroke()
      ctx.font='bold 20px Segoe UI';ctx.fillStyle='#102948d9'
      const py=Math.max(28,y-4);ctx.fillRect(x,py-27,63,27)
      ctx.fillStyle='white';ctx.fillText(round(f.score),x+6,py-6)
      for(const pt of f.eyes){ctx.beginPath();ctx.arc(mx(pt[0]),pt[1]*height,4,0,Math.PI*2);ctx.fill()}
    }
    if(hands)this.handDots=hands
    if(this.config.hands)for(const pts of this.handDots||[]){
      ctx.fillStyle='#ffe49c';ctx.strokeStyle='#572d2a';ctx.lineWidth=1
      for(const pt of pts){ctx.beginPath();ctx.arc(mx(pt[0]),pt[1]*height,3.6,0,Math.PI*2);ctx.fill();ctx.stroke()}
    }
  }
  tick(dt,mode){
    const time=clock(),trk=this.tracker,agent=this.mind,signal=this.experiment
    const paused=this.live&&time<this.pauseUntil
    const state=signal?'experiment':!this.live?null:paused?'pause':trk.phase
    agent.visionPhase=state
    if(state)agent.quiet=0
    const base=agent.tick(dt)
    const p=state?{...base}:base
    let target=null,angle=0
    if(signal)target=[this.lab.input(time),0]
    else if(this.live){
      if(paused)target=[0,0]
      else if(trk.lock||state==='hold'||state==='greeting'||state==='tracking'){target=trk.target;angle=trk.tilt}
      else if(state==='search')target=[.76*Math.sin((time-trk.last-this.config.search)*2.4),-.12]
      else target=[0,0]
    }
    if(target){
      this.servo.step(target,angle,dt)
      this.servo.apply(p,mode==='face')
      if(state==='tired'){p.nod+=.06;p.leftEar+=.16;p.rightEar-=.10}
      if(state==='sleep'){p.brightness*=.6;p.yawn=0;p.nod+=.11;p.wave=0}
      if(state==='pause'){p.wave=0;p.reach=0}
    }
    if(visible($('vision'))&&this.panel==='experiment')this.lab.record(time,
      signal||this.live&&trk.current&&!paused?target[0]:null,this.servo.eyes[0],this.servo.head[0])
    if(visible($('vision'))&&time-this.lastRender>.13){
      this.lastRender=time
      if(signal){$('vStatus').textContent=this.lab.source==='step'?'阶跃实验':'正弦实验';$('vDetail').textContent='模拟输入 · 摄像头关闭'}
      else if(this.live){
        $('vStatus').textContent=labels[state]
        $('vDetail').textContent=paused?'约 '+Math.ceil(this.pauseUntil-time)+' 秒后恢复跟随':'视觉运行中 · 仅本地'
        const m=this.metrics
        $('vCount').textContent=m.faces??'—'
        $('vScore').textContent=m.score?round(m.score):'—'
        $('vFps').textContent=m.fps?m.fps.toFixed(1)+' fps':'—'
        $('vCost').textContent=m.ms?Math.round(m.ms)+' ms':'—'
        $('vSize').textContent=this.batch?this.batch.width+' × '+this.batch.height:''
        $('vPose').textContent=!this.config.hands?'已关闭':time-this.poseTime<3?names[this.lastPose]:'等待手势'
      }else $('vStatus').textContent=stamp[this.camera.status]
    }
    return p
  }
}
