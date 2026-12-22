import assert from 'node:assert/strict'
import {Utterance,sentences,level} from '../app/voice-audio.js'
import service from '../app/voice.cjs'
const zero=new Float32Array(320)
const loud=zero.map((_,i)=>.16*Math.sin(i*.1))
function feed(clip,n,frame,auto=true){
  for(let i=0;i<n;i++)if(clip.feed(frame,auto).end)return i+1
}
assert.equal(level(zero),0)
const quiet=new Utterance()
assert.equal(feed(quiet,410,zero),400)
assert.equal(quiet.finish(),null)
const voice=new Utterance()
feed(voice,20,zero);feed(voice,33,loud)
assert.equal(feed(voice,60,zero),40)
assert.equal(voice.finish().length,320*(12+33+12))
const hold=new Utterance()
feed(hold,6,loud,false)
assert.equal(feed(hold,1500,zero,false),1494)
assert.deepEqual(sentences('早上好！还想聊'),['早上好！'])
assert.deepEqual(sentences('早上好，今天'),['早上好，'])
assert.deepEqual(sentences('你好。\x60\x60\x60python\nprint("保密！")\n\x60\x60\x60\n试试 **循环**。',true),['你好。','试试 循环。'])
assert.deepEqual(sentences('\x60\x60\x60cpp\n别读。',false),[])
assert.deepEqual(sentences('好的。https://example.org/path?a=1。再见',true),['好的。','再见'])
const s=new service.Speech()
for(const samples of [new Float32Array(480001),new Float32Array(5000).fill(NaN),[0],null])
  assert((await s.command('recognize',{samples})).error)
for(const data of [{text:'a',sid:99,speed:1},{text:'',sid:-1,speed:1},{text:'a',sid:3,speed:0}]){
  assert((await s.command('speak',data)).error)
}
assert(!s.child)
s.native=async()=>({error:true})
s.windows=async text=>({text,windows:true})
assert.deepEqual(await s.command('speak',{text:'备用语音',sid:3,speed:1}),{text:'备用语音',windows:true})
assert((await s.command('speak',{text:'专属声线失败',sid:100,speed:1})).error)
console.log('PASS voice logic')
