// Camera lifetime is explicit. Camera identifiers are only retained for this session.
export const issues={
 NotAllowedError:'摄像头访问被拒绝。请检查 Windows 隐私设置中的桌面应用相机权限。',
 NotFoundError:'未找到摄像头。请连接设备后重试。',
 NotReadableError:'摄像头暂时不可用。请关闭占用摄像头的程序，检查镜头开关。',
 OverconstrainedError:'当前设备不可用，请改选默认摄像头。',
 AbortError:'摄像头启动中断，请重试。',
 init:'无法加载本地视觉模型，请确认程序目录完整。',
 timeout:'等待摄像头或识别模型超时，请重新开启。',
 lost:'视频流已中断，重新检查摄像头后再试。'
}
export class Camera{
  constructor(video,report){
    this.video=video;this.report=report;
    this.capture=options=>navigator.mediaDevices.getUserMedia(options)
    this.serial=0;this.device=''
    this.intent=false;this.status='off';this.handMode=true;this.stream=null;this.worker=null
    this.video.muted=true;this.video.playsInline=true
  }
  change(status,error=''){this.status=status;this.report({type:'status',status,error})}
  drop(){
    this.serial++
    clearTimeout(this.watchdog);clearTimeout(this.again);clearInterval(this.loop)
    this.worker?.terminate();this.worker=null
    for(const track of this.stream?.getTracks()||[]){track.onended=null;track.stop()}
    this.stream=null
    this.video.pause();this.video.srcObject=null
    this.busy=false;this.lastTime=-1;this.tickAt=-1;this.lastHand=-1;this.frameNo=-1
    window.star.video(false).catch(()=>{})
  }
  stop(){
    this.intent=false;this.drop();this.change('off')
  }
  async devices(){
    const devices=await navigator.mediaDevices.enumerateDevices()
    return devices.filter(d=>d.kind==='videoinput')
  }
  async open(device='',hands=true,retry=0){
    this.drop();this.device=device;this.handMode=hands;this.intent=true
    const key=this.serial
    const valid=()=>key===this.serial&&this.intent
    const fail=reason=>{
      if(!valid())return
      this.drop()
      if(retry<1&&['lost','AbortError','NotReadableError'].includes(reason)){
        this.change('retry')
        this.again=setTimeout(()=>{if(this.intent)this.open(this.device,this.handMode,1)},1500)
      }else{
        this.intent=false;this.change('error',issues[reason]||issues.init)
      }
    }
    this.change('loading')
    this.watchdog=setTimeout(()=>fail('timeout'),14000)
    try{
      const worker=this.worker=new Worker('./vision-worker.js')
      worker.onerror=e=>{e.preventDefault();fail('init')}
      await new Promise((ok,bad)=>{
        worker.onmessage=({data:m})=>{
          if(!valid())return
          if(m.kind==='ready'){this.hands=m.hand;ok()}
          else if(m.kind==='hand-error'){this.hands=false;this.handMode=false;this.report({type:'hand-error'})}
          else if(m.kind==='failure')bad(new Error('init'))
        }
        worker.postMessage({kind:'init',hands})
      })
      if(!valid())return
      this.change('opening')
      const allowed=await window.star.video(true)
      if(!valid())return
      if(!allowed)return fail('NotAllowedError')
      const constraints={width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:30}}
      if(device)constraints.deviceId={exact:device}
      const stream=await this.capture({video:constraints,audio:false})
      if(!valid()){for(const track of stream.getTracks())track.stop();return}
      this.stream=stream
      const track=stream.getVideoTracks()[0]
      track.onended=()=>fail('lost')
      this.video.srcObject=stream
      await this.video.play()
      if(!valid())return
      clearTimeout(this.watchdog)
      this.change('live')
      this.devices().then(list=>{if(valid())this.report({type:'cameras',list,selected:track.getSettings().deviceId})}).catch(()=>{})
      let lastResult=performance.now()
      worker.onmessage=({data:m})=>{
        if(!valid())return
        if(m.kind==='updated'){this.hands=m.hand;return}
        if(m.kind==='hand-error'){this.hands=false;this.handMode=false;this.report({type:'hand-error'});return}
        if(m.kind==='failure'){fail('init');return}
        if(m.kind!=='result')return
        this.busy=false;lastResult=performance.now()
        this.report({type:'frame',...m,ms:lastResult-m.stamp})
      }
      const sample=async()=>{
        if(!valid())return
        const now=performance.now()
        if(now-lastResult>4800){fail('lost');return}
        if(this.busy||this.video.readyState<2||now-this.tickAt<38||this.lastTime===this.video.currentTime)return
        const frame=this.video.getVideoPlaybackQuality?.().totalVideoFrames
        if(frame&&frame===this.frameNo)return
        this.frameNo=frame
        this.busy=true;this.lastTime=this.video.currentTime;this.tickAt=now
        const doHands=this.hands&&this.handMode&&now-this.lastHand>75
        if(doHands)this.lastHand=now
        try{
          const img=await createImageBitmap(this.video,{resizeWidth:640,resizeHeight:Math.round(640*this.video.videoHeight/this.video.videoWidth),resizeQuality:'low'})
          if(!valid()){img.close();return}
          worker.postMessage({kind:'frame',img,stamp:now,hands:doHands},[img])
        }catch{fail('lost')}
      }
      this.loop=setInterval(sample,10);sample()
    }catch(e){fail(e.name)}
  }
  toggleHands(value){
    this.handMode=value
    if(this.status==='live')this.worker.postMessage({kind:'hands',hands:value})
  }
}
