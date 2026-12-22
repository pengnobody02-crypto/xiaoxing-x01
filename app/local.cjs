// Only the local application, packaged ML assets and (during tests) known samples.
const path=require('node:path'), fs=require('node:fs/promises')
const {protocol,ipcMain}=require('electron')
const home='star://x01/index.html'
const types={'.wasm':'application/wasm','.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.png':'image/png','.jpg':'image/jpeg'}
const assets=new Set(['index.html','chat.css','chat.js','ui.js','style.css','vision.js','vision.css','vision-worker.js',
  'camera.js','tracking.js','gestures.js','lab.js','icons.js','model.js','mind.js','face.js','star.png',
  'vendor/three.module.min.js','vendor/three.core.min.js','vendor/vision/vision_bundle.js',
  'vendor/vision/wasm/vision_wasm_internal.js','vendor/vision/wasm/vision_wasm_internal.wasm',
  'vendor/vision/blaze_face_short_range.tflite','vendor/vision/hand_landmarker.task'])
protocol.registerSchemesAsPrivileged([{scheme:'star',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true
}}])
function local(session,getWin,testing){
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
  let enabled=false
  const trusted=w=>!!w&&getWin()?.webContents===w&&w.getURL()===home
  ipcMain.handle('video', (ev,want)=>{
    if(!trusted(ev.sender)||ev.senderFrame!==ev.sender.mainFrame)return false
    enabled=want===true
    return enabled
  })
  session.setPermissionCheckHandler((wc,permission,origin,details)=>{
    return enabled&&permission==='media'&&trusted(wc)&&details.mediaType==='video'&&
      origin.replace(/\/$/,'')==='star://x01'
  })
  session.setPermissionRequestHandler((wc,permission,reply,details)=>{
    const t=details.mediaTypes
    reply(!!(enabled&&trusted(wc)&&permission==='media'&&details.isMainFrame!==false&&
      details.requestingUrl===home&&Array.isArray(t)&&t.length===1&&t[0]==='video'))
  })
  return ()=>{enabled=false}
}
module.exports={local,home}
