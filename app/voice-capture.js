// 20 ms mono frames at 16 kHz. Never route input to the speakers.
class Capture extends AudioWorkletProcessor{
  constructor(){
    super()
    this.frame=new Float32Array(320)
    this.offset=0
  }
  process(inputs){
    for(const sample of inputs[0][0]||[]){
      this.frame[this.offset++]=Math.min(1,Math.max(-1,sample))
      if(this.offset===320){
        this.port.postMessage(this.frame,[this.frame.buffer])
        this.frame=new Float32Array(320)
        this.offset=0
      }
    }
    return true
  }
}
registerProcessor('x01-capture',Capture)
