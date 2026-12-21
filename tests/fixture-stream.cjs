// A moving public fixture enters the same VIDEO pipeline as the webcam.
// This test cannot capture from a physical device.
module.exports=async({wait,script,log,assert,click,handle})=>{
  await script(`(async()=>{
    const v=testStar.vision
    const src=document.createElement('canvas')
    const img=await createImageBitmap(await (await fetch('./samples/portrait.jpg')).blob())
    src.width=640;src.height=480
    const g=src.getContext('2d')
    const draw=()=>{
      g.fillStyle='#344c5e';g.fillRect(0,0,640,480)
      g.drawImage(img,60+Math.sin(performance.now()/535)*52,0,520,520*img.height/img.width)
    }
    draw()
    testStar.timer=setInterval(draw,35)
    v.camera.capture=async options=>{
      if(options.audio!==false)throw Error('audio')
      const stream=src.captureStream(30)
      testStar.mockTrack=stream.getVideoTracks()[0]
      return stream
    }
    v.camera.devices=async()=>[{deviceId:'sample01',label:'离线样本 1'},{deviceId:'sample02',label:'离线样本 2'}]
  })()`)
  const until=async(expr,ms=5100)=>{
    for(let i=0;i<ms/100;i++){if(await script('Boolean('+expr+')'))return;await wait(100)}
    throw new Error('timeout '+expr)
  }
  await click('#vToggle')
  await until('testStar.vision.live && testStar.vision.tracker.current')
  log('preview',await script('JSON.stringify([testStar.vision.tracker.phase,!!testStar.vision.camera.hands,document.getElementById("vSource").options.length])'))
  assert(await script('!document.getElementById("cameraLed").hidden&&!document.getElementById("bounds").hidden'))
  await click('#vPreview')
  assert(await script('document.getElementById("bounds").hidden&&testStar.vision.live'))
  await click('#vPreview')
  const mirror=await script('testStar.vision.config.mirror')
  await click('#vMirror')
  assert.notEqual(await script('testStar.vision.config.mirror'),mirror)
  await click('#vMirror')
  await click('#vHands')
  await until('!testStar.vision.camera.hands')
  await click('#vHands')
  await until('testStar.vision.camera.hands')
  await script(`testStar.initial=testStar.mockTrack;const el=document.getElementById("vSource");el.value="sample02";el.dispatchEvent(new Event("change"));void 0`)
  await until('testStar.initial.readyState==="ended"&&testStar.vision.live&&testStar.vision.metrics.fps>1')
  handle('mode','face');await wait(390)
  assert(await script('testStar.vision.live&&document.body.dataset.mode==="face"&&!document.getElementById("cameraLed").hidden'))
  handle('mode','pet');await wait(390)
  assert(await script('testStar.vision.live&&document.body.dataset.mode==="pet"&&!document.getElementById("cameraLed").hidden'))
  await click('#cameraLed')
  assert(await script('!testStar.vision.active&&testStar.mockTrack.readyState==="ended"&&!testStar.vision.camera.worker'))
  handle('mode','model');await wait(390)
  await click('[data-fn=vision]')
  await script('testStar.vision.camera.capture=async()=>{throw new DOMException("Blocked","NotAllowedError")};void 0')
  await click('#vToggle')
  await until('testStar.vision.camera.status==="error"')
  assert(await script('!testStar.vision.active&&!document.getElementById("vProblem").hidden'))
  await script('clearInterval(testStar.timer)')
  log('simulated stream: mirror, preview, tracking, switch device, disable + restore hands, live→face→pet→stop and permission refusal passed')
}
