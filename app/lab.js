// Fixed window, horizontal axis. Input and both angles use the same normalized scale.
const $=id=>document.getElementById(id)
export class Lab{
  constructor(){
    this.ctx=$('plot').getContext('2d');this.source='live';this.frozen=false;this.reset()
    $('vHold').onclick=()=>{this.frozen=!this.frozen;$('vHold').textContent=this.frozen?'继续曲线':'冻结曲线'}
  }
  reset(source='live'){
    this.frozen=false;this.source=source;this.data=[];this.start=performance.now()/1000
    this.last=-1
    $('vHold').textContent='冻结曲线'
    for(const btn of document.querySelectorAll('[data-test]'))btn.setAttribute('aria-pressed',btn.dataset.test===source)
    this.draw()
  }
  input(now){
    const t=now-this.start
    if(this.source==='step')return t<.5?0:(Math.floor((t-.5)/2)%2===0?.72:-.72)
    return .78*Math.sin(2*Math.PI*t/3.25)
  }
  record(t,x,eye,head){
    if(this.frozen||t-this.last<.04)return
    this.last=t
    this.data.push([t,x,eye,head])
    while(this.data.length&&this.data[0][0]<t-6)this.data.shift()
    this.draw()
  }
  draw(){
    const c=this.ctx,N=this.data.length,end=this.data[N-1]
    const y=v=>78-65*v
    c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,320,177)
    c.font='11px Segoe UI';c.lineWidth=1
    for(const n of [-1,-.5,0,.5,1]){
      c.strokeStyle=n?'#e2ecf8':'#b4c6dd'
      c.beginPath();c.moveTo(28,y(n));c.lineTo(306,y(n));c.stroke()
      c.textAlign='right';c.fillStyle='#5b7190';c.fillText(String(n),22,y(n)+4)
    }
    for(let i=0;i<=6;i++){
      const x=28+i*46
      c.strokeStyle='#e2ecf8';c.beginPath();c.moveTo(x,13);c.lineTo(x,143);c.stroke()
      c.textAlign='center';c.fillText(i===6?'现在':String(i-6)+'s',x,161)
    }
    if(N){
      for(const col of [1,3,2]){
        c.strokeStyle=['','#334967','#226dee','#d77517'][col];c.lineWidth=col===1?1.5:2
        c.setLineDash(col===1?[3,3]:[]);c.beginPath()
        let gap=true,prior=null
        for(const sample of this.data){
          if(prior&&sample[0]-prior>.2)gap=true
          prior=sample
          if(sample[col]===null){gap=true;continue}
          const xx=304+(sample[0]-end[0])*46,yy=y(sample[col])
          if(gap)c.moveTo(xx,yy);else c.lineTo(xx,yy)
          gap=false
        }
        c.stroke();c.setLineDash([])
      }
    }
    for(const [id,k] of [['gazeErr',2],['headErr',3]]){
      $(id).textContent=end&&end[1]!==null?Math.abs(end[k]-end[1]).toFixed(3):'—'
    }
  }
}
