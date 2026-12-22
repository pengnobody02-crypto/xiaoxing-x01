import {level,Utterance,sentences} from './voice-audio.js'
const $=id=>document.getElementById(id)
const call=window.star.voice
const modes={
  hold:['按住说话','按住按钮，看到「正在听」再说。松开结束，最长 30 秒。'],
  once:['说一句','点击开始，停顿约 0.8 秒自动结束，也可以点击结束。'],
  loop:['轮流对话','点击开始，回答播完再打开麦克风。静音 8 秒自动退出，按停止或 Esc 随时退出。']
}
const closeTracks=stream=>stream?.getTracks().forEach(t=>t.stop())

export class Voice{
  constructor(chat,{voice={},testing},save){
    this.chat=chat;this.testing=testing
    this.config={
      mode:Object.hasOwn(modes,voice.mode)?voice.mode:'hold',
      sid:[3,6,9,58,-1,100].includes(voice.sid)?voice.sid:3,
      speed:voice.speed>=.8&&voice.speed<=1.3?Number(voice.speed):1.05,
      read:voice.read===true,review:voice.review===true
    }
    this.armed=false;this.motion=0
    this.permission=window.star.audio
    this.capture=options=>navigator.mediaDevices.getUserMedia(options)
    const c=this.config,b=$('talk')
    $('speaker').value=c.sid;$('rate').value=Math.round(c.speed*100)
    $('voiceMode').value=c.mode;$('readReplies').checked=c.read;$('reviewVoice').checked=c.review
    const update=()=>{
      $('rateLabel').textContent=$('rate').value+'%'
      $('reviewRow').hidden=c.mode==='loop'
      $('modeHint').textContent=modes[c.mode][1]
    }
    update()
    for(const id of ['speaker','rate','voiceMode','readReplies','reviewVoice']){
      $(id).oninput=()=>{
        this.stop()
        Object.assign(c,{mode:$('voiceMode').value,sid:+$('speaker').value,speed:$('rate').value/100,
          read:$('readReplies').checked,review:$('reviewVoice').checked})
        update();this.status();save()
      }
    }
    $('voiceOptions').onclick=()=>chat.pane('voicePane')
    $('voiceBack').onclick=()=>chat.pane()
    $('grantMic').onclick=()=>{
      this.stop()
      this.armed=!this.armed
      this.status()
      if(this.armed){
        chat.pane()
        this.warm()
      }
    }
    $('previewVoice').onclick=()=>{
      if(this.play){this.stop();return}
      this.play={preview:true,queue:['你好呀，我是小星。今天想聊点什么？'],done:true}
      this.pump()
    }
    $('freeVoice').onclick=()=>{
      this.stop();this.armed=false;call('release');this.status('已释放语音模型')
    }
    $('voiceStop').onclick=()=>this.stop(true)
    b.onpointerdown=e=>{
      if(!this.armed||c.mode!=='hold'||e.button!==0||!e.isPrimary)return
      b.setPointerCapture(e.pointerId)
      this.pointer=e.pointerId
      this.begin()
    }
    b.onpointerup=e=>{
      if(e.pointerId===this.pointer){this.pointer=null;this.finishCapture()}
    }
    b.onlostpointercapture=b.onpointercancel=e=>{if(e.pointerId===this.pointer)this.stop()}
    b.onkeydown=e=>{
      if(![' ','Enter'].includes(e.key))return
      e.stopPropagation()
      if(this.armed&&c.mode==='hold'){
        e.preventDefault()
        if(!e.repeat)this.begin()
      }
    }
    b.onkeyup=e=>{if(c.mode==='hold'&&[' ','Enter'].includes(e.key))this.finishCapture()}
    b.onblur=()=>{if(this.input&&c.mode==='hold'&&this.pointer==null)this.stop()}
    b.onclick=()=>{
      if(!this.armed){chat.pane('voicePane');return}
      if(c.mode!=='hold')this.input?this.finishCapture():this.begin()
    }
    window.star.listen(k=>{
      if(k==='stop-voice')this.stop(true)
      if(k==='blur-voice')this.leave()
    })
    window.addEventListener('blur',()=>this.leave())
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.stop()})
    window.addEventListener('pagehide',()=>this.stop())
    this.status()
  }
  get active(){return !!(this.input||this.transcribing||this.expected||this.play||this.loop)}
  status(msg){
    const live=!!this.input?.stream,c=this.config
    $('talk').dataset.live=live
    $('talk').querySelector('span').textContent=live?(c.mode==='hold'?(c.review?'松开识别':'松开发送'):'结束说话'):modes[c.mode][0]
    $('voiceStatus').textContent=msg||(this.armed?'麦克风已关':'点击授权')
    $('voiceStop').hidden=!this.active
    $('voiceNote').textContent=msg||''
    $('grantMic').textContent=this.armed?'撤销麦克风授权':'本次允许使用麦克风'
    $('grantMic').setAttribute('aria-pressed',this.armed)
    $('previewVoice').textContent=this.play?.preview?'停止试听':'试听声线'
  }
  leave(){
    if(this.input||this.transcribing||this.loop)this.stop()
  }
  warm(){
    if(this.warming)return
    this.warming=call('prepare',{sid:this.config.sid}).then(result=>{
      if(result.error&&this.armed&&!this.active)this.status('语音组件未就绪，请检查安装')
    }).finally(()=>this.warming=null)
  }
  releaseInput(){
    const r=this.input
    this.input=null
    if(!r)return
    clearTimeout(r.limit)
    closeTracks(r.stream)
    if(r.node){r.node.port.onmessage=null;r.node.port.close();r.node.disconnect()}
    r.source?.disconnect()
    r.ctx?.close().catch(()=>{})
    this.permission(false).catch(()=>{})
  }
  stop(abort=false,msg=''){
    const playing=this.play&&!this.play.preview
    this.releaseInput()
    clearTimeout(this.next)
    this.transcribing=null;this.loop=false
    if(abort&&((this.chat.busy&&playing)||this.expected))window.star.chat('stop')
    this.expected=null
    const source=this.play?.source
    this.play=null
    if(source){source.onended=null;source.stop();source.disconnect()}
    this.output?.suspend().catch(()=>{})
    this.motion=0
    this.status(msg)
  }
  // A separate context is closed every turn, including acquisition failures.
  async begin(again=false){
    if(!this.armed||$('chat').hidden||document.querySelector('.chatPane:not([hidden])')||this.input)return
    if(!again)this.stop(true)
    if(this.chat.busy)window.star.chat('stop')
    this.loop=this.config.mode==='loop'
    const r=this.input={audio:new Utterance()}
    this.status('连接麦克风…')
    r.limit=setTimeout(()=>{if(this.input===r)this.stop(false,'连接超时')},10000)
    try{
      this.warm()
      if(!await this.permission(true))throw Error()
      if(this.input!==r)return
      r.ctx=new AudioContext({sampleRate:16000})
      await r.ctx.audioWorklet.addModule('./voice-capture.js')
      if(this.input!==r)return
      await r.ctx.resume()
      if(this.input!==r)return
      const stream=await this.capture({video:false,audio:{channelCount:1,echoCancellation:true,
        noiseSuppression:true,autoGainControl:true}})
      if(this.input!==r){closeTracks(stream);return}
      r.stream=stream
      const lost=()=>{if(this.input===r)this.stop(false,'麦克风已断开')}
      stream.getAudioTracks()[0].onended=lost
      r.source=r.ctx.createMediaStreamSource(stream)
      r.node=new AudioWorkletNode(r.ctx,'x01-capture',{numberOfOutputs:0})
      r.node.onprocessorerror=lost
      r.node.port.onmessage=({data})=>{
        if(this.input!==r)return
        const {end,energy}=r.audio.feed(data,this.config.mode!=='hold')
        $('talk').style.setProperty('--volume',Math.min(1,energy*10))
        if(end)this.finishCapture()
      }
      r.source.connect(r.node)
      clearTimeout(r.limit)
      r.limit=setTimeout(()=>{if(this.input===r)this.finishCapture()},30000)
      this.status(this.loop?'正在听 · 轮流对话':'正在听…')
    }catch{
      if(this.input===r)this.stop(false,'无法用麦克风，请检查设备和权限')
    }
  }
  async finishCapture(){
    const r=this.input
    if(!r)return
    this.releaseInput()
    const samples=r.audio.finish()
    if(!samples){this.stop(false,r.stream?'没听清，请重试':'请等「正在听」后说话');return}
    const ticket=this.transcribing={}
    this.status('正在识别…')
    const {text,error}=await call('recognize',{samples})
    if(this.transcribing!==ticket)return
    this.transcribing=null
    if(error||!text||!/[\p{L}\p{N}]/u.test(text)){
      this.stop(false,error?'识别失败，请检查语音组件':'没听清，请重试')
      return
    }
    const draft=$('question')
    if(!draft.value&&!this.chat.busy&&(!this.config.review||this.loop)){
      this.expected=text;this.status('小星在想…')
      const ok=await window.star.chat('ask',text)
      if(ok||this.expected!==text)return
    }
    this.stop(false,'请确认后发送')
    draft.value=(draft.value+text).slice(0,1400)
    draft.oninput();draft.focus()
  }
  start({question,event}){
    const spoken=!event&&!!this.expected&&question===this.expected
    if(!spoken)this.stop()
    this.expected=null
    if(!spoken&&!this.config.read)return
    this.play={queue:[],count:0,spoken}
    this.status('小星在想…')
  }
  answer(text,finish){
    const p=this.play
    if(!p||p.preview)return
    if(finish?.error||finish?.stop){this.stop();return}
    const pieces=sentences(text,!!finish)
    p.queue.push(...pieces.slice(p.count))
    p.count=pieces.length;p.done=!!finish
    this.pump()
  }
  // One queued buffer at most. Synthesize the next sentence during playback.
  async pump(){
    const p=this.play
    if(!p||p.busy||p.ready)return
    if(!p.queue.length){
      if(p.source||!p.done)return
      this.play=null
      this.output?.suspend().catch(()=>{})
      if(this.loop){
        this.status('准备下一轮…')
        this.next=setTimeout(()=>this.begin(true),400)
      }else this.status(p.windows&&this.config.sid!==-1?'已使用 Windows 备用语音':'')
      return
    }
    p.busy=true
    if(!p.source)this.status('合成中…')
    try{
      const {sid,speed}=this.config
      const result=await call('speak',{text:p.queue.shift(),sid:p.windows?-1:sid,speed})
      if(this.play!==p)return
      if(result.error)throw Error()
      p.windows=result.windows
      if(!this.output){
        const ctx=this.output=new AudioContext(this.testing?{sinkId:{type:'none'}}:{})
        this.meter=ctx.createAnalyser();this.meter.fftSize=1024
        this.wave=new Float32Array(this.meter.fftSize)
        const gain=ctx.createGain()
        gain.gain.value=this.testing?0:1
        this.meter.connect(gain).connect(ctx.destination)
      }
      const ctx=this.output
      await ctx.resume()
      if(this.play!==p)return
      const buffer=ctx.createBuffer(1,result.samples.length,result.sampleRate)
      buffer.copyToChannel(result.samples,0)
      p.ready=buffer;p.busy=false
      if(!p.source)this.playNext(p)
    }catch{
      if(this.play===p)this.stop(false,this.config.sid===100?'专属 B 声线不可用：请检查本机参考音频及 ZipVoice 组件，或切换原声线':'无法朗读，请检查声线和语音组件')
    }
  }
  playNext(p){
    if(this.play!==p)return
    const src=p.source=this.output.createBufferSource()
    src.buffer=p.ready;p.ready=null
    src.connect(this.meter)
    src.onended=()=>{
      src.disconnect()
      if(this.play!==p)return
      p.source=null
      if(p.ready)this.playNext(p)
      else this.pump()
    }
    src.start()
    this.status(p.windows?'Windows 朗读中':'正在说话…')
    this.pump()
  }
  mouth(dt){
    if(!this.play?.source)return this.motion=0
    this.meter.getFloatTimeDomainData(this.wave)
    const target=Math.min(1,Math.max(0,level(this.wave)-.006)*8)
    this.motion+=(target-this.motion)*(1-Math.exp(-dt*(target>this.motion?40:18)))
    return this.motion
  }
}
