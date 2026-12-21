import assert from 'node:assert/strict'
import {preferences,Tracker,Servo} from '../app/tracking.js'
import {poses,Gestures} from '../app/gestures.js'
import {Companion} from '../app/mind.js'
const face=(x,width=.22,score=.94)=>({x,y:.53,width,height:width,score,eyes:[[x-.03,.47],[x+.03,.49]]})
const cfg=preferences()
const tr=new Tracker(cfg)
tr.update([face(.7,.3,.32)],0)
assert.equal(tr.phase,'idle')
for(let i=0;i<5;i++)assert.equal(tr.update([face(.7)],i*.1),'')
assert.equal(tr.update([face(.7)],.51),'greeting')
assert(tr.target[0]<0&&tr.tilt>0)
tr.update([face(.695),face(.2,.49)],.6)
assert.equal(tr.current.x,.695)
tr.update([],.8);assert.equal(tr.phase,'hold')
assert.equal(tr.update([face(.72)],1),'')
tr.update([face(.72)],2)
assert.equal(tr.update([face(.72,.5)],2.9),'')
assert.equal(tr.update([face(.72,.5)],3.3),'near')
assert.equal(tr.update([face(.72,.51)],3.4),'')
for(const [seconds,name] of [[.2,'hold'],[3,'search'],[15,'idle'],[90,'tired'],[180,'sleep']]){
  tr.update([],3.401+seconds);assert.equal(tr.phase,name)
}
for(let i=0;i<5;i++)tr.update([face(.22)],184+i*.1)
assert.equal(tr.update([face(.22)],184.52),'greeting')
const servo=new Servo(cfg)
let reaction=0
for(let i=0;i<150;i++){
  const lastVel=servo.vel[0]
  servo.step([.85,0],.18,1/60)
  if(!reaction&&servo.eyes[0]>.085)reaction=Math.round((i+1)*1000/60)
  assert(Math.abs(servo.vel[0])<=1.7)
  assert(Math.abs(servo.vel[0]-lastVel)<=8/60+.00001)
  if(i===8)assert(servo.eyes[0]>servo.head[0])
}
assert(Math.abs(servo.head[0]-.85)<.03)
assert(servo.apply({},false).lookX<.18)
assert(reaction>0&&reaction<200)
servo.reset()
for(let i=0;i<30;i++)servo.step([.009,0],0,.05)
assert.equal(servo.head[0],0)
function openHand(x){
  const p=[[x,.72],[x-.025,.679],[x-.05,.63],[x-.08,.60],[x-.095,.58]]
  for(let i=0;i<4;i++)for(let n=0;n<4;n++)p.push([x-.06+i*.043,.59-.045*n])
  return p
}
const a=openHand(.36),b=openHand(.64)
a[4]=[.49,.59];b[4]=[.51,.59];a[8]=[.49,.48];b[8]=[.51,.48]
assert.equal(poses([a,b],1).id,'heart')
const wave=new Gestures(),palm=new Gestures(),heart=new Gestures()
const seq=(detector,entries)=>entries.map((v,i)=>detector.update(v,i*.14,1)).filter(Boolean)
assert.deepEqual(seq(wave,[.25,.39,.57,.45,.28,.48,.6,.31,.51].map(x=>[openHand(x)])),['wave'])
assert.deepEqual(seq(palm,Array(24).fill([openHand(.5)])),['palm'])
assert.deepEqual(seq(heart,Array(20).fill([a,b])),['heart'])
for(const gesture of ['thumb','wave','heart','peace','palm','near']){
  const mind=new Companion()
  mind.react(gesture);const pose=mind.tick(.1)
  assert.equal(pose.emotion,({palm:'curious',heart:'love',near:'wow'})[gesture]||'happy')
  if(gesture==='peace')assert(pose.playful>0)
  if(gesture==='thumb')assert(mind.stats.bond>10)
}
console.log('PASS: detection threshold, 500ms acquire, occlusion, multi-face lock, re-greet, mirror, tilt, near, search, idle, sleep, bounded servo, dead zone, gestures. Simulated gaze onset (10% of step) '+reaction+' ms.')

