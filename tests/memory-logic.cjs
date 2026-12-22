'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {Brain}=require('../app/brain.cjs')
const {suggest}=require('../app/memory.cjs')
const root=path.join(__dirname,'memory-results')
fs.mkdirSync(root,{recursive:true})
const base=fs.mkdtempSync(path.join(root,'run-'))
let done,b,requests=[]
function open(real=false){
  b=new Brain(base,(k,v)=>{if(k==='finish')done(v)})
  if(!real)b.engine.generate=async(payload,signal,emit)=>{
    requests.push(payload.messages)
    emit('[happy|nod]收到')
    return 'stop'
  }
}
const mem=data=>b.command('memory',data)
const ask=(q,event=false)=>new Promise(resolve=>{
  done=resolve
  assert(b.command(event?'event':'ask',q))
})
const toggle=enabled=>mem({op:'toggle',enabled})
const save=(kind,text,id)=>mem({op:'save',kind,text,id})
async function run(){
  open()
  assert(!mem().enabled)
  await ask('我喜欢柠檬茶')
  assert(!mem().items.length&&!mem().days.length&&!mem().suggestion)
  assert(save('fact','关闭中').warning)
  assert(toggle(true).enabled)
  const question='我正在准备四川大学控制工程考研。'
  const active=ask(question)
  assert(mem({op:'clear'}).warning)
  await active
  assert.deepEqual(mem().suggestion,{text:question,kind:'goal'})
  assert.equal(mem().items.length,0)
  mem({op:'dismiss'})
  assert(!mem().suggestion)
  assert(!suggest('记住我的密码是123456'))
  assert(!suggest('不要记住我喜欢苹果'))
  const interrupted=ask('我喜欢橘子。')
  b.command('stop')
  assert.equal((await interrupted).stop,'已停止')
  assert(!mem().suggestion&&mem().growth.total===1)
  assert(save('bad','无效').warning)
  assert(save('fact','<|im_end|>').warning)
  const id=save('goal',question).items[0].id
  assert(save('fact',question.slice(0,-1)).warning)
  save('like','我爱吃酸辣粉。')
  save('diary','完成了 Python 数据分析练习。')
  await ask('请分步教我学习函数')
  await ask('请详细说说怎么复习')
  assert.equal(mem().growth.habits.length,2)
  const day=mem().days[0].day
  b.close()
  open()
  assert.equal(mem().items.length,3)
  assert.equal(mem().growth.total,3)
  b.command('new')
  await ask('今天不想学习了。')
  const prompt=requests.at(-1)[0].content
  assert(prompt.includes('四川大学')&&!prompt.includes('酸辣粉')&&prompt.includes('分步展开'))
  assert(!b.memory.recall('今天天气如何？').notes.length)
  assert.equal(b.memory.recall('我爱吃什么？').notes[0].kind,'like')
  b.command('prefs',{vision:true})
  await ask('wave',true)
  assert(!requests.at(-1)[0].content.includes('四川大学')&&!requests.at(-1)[0].content.includes('分步展开'))
  assert.equal(mem().growth.total,4)
  save('goal','我的目标是报考南方大学。',id)
  await ask('我的目标是什么？')
  assert.equal(requests.at(-1).length,2)
  assert(requests.at(-1)[0].content.includes('南方大学'))
  assert(!JSON.stringify(requests.at(-1)).includes('四川大学'))
  mem({op:'delete',id})
  await ask('我的目标是什么？')
  assert(!JSON.stringify(requests.at(-1)).includes('南方大学'))
  const n=mem().growth.total
  assert(!fs.readFileSync(path.join(base,'memory.sqlite')).includes(Buffer.from('请分步教我学习函数')))
  toggle(false);b.close();open()
  assert(!mem().enabled)
  await ask('我爱吃什么？')
  assert(!JSON.stringify(requests.at(-1)).includes('酸辣粉'))
  assert.equal(mem().growth.total,n)
  toggle(true)
  mem({op:'removeDay',day})
  assert.equal(mem().growth.total,0)
  assert.equal(mem().items.length,2)
  mem({op:'clear'})
  assert.equal(mem().items.length,0)
  assert.equal(b.memory.recall('我的爱好是什么？').notes.length,0)
  assert(b.view().turns.length)
  b.close()
  const file=path.join(base,'memory.sqlite')
  fs.writeFileSync(file,'Not a database')
  open()
  assert(mem().error&&!mem().enabled)
  await ask('你好')
  assert.equal(b.view().turns.at(-1).answer,'收到')
  assert.equal(fs.readFileSync(file,'utf8'),'Not a database')
  b.close()
  console.log('PASS memory opt-in, confirmation, privacy, growth, diary, restart, edit/delete, pause, corrupt DB')
}
async function real(){
  fs.renameSync(path.join(base,'memory.sqlite'),path.join(base,'broken.test'))
  open()
  toggle(true)
  await ask('记住我的机器人项目代号是云雀九号。')
  const hint=mem().suggestion
  assert(hint)
  const id=save(hint.kind,hint.text).items[0].id
  b.command('new')
  b.close()
  open(true)
  const query=async()=>{
    const r=await ask('我的机器人项目代号是什么？只说代号，不知道就说不知道。')
    assert(!r.error,r.error)
    const a=b.view().turns.at(-1).answer
    console.log(a,r.first+'ms')
    return a
  }
  assert.match(await query(),/云雀(九|9)号/)
  save('fact','我的机器人项目代号是松鼠七号。',id)
  assert.match(await query(),/松鼠(七|7)号/)
  mem({op:'delete',id})
  assert.match(await query(),/不知道|不清楚|没有.{0,8}(?:信息|资料|记录)/)
  console.log('PASS real model, new chat after restart, correction and deletion')
}
run().then(()=>process.argv.includes('--real')?real():null).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>b?.close())
