// Stateless poses from MediaPipe's 21 points. Coordinates are in image heights.
// Only transient wrist travel is needed for the dynamic wave.
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export const names={wave:'挥手',thumb:'点赞',heart:'比心',palm:'手掌暂停',peace:'剪刀手'}
function shape(points,aspect){
  const p=points.map(([x,y])=>[x*aspect,y])
  const unit=Math.max(.001,dist(p[0],p[9]),dist(p[5],p[17]))
  const out=[8,12,16,20].map(i=>{
    const reach=dist(p[i],p[0]),joint=dist(p[i-2],p[0])
    return reach>joint+.12*unit&&dist(p[i],p[i-3])>.79*(dist(p[i],p[i-2])+dist(p[i-2],p[i-3]))
  })
  const count=out.filter(Boolean).length
  const up=p[4][1]<p[3][1]-.095*unit&&p[4][1]<Math.min(p[8][1],p[12][1],p[16][1])-.19*unit
  const diff=Math.abs(p[4][0]-p[2][0])
  let id=''
  if(count===4)id='palm'
  else if(out[0]&&out[1]&&!out[2]&&!out[3]&&dist(p[8],p[12])>.26*unit)id='peace'
  else if(count===0&&up&&diff<unit*.83&&dist(p[4],p[2])>.38*unit)id='thumb'
  return {p,id,unit,x:(p[0][0]+p[9][0]+p[12][0])/3}
}
export function poses(points,aspect=4/3){
  const hands=points.filter(p=>p?.length===21).map(p=>shape(p,aspect))
  if(hands.length===2){
    const [a,b]=hands,sz=(a.unit+b.unit)/2
    const closeTips=dist(a.p[8],b.p[8])<.7*sz&&dist(a.p[4],b.p[4])<.69*sz
    const opening=(a.p[4][1]+b.p[4][1]-a.p[8][1]-b.p[8][1])/2
    if(closeTips&&opening>.33*sz&&dist(a.p[0],b.p[0])>1.15*sz)return {...a,id:'heart'}
  }
  return hands.find(h=>h.id&&h.id!=='palm')||hands.find(h=>h.id)||{id:''}
}
export class Gestures{
  constructor(){this.reset()}
  reset(){
    this.id='';this.start=0;this.seen=-5;this.last=-5
    this.fired=false;this.pivot=null;this.direction=0;this.swings=0
  }
  update(hands,time,aspect){
    const {id,x,unit}=poses(hands,aspect)
    if(!id){
      if(time-this.seen>.22){this.id='';this.pivot=null}
      return ''
    }
    if(id!==this.id||time-this.seen>.4){
      this.id=id;this.start=time;this.pivot=x;this.fired=false;this.swings=0;this.direction=0
    }
    this.seen=time
    let result=''
    if(id==='palm'){
      const diff=x-this.pivot
      if(this.direction*diff>0)this.pivot=x
      else if(Math.abs(diff)>Math.max(unit*.38,.048)){
        this.swings++;this.pivot=x;this.direction=Math.sign(diff)
        if(this.swings===1)this.start=time
      }
      if(this.swings>=3&&time-this.start<1.65)result='wave'
      else if(time-this.start>.94&&this.swings===0)result='palm'
      else if(time-this.start>1.65){this.start=time;this.swings=0;this.direction=0}
    }else if(time-this.start>=.32)result=id
    if(!result||this.fired||time-this.last<1.35)return ''
    this.fired=true;this.last=time
    return result
  }
}
