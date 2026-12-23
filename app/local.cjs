// Only the local application, packaged ML assets and (during tests) known samples.
const path=require('node:path'), fs=require('node:fs/promises')
const {protocol,ipcMain}=require('electron')
const home='star://x01/index.html'
const types={'.wasm':'application/wasm','.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'}
const assets=new Set(['index.html','chat.css','chat.js','ui.js','style.css','vision.js','vision.css','vision-worker.js',
  'voice.js','voice-audio.js','voice-capture.js','voice.css','memory.js','memory.css',
  'wake.js','study.js','study.css','companion.js','companion.css',
  'camera.js','tracking.js','gestures.js','lab.js','icons.js','model.js','mind.js','face.js','star.png',
  'vendor/three.module.min.js','vendor/three.core.min.js','vendor/vision/vision_bundle.js',
  'vendor/vision/wasm/vision_wasm_internal.js','vendor/vision/wasm/vision_wasm_internal.wasm',
  'vendor/vision/blaze_face_short_range.tflite','vendor/vision/hand_landmarker.task'])
protocol.registerSchemesAsPrivileged([{scheme:'star',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true
}}])
function local(session,getWin,testing,onWake){
  protocol.handle('star',async req=>{
    const u=new URL(req.url),f=u.pathname.slice(1)
    const sample=testing&&/^samples\/(portrait|thumb_up|right_hands|victory)\.jpg$/.test(f)
    if(u.host!=='x01'||req.method!=='GET'||(!assets.has(f)&&!sample))return new Response(null,{status:404})
    try{
      const bytes=await fs.readFile(sample?path.join(__dirname,'../tests/fixtures',path.basename(f)):path.join(__dirname,f))
      return new Response(bytes,{headers:{'Content-Type':types[path.extname(f)]||'application/octet-stream',
        'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}})
    }catch{return new Response(null,{status:404})}
  })
  let video=false,audio=false,wake=false
  const trusted=w=>!!w&&getWin()?.webContents===w&&w.getURL()===home
  const foreground=()=>!testing&&getWin()?.isFocused()&&!getWin().isMinimized()
  const allowed=type=>type==='video'?video:type==='audio'&&
    ((audio&&foreground())||(wake&&getWin()?.isVisible()&&!getWin().isMinimized()))
  function access(on){
    wake=on
    onWake(wake)
    return wake
  }
  ipcMain.handle('wake-access',(ev,want)=>{
    if(!trusted(ev.sender)||ev.senderFrame!==ev.sender.mainFrame)return false
    return access(want===true&&!audio&&foreground()&&getWin().isVisible())
  })
  ipcMain.handle('video', (ev,want)=>{
    if(!trusted(ev.sender)||ev.senderFrame!==ev.sender.mainFrame)return false
    video=want===true
    return video
  })
  ipcMain.handle('audio',(ev,want)=>{
    if(!trusted(ev.sender)||ev.senderFrame!==ev.sender.mainFrame)return false
    audio=want===true&&!wake&&foreground()
    return audio
  })
  session.setPermissionCheckHandler((wc,permission,origin,details)=>{
    return permission==='media'&&trusted(wc)&&allowed(details.mediaType)&&
      origin.replace(/\/$/,'')==='star://x01'
  })
  session.setPermissionRequestHandler((wc,permission,reply,details)=>{
    const t=details.mediaTypes
    reply(!!(trusted(wc)&&permission==='media'&&details.isMainFrame!==false&&
      details.requestingUrl===home&&Array.isArray(t)&&t.length===1&&allowed(t[0])))
  })
  return (onlyAudio=false)=>{audio=false;if(!onlyAudio){video=false;access(false)}}
}
module.exports={local,home}
