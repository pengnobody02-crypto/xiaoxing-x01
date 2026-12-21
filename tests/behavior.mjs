import assert from 'node:assert/strict'
import {Companion,feelings} from '../app/mind.js'
let agent=new Companion()
function tick(n,dt=1/60){
  for(let i=0;i<n;i++){
    const p=agent.tick(dt)
    for(const v of Object.values(p))if(typeof v==='number')assert(Number.isFinite(v))
  }
}
agent.settings.nap=30
agent.nextBlink=.1
const phases=[]
for(let i=0;i<51;i++){tick(1);phases.push(agent.pose.blink)}
assert(Math.max(...phases)>.98)
assert(agent.pose.blink<.001)
tick(1820)
assert.equal(agent.emotion,'sleep')
agent.point(-1,.5);tick(20)
assert.notEqual(agent.emotion,'sleep')
assert(agent.pose.lookX<-.6)
agent.leave()
const old=agent.stats.bond
for(const [key] of feelings.slice(1)){
  agent.select(key);tick(50)
  assert.equal(agent.emotion,key)
  assert(agent.weights[key]>.97)
}
agent.interact('tap');tick(10)
assert.equal(agent.selection,'auto');assert.equal(agent.emotion,'happy')
agent.interact('stroke');tick(5)
assert.equal(agent.emotion,'love')
assert(agent.stats.bond>old)
tick(220)
for(let i=0;i<5;i++){agent.interact('tap');tick(4)}
assert.equal(agent.emotion,'angry')
const restored=new Companion(JSON.parse(JSON.stringify(agent.snapshot())))
assert.equal(restored.stats.bond,agent.stats.bond)
assert.equal(restored.settings.nap,30)
agent=new Companion({settings:{speed:0,glow:1000,follow:'bad'},stats:{bond:500,mood:-1}})
assert.equal(agent.settings.follow,22);assert.equal(agent.stats.bond,100);assert.equal(agent.stats.mood,0)
tick(24000,.05)
assert.equal(agent.emotion,'sleep')
console.log('PASS: blink, sleep, wake, gaze, moods, stroke, rapid taps, save and reload, bounds, long idle.')
