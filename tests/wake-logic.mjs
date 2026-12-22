import assert from 'node:assert/strict'
import {Planner,preferences,quietTime} from '../app/companion.js'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const at=(h,m=0)=>new Date(2026,11,22,h,m).getTime()
const plan=(mode,opts={},h=12)=>new Planner(preferences({mode,...opts}),at(h))
const tick=(p,h,m,idle=0,extra={})=>p.next({now:at(h,m),idle,...extra})?.kind
assert.equal(preferences({mode:'invalid'}).mode,'quiet')
for(const [time,muted] of [[1380,true],[9,true],[479,true],[480,false],[1379,false]])
  assert.equal(quietTime(preferences(),time),muted)
assert(quietTime(preferences({from:'18:00',to:'18:00'}),800))
assert(!quietTime(preferences({from:'09:00',to:'12:00'}),720))
assert(!quietTime(preferences({dnd:false}),0))
assert(!tick(plan('quiet',{},9),9,1))
const daily=plan('daily',{},9)
assert.equal(tick(daily,9,1),'morning')
assert(!tick(daily,9,2))
assert(!tick(plan('daily',daily.p,9),9,9))
assert(!tick(daily,11,1,340))
assert.equal(tick(daily,11,2),'back')
assert(!tick(daily,11,3))
assert.equal(tick(plan('study'),22,30),'sleep')
assert(!tick(plan('daily',{bed:'23:00'}),23,1))
const study=plan('study')
for(let i=0;i<50;i++)assert(!tick(study,12,i))
assert.equal(tick(study,12,50),'rest')
const lively=plan('lively',{personal:true})
for(let i=0;i<15;i++)assert(!tick(lively,12,i))
assert(!tick(lively,12,15,0,{busy:true}))
assert.equal(tick(lively,12,16,0,{topic:'exam'}),'exam')
const calm=plan('daily',{personal:false,gap:20})
for(let i=0;i<20;i++)assert(!tick(calm,12,i))
assert.equal(tick(calm,12,20,0,{topic:'exam'}),'chat')
assert(!tick(calm,12,21))
console.log('PASS schedules, idle, modes, day boundaries, cooldown, goal opt-in and quiet hours')
if(process.argv.includes('--samples')){
  const require=createRequire(import.meta.url)
  const {Speech}=require('../app/voice.cjs')
  const {Keyword}=require('../app/keyword.cjs')
  process.chdir(fileURLToPath(new URL('../local-ai/voice/',import.meta.url)))
  const s=new Speech()
  const k=new Keyword()
  const detect=pcm=>{
    k.reset()
    const x=new Float32Array(pcm.length+16000)
    x.set(pcm)
    let end=pcm.length
    while(end>0&&Math.abs(pcm[end-1])<.009)end--
    for(let i=0;i<x.length;i+=1280){
      const hit=k.feed(x.slice(i,i+1280))
      if(hit)return [hit,Math.round((i+1280-end)/16)]
    }
    return ['']
  }
  assert(!detect(new Float32Array(160000))[0])
  const times=[]
  for(const [text,expected='',speed=1] of [
    ['小星小星','wake'],['小星小星','wake',.9],['小星小星','wake',1.2],
    ['小星停下','stop'],['小星，停下','stop'],['小星'],['你好小星'],['小心小心'],['星星好亮'],['你好呀'],['你好，今天过得怎么样']]){
    const {samples}=await s.command('speak',{text,sid:-1,speed})
    assert(samples)
    const [hit,ms]=detect(samples)
    console.log(text,speed,hit||'-',ms??'')
    assert.equal(hit,expected)
    if(expected==='wake')times.push(ms)
  }
  assert(Math.max(...times)<1000)
  console.log('PASS generated samples at 80 ms steps, latency relative to last non-silent sample',times)
}
