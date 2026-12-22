'use strict'
const {app,BrowserWindow,ipcMain,session,screen,Menu,dialog}=require('electron')
const fs=require('node:fs'), path=require('node:path')
const root=path.resolve(__dirname,'..')
const {local,home}=require('./local.cjs')
const {Brain}=require('./brain.cjs')
const {Speech}=require('./voice.cjs')
const testing=process.argv.includes('--selftest')
const memoryTest=testing&&process.argv.includes('--memory-test')
const voiceTest=testing&&process.argv.includes('--voice-test')
const chatTest=testing&&process.argv.includes('--chat-test')
const visionTest=testing&&process.argv.includes('--vision-test')
const cameraTest=visionTest&&process.argv.includes('--camera-check')
const benchmark=!testing&&process.argv.includes('--verify-launch')
const base=path.join(root,memoryTest?'tests/memory-results':voiceTest?'tests/voice-results':chatTest?'tests/chat-results':visionTest?'tests/vision-results':testing?'tests/result':'data')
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
      if(v&&typeof v==='object'){state={settings:v.settings,stats:v.stats,vision:v.vision,voice:v.voice,last:Date.now()};save()}
      break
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
        {label:'和小星对话    C',click:()=>handle('open-chat')},
        {label:'视觉感知    V',click:()=>{if(mode==='pet')switchMode('model');notify('vision')}},
        {label:'关闭摄像头',click:()=>notify('stop-camera')},
        {label:'停止语音',click:()=>notify('stop-voice')},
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
    const revoke=local(session.defaultSession,()=>win,testing)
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
    const brain=new Brain(base,(kind,data)=>notify('ai-'+kind,data))
    const speech=new Speech()
    ipcMain.handle('voice',(ev,action,data)=>{
      if(win&&ev.sender===win.webContents&&ev.senderFrame===ev.sender.mainFrame&&ev.sender.getURL()===home)
        return speech.command(action,data)
    })
    ipcMain.handle('chat',(ev,action,data)=>{
      if(win&&ev.sender===win.webContents&&ev.senderFrame===ev.sender.mainFrame&&ev.sender.getURL()===home){
        if(action==='copy'&&typeof data==='string'&&data.length<=32000){
          try{require('electron').clipboard.writeText(data);return true}catch{return false}
        }
        return brain.command(action,data)
      }
    })
    app.once('before-quit',()=>{brain.close();speech.close()})
    win.on('blur',()=>{stopDrag();revoke(true);notify('blur-voice')})
    win.on('minimize',()=>{revoke();notify('stop-camera');notify('stop-voice')})
    win.webContents.on('did-start-navigation',()=>{revoke();speech.close()})
    win.webContents.on('render-process-gone',()=>{revoke();speech.close()})
    win.on('close',()=>{revoke();stopDrag();save()})
    win.on('closed',()=>{brain.close();speech.close();if(screenPos)clearInterval(screenPos);win=null})
    win.on('enter-full-screen',()=>notify('full',true));win.on('leave-full-screen',()=>{beforeFull=null;notify('full',false)})
    ipcMain.handle('load',ev=>ev.sender===win.webContents?{...state,pinned,size,testing,benchmark}:null)
    ipcMain.on('control',(ev,k,v)=>{if(win&&ev.sender===win.webContents)handle(k,v)})
    win.webContents.on('before-input-event',(ev,input)=>{
      if(input.type==='keyDown'&&input.key==='Escape'&&!input.isAutoRepeat){
        if(mode==='pet'){switchMode(previousMode);ev.preventDefault()}
        else if(beforeFull||win.isFullScreen()){exitFull();ev.preventDefault()}
      }
    })
    screenPos=setInterval(()=>{
      if(mode!=='pet'||!win||win.isMinimized()||drag)return
      const {x,y}=screen.getCursorScreenPoint(),b=win.getBounds()
      notify('pointer',[(x-b.x)/b.width,(y-b.y)/b.height])
    },50)
    await win.loadURL(home)
    if(memoryTest)await require('../tests/memory-test.cjs')({win,base,app,brain})
    else if(voiceTest)await require('../tests/voice-test.cjs')({win,base,app,handle,brain,speech})
    else if(chatTest)await require('../tests/chat-test.cjs')({win,base,app,handle,brain})
    else if(visionTest)await require('../tests/vision-test.cjs')({win,base,app,handle,profile,cameraTest})
    else if(testing)await require('../tests/desktop-test.cjs')({win,base,app,handle,profile})
    else setTimeout(()=>{if(win&&!win.isVisible()&&!win.isMinimized())win.show()},3000)
  }).catch(e=>{fs.writeFileSync(path.join(base,'startup.log'),e.stack);if(!testing)dialog.showErrorBox('小星启动失败',e.message);app.exit(1)})
}
