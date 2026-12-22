export function level(frame){
  let sum=0
  for(const x of frame)sum+=x*x
  return Math.sqrt(sum/frame.length)
}

// Each frame spans 20 ms. Retain a short lead-in and tail for quiet consonants.
export class Utterance{
  constructor(){
    this.frames=[];this.first=-1;this.last=-1;this.loud=0
    this.noise=.002
  }
  feed(frame,automatic){
    const energy=level(frame),i=this.frames.length
    this.frames.push(frame)
    if(energy>Math.max(.009,this.noise*3)){
      if(this.first<0)this.first=i
      this.last=i
      this.loud++
    }else if(this.first<0)this.noise=.95*this.noise+.05*energy
    const end=i>=1499||(automatic&&(this.loud>=6?i-this.last>=40:i>=399))
    return {energy,end}
  }
  finish(){
    if(this.loud<6)return null
    const start=Math.max(0,this.first-12),end=Math.min(this.frames.length,this.last+13)
    const out=new Float32Array((end-start)*320)
    for(let i=start;i<end;i++)out.set(this.frames[i],(i-start)*320)
    return out
  }
}

// Re-read the short streamed answer to handle fences split across tokens.
// Completed chunks stay stable as more text arrives. Skip code and URLs.
export function sentences(text,final=false){
  const plain=text.split(/\x60\x60\x60/).map((s,i)=>i%2?'':s).join('\n')
    .replace(/\x60[^\x60]*(?:\x60|$)/g,'').replace(/https?:\/\/[^\s，。！？]+/g,'')
    .replace(/[*#_~>|]/g,'').replace(/[\p{Extended_Pictographic}\uFE0F]/gu,'')
  const chunks=[]
  let part=''
  const push=()=>{
    if(/[\p{L}\p{N}]/u.test(part))chunks.push(part.trim())
    part=''
  }
  for(const c of plain){
    part+=c
    if(/[。！？!?；;\n]/.test(c)||(/[，,：:]/.test(c)&&part.length>=(chunks.length?9:4))||part.length>=55)push()
  }
  if(final)push()
  return chunks
}
