'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
module.exports=async({win,base,app,brain})=>{
  const wc=win.webContents,js=s=>wc.executeJavaScript(s,true)
  const file=path.join(base,'test.log')
  fs.writeFileSync(file,'')
  const log=s=>fs.appendFileSync(file,s+'\n')
  const click=s=>js('document.querySelector('+JSON.stringify(s)+').click()')
  const until=async expr=>{
    const end=Date.now()+6500
    while(Date.now()<end){if(await js('!!('+expr+')'))return;await wait(35)}
    throw Error('timeout '+expr+' '+await js('JSON.stringify([document.querySelector("#error").textContent,document.querySelector("#memNotice")?.textContent])'))
  }
  const snap=async name=>{
    await wait(180)
    const pic=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})
    fs.writeFileSync(path.join(base,name+'.png'),pic.toPNG())
  }
  const mem=data=>brain.command('memory',data)
  const setNote=text=>js('document.querySelector("#memText").value='+JSON.stringify(text))
  let last=''
  // Only the language model is stubbed. Exercise the real SQLite DB, renderer,
  // new conversation, IPC messages and the complete review flow.
  brain.engine.warm=async()=>{}
  brain.engine.generate=async({messages},signal,emit)=>{
    last=messages[0].content
    await wait(75)
    emit('[happy|nod]好呀，一起加油！')
    return 'stop'
  }
  const ask=async text=>{
    const n=brain.view().turns.length
    await js('question.value='+JSON.stringify(text)+';question.oninput();document.querySelector("#send").click()')
    await until('!testStar.chat.busy&&testStar.chat.data.turns.length==='+ (n+1))
  }
  let code=0
  try{
    await until('window.testStar?.frames>4')
    mem({op:'clear'});mem({op:'toggle',enabled:false})
    await click('.chatEntry');await click('#newChat')
    await until('!testStar.chat.data.turns.length')
    await click('#memory')
    await until('!memoryPane.hidden&&testStar.chat.memory.data')
    assert(!mem().error)
    await click('#memorySwitch')
    await until('!memAdd.disabled')
    await click('#memoryBack')
    await ask('我正在准备四川大学控制工程考研。')
    assert.equal(mem().items.length,0)
    await until('!memoryHint.hidden')
    await click('#reviewNote')
    await until('!memEditor.hidden&&memKind.value==="goal"')
    assert(await js('memText.value.includes("四川大学")'))
    await click('#memSave')
    await until('memRows.textContent.includes("四川大学")')
    await click('#memAdd');await setNote('学习时我喜欢先看例题。')
    await js('memKind.value="like"')
    await click('#memSave')
    await until('memRows.children.length===2')
    await snap('notes')
    await click('#memoryBack');await click('#newChat')
    await until('!testStar.chat.data.turns.length')
    await ask('今天不想学习了。')
    assert(last.includes('四川大学'))
    await ask('请分步给我讲讲自动控制。')
    await ask('今天我终于学会了闭环控制！')
    await click('#reviewNote')
    await until('!memEditor.hidden&&memKind.value==="diary"')
    await click('#memSave')
    await until('!memGrowth.hidden&&memRows.textContent.includes("闭环控制")')
    assert(mem().growth.habits.length)
    await snap('journal')
    log('PASS confirmation, new conversation recall, diary, growth')
    await click('#memList')
    await click('#memRows article:last-child button:first-of-type')
    await setNote('我准备学 Python。')
    await click('#memSave')
    await until('memRows.textContent.includes("Python")')
    await click('#memRows article:first-child button:last-child')
    await click('#memNo')
    assert.equal(mem().items.length,3)
    await click('#memRows article:first-child button:last-child')
    await click('#memYes')
    await until('!memRows.textContent.includes("Python")')
    await click('#memorySwitch')
    await until('memAdd.disabled')
    await click('#memClear')
    await click('#memYes')
    await until('memClear.hidden')
    assert(!mem().items.length&&!mem().days.length&&!mem().enabled)
    win.setSize(690,530)
    await wait(150)
    await snap('small')
    assert(await js('memoryPane.scrollWidth<=memoryPane.clientWidth+1&&!document.querySelector("#error").textContent&&!testStar.vision.active&&!testStar.chat.voice.active'))
    log('PASS edit, delete, cancel, disable, reset and small window')
    log('PASS')
  }catch(e){
    log(e.stack);await snap('failure');code=1
  }finally{brain.close();app.exit(code)}
}
