const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
module.exports=async({win,base,app,handle,profile,cameraTest})=>{
  const wc=win.webContents,script=src=>wc.executeJavaScript(src,true)
  const file=path.join(base,cameraTest?'local-device.log':'vision.log')
  fs.writeFileSync(file,'')
  const log=(...v)=>fs.appendFileSync(file,v.join(' ')+'\n')
  const timer=setTimeout(()=>{log('test timeout');app.exit(2)},43000)
  if(!cameraTest)wc.on('console-message',(_e,d)=>{if(d.level==='error'||d.level==='warning')log(d.message?.slice(0,350))})
  const snap=async name=>{
    assert(!cameraTest)
    await wait(240)
    const pic=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})
    fs.writeFileSync(path.join(base,name+'.png'),pic.toPNG())
  }
  try{
    await wait(850)
    log('boot',await script('JSON.stringify([location.href,isSecureContext,!!navigator.mediaDevices,!!window.testStar])'))
    assert(await script('!!window.testStar?.vision&&!testStar.vision.active&&!testStar.vision.camera.stream'))
    if(!cameraTest){
      const result=await script(`(async()=>{
        const worker=new Worker('./vision-worker.js')
        function step(msg){return new Promise((ok,bad)=>{
          worker.onmessage=e=>e.data.kind.includes('error')||e.data.kind==='failure'?bad(new Error(e.data.reason)):ok(e.data)
          worker.onerror=e=>bad(new Error(e.message))
          worker.postMessage(msg,msg.img?[msg.img]:[])
        })}
        const {poses}=await import('./gestures.js')
        let results={}
        try{
          results.ready=await step({kind:'init',hands:true,pictures:true})
          for(const name of ['portrait','thumb_up','victory','right_hands']){
            const img=await createImageBitmap(await (await fetch('./samples/'+name+'.jpg')).blob())
            const r=await step({kind:'frame',img,hands:true,stamp:performance.now()})
            results[name]=[r.faces.length,r.hands.length,Math.round(r.cost),r.faces[0]?.score,poses(r.hands,r.width/r.height).id]
          }
        }catch(e){results.err=String(e)}
        finally{worker.terminate()}
        return results
      })()`)
      log('fixtures',JSON.stringify(result))
      assert(result.portrait?.[0]&&result.thumb_up?.[1]&&result.victory?.[1])
      assert.equal(result.thumb_up[4],'thumb');assert.equal(result.victory[4],'peace')
      const click=selector=>script('document.querySelector('+JSON.stringify(selector)+').click()')
      await script('window.startCalls=0; testStar.vision.camera.capture=async()=>{window.startCalls++;throw new Error("Unexpected start")};void 0')
      wc.send('desktop','vision')
      await wait(6100)
      assert(await script('window.startCalls===0&&!document.getElementById("vision").hidden&&testStar.vision.camera.status==="off"&&!testStar.vision.camera.worker'))
      log('panel-only start: camera off, no capture request or inference worker')
      await snap('panel')
      await click('[data-page=calibration]');await snap('preferences')
      await click('[data-page=experiment]');await click('[data-test=step]')
      await wait(5050);await snap('step')
      assert(await script('testStar.vision.lab.data.length>60&&!testStar.vision.active'))
      await click('[data-test=sine]');await wait(3000)
      await click('#vHold')
      const frozen=await script('testStar.vision.lab.last')
      await wait(300);assert.equal(await script('testStar.vision.lab.last'),frozen)
      await click('#vHold');await wait(500)
      await click('[data-page=preview]')
      assert(await script('!testStar.vision.driving'))
      log('signals, freeze, restore passed')
      if(process.argv.includes('--fixture-stream'))await require('./fixture-stream.cjs')({wait,script,log,assert,click,handle})
    }else{
      await require('./live-check.cjs')({script,wait,log,assert})
    }
    log('PASS')
    clearTimeout(timer);app.exit(0)
  }catch(e){log(e.stack);app.exit(1)}
}
