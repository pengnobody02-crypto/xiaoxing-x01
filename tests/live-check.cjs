// Explicit --camera-check test. No page captures, screenshots, raw traces or image files.
module.exports=async({script,wait,log,assert})=>{
  const status=()=>script('testStar.vision.camera.status')
  try{
    await script(`(()=>{
      const v=testStar.vision
      v.showPreview=false;v.config.hands=true
      const collect=v.receive.bind(v)
      const counts=testStar.check={n:0,start:0,end:0,costs:[],faces:0,locked:0,handChecks:0,hands:0,w:0,h:0}
      v.receive=msg=>{
        collect(msg)
        if(msg.type==='frame'){
          counts.n++;counts.start||=performance.now();counts.end=performance.now()
          counts.costs.push(msg.ms)
          counts.w=msg.width;counts.h=msg.height
          if(msg.faces.length)counts.faces++
          if(v.tracker.current)counts.locked++
          if(msg.hands)counts.handChecks++
          if(msg.hands?.length)counts.hands++
        }
      }
      v.start()
    })()`)
    for(let i=0;i<65;i++){if(['live','error'].includes(await status()))break;await wait(230)}
    log('status',await status(),await script('document.getElementById("vProblem").textContent'))
    assert.equal(await status(),'live')
    const tracks=await script(`(()=>{
      const s=testStar.vision.camera.stream;testStar.tracks=s.getTracks()
      return {video:s.getVideoTracks().length,audio:s.getAudioTracks().length}
    })()`)
    log('tracks',JSON.stringify(tracks))
    assert.equal(tracks.audio,0);assert.equal(tracks.video,1)
    await wait(550)
    const initial=await script('testStar.frames')
    const start=Date.now()
    await wait(5100)
    const hz=(await script('testStar.frames')-initial)*1000/(Date.now()-start)
    const results=await script(`(()=>{
      const {costs,...c}=testStar.check
      costs.sort((a,b)=>a-b)
      return {frames:c.n,shape:[c.w,c.h],fps:+(1000*(c.n-1)/(c.end-c.start)).toFixed(1),
        msMedian:Math.round(costs[Math.floor(c.n*.5)]),ms95:Math.round(costs[Math.floor(c.n*.95)]),
        handRuns:c.handChecks,anyHand:c.hands>0,anyFace:c.faces>0,locked:c.locked>0}
    })()`)
    log('local',JSON.stringify(results),'renderFPS',hz.toFixed(1))
    assert(results.frames>0&&results.handRuns>0)
  }finally{
    const released=await script(`(()=>{
      const v=testStar.vision
      v.camera.stop()
      return {ended:(testStar.tracks||[]).every(t=>t.readyState==='ended'),worker:!!v.camera.worker,active:v.active,live:v.live,videoAttached:!!v.camera.video.srcObject}
    })()`)
    log('release',JSON.stringify(released))
    assert(released.ended&&!released.active&&!released.live&&!released.worker&&!released.videoAttached)
    await wait(300)
  }
}
