import {Utterance} from './voice-audio.js'
const $=id=>document.getElementById(id)
export function release(r){
  clearTimeout(r.limit)
  r.stream?.getTracks().forEach(t=>t.stop())
  if(r.node){r.node.port.onmessage=null;r.node.port.close();r.node.disconnect()}
  r.source?.disconnect()
  r.ctx?.close().catch(()=>{})
}

// A grant can be withdrawn while the OS prompt or the worklet is still loading.
export async function connect(r,capture,current,frame,lost){
  r.ctx=new AudioContext({sampleRate:16000})
  await r.ctx.audioWorklet.addModule('./voice-capture.js')
  if(!current())return
  await r.ctx.resume()
  if(!current())return
  const stream=await capture({video:false,audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}})
  if(!current()){stream.getTracks().forEach(t=>t.stop());return}
  r.stream=stream
  stream.getAudioTracks()[0].onended=lost
  r.source=r.ctx.createMediaStreamSource(stream)
  r.node=new AudioWorkletNode(r.ctx,'x01-capture',{numberOfOutputs:0})
  r.node.onprocessorerror=lost
  r.node.port.onmessage=({data})=>{if(current())frame(data)}
  r.source.connect(r.node)
}

// This session is opt-in per launch. Its microphone never grants manual recording.
export class Wake{
  constructor(voice){
    this.voice=voice
    this.permission=window.star.wake
    this.detect=window.star.keyword
    this.blockUntil=0
    $('wakeLed').onclick=()=>this.off()
    $('wakeToggle').onclick=()=>this.session?this.off():this.start()
    this.paint()
  }
  paint(note=''){
    const on=!!this.session
    $('wakeToggle').textContent=on?'关闭唤醒与麦克风':'本次允许后台麦克风唤醒'
    $('wakeToggle').setAttribute('aria-pressed',on)
    $('wakeLed').hidden=!on
    document.body.classList.toggle('waking',on)
    const label=this.listening?'正在听你说':!this.session?.stream?'正在连接':this.session.mode==='stop'?'可说小星停下':'唤醒已开'
    $('wakeLed').querySelector('b').textContent=label
    $('wakeLed').classList.toggle('listening',!!this.listening)
    $('wakeInfo').textContent=note||(on?label+' · 点击麦克风标志可随时关闭。':'已关闭，每次启动需重新允许。')
    if(!this.voice.active||this.listening)this.voice.status()
  }
  off(note=''){
    const r=this.session
    if(!r)return
    this.session=null
    release(r)
    this.permission(false).catch(()=>{})
    this.voice.stop(true)
    this.paint(note)
    if(note)this.voice.chat.toast(note,3200)
  }
  async start(){
    if(this.session)return
    this.voice.stop(true)
    const r=this.session={batch:new Float32Array(1280),epoch:0,n:0}
    const current=()=>this.session===r
    const fail=()=>{if(current())this.off('唤醒已停止，请检查麦克风和唤醒组件')}
    r.limit=setTimeout(fail,18000)
    this.paint()
    try{
      if(!await this.permission(true))throw Error()
      if(!current())return
      const ready=await this.detect(null,true)
      if(!current())return
      if(ready.error)throw Error()
      await connect(r,this.voice.capture,current,data=>this.feed(data),fail)
      if(!current())return
      clearTimeout(r.limit)
      this.paint()
    }catch{fail()}
  }
  cancel(){
    if(!this.listening)return
    clearTimeout(this.listening.timer)
    this.listening=null
    $('speech').hidden=true
    this.cool()
    this.paint()
  }
  cool(){
    this.blockUntil=performance.now()+650
    if(this.session)this.switchMode(this.session,'pause')
  }
  mode(){
    const v=this.voice
    if(this.listening||v.transcribing||v.expected||v.input)return 'pause'
    if(v.play)return v.play.muteStop?'pause':'stop'
    if(v.chat.busy||performance.now()<this.blockUntil)return 'pause'
    return 'wake'
  }
  switchMode(r,mode){
    r.epoch++
    r.mode=mode;r.n=0;r.fresh=true;r.queue=[]
    this.paint()
  }
  feed(samples){
    const r=this.session
    if(!r)return
    const u=this.listening
    if(u){
      if(u.feed(samples,true).end)this.finish()
      return
    }
    const mode=this.mode()
    if(mode!==r.mode)this.switchMode(r,mode)
    if(mode==='pause')return
    r.batch.set(samples,r.n)
    r.n+=samples.length
    if(r.n<1280)return
    r.n=0
    // Bound the backlog and never execute a delayed detection after a transition.
    if(r.queue.length>=8){this.off('唤醒处理超时，已关闭麦克风');return}
    r.queue.push(r.batch.slice())
    if(!r.running)this.drain(r)
  }
  async drain(r){
    r.running=true
    try{
      while(this.session===r&&r.queue.length){
        const {epoch,mode,fresh}=r
        r.fresh=false
        const result=await this.detect(r.queue.shift(),fresh)
        if(this.session!==r)return
        if(result.error)throw Error()
        if(epoch!==r.epoch||mode!==this.mode())continue
        if(mode==='stop'&&result.hit==='stop'){
          this.voice.stop(true)
          this.voice.chat.toast('已打断')
        }else if(mode==='wake'&&result.hit==='wake')this.activate()
      }
    }catch{if(this.session===r)this.off('唤醒组件异常，已关闭麦克风')}
    finally{r.running=false}
  }
  activate(){
    const v=this.voice
    this.switchMode(this.session,'pause')
    const u=this.listening=new Utterance()
    u.timer=setTimeout(()=>{if(this.listening===u)this.finish()},30000)
    v.chat.mind.express('curious','nod',6)
    v.chat.speak('我在听，请说…')
    v.warm()
    if(v.chat.state==='off')window.star.chat('warm')
    this.paint()
  }
  finish(){
    const samples=this.listening.finish()
    this.cancel()
    if(samples)this.voice.recognize(samples,true)
    else this.voice.chat.toast('已回到唤醒待机')
  }
}
