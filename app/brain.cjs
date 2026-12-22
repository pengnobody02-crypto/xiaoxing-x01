'use strict'
const {Engine}=require('./engine.cjs')
const fs=require('node:fs'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const emotions=['curious','happy','love','thinking','wow','sad','angry','sleep']
const actions=['none','wave','jump','tilt','nod']
const choices=items=>items.map(s=>JSON.stringify(s)).join(' | ')
const grammar='root ::= "[" mood "|" move "]" [^\\x00]*\nmood ::= '+choices(emotions)+'\nmove ::= '+choices(actions)
const signals={greeting:'有人来到面前',near:'有人靠近了',wave:'向你挥手',thumb:'向你竖起大拇指',heart:'用手比心',peace:'比了剪刀手'}
const styles={gentle:'温柔、好奇，像自然聊天的朋友',lively:'活泼俏皮，偶尔开个小玩笑',study:'耐心的学习搭子，把复杂问题拆成直观的小步骤'}
const clean=(value,n)=>typeof value==='string'?value.trim().slice(0,n):''
function preferences(p={}){
  return {nickname:clean(p.nickname,18),style:Object.hasOwn(styles,p.style)?p.style:'gentle',
    brief:p.brief!==false,vision:p.vision===true,extra:clean(p.extra,180)}
}
function prompt(p){
  return '你是小星（X-01），一只住在电脑桌面上的小机器人。你会用中文陪人聊天和学习。'+styles[p.style]+'。'+
    (p.brief?'日常聊天一两句即可。':'回答清楚，可以适当展开。')+'用户明确要求的内容优先。讲解知识时用准确、具体的例子，说明因果，避免多余的比喻。代码放在 Markdown 代码围栏里。'+
    '只知道本轮对话中的信息和系统给的抽象手势。语音提问由本机转写为文字，回复可由本机朗读。你不接收原始声音或画面，不能联网、查看文件或操作电脑。不要虚构身份和经历。'+
    (p.nickname?'对方希望被称为'+p.nickname+'。':'')+(p.extra?'交流偏好：'+p.extra+'。':'')+
    '每次回复先输出一个动作标记[表情|动作]，后面紧接要说的话。表情只能选 curious好奇 happy开心 love喜欢 thinking思考 wow惊喜 sad难过 angry生气 sleep困倦。'+
    '动作只能选 none静止 wave挥手 jump跳一下 tilt歪头 nod点头。根据情境或用户请求选一个，例如[happy|wave]嗨，又见面啦！不解释标记，不用括号描述动作。'
}
const escapeTokens=s=>s.replaceAll('<|','＜|')
function messages(p,turns,input){
  const user=escapeTokens(input)
  // Conservative UTF-8 budget for past exchanges, with space for instructions and the answer.
  let budget=6100-Buffer.byteLength(user)
  const history=[]
  for(const t of turns.slice(-24).reverse()){
    if(t.stop||!t.answer)continue
    // Preserve the generated prefix so llama.cpp can reuse the whole previous exchange.
    const tag=emotions.includes(t.emotion)&&actions.includes(t.action)?'['+t.emotion+'|'+t.action+']':''
    const q=escapeTokens(t.question),a=tag+escapeTokens(t.answer)
    budget-=Buffer.byteLength(q+a)+22
    if(budget<0)break
    history.unshift({role:'user',content:q},{role:'assistant',content:a})
  }
  return [{role:'system',content:escapeTokens(prompt(p))},...history,{role:'user',content:user}]
}
function splitReply(raw){
  const m=/^\s*\[([a-z]+)\|([a-z]+)\]/.exec(raw)
  if(!m||!emotions.includes(m[1])||!actions.includes(m[2]))return null
  return {emotion:m[1],action:m[2],answer:raw.slice(m[0].length).trimStart()}
}
const fresh=()=>({id:randomUUID(),turns:[]})
class Brain{
  constructor(base,send,idle){
    this.file=path.join(base,'conversations.json')
    this.send=send;this.engine=new Engine(s=>send('engine',s),idle,()=>messages(this.prefs,[],'你好'))
    this.threads=[fresh()];this.prefs=preferences();this.nextVision=0
    if(fs.existsSync(this.file)){
      try{
        const db=JSON.parse(fs.readFileSync(this.file,'utf8'))
        if(!db.threads?.length||!db.threads.every(t=>typeof t.id==='string'&&Array.isArray(t.turns)&&
          t.turns.every(r=>typeof r.question==='string'&&typeof r.answer==='string')))throw Error()
        this.prefs=preferences(db.prefs);this.threads=db.threads
      }catch{
        this.unreadable=true
        this.storage='聊天记录无法读取，已保留原文件。请检查 data/conversations.json。'
      }
    }
  }
  view(){
    return {prefs:this.prefs,id:this.threads[0].id,turns:this.threads[0].turns,
      threads:this.threads.map(t=>({id:t.id,title:t.turns[0]?.question.slice(0,26)||'新对话',count:t.turns.length})),
      engine:{state:this.engine.state,device:this.engine.device},busy:!!this.run,storage:this.storage}
  }
  save(){
    try{
      if(this.unreadable)return
      fs.writeFileSync(this.file+'.tmp',JSON.stringify({prefs:this.prefs,threads:this.threads}),'utf8')
      fs.renameSync(this.file+'.tmp',this.file);this.storage=''
    }catch{this.storage='记录保存失败，当前更改仅在本次运行有效。请检查 data 目录。'}
  }
  command(action,data){
    switch(action){
      case 'view':return this.view()
      case 'warm':this.engine.warm().catch(()=>{});return
      case 'stop':
        this.run?.abort()
        if(this.run&&this.engine.state==='loading')this.engine.close()
        return
      case 'unload':this.run?.abort();this.engine.close();return
      case 'ask':case 'event':{
        const event=action==='event'
        if(this.run)return false
        if(event&&(!this.prefs.vision||Date.now()<this.nextVision||typeof data!=='string'||!Object.hasOwn(signals,data)))return false
        const input=event?'视觉事件：'+signals[data]+'。请用一句不超过20字的口语自然回应，别复述事件。':clean(data,1400)
        if(!input)return false
        if(event)this.nextVision=Date.now()+60000
        this.reply(input,event)
        return true
      }
      case 'prefs':this.prefs=preferences(data||{});break
      case 'new':case 'select':case 'delete':case 'clear':{
        if(this.run)return this.view()
        const index=this.threads.findIndex(t=>t.id===data)
        if(action==='new'&&this.threads[0].turns.length)this.threads.unshift(fresh())
        if(action==='select'&&index>0)this.threads.unshift(this.threads.splice(index,1)[0])
        if(action==='delete'&&index>=0)this.threads.splice(index,1)
        if(action==='clear'&&index===0)this.threads[0].turns=[]
        if(!this.threads.length)this.threads.push(fresh())
        if(this.threads[0].turns.length)this.threads=this.threads.filter(t=>t.turns.length)
        break
      }
      default:return
    }
    if(['clear','delete'].includes(action)&&this.engine.state==='ready')this.engine.close()
    this.save()
    return this.view()
  }
  async reply(question,event){
    const run=this.run=new AbortController()
    const turns=this.threads[0].turns
    const start=performance.now()
    let raw='',answer='',pose,first,finish,error=''
    this.send('start',{question:event?'':question,event})
    try{
      finish=await this.engine.generate({messages:messages(this.prefs,event?[]:turns,question),
        grammar,cache_prompt:true,temperature:.5,top_p:.88,max_tokens:event?80:1024},run.signal,chunk=>{
        if(run.signal.aborted)return
        raw+=chunk
        const reply=splitReply(raw)
        if(!reply)return
        if(!pose){
          pose={emotion:reply.emotion,action:reply.action}
          this.send('pose',pose)
        }
        if(reply.answer.length>answer.length){
          first??=Math.round(performance.now()-start)
          this.send('token',reply.answer.slice(answer.length))
          answer=reply.answer
        }
      })
      if(!answer)throw Error('Empty reply')
    }catch(e){
      if(!run.signal.aborted){
        error=this.engine.state==='missing'?'缺少本地模型或推理程序，请查看使用说明。':'暂时无法回复，请重试或重新加载模型。'
        if(this.engine.state==='ready')this.engine.close('failed')
      }
    }finally{
      const stop=run.signal.aborted?'已停止':error?'回复中断':finish==='length'?'达到长度上限':''
      if(!event&&answer){
        turns.push({question,answer,stop,at:Date.now(),...pose})
        this.save()
      }
      this.run=null
      this.send('finish',{event,stop,error,first,elapsed:Math.round(performance.now()-start),storage:this.storage})
    }
  }
  close(){this.run?.abort();this.engine.close()}
}
module.exports={Brain,splitReply,messages,preferences}
