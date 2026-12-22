'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {setTimeout:wait}=require('node:timers/promises')
module.exports=async({win,base,app,handle,brain})=>{
  const wc=win.webContents
  const js=s=>wc.executeJavaScript(s,true)
  const log=(...args)=>fs.appendFileSync(path.join(base,'test.log'),args.join(' ')+'\n')
  const click=id=>js('document.querySelector('+JSON.stringify(id)+').click()')
  const until=async(expr,timeout=20000)=>{
    const end=Date.now()+timeout
    while(Date.now()<end){
      if(await js(expr))return
      await wait(40)
    }
    throw Error('Timeout '+expr+': '+await js('JSON.stringify([testStar.chat.state,document.querySelector("#chatNotice").textContent,document.querySelector("#error").textContent])'))
  }
  async function snap(name){
    await wait(300)
    const pic=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})
    assert(!pic.isEmpty())
    fs.writeFileSync(path.join(base,name+'.png'),pic.toPNG())
  }
  async function ask(text,stop=false){
    const count=brain.view().turns.length
    await js('document.querySelector("#question").value='+JSON.stringify(text)+';document.querySelector("#question").oninput()')
    await js('window.sentAt=performance.now();window.painted=0;document.querySelector("#send").click()')
    if(stop){
      await until('testStar.chat.busy&&testStar.chat.answer.length>5')
      await click('#send')
    }
    await until('!testStar.chat.busy && (testStar.chat.data.turns.length>'+count+' || !document.querySelector("#chatNotice").hidden)',60000)
    const item=brain.view().turns.at(-1)
    log('turn',JSON.stringify(item),await js('JSON.stringify({...window.timings.at(-1),paintMs:window.painted})'))
    assert.equal(item?.question,text)
    assert.equal(item.stop,stop?'已停止':'')
    return item
  }
  fs.writeFileSync(path.join(base,'test.log'),'')
  try{
    await until('window.testStar?.frames>4')
    // Test profile only. Start from a new thread on a rerun.
    await js('window.timings=[];window.star.listen((k,v)=>{if(k==="ai-finish")timings.push(v)});void 0')
    await js('window.star.listen((k,v)=>{if(k==="ai-token"&&!window.painted){window.painted=-1;requestAnimationFrame(()=>{window.painted=Math.round(performance.now()-window.sentAt)})}});void 0')
    const loading=Date.now()
    await click('.chatEntry')
    await click('#newChat')
    assert(await js('!testStar.vision.active&&document.activeElement.id==="question"'))
    await js('for(const key of ["v","1","2","3"," ","s","r","h","c"])document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true}))')
    assert(await js('document.body.classList.contains("withChat")&&document.body.dataset.mode==="model"'))
    await snap('welcome')
    await click('#customize')
    await snap('prefs')
    await click('#customize')
    if(process.argv.includes('--layout')){
      win.setSize(690,530);await snap('compact')
      if(brain.engine.state==='missing'){
        await js('document.getElementById("question").value="保留消息";document.getElementById("question").oninput()')
        await click('#send')
        await until('!testStar.chat.busy && !document.querySelector("#chatNotice").hidden')
        assert(await js('document.querySelector("#question").value==="保留消息" && !testStar.chat.data.turns.length'))
        log('PASS missing model and retained input')
      }
      log('PASS layout');return
    }
    await until('testStar.chat.state==="ready"',95000)
    log('device',brain.engine.device,'ready by',Date.now()-loading,'ms')
    await snap('welcome')
    const frame=await js('testStar.frames'),begin=Date.now()
    const first=await ask('小星，挥挥手，跟我打个招呼吧！')
    assert.equal(first.action,'wave')
    await snap('chat')
    await ask('我在学控制工程。能用空调举例，讲讲什么是闭环控制吗？请用三句话。')
    const fps=((await js('testStar.frames')-frame)*1000/(Date.now()-begin)).toFixed(1)
    log('fps during chat and capture',fps)
    await snap('example')
    assert(await js('!document.querySelector("#messages").textContent.includes("[happy|")'))
    handle('mode','pet')
    await until('document.body.dataset.mode==="pet"&&!document.querySelector("#speech").hidden')
    await snap('speech')
    await click('#speech')
    await until('document.body.dataset.mode==="model"&&document.body.classList.contains("withChat")')
    await ask('只写一个 Python 代码块，打印数字 1 到 5。')
    assert(await js('!!document.querySelector("pre code")'))
    await snap('code')
    await js('testStar.chat.turn({question:"<b>text</b>",answer:"<img src=x onerror=alert(1)>"});void 0')
    assert(await js('!document.querySelector("#messages img")'))
    await ask('请写一篇一千字的童话，主角是一只猫。',true)
    await click('#newChat')
    await until('testStar.chat.data.turns.length===0')
    await ask('你好！')
    await click('#history')
    await snap('history')
    await click('#threads .thread:nth-child(2) button')
    await until('testStar.chat.data.turns.length===4')
    await click('#history');await click('#clearChat');await click('#noDelete')
    assert.equal(brain.view().turns.length,4)
    await click('#clearChat');await click('#yesDelete')
    await until('testStar.chat.data.turns.length===0')
    await click('#history');await click('#threads .thread button:last-child');await click('#yesDelete')
    await until('testStar.chat.data.turns.length===1')
    await click('#customize')
    await js('document.querySelector("#visionTalk").checked=true')
    await click('#savePrefs')
    await until('testStar.chat.data.prefs.vision')
    await js('testStar.vision.onSignal("thumb")')
    await until('!document.querySelector("#speech").hidden&&!testStar.chat.busy')
    log('simulated thumb',await js('document.querySelector("#speech").textContent'))
    assert.equal(brain.view().turns.length,1)
    assert.equal(brain.command('event','wave'),false)
    await click('#customize')
    await js('document.querySelector("#visionTalk").checked=false')
    await click('#savePrefs')
    await until('!testStar.chat.data.prefs.vision')
    await click('#customize');await click('#loadModel')
    await until('testStar.chat.state==="off"')
    assert(await js('!testStar.vision.active&&!document.querySelector("#error").textContent'))
    log('PASS')
  }catch(err){
    log(err.stack)
    await snap('failure')
    process.exitCode=1
  }finally{
    brain.close();app.exit(process.exitCode||0)
  }
}
