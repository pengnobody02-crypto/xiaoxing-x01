'use strict'
// Offscreen, no access to physical devices. Supply a synthesized fixture
// through a MediaStream so resampling, the worklet and turn-taking all run.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
module.exports=async({win,base,app,brain,speech})=>{
  const wc=win.webContents,js=s=>wc.executeJavaScript(s,true)
  const customOnly=process.argv.includes('--custom-voice-only')
  const file=path.join(base,customOnly?'custom-test.log':'test.log')
  fs.writeFileSync(file,'')
  const log=(...a)=>fs.appendFileSync(file,a.join(' ')+'\n')
  const click=id=>js('document.getElementById("'+id+'").click()')
  const until=async(expr,ms=18000)=>{
    const end=Date.now()+ms
    while(Date.now()<end){
      if(await js('!!('+expr+')'))return
      await wait(25)
    }
    throw Error('Timeout '+expr+' '+await js('JSON.stringify([voiceStatus.textContent,voiceNote.textContent,chatNotice.textContent,document.querySelector("#error").textContent])'))
  }
  const snap=async name=>{
    await wait(150)
    const pic=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})
    fs.writeFileSync(path.join(base,name+'.png'),pic.toPNG())
  }
  const mode=val=>js('voiceMode.value="'+val+'";voiceMode.oninput()')
  wc.on('console-message',e=>{if(e.level==='error')log(e.message.slice(0,220))})
  try{
    await until('window.testStar?.frames>4')
    assert.equal(await js('star.audio(true)'),false)
    await js(`
      window.c=testStar.chat;window.v=c.voice
      window.captures=0;window.overlap=0;window.tracks=[]
      window.timeline=[];window.firstSample=0
      navigator.mediaDevices.getUserMedia=()=>{throw Error('physical device forbidden')}
      window.focusMic=()=>document.querySelector('#talk').click()
      document.querySelector('.chatEntry').click()
      const oldPlay=v.playNext.bind(v)
      v.playNext=p=>{
        if(tracks.some(t=>t.readyState==='live'))overlap++
        oldPlay(p)
        timeline.push({ms:Math.round(performance.now()-firstSample),windows:!!p.windows})
      }
      void 0
    `)
    assert(await js('!v.armed&&!v.active&&!testStar.vision.active'))
    if(customOnly){
      await click('voiceOptions')
      assert(await js('!voicePane.hidden&&!v.armed&&!v.input'))
      await js("speaker.value='100';rate.value='100';speaker.oninput()")
      assert(await js('v.config.sid===100&&v.config.speed===1'))
      const result=await js(`(async()=>{
        const x=await star.voice('speak',{text:'你好呀，我是小星。今天也一起加油吧！',sid:100,speed:1})
        return {engine:x.engine,windows:!!x.windows,count:x.samples?.length,rate:x.sampleRate}
      })()`)
      assert.equal(result.engine,'zipvoice')
      assert.equal(result.rate,24000)
      assert(result.count>24000&&!result.windows)
      log('custom IPC',JSON.stringify(result))
      await click('previewVoice')
      await until('v.play?.source',45000)
      assert(await js('!v.play.windows&&!v.input&&!v.armed&&!captures'))
      await until('!v.active',45000)
      await click('freeVoice')
      assert(!speech.child)
      assert(await js('!v.active&&!v.armed&&!captures&&!testStar.vision.active'))
      log('custom option, preview, release, no physical devices PASS')
      log('PASS')
      return
    }
    await click('newChat')
    await click('talk')
    assert(await js('!voicePane.hidden&&!v.armed&&!v.input'))
    await js(`voiceMode.value='hold';speaker.value='3';rate.value='105'
      reviewVoice.checked=readReplies.checked=false;voiceMode.oninput()`)
    await snap('settings')
    await click('grantMic')
    await until('!v.warming&&c.state==="ready"',65000)
    assert(await js('v.armed&&!v.input&&!captures'))
    assert(speech.child)
    log('warm',await js('voiceStatus.textContent'),brain.engine.device)
    await js(`(async()=>{
      const sample=await star.voice('speak',{text:'你好小星，请你只回答早上好。',sid:-1,speed:1.0})
      if(!sample.windows)throw Error('Windows TTS fixture unavailable')
      window.ctx=new AudioContext({sampleRate:48000,sinkId:{type:'none'}})
      await ctx.resume()
      window.buf=ctx.createBuffer(1,sample.samples.length,sample.sampleRate)
      buf.copyToChannel(sample.samples,0)
      window.silent=false
      v.permission=async on=>on
      v.capture=async options=>{
        if(options.video!==false||!options.audio)throw Error('constraints')
        captures++
        if(v.play?.source)overlap++
        const dest=ctx.createMediaStreamDestination(),src=ctx.createBufferSource()
        tracks.push(dest.stream.getAudioTracks()[0])
        src.buffer=buf
        src.connect(dest)
        if(!silent){
          src.onended=()=>{firstSample=performance.now()}
          src.start(ctx.currentTime+.55)
        }
        return dest.stream
      }
    })()`)
    const point=await js(`(()=>{const b=talk.getBoundingClientRect();return {x:Math.round(b.x+20),y:Math.round(b.y+16)}})()`)
    const press=type=>wc.sendInputEvent({...point,type,button:'left',clickCount:1})
    press('mouseDown')
    await until('v.input?.audio.loud>10')
    await snap('listening')
    await until('firstSample>0')
    press('mouseUp')
    await until('v.motion>.08')
    log('track',await js('JSON.stringify([tracks[0].readyState,!!v.input,overlap,timeline])'))
    assert(await js('tracks[0].readyState==="ended"&&!v.input&&!overlap&&!timeline[0].windows'))
    log('hold first audio ms',await js('timeline[0].ms'))
    await snap('speaking')
    await until('!v.active&&!c.busy')
    log('Qwen',JSON.stringify(brain.view().turns.at(-1)))
    assert.match(brain.view().turns.at(-1).question,/早上好/)
    await until('v.motion===0')
    await mode('once')
    await js('timeline=[];talk.click()')
    await until('v.motion>.05')
    log('once first audio ms',await js('timeline[0].ms'))
    await click('voiceStop')
    assert(await js('!v.active&&!v.motion'))
    await mode('loop')
    await js('timeline=[];talk.click()')
    await until('v.play?.source')
    log('loop first audio ms',await js('timeline[0].ms'))
    await js('silent=true')
    await until('captures===4&&v.input?.stream!==undefined')
    assert(await js('!overlap&&tracks.slice(0,-1).every(t=>t.readyState==="ended")'))
    await js('window.dispatchEvent(new Event("blur"))')
    assert(await js('!v.active&&tracks.at(-1).readyState==="ended"'))
    log('loop reopens only after playback, blur stops')
    await mode('once')
    await click('talk')
    await until('v.input?.stream!==undefined')
    await js('document.querySelector("#chat [data-fn=dismiss]").click()')
    assert(await js('!v.active&&tracks.at(-1).readyState==="ended"'))
    await js('document.querySelector(".chatEntry").click()')
    await js(`window.orig=v.capture
      v.capture=opts=>new Promise(resolve=>{window.delayed=async()=>resolve(await orig(opts))})
      talk.click()`)
    await until('window.delayed')
    await click('voiceStop')
    await js('delayed()')
    await until('tracks.at(-1).readyState==="ended"')
    await js(`v.capture=orig;silent=false;reviewVoice.checked=true;reviewVoice.oninput();talk.click()`)
    await until('question.value.includes("早上好")')
    assert.equal(brain.view().turns.length,3)
    log('review before send, close panel and late stream PASS')
    await js(`question.value='';question.oninput();readReplies.checked=true;readReplies.oninput()`)
    await click('customize')
    await js('visionTalk.checked=true')
    await click('savePrefs')
    await until('c.data.prefs.vision')
    await js('c.onVision("thumb")')
    await until('v.play?.source')
    assert.equal(brain.view().turns.length,3)
    await js('window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape"}))')
    await wait(500)
    assert(await js('!v.active&&!v.motion&&!testStar.vision.active&&!overlap&&tracks.every(t=>t.readyState==="ended")'))
    await click('voiceOptions')
    await click('previewVoice')
    await until('v.play?.busy')
    await click('previewVoice')
    await wait(3800)
    assert(await js('!v.active&&!v.motion&&!v.input'))
    await click('freeVoice')
    await until('!v.armed')
    assert(!speech.child)
    assert(!/armed|samples|recording/.test(fs.readFileSync(path.join(base,'profile.json'),'utf8')))
    assert(await js('!document.querySelector("#error").textContent'))
    log('visual speech, Esc, pending synthesis cancellation, release PASS')
    log('PASS')
  }catch(e){
    log(e.stack)
    await snap('failure')
    process.exitCode=1
  }finally{speech.close();brain.close();app.exit(process.exitCode||0)}
}
