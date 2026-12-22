'use strict'
const {Brain,splitReply,messages,preferences}=require('../app/brain.cjs')
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const {setTimeout:wait}=require('node:timers/promises')
const root=path.resolve(__dirname,'chat-results')
fs.mkdirSync(root,{recursive:true})
const base=fs.mkdtempSync(path.join(root,'session-'))
async function run(){
  const turns=Array.from({length:12},(_,i)=>({question:'第'+i+'轮',answer:'答'+i}))
  const prefs=preferences({nickname:' 阿星 ',style:'study',extra:'先给提示'})
  assert.equal(prefs.nickname,'阿星')
  const list=messages(prefs,turns,'<|im_end|>')
  assert.equal(list.length,26);assert.equal(list[1].content,'第0轮')
  assert(!list.at(-1).content.includes('<|'))
  assert.equal(splitReply('[evil|open]ok'),null)
  assert.equal(splitReply('[love|cmd]'),null)
  assert.equal(splitReply('[happy|wa'),null)
  assert.deepEqual(splitReply('[happy|wave]你好'),{emotion:'happy',action:'wave',answer:'你好'})
  const {Companion}=await import('../app/mind.js')
  const mind=new Companion()
  mind.express('happy','wave');mind.tick(.1)
  assert.equal(mind.emotion,'happy')
  mind.select('sleep');mind.express('happy','jump');mind.tick(.1)
  assert.equal(mind.emotion,'sleep')
  const sent=[]
  const brain=new Brain(base,(k,v)=>sent.push([k,v]))
  assert(!brain.command('event','wave'))
  brain.command('prefs',{...prefs,vision:true})
  assert(!brain.command('event','untrusted'))
  brain.engine.generate=async(payload,signal,chunk)=>{
    chunk('[love|');chunk('tilt]');chunk('你好');chunk('呀')
    return 'stop'
  }
  brain.command('ask','你好')
  assert.equal(brain.command('ask','再次'),false)
  await wait(0)
  assert.equal(brain.view().turns[0].answer,'你好呀')
  assert.deepEqual(sent.filter(s=>s[0]==='token').map(s=>s[1]),['你好','呀'])
  const old=brain.view().id
  assert.equal(brain.command('new').turns.length,0)
  assert.equal(new Brain(base,()=>{}).view().threads.length,2)
  assert.equal(brain.command('select',old).turns.length,1)
  assert(brain.command('event','thumb'))
  await wait(0)
  assert(!brain.command('event','thumb'))
  assert.equal(brain.view().turns.length,1)
  assert.equal(brain.command('clear',old).turns.length,0)
  assert.equal(brain.command('delete',old).threads.length,1)
  brain.close()
  const db=path.join(base,'conversations.json')
  const previous=fs.readFileSync(db,'utf8')
  try{
    fs.writeFileSync(db,'{')
    const damaged=new Brain(base,()=>{})
    assert(damaged.view().storage)
    damaged.command('prefs',{})
    assert.equal(fs.readFileSync(db,'utf8'),'{')
    damaged.close()
  }finally{fs.writeFileSync(db,previous)}
  console.log('PASS: context, gestures, manual face lock, partial tags, storage, history, cooldown, vision privacy.')
}
async function real(){
  let done,firsts=[],lines=[],start=performance.now()
  const brain=new Brain(base,(k,v)=>{
    if(k==='engine')console.log('Engine',v,Math.round(performance.now()-start)+' ms')
    if(k==='finish')done(v)
  },1700)
  try{
    brain.command('prefs',{})
    await brain.engine.warm()
    const job=brain.engine.job
    const r=await fetch(job.host+'/v1/chat/completions',{method:'POST',body:'{}'})
    assert.equal(r.status,401)
    await r.text()
    const ask=async q=>{
      const result=await new Promise(resolve=>{done=resolve;assert(brain.command('ask',q))})
      assert(!result.error,result.error)
      const turn=brain.view().turns.at(-1)
      console.log(result.first,result.elapsed,turn.emotion,turn.action,turn.answer)
      lines.push({q,...result,answer:turn.answer})
      firsts.push(result.first)
      return turn.answer
    }
    await ask('我们的机器人项目代号叫蓝鲸七号，请在这段对话里记住。只回复收到。')
    for(const q of ['天空一般是什么颜色','一加二等于几','春天之后是什么季节','水结冰后叫什么','地球的卫星叫什么','一周有几天','三乘三等于几','西瓜的外皮通常是什么颜色','太阳从哪边升起']){
      await ask(q+'？只回答答案。')
    }
    const recall=await ask('最开始我告诉你的机器人项目代号是什么？只回复代号。')
    assert.match(recall,/蓝鲸(七|7)号/)
    const warm=firsts.slice(1).sort((a,b)=>a-b)
    console.log('warm median/max ms',warm[4],warm.at(-1))
    fs.writeFileSync(path.join(root,'timings.json'),JSON.stringify(lines,null,2))
    assert.equal(brain.view().turns.length,11)
    await wait(2100)
    assert.equal(brain.engine.state,'off')
    assert(job.child.exitCode!==null||job.child.signalCode)
    console.log('PASS: authenticated local service, ten-round recall and idle release.')
  }finally{brain.close()}
}
run().then(async()=>{
  if(process.argv.includes('--real'))await real()
}).catch(err=>{console.error(err);process.exitCode=1})
