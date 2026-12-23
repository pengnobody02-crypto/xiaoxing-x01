import {Care} from './companion.js'
import {Chat} from './chat.js'
import {VisionSystem} from './vision.js'
import {makeModel} from './model.js'
import {Companion,feelings,defaults,limit} from './mind.js'
import {createFace} from './face.js'
import {icon} from './icons.js'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const send=window.star.send,body=document.body
let noticeTimer
function toast(msg,ms=1700){
  clearTimeout(noticeTimer);$('#toast').textContent=msg;$('#toast').hidden=false
  noticeTimer=setTimeout(()=>$('#toast').hidden=true,ms)
}
function error(err){
  console.error(err)
  send('error',String(err?.stack||err))
  $('#error').hidden=false;$('#error').textContent='小星遇到显示问题，请关闭并重新打开。'+String(err?.message||err)
}
window.addEventListener('error',e=>error(e.error||e.message))
window.addEventListener('unhandledrejection',e=>error(e.reason))
const profile=await window.star.load()
const mind=new Companion(profile),settings=mind.settings
const stage=$('#stage'),display=$('#display'),paint=createFace(display),room=$('#room')
let model
try{model=makeModel(room,display)}catch(err){error(err)}
let mode='model',drag=null,width=0,height=0,rotation=0,vertical=0,zoom=1,targetRot=0,targetVertical=0,targetZoom=1
let petSize=profile.size,pinned=profile.pinned,ptrTime=0,skip=false
let shown=false,saveTimer,hoverClock=0,leaveTime=0,stroke=0,pt,toolbarReady=false
let lastHover=0,lastMotion=0,lastStats=0,visibleEmotion='',settingsOpen=false
const dimensions=[
 ['speed','动画速度',50,160,5,'%'],['glow','面屏亮度',50,130,5,'%'],
 ['activity','自主互动频率',30,180,10,'%'],['follow','目光跟随速度',2,40,1,'%'],
 ['blink','平均眨眼间隔',2,9,1,' 秒'],['nap','静置休息时间',30,300,15,' 秒'],
 ['size','桌面窗口大小',210,480,6,' px']
]
const statusLabels={energy:'精力',mood:'心情',bond:'亲密度'}
const vision=new VisionSystem(profile,mind,toast,scheduleSave)
const chat=new Chat(mind,toast,profile,scheduleSave)
const care=new Care(chat,profile,scheduleSave)
chat.study.care=care
await chat.init()
vision.onSignal=signal=>chat.onVision(signal)
function save(){send('save',{...mind.snapshot(),vision:vision.config,voice:chat.voice.config,companion:care.config});mind.dirty=false}
function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(save,280)}
function showRange(key){
  const el=$('#range-'+key),x=key==='size'?petSize:settings[key]
  el.value=x
  $('#value-'+key).value=x+dimensions.find(d=>d[0]===key)[5]
}
function updatePin(){
  $('[data-fn=pin]').setAttribute('aria-pressed',pinned)
  $('#onTop').checked=pinned
}
function showPanel(id,study=false){
  const open=id&&$('#'+id).hidden
  for(const item of all('aside'))item.hidden=!(open&&item.id===id)
  vision.updateLayout()
  chat.layout(study)
  settingsOpen=!!open;lastMotion=performance.now()
  if(open){body.classList.remove('quiet');$('#'+id).scrollTop=0}
}
function select(id){
  mind.select(id)
  for(const b of all('[data-e]'))b.setAttribute('aria-pressed',b.dataset.e===id)
}
function interact(k){
  mind.interact(k)
  for(const b of all('[data-e]'))b.setAttribute('aria-pressed',b.dataset.e===mind.selection)
  scheduleSave()
}
function refreshStats(){
  for(const key of Object.keys(statusLabels)){
    const text=Math.round(mind.stats[key])
    $('#'+key).textContent=text;$('#stat-'+key).textContent=text
  }
}
function resetView(){targetRot=0;targetVertical=0;targetZoom=1}
function run(action){
  switch(action){
    case 'dismiss':showPanel();break
    case 'companion':showPanel('companion');break
    case 'stats':case 'settings':showPanel('drawer');break
    case 'study':send('open-study');break
    case 'chat':if(mode==='pet')send('open-chat');else showPanel('chat');break
    case 'vision':showPanel('vision');break
    case 'help':showPanel('help');break
    case 'wave':interact('wave');break
    case 'reset':resetView();break
    case 'back':send('mode','model');break
    case 'pin':send('pin',!pinned);break
    case 'defaults':
      care.reset()
      Object.assign(settings,defaults);send('pet-size',318);send('pin',true)
      dimensions.forEach(([k])=>showRange(k));save();toast('已恢复设置，保留互动记录');break
    case 'quit':save();send('quit');break
    default:send(action)
  }
}
function resize(){
  width=stage.clientWidth;height=stage.clientHeight
  if(!width||!height)return
  if(mode!=='face')model?.resize(width,height)
  positionShadow()
}
function positionShadow(){
  const e=$('#shadow')
  e.style.width=(height*.96*zoom)+'px';e.style.top=(50+42.4*zoom*Math.cos(vertical))+'%'
  e.style.height=height*.093*zoom+'px'
}
function pass(v){if(v!==skip){skip=v;send('passthrough',v)}}
function setMode(id){
  if(drag){send('move-end');drag=null}
  $('#toast').hidden=true;mode=id;body.dataset.mode=id;body.classList.remove('near','quiet')
  showPanel();pass(false);mind.leave();resetView();rotation=vertical=0;zoom=1
  for(const b of all('nav button'))b.setAttribute('aria-pressed',b.dataset.mode===mode)
  resize()
  if(id==='pet'){toast('右键菜单 · 按住拖动',2200);chat.pet()}
  else $('#speech').hidden=true
  if(id==='face')toast('移至上沿或按 Tab 显示工具栏',1800)
  lastMotion=performance.now()
}
function setup(){
  for(const e of all('[data-i]'))e.innerHTML=icon(e.dataset.i,e.dataset.i==='logo'?27:e.closest('#stats')?16:e.closest('#tools')?21:18)
  for(const b of all('[data-fn]')){b.onclick=()=>run(b.dataset.fn);if(b.title)b.setAttribute('aria-label',b.title)}
  for(const b of all('nav button'))b.onclick=()=>send('mode',b.dataset.mode)
  for(const [key,title] of feelings){
    const b=document.createElement('button');b.innerHTML=icon(key,25)+'<span>'+title+'</span>'
    b.dataset.e=key;b.title=key==='auto'?'由小星自己选择表情':title+' · 保持此表情'
    b.onclick=()=>select(key);$('#faces').append(b)
  }
  for(const [key,title] of Object.entries(statusLabels))$('#numbers').insertAdjacentHTML('beforeend','<div>'+title+'<b id="stat-'+key+'"></b></div>')
  for(const [key,title,min,max,step] of dimensions){
    const l=document.createElement('label')
    l.innerHTML='<span class="row">'+title+'<output id="value-'+key+'"></output></span><input type="range" min="'+min+'" max="'+max+'" step="'+step+'" id="range-'+key+'">'
    $('#ranges').append(l)
    showRange(key)
    const input=l.querySelector('input')
    input.oninput=()=>{
      if(key==='size'){petSize=input.valueAsNumber;send('pet-size',petSize)}
      else {settings[key]=input.valueAsNumber;if(key==='blink')mind.nextBlink=mind.t+settings.blink}
      showRange(key);scheduleSave()
    }
  }
  $('#onTop').onchange=e=>send('pin',e.target.checked)
  select('auto');refreshStats();updatePin();resize()
  new ResizeObserver(resize).observe(stage)
}
function hit(x,y){
  if(mode==='face')return 'head'
  if(!model||x<0||x>1||y<0||y>1)return ''
  return model.hit(x,y)
}
function pointer(x,y,at,dx,dy){
  const side=mode==='pet'
  if(drag&&side)return
  const moving=dx||dy
  if(moving&&x>-.22&&x<1.22&&y>-.22&&y<1.22){
    if(!vision.driving)mind.point(2.55*(x-.5),2.35*(y-.48))
  }
  if(!side&&at-lastHover<25)return
  lastHover=at
  const h=hit(x,y)
  if(side){
    const overTools=!$('#speech').hidden&&y>.6&&y<=1&&x>0&&x<1||x>1-44/width&&x<=1&&y<=1&&y>1-155/height||vision.active&&x>=0&&x<115/width&&y>=0&&y<36/height
    const near=!!h||overTools||(!$('#wakeLed').hidden&&x>=0&&x<150/width&&y>=0&&y<68/height)
    body.classList.toggle('near',near);pass(!near)
  }
  stage.classList.toggle('touching',h==='head')
  if(!drag&&moving&&h==='head'&&mode!=='pet'&&y<.46&&y>.1){
    if(at-hoverClock>305)stroke=0
    hoverClock=at
    stroke+=Math.min(Math.abs(dx),24)
    if(stroke>Math.max(130,height*.41)){interact('stroke');stroke=0}
  }else if(!h)stroke=0
}
function relative(ev){
  const b=stage.getBoundingClientRect()
  return [(ev.clientX-b.left)/b.width,(ev.clientY-b.top)/b.height]
}
window.star.listen((action,v)=>{
  if(action==='mode')setMode(v)
  if(action==='open-study'){
    if($('#chat').hidden)showPanel('chat',true)
    else chat.pane('studyPane')
  }
  if(action==='chat'&&$('#chat').hidden)showPanel('chat')
  if(action==='vision')showPanel('vision')
  if(action==='stop-camera'&&vision.active)vision.camera.stop()
  if(action==='settings'||action==='wave'||action==='companion')run(action)
  if(action==='pinned'){pinned=v;updatePin()}
  if(action==='size'){petSize=v;showRange('size')}
  if(action==='full'){body.classList.toggle('full',!!v);setTimeout(resize,50)}
  if(action==='storage-error')toast('状态保存失败，请检查磁盘空间')
  if(action==='pointer'&&mode==='pet'){
    const [x,y]=v
    pointer(x,y,performance.now(),pt?(x-pt[0])*width:0,pt?(y-pt[1])*height:0)
    pt=v
  }
})
document.addEventListener('pointerdown',e=>{
  if(e.target.closest('aside,.toolbar,[data-fn],#cameraLed,#wakeLed')||!$('#vision').hidden||!$('#chat').hidden)return
  if(settingsOpen){showPanel();e.preventDefault()}
},true)
stage.onpointerdown=e=>{
  if(e.button!==0||e.defaultPrevented)return
  const [x,y]=relative(e),target=hit(x,y)
  if(mode==='pet'&&!target)return
  stage.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,total:0,over:target,turn:mode==='model'&&target!=='head'}
  if(mode==='pet'){pass(false);send('move-start')}
}
stage.onpointermove=e=>{
  if(drag){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.x=e.clientX;drag.y=e.clientY;drag.total+=Math.hypot(dx,dy)
    if(mode==='pet')return
    if(drag.turn){
      stage.classList.add('dragging')
      targetRot+=dx*.009;targetVertical=limit(targetVertical+dy*.005,-.54,.66)
      return
    }
    if(drag.over==='head'&&drag.total>58){interact('stroke');drag.stroked=true;drag.total=0}
  }
  if(mode!=='pet')pointer(...relative(e),performance.now(),e.movementX,e.movementY)
}
function endDrag(e){
  if(!drag)return
  if(mode==='pet')send('move-end')
  if(e.type==='pointerup'&&drag.total<8&&!drag.stroked&&drag.over)interact('tap')
  drag=null;stage.classList.remove('dragging')
}
stage.onpointerup=endDrag;stage.onpointercancel=endDrag;stage.onlostpointercapture=endDrag
stage.onpointerleave=()=>{if(!drag)mind.leave()}
stage.ondblclick=e=>{if(mode==='model'&&!hit(...relative(e)))resetView()}
stage.onwheel=e=>{
  if(mode==='pet')send('pet-size',petSize-Math.sign(e.deltaY)*18)
  else if(mode==='model')targetZoom=limit(targetZoom*Math.exp(-e.deltaY*.001),.72,1.95)
}
window.addEventListener('contextmenu',e=>{e.preventDefault();if(!e.target.closest('#chat'))send('menu')})
window.addEventListener('pointermove',e=>{
  if(mode==='face'&&(e.clientY<74||e.clientY>innerHeight-100)){
    body.classList.remove('quiet');lastMotion=performance.now()
  }
})
window.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return
  if(e.key!=='Escape'&&e.target.matches('textarea,input,select,[contenteditable=true],#chat button'))return
  if(e.repeat||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.key==='Tab'){lastMotion=performance.now();body.classList.remove('quiet');return}
  if(e.key==='Escape'){
    if(chat.voice.wake.session){chat.voice.wake.off();return}
    if(chat.voice.active){chat.voice.stop(true);return}
    if(settingsOpen)showPanel()
    else if(mode!=='model')send('mode','model')
    else resetView()
    return
  }
  if(e.key.toLowerCase()==='v'){if(mode==='pet'){send('mode','model');setTimeout(()=>run('vision'),190)}else run('vision');return}
  if(e.key.toLowerCase()==='l'){run('study');return}
  if(e.key.toLowerCase()==='c'){run('chat');return}
  const id={'1':'model','2':'pet','3':'face'}[e.key]
  if(id){send('mode',id);return}
  const fn={' ':'wave',r:'reset',s:'settings',h:'help',f11:'fullscreen'}[e.key.toLowerCase()]
  if(fn){
    e.preventDefault()
    if(mode==='pet'&&['settings','help'].includes(fn)){send('mode','model');setTimeout(()=>run(fn),180)}
    else run(fn)
  }
})
window.addEventListener('blur',()=>{if(drag)endDrag({type:'cancel'})})
setInterval(save,20000)
let prev=performance.now(),paintTime=-100,frames=0
function render(now){
  const elapsed=now-prev
  if(elapsed<(mode==='pet'?29:14)){requestAnimationFrame(render);return}
  const dt=Math.min(.25,elapsed*.001)
  prev=now
  const p=vision.tick(dt,mode)
  p.speech=chat.voice.mouth(dt)
  if(now-lastStats>900){lastStats=now;refreshStats()}
  if(visibleEmotion!==p.emotion){
    visibleEmotion=p.emotion
    $('#status').textContent=feelings.find(r=>r[0]===p.emotion)[1]
  }
  if(mode==='face'&&!settingsOpen)body.classList.toggle('quiet',now-lastMotion>2300)
  const dirty=now-paintTime>=30||p.blink>.015
  if(dirty){paint(p);paintTime=now}
  if(mode==='face')display.style.setProperty('--brightness',p.brightness.toFixed(2))
  else if(model&&height&&width){
    const k=1-Math.exp(-dt*16)
    rotation+=(targetRot-rotation)*k;vertical+=(targetVertical-vertical)*k;zoom+=(targetZoom-zoom)*k
    if(Math.abs(targetZoom-zoom)>.0001||Math.abs(targetVertical-vertical)>.0001)positionShadow()
    model.draw(p,zoom,rotation,vertical,mode==='pet',dirty||frames<2)
  }
  frames++
  if(!shown){shown=true;send('ready')}
  requestAnimationFrame(render)
}
setup()
if(profile.benchmark){
  setTimeout(()=>{
    const first=frames,t0=performance.now()
    setTimeout(()=>{
      const ms=performance.now()-t0
      send('benchmark',{fps:+((frames-first)*1000/ms).toFixed(1),duration:Math.round(ms),mode,window:[innerWidth,innerHeight],visible:document.visibilityState,model:!!model,camera:vision.camera.status,version:'0.9.0',error:$('#error').textContent})
    },4000)
  },1600)
}
if(profile.testing){
  window.testStar={mind,model,chat,vision,care,interact,select,hit,render,get frames(){return frames},get view(){return [rotation,vertical,zoom]}}
}
requestAnimationFrame(render)
