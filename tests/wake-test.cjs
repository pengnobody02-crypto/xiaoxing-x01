// No physical input. Use an AudioContext with a silent sink and a generated stream.
'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
module.exports=async({win,base,app,brain,speech,detector,notify})=>{
  const wc=win.webContents,js=s=>wc.executeJavaScript(s,true)
  const file=path.join(base,'test.log')
  fs.writeFileSync(file,'')
  const log=(...a)=>fs.appendFileSync(file,a.join(' ')+'\n')
  const click=id=>js('document.querySelector('+JSON.stringify(id)+').click()')
  const until=async(expr,max=12500)=>{
    const end=Date.now()+max
    while(Date.now()<end){
      if(await js('!!('+expr+')'))return
      await wait(40)
    }
    throw Error('Timeout '+expr+' '+await js('JSON.stringify([wakeInfo.textContent,voiceStatus.textContent,document.querySelector("#error").textContent,window.w?.session?.mode,window.w?.session?.queue?.length,window.c?.answer])'))
  }
  const snap=async name=>{
    await wait(140)
    const pic=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})
    fs.writeFileSync(path.join(base,name+'.png'),pic.toPNG())
  }
  let code=0
  try{
    await until('window.testStar?.frames>3')
    assert(!await js('star.wake(true)'))
    assert(!await js('star.audio(true)'))
    await js(`window.c=testStar.chat;window.v=c.voice;window.w=v.wake;window.care=testStar.care
      window.captures=0;window.tracks=[]
      navigator.mediaDevices.getUserMedia=()=>{throw Error('no physical inputs')}
      v.config.sid=-1;v.config.review=false;v.config.read=false
      window.hits=[];window.diag={frames:0,loud:0,peaks:0,fresh:0,found:[]}
      const detect=w.detect
      w.detect=async (samples,reset)=>{
        if(samples){
          diag.frames++;if(reset)diag.fresh++
          const peak=Math.max(...samples)
          if(peak>.02)diag.loud++
          diag.peaks=Math.max(diag.peaks,peak)
        }
        const r=await detect(samples,reset)
        if(r.hit)diag.found.push(r.hit)
        return r
      }
      const activate=w.activate.bind(w)
      w.activate=()=>{hits.push(Math.round(performance.now()-startAudio-audible));activate()}
      void 0`)
    assert(await js('!w.session&&!v.armed&&wakeLed.hidden&&!testStar.vision.active'))
    await click('[data-fn=settings]')
    await click('#drawer .careLink')
    await click('[data-care=daily]')
    await snap('settings')
    await click('#wakeToggle')
    await until('!w.session')
    assert(await js('!captures&&wakeLed.hidden'))
    log('PASS off by default, media denied in selftest')
    await js(`(async()=>{
      window.ctx=new AudioContext({sampleRate:48000,sinkId:{type:'none'}})
      await ctx.resume()
      window.audio=[]
      for(const text of ['小星小星','你好，请你只回答早上好。','小星停下']){
        const a=await star.voice('speak',{text,sid:-1,speed:1})
        if(!a.windows)throw Error('Need Chinese speech fixture')
        const buffer=ctx.createBuffer(1,a.samples.length,a.sampleRate)
        buffer.copyToChannel(a.samples,0)
        let end=a.samples.length
        while(end&&Math.abs(a.samples[end-1])<.009)end--
        audio.push([buffer,end*1000/a.sampleRate])
      }
      w.permission=async on=>on||star.wake(false)
      v.capture=async o=>{
        if(o.video!==false||!o.audio)throw Error('constraints')
        captures++
        window.dest=ctx.createMediaStreamDestination()
        tracks.push(dest.stream.getAudioTracks()[0])
        return dest.stream
      }
      window.playSample=i=>{
        const src=ctx.createBufferSource()
        src.buffer=audio[i][0];src.connect(dest)
        window.startAudio=performance.now()+400;window.audible=audio[i][1]
        src.start(ctx.currentTime+.4)
      }
    })()`)
    await click('#wakeToggle')
    await until('w.session?.stream&&!wakeLed.hidden')
    await click('#companion [data-fn=dismiss]')
    await js('window.dispatchEvent(new Event("blur"));void 0')
    assert(await js('w.session?.stream.active&&!v.armed'))
    await until('diag.frames>=8')
    await js('playSample(0)')
    await until('w.listening')
    log('keyword detected, ms after last sound',await js('hits[0]'))
    await snap('wake')
    await js('playSample(1)')
    await until('c.busy||v.play?.spoken',30000)
    await until('v.play?.source',65000)
    await until('!c.busy&&!v.active&&w.session?.mode==="wake"',45000)
    const q=brain.view().turns.at(-1)
    log('recognized',q?.question,'reply',q?.answer?.slice(0,45))
    assert.match(q.question,/早上好/)
    assert(q.answer&&!q.stop)
    log('PASS real wake, ASR, Qwen, TTS, automatic standby')
    await js(`v.play={preview:true,queue:['今天我们一起来学习吧。先从简单的小练习开始，一步一步来，慢慢掌握每一个知识点。'],done:true}
      v.pump()`)
    await until('v.play?.source&&w.session?.mode==="stop"')
    await js('playSample(0)')
    await wait(2400)
    assert(await js('hits.length===1&&!w.listening&&!!v.play?.source'))
    await js('playSample(2)')
    await until('!v.play',4200)
    await until('w.session?.mode==="wake"')
    assert(await js('hits.length===1&&!v.motion'))
    log('PASS wake ignored during playback, spoken interruption')
    await js('playSample(0)')
    await until('w.listening')
    await until('!w.listening&&w.session?.mode==="wake"',13500)
    assert.equal(brain.view().turns.at(-1).at,q.at)
    await click('#wakeLed')
    await until('tracks[0].readyState==="ended"&&!w.session&&wakeLed.hidden')
    await click('[data-fn=settings]');await click('#drawer .careLink')
    await click('#wakeToggle')
    await until('w.session?.stream')
    notify('stop-voice')
    await until('!w.session&&tracks.at(-1).readyState==="ended"')
    log('PASS silent timeout, indicator and system stop release')
    await js(`window.origCapture=v.capture
      v.capture=opts=>new Promise(resolve=>{window.late=async()=>resolve(await origCapture(opts))})
      wakeToggle.click()`)
    await until('window.late')
    await click('#wakeToggle')
    await js('late()')
    await until('tracks.length===3&&tracks.every(t=>t.readyState==="ended")')
    await click('#companion [data-fn=dismiss]')
    const state=brain.command('memory',{op:'toggle',enabled:true})
    assert(state.enabled)
    brain.command('memory',{op:'clear'})
    brain.command('memory',{op:'save',kind:'goal',text:'我的目标是考研，机密代号海蓝。'})
    assert.deepEqual(await js('star.presence(false)'),{idle:0,topic:''})
    assert.deepEqual(await js('star.presence(true)'),{idle:0,topic:'exam'})
    const line=await js(`(()=>{const now=new Date(2030,5,5,14).getTime()
      Object.assign(care.config,{mode:'lively',personal:true,last:0,read:false})
      care.plan.lastTick=care.plan.since=now
      care.plan.touch=now-20*60000
      document.getElementById('speech').hidden=true
      return care.present({now,idle:0,topic:'exam'})})()`)
    assert.equal(line.kind,'exam')
    assert(!line.text.includes('海蓝'))
    await snap('care')
    brain.command('memory',{op:'clear'});brain.command('memory',{op:'toggle',enabled:false})
    await js('care.reset();void 0')
    assert(await js('!testStar.vision.active&&!v.active&&!w.session&&!document.querySelector("#error").textContent'))
    log('PASS late grant cleanup, opt-in topic without raw memory, no physical devices')
    log('PASS')
  }catch(e){code=1;log(e.stack);log(await js('JSON.stringify(window.diag)'));await snap('failure')}
  finally{detector.close();speech.close();brain.close();app.exit(code)}
}
