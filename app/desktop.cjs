'use strict'
const {app,BrowserWindow,ipcMain,session,screen,Menu,dialog,Tray,powerMonitor}=require('electron')
const fs=require('node:fs'), path=require('node:path')
const root=path.resolve(__dirname,'..')
const {local,home}=require('./local.cjs')
const {Brain}=require('./brain.cjs')
const {Speech}=require('./voice.cjs')
const {Study}=require('./study.cjs')
const testing=process.argv.includes('--selftest')
const studyTest=testing&&process.argv.includes('--study-test')
const wakeTest=testing&&process.argv.includes('--wake-test')
const memoryTest=testing&&process.argv.includes('--memory-test')
const voiceTest=testing&&process.argv.includes('--voice-test')
const chatTest=testing&&process.argv.includes('--chat-test')
const visionTest=testing&&process.argv.includes('--vision-test')
const cameraTest=visionTest&&process.argv.includes('--camera-check')
const benchmark=!testing&&process.argv.includes('--verify-launch')
const base=path.join(root,studyTest?'tests/study-results':wakeTest?'tests/wake-results':memoryTest?'tests/memory-results':voiceTest?'tests/voice-results':chatTest?'tests/chat-results':visionTest?'tests/vision-results':testing?'tests/result':'data')
const cache=path.join(process.env.LOCALAPPDATA||app.getPath('appData'),'LittleStar-X01',testing?'test':'desktop')
fs.mkdirSync(cache,{recursive:true});fs.mkdirSync(base,{recursive:true})
app.setPath('userData',cache)
app.setAppUserModelId('LittleStar.X01')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')
const profile=path.join(base,'profile.json')
const num=(v,a,b,d)=>Number.isFinite(v)?Math.min(b,Math.max(a,v)):d
const read=()=>{try{return JSON.parse(fs.readFileSync(profile,'utf8'))||{}}catch{return {}}}
let beforeFull=null
let win,mode='model',drag,ignoring=false,normal,screenPos,previousMode='model'
let state=read(),size=num(state.size,210,480,318),pinned=state.pinned!==false
let pos=state.pos
function save(){
  try{
    fs.writeFileSync(profile+'.tmp',JSON.stringify({...state,pinned,pos,size},null,2),'utf8')
    fs.renameSync(profile+'.tmp',profile)
  }catch(e){notify('storage-error',e.message)}
}
function notify(k,v){if(win&&!win.isDestroyed())win.webContents.send('desktop',k,v)}
function passthrough(ignore){
  if(ignore===ignoring||!win||win.isDestroyed())return
  ignoring=ignore
  if(ignore)win.setIgnoreMouseEvents(true,{forward:true});else win.setIgnoreMouseEvents(false)
}
function clampRect(r,area){
  const width=Math.min(r.width,area.width),height=Math.min(r.height,area.height)
  return {x:Math.max(area.x,Math.min(r.x,area.x+area.width-width)),y:Math.max(area.y,Math.min(r.y,area.y+area.height-height)),width,height}
}
function petBounds(){
  const oldpos=pos&&Number.isSafeInteger(pos.x)&&Number.isSafeInteger(pos.y)
  const area=(oldpos?screen.getDisplayNearestPoint(pos):screen.getDisplayMatching(normal)).workArea
  return clampRect({x:oldpos?pos.x:area.x+area.width-size-24,y:oldpos?pos.y:area.y+area.height-size-26,width:size,height:size},area)
}
function stopDrag(){
  if(!drag)return
  clearInterval(drag);drag=null
  const [x,y]=win.getPosition();pos={x,y};save()
}
function moveStart(){
  if(mode!=='pet'||drag)return
  let start=screen.getCursorScreenPoint(),[x,y]=win.getPosition()
  passthrough(false)
  drag=setInterval(()=>{
    const p=screen.getCursorScreenPoint()
    let b=clampRect({x:x+p.x-start.x,y:y+p.y-start.y,width:size,height:size},screen.getDisplayNearestPoint(p).workArea)
    win.setPosition(b.x,b.y)
  },16)
}
function switchMode(next){
  if(!['pet','model','face'].includes(next)||next===mode)return
  stopDrag();passthrough(false)
  if(next==='pet'){
    previousMode=mode
    if(beforeFull||win.isFullScreen())exitFull()
    if(win.isMaximized())win.unmaximize()
    normal=win.getBounds()
    win.setMinimumSize(180,180)
    win.setBounds(petBounds())
    win.setAlwaysOnTop(pinned,'floating')
  }else if(mode==='pet'){
    const [x,y]=win.getPosition();pos={x,y};save()
    win.setAlwaysOnTop(false)
    win.setMinimumSize(690,530)
    win.setBounds(clampRect(normal,screen.getDisplayMatching(normal).workArea))
  }
  mode=next
  notify('mode',mode)
}
function exitFull(){
  const prior=beforeFull
  beforeFull=null
  if(win.isFullScreen())win.setFullScreen(false)
  if(prior)win.setBounds(prior)
  notify('full',false)
}
function toggleFull(){
  if(mode==='pet')switchMode('model')
  if(beforeFull||win.isFullScreen()){exitFull();return}
  beforeFull=win.getBounds()
  const display=screen.getDisplayMatching(beforeFull)
  win.setFullScreen(true)
  // Some transparent and offscreen windows do not implement native fullscreen.
  // A frameless window can also fill its monitor exactly via its screen bounds.
  if(!win.isFullScreen())win.setBounds(display.bounds)
  notify('full',true)
}
function handle(action,v){
  switch(action){
    case 'mode':switchMode(v);break
    case 'fullscreen':toggleFull();break
    case 'minimize':win.minimize();break
    case 'quit':win.close();break
    case 'move-start':moveStart();break
    case 'move-end':stopDrag();break
    case 'passthrough':if(mode==='pet'&&!drag)passthrough(v===true);break
    case 'pet-size':
      size=Math.round(num(v,210,480,size))
      if(mode==='pet'){
        const b=win.getBounds();pos={x:Math.round(b.x+(b.width-size)/2),y:b.y+b.height-size}
        win.setBounds(petBounds())
      }
      notify('size',size);save();break
    case 'pin':
      pinned=!!v
      if(mode==='pet')win.setAlwaysOnTop(pinned,'floating')
      notify('pinned',pinned);save();break
    case 'save':
      if(v&&typeof v==='object'){state={settings:v.settings,stats:v.stats,vision:v.vision,voice:v.voice,companion:v.companion,last:Date.now()};save()}
      break
    case 'focus-finished':
      if(!testing&&!win.isFocused()&&mode!=='pet')win.flashFrame(true)
      break
    case 'open-study':if(mode==='pet')switchMode('model');notify('open-study');break
    case 'open-chat':if(mode==='pet')switchMode('model');notify('chat');break
    case 'ready':if(!testing){win.show();if(process.argv.includes('--vision-panel'))notify('vision');if(process.argv.includes('--chat-panel'))notify('chat')}break
    case 'benchmark':if(benchmark)fs.writeFileSync(path.join(base,'first-run.json'),JSON.stringify(v,null,2));break
    case 'error':fs.appendFileSync(path.join(base,'errors.log'),new Date().toISOString()+' '+String(v).slice(0,1500)+'\n');break
    case 'menu':
      Menu.buildFromTemplate([
        {label:'完整模型    1',click:()=>switchMode('model')},
        {label:'桌面陪伴    2',click:()=>switchMode('pet')},
        {label:'电子面部    3',click:()=>switchMode('face')},
        {type:'separator'},
        {label:'打个招呼',click:()=>notify('wave')},
        {label:'保持置顶',type:'checkbox',enabled:mode==='pet',checked:pinned,click:i=>handle('pin',i.checked)},
        {label:'学习助手    L',click:()=>handle('open-study')},
        {label:'和小星对话    C',click:()=>handle('open-chat')},
        {label:'视觉感知    V',click:()=>{if(mode==='pet')switchMode('model');notify('vision')}},
        {label:'关闭摄像头',click:()=>notify('stop-camera')},
        {label:'停止语音',click:()=>notify('stop-voice')},
        {label:'唤醒与陪伴',click:()=>{if(mode==='pet')switchMode('model');notify('companion')}},
        {label:'偏好设置',click:()=>{if(mode==='pet')switchMode('model');notify('settings')}},
        {type:'separator'},{label:'退出小星',click:()=>win.close()}
      ]).popup({window:win})
      break
  }
}
if(!app.requestSingleInstanceLock()){app.quit()}else{
  app.on('second-instance',()=>{if(win){switchMode('model');win.restore();win.show();win.focus()}})
  app.on('window-all-closed',()=>app.quit())
  app.whenReady().then(async()=>{
    const detector=new Speech()
    let tray=null,awake=false,locked=false
    const revoke=local(session.defaultSession,()=>win,testing,onWake)
    function onWake(on){
      awake=on
      if(!on){
        detector.close()
        tray?.destroy();tray=null
      }else if(!tray){
        tray=new Tray(path.join(__dirname,'star.ico'))
        tray.setToolTip('小星 · 麦克风唤醒中，单击停止')
        tray.on('click',()=>notify('stop-voice'))
        tray.setContextMenu(Menu.buildFromTemplate([{label:'关闭麦克风唤醒',click:()=>notify('stop-voice')}]))
      }
    }
    session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','wss://*/*','ws://*/*']},(_,cb)=>cb({cancel:true}))
    const area=screen.getPrimaryDisplay().workArea
    const width=Math.min(1100,area.width-28),height=Math.min(810,area.height-30)
    win=new BrowserWindow({width,height,frame:false,transparent:true,backgroundColor:'#00000000',
      icon:path.join(__dirname,'star.png'),hasShadow:false,minWidth:690,minHeight:530,show:false,
      title:'小星 X-01',autoHideMenuBar:true,webPreferences:{
        sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'bridge.cjs'),
        offscreen:testing&&!process.argv.includes('--native-test'),backgroundThrottling:!testing,spellcheck:false,devTools:testing
      }})
    win.removeMenu()
    if(testing&&win.webContents.isOffscreen()){
      win.webContents.setFrameRate(60)
      win.webContents.on('paint',()=>{})
    }
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    win.webContents.on('will-navigate',evt=>evt.preventDefault())
    win.webContents.on('render-process-gone',(_ev,info)=>{if(info.reason!=='clean-exit'&&!testing)dialog.showErrorBox('小星未能显示','请重新打开小星，错误信息为 '+info.reason)})
    const study=new Study(base,v=>notify('study-change',v))
    const heartbeat=setInterval(()=>study.tick(),500)
    const brain=new Brain(base,(kind,data)=>notify('ai-'+kind,data))
    brain.study=study
    const speech=new Speech()
    const trusted=ev=>win&&ev.sender===win.webContents&&ev.senderFrame===ev.sender.mainFrame&&ev.sender.getURL()===home
    ipcMain.handle('study',(ev,action,data)=>{
      if(!trusted(ev)||locked)return {error:'学习面板暂不可用。'}
      return study.command(action,data)
    })
    ipcMain.handle('keyword',async(ev,samples,reset)=>{
      if(!trusted(ev)||locked||(!awake&&!wakeTest)||detector.pending.size>=2)return {error:true}
      if(samples!=null&&(!(samples instanceof Float32Array)||samples.length!==1280||
        !samples.every(v=>Number.isFinite(v)&&Math.abs(v)<=1)))return {error:true}
      try{return await detector.native({action:'keyword',samples,reset:reset===true})}
      catch{return {error:true}}
    })
    ipcMain.handle('presence',(ev,personal)=>{
      if(!trusted(ev)||locked||win.isMinimized()||(!testing&&!win.isVisible()))return null
      // Only pass a broad topic to bubbles. Never expose a stored note on the desktop.
      let topic=''
      if(personal===true&&brain.memory.enabled){
        for(const item of brain.memory.items){
          if(item.kind!=='goal')continue
          if(/考研|备考|研究生/.test(item.text)){topic='exam';break}
          if(/python|编程/i.test(item.text)){topic='python';break}
          if(/学习|复习/.test(item.text)){topic='study';break}
        }
      }
      return {idle:testing?0:powerMonitor.getSystemIdleTime(),topic}
    })
    ipcMain.handle('voice',(ev,action,data)=>{
      if(win&&ev.sender===win.webContents&&ev.senderFrame===ev.sender.mainFrame&&ev.sender.getURL()===home)
        return speech.command(action,data)
    })
    ipcMain.handle('chat',(ev,action,data)=>{
      if(win&&ev.sender===win.webContents&&ev.senderFrame===ev.sender.mainFrame&&ev.sender.getURL()===home){
        if(locked&&['ask','tutor'].includes(action))return false
        if(action==='copy'&&typeof data==='string'&&data.length<=32000){
          try{require('electron').clipboard.writeText(data);return true}catch{return false}
        }
        return brain.command(action,data)
      }
    })
    function closeStudy(){clearInterval(heartbeat);study.close()}
    app.once('before-quit',()=>{closeStudy();revoke();brain.close();speech.close()})
    win.on('focus',()=>win.flashFrame(false))
    win.on('blur',()=>{stopDrag();revoke(true);notify('blur-voice')})
    const rest=()=>{revoke();notify('stop-camera');notify('stop-voice')}
    win.on('minimize',rest);win.on('hide',rest)
    powerMonitor.on('lock-screen',()=>{locked=true;study.pause();rest()})
    powerMonitor.on('unlock-screen',()=>{locked=false;notify('study-unlocked')})
    powerMonitor.on('suspend',()=>{study.pause();rest()})
    win.webContents.on('did-start-navigation',()=>{revoke();speech.close()})
    win.webContents.on('render-process-gone',()=>{study.pause();revoke();speech.close()})
    win.on('close',()=>{revoke();stopDrag();save()})
    win.on('closed',()=>{closeStudy();brain.close();speech.close();if(screenPos)clearInterval(screenPos);win=null})
    win.on('enter-full-screen',()=>notify('full',true));win.on('leave-full-screen',()=>{beforeFull=null;notify('full',false)})
    ipcMain.handle('load',ev=>ev.sender===win.webContents?{...state,pinned,size,testing,benchmark}:null)
    ipcMain.on('control',(ev,k,v)=>{if(win&&ev.sender===win.webContents)handle(k,v)})
    win.webContents.on('before-input-event',(ev,input)=>{
      if(input.type==='keyDown'&&input.key==='Escape'&&!input.isAutoRepeat){
        if(awake){notify('stop-voice');ev.preventDefault()}
        else if(mode==='pet'){switchMode(previousMode);ev.preventDefault()}
        else if(beforeFull||win.isFullScreen()){exitFull();ev.preventDefault()}
      }
    })
    screenPos=setInterval(()=>{
      if(mode!=='pet'||!win||win.isMinimized()||drag)return
      const {x,y}=screen.getCursorScreenPoint(),b=win.getBounds()
      notify('pointer',[(x-b.x)/b.width,(y-b.y)/b.height])
    },50)
    await win.loadURL(home)
    if(studyTest)await require('../tests/study-test.cjs')({win,base,app,brain,study,handle})
    else if(wakeTest)await require('../tests/wake-test.cjs')({win,base,app,brain,speech,detector,notify})
    else if(memoryTest)await require('../tests/memory-test.cjs')({win,base,app,brain})
    else if(voiceTest)await require('../tests/voice-test.cjs')({win,base,app,handle,brain,speech})
    else if(chatTest)await require('../tests/chat-test.cjs')({win,base,app,handle,brain})
    else if(visionTest)await require('../tests/vision-test.cjs')({win,base,app,handle,profile,cameraTest})
    else if(testing)await require('../tests/desktop-test.cjs')({win,base,app,handle,profile})
    else setTimeout(()=>{if(win&&!win.isVisible()&&!win.isMinimized())win.show()},3000)
  }).catch(e=>{fs.writeFileSync(path.join(base,'startup.log'),e.stack);if(!testing)dialog.showErrorBox('小星启动失败',e.message);app.exit(1)})
}
