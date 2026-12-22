'use strict'
const path=require('node:path'),fs=require('node:fs')
const {fork,spawn}=require('node:child_process')
const dir=path.resolve(__dirname,'../local-ai/voice')
const ids=[3,6,9,58,100]
const failed={error:true}

// The command is constant. Only UTF-8 data travels on stdin. SAPI writes raw
// mono PCM to memory without going through a speaker or a temporary WAV file.
const fallback=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
$chinese=$voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'zh-CN' } | Select-Object -First 1
if (!$chinese) { exit 2 }
$voice.SelectVoice($chinese.VoiceInfo.Name)
$req=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd())) | ConvertFrom-Json
$voice.Rate=[Math]::Round(($req.speed-1)*10)
$audio=New-Object IO.MemoryStream
$fmt=New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000,16,1)
$voice.SetOutputToAudioStream($audio,$fmt)
$voice.Speak([string]$req.text)
$voice.Dispose()
$audio.WriteTo([Console]::OpenStandardOutput())
`
class Speech{
  constructor(idle=300000){
    this.idle=idle;this.count=0;this.pending=new Map();this.fallbacks=new Set();this.generation=0
  }
  dropWorker(){
    clearTimeout(this.timer)
    const child=this.child
    this.child=null
    child?.kill()
    for(const done of [...this.pending.values()])done(failed)
  }
  close(){
    this.generation++
    this.dropWorker()
    for(const job of this.fallbacks)job.kill()
  }
  native(req){
    if(!fs.existsSync(dir))return Promise.resolve(failed)
    clearTimeout(this.timer)
    if(!this.child){
      const cp=this.child=fork(path.join(__dirname,'voice-worker.cjs'),[],{
        cwd:dir,execArgv:[],env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,
        serialization:'advanced',stdio:['ignore','ignore','ignore','ipc']
      })
      const lost=()=>{if(cp===this.child)this.dropWorker()}
      cp.once('error',lost);cp.once('exit',lost)
      cp.on('message',msg=>this.pending.get(msg.id)?.(msg))
    }
    const id=++this.count
    return new Promise(resolve=>{
      const limit=setTimeout(()=>this.dropWorker(),30000)
      this.pending.set(id,result=>{
        clearTimeout(limit)
        this.pending.delete(id)
        if(this.child&&!this.pending.size)this.timer=setTimeout(()=>this.dropWorker(),this.idle)
        resolve(result)
      })
      this.child.send({...req,id},err=>{if(err)this.pending.get(id)?.(failed)})
    })
  }
  windows(text,speed){
    return new Promise(resolve=>{
      const exe=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
      const job=spawn(exe,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(fallback,'utf16le').toString('base64')],
        {windowsHide:true,timeout:12000,stdio:['pipe','pipe','ignore']})
      const chunks=[]
      this.fallbacks.add(job)
      job.stdout.on('data',b=>chunks.push(b))
      job.once('error',()=>resolve(failed))
      job.stdin.on('error',()=>{})
      job.once('close',code=>{
        this.fallbacks.delete(job)
        const bytes=Buffer.concat(chunks)
        if(code!==0||!bytes.length||bytes.length%2)return resolve(failed)
        const samples=new Float32Array(bytes.length/2)
        for(let i=0;i<samples.length;i++)samples[i]=bytes.readInt16LE(i*2)/32768
        resolve({samples,sampleRate:16000,windows:true})
      })
      job.stdin.end(Buffer.from(JSON.stringify({text,speed})).toString('base64'))
    })
  }
  async command(action,data={}){
    try{
      if(action==='release'){this.close();return {}}
      if(this.pending.size+this.fallbacks.size>=4)return failed
      if(action==='prepare')return await this.native({action,sid:data.sid===100?100:3})
      if(action==='recognize'){
        const samples=data.samples
        if(!(samples instanceof Float32Array)||samples.length<1600||samples.length>480000||
          !samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))return failed
        return await this.native({action,samples})
      }
      if(action==='speak'){
        const {text,sid,speed}=data
        if(typeof text!=='string'||!text.trim()||text.length>160||
          !Number.isFinite(speed)||speed<.8||speed>1.3)return failed
        if(sid!==-1){
          if(!ids.includes(sid))return failed
          const generation=this.generation
          const result=await this.native({action,text,sid,speed})
          if(generation!==this.generation)return failed
          if(!result.error)return result
          if(sid===100)return failed // Do not silently substitute a different voice.
        }
        return await this.windows(text,speed)
      }
    }catch{}
    return failed
  }
}
module.exports={Speech}
