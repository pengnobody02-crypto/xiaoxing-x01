'use strict'
const path=require('node:path'),fs=require('node:fs'),net=require('node:net')
const {randomBytes}=require('node:crypto')
const {spawn,execFile}=require('node:child_process')
const {setTimeout:delay}=require('node:timers/promises')
const directory=path.resolve(__dirname,'../local-ai')
const executable=path.join(directory,'bin','llama-server.exe')
const model='Qwen3-4B-Instruct-2507-Q4_K_M.gguf'

function localPort(){
  return new Promise((resolve,reject)=>{
    const server=net.createServer().once('error',reject)
    server.listen(0,'127.0.0.1',()=>{
      const port=server.address().port
      server.close(()=>resolve(port))
    })
  })
}
function detect(){
  return new Promise(resolve=>{
    execFile(executable,['--list-devices'],{windowsHide:true,cwd:directory,timeout:10000},(_,stdout,stderr)=>{
      const list=[...String(stdout+'\n'+stderr).matchAll(/^\s*(Vulkan\d+): (.*) \(\d+ MiB, (\d+) MiB free\)/gm)]
      const card=list.filter(m=>Number(m[3])>3200&&!/Intel/i.test(m[2])).sort((a,b)=>b[3]-a[3])[0]
      resolve(card?{device:card[1],name:card[2]}:{device:'none',name:'CPU'})
    })
  })
}

// Keep the endpoint and the per-process key in the main process. Do not follow redirects.
class Engine{
  constructor(change,idle=300000,initialMessages){
    this.initialMessages=initialMessages
    this.change=change;this.idle=idle;this.state='off';this.device=''
  }
  status(state){
    this.state=state
    this.change({state,device:this.device})
  }
  rest(){
    clearTimeout(this.timer)
    if(this.state==='ready')this.timer=setTimeout(()=>this.close(),this.idle)
  }
  close(state='off'){
    clearTimeout(this.timer)
    const job=this.job
    this.job=null
    if(job){
      job.abort.abort()
      job.child?.kill()
    }
    this.device=''
    this.status(state)
  }
  async warm(){
    if(this.job)return this.job.ready
    const job={abort:new AbortController(),key:randomBytes(32).toString('hex')}
    this.job=job
    this.status('loading')
    job.ready=this.start(job).catch(err=>{
      if(this.job===job)this.close(err.code==='MISSING'?'missing':'failed')
      throw err
    })
    return job.ready
  }
  request(job,url,options={},signal){
    return fetch(job.host+url,{...options,redirect:'error',
      signal:AbortSignal.any([job.abort.signal,signal||AbortSignal.timeout(1500)]),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+job.key}})
  }
  async start(job){
    if(!fs.existsSync(executable)||fs.statSync(path.join(directory,model),{throwIfNoEntry:false})?.size!==2497281120){
      throw Object.assign(new Error('Missing AI files'),{code:'MISSING'})
    }
    const [port,card]=await Promise.all([localPort(),detect()])
    job.abort.signal.throwIfAborted()
    job.host='http://127.0.0.1:'+port
    this.device=card.name
    const child=job.child=spawn(executable,['-m',model,'--host','127.0.0.1','--port',String(port),
      '--api-key',job.key,'--no-webui','--no-slots','--parallel','1','-c','8192','--device',card.device,
      '-ngl',card.device==='none'?'0':'all','--threads','6','--log-disable'],
      {cwd:directory,windowsHide:true,stdio:'ignore'})
    const exited=()=>{if(this.job===job)this.close('failed')}
    child.once('error',exited);child.once('exit',exited)
    const deadline=Date.now()+90000
    while(Date.now()<deadline){
      job.abort.signal.throwIfAborted()
      let available=false
      try{
        const r=await this.request(job,'/v1/models')
        const info=await r.json()
        available=r.ok&&!!info.data?.length
      }catch{}
      if(available&&this.job===job){
        // Prime the shader and shared prompt caches before reporting readiness.
        if(this.initialMessages){
          const r=await this.request(job,'/v1/chat/completions',{method:'POST',
            body:JSON.stringify({messages:this.initialMessages(),max_tokens:1,temperature:0,cache_prompt:true})},
            AbortSignal.timeout(65000))
          if(!r.ok||!(await r.json()).choices?.length)throw Error('Warm-up failed')
        }
        job.abort.signal.throwIfAborted()
        this.status('ready');this.rest()
        return job
      }
      await delay(160)
    }
    throw Error('Startup timeout')
  }
  async generate(data,signal,chunk){
    const job=await this.warm()
    signal.throwIfAborted()
    job.abort.signal.throwIfAborted()
    clearTimeout(this.timer)
    try{
      const r=await this.request(job,'/v1/chat/completions',{method:'POST',body:JSON.stringify({...data,stream:true})},
        AbortSignal.any([signal,AbortSignal.timeout(120000)]))
      if(!r.ok)throw Error('Inference HTTP '+r.status)
      const decoder=new TextDecoder()
      let buffer='',reason=''
      for await(const bytes of r.body){
        buffer+=decoder.decode(bytes,{stream:true})
        const lines=buffer.split('\n')
        buffer=lines.pop()
        for(const line of lines){
          if(!line.startsWith('data:'))continue
          const payload=line.slice(5).trim()
          if(payload==='[DONE]')return reason
          const part=JSON.parse(payload).choices?.[0]
          if(part?.finish_reason)reason=part.finish_reason
          if(part?.delta?.content)chunk(part.delta.content)
        }
      }
      if(!reason)throw Error('Incomplete stream')
      return reason
    }finally{if(this.job===job)this.rest()}
  }
}
module.exports={Engine}
