import {icon} from './icons.js'
import {StudyPanel} from './study.js'
import {Voice} from './voice.js'
import {MemoryPanel} from './memory.js'
const $=id=>document.getElementById(id)
const call=window.star.chat
const create=(tag,cls,text)=>{
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text!==undefined)el.textContent=text
  return el
}
function button(name,title,handler){
  const el=create('button')
  el.innerHTML=icon(name,15);el.title=title;el.setAttribute('aria-label',title)
  el.onclick=handler
  return el
}
function copy(text){
  return button('copy','复制',async e=>{
    const b=e.currentTarget
    b.textContent=(await call('copy',text))?'已复制':'复制失败'
    setTimeout(()=>b.innerHTML=icon('copy',15),1400)
  })
}
// Only create text nodes for model content. No executable HTML, links or remote images.
function markdown(el,text){
  el.replaceChildren()
  const blocks=text.split(/^[ \t]*\x60\x60\x60[^\n]*$/gm)
  for(const [index,block] of blocks.entries()){
    if(index%2){
      const code=block.replace(/^\n|\n$/g,'')
      const pre=create('pre')
      pre.append(copy(code),create('code','',code));el.append(pre)
      continue
    }
    for(const line of block.trim().split('\n')){
      const heading=/^#{1,6}\s+/.test(line)
      const row=create(heading?'strong':'div','mdLine')
      const plain=line.replace(/^#{1,6}\s+/,'').replace(/^\s*[-*]\s+/,'• ')
      for(const token of plain.split(/(\x60[^\x60]+\x60|\*\*.+?\*\*)/g)){
        if(token.startsWith('**')&&token.endsWith('**')&&token.length>4)row.append(create('b','',token.slice(2,-2)))
        else if(token.startsWith('\x60')&&token.endsWith('\x60')&&token.length>2)row.append(create('code','',token.slice(1,-1)))
        else row.append(token)
      }
      if(plain||block.trim())el.append(row)
    }
  }
}
function scroll(){
  $('chatScroll').scrollTop=$('chatScroll').scrollHeight
}
const states={loading:'正在加载本地模型…',ready:'本地模型已就绪',off:'本地模型休眠中',missing:'缺少本地文件',failed:'加载失败，发送时重试'}
export class Chat{
  constructor(mind,toast,profile,save){
    this.mind=mind;this.toast=toast;this.busy=false;this.last=''
    this.voice=new Voice(this,profile,save)
    this.memory=new MemoryPanel(this)
    this.study=new StudyPanel(this)
  }
  async init(){
    const input=$('question')
    input.oninput=()=>{
      input.style.height='auto';input.style.height=Math.min(input.scrollHeight,96)+'px'
      this.controls()
    }
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey&&e.keyCode!==229){e.preventDefault();this.submit()}
    }
    $('send').onclick=()=>{
      if(this.busy){this.voice.stop();call('stop')}
      else this.submit()
    }
    for(const b of document.querySelectorAll('.ideas button'))b.onclick=()=>{input.value=b.textContent;this.submit()}
    $('newChat').onclick=()=>this.update('new')
    $('history').onclick=()=>this.pane('historyPane')
    $('customize').onclick=()=>this.pane('prefsPane')
    $('loadModel').onclick=()=>call(['ready','loading'].includes(this.state)?'unload':'warm')
    $('savePrefs').onclick=async()=>{
      const prefs={nickname:$('nickname').value,style:$('persona').value,extra:$('extra').value,
        vision:$('visionTalk').checked,brief:$('brief').checked}
      const result=await call('prefs',prefs)
      this.data.prefs=result.prefs
      this.pane()
      this.toast(result.storage||'已保存对话偏好')
    }
    $('clearChat').onclick=()=>this.confirm('clear',this.data.id)
    $('noDelete').onclick=()=>$('confirmChat').hidden=true
    const initial=await call('view')
    this.render(initial);this.status(initial.engine)
    window.star.listen((action,v)=>{
      if(action==='ai-engine')this.status(v)
      if(action==='ai-start')this.start(v)
      if(action==='ai-pose'){
        this.pose=v
        this.mind.express(v.emotion,v.action,12)
      }
      if(action==='ai-token')this.token(v)
      if(action==='ai-finish')this.finish(v)
    })
  }
  status({state,device}){
    this.state=state
    $('aiStatus').dataset.state=state
    $('aiStatus').textContent=states[state]
    $('device').textContent=device||states[state]
    $('loadModel').textContent=state==='ready'?'释放模型':state==='loading'?'取消加载':'加载模型'
  }
  controls(){
    $('send').disabled=!this.busy&&!$('question').value.trim()
    $('send').title=this.busy?'停止生成':'发送消息'
    $('send').setAttribute('aria-label',$('send').title)
    $('send').classList.toggle('stop',this.busy)
    $('send').innerHTML=this.busy?'<span></span>':icon('send',20)
    $('newChat').disabled=$('history').disabled=$('memory').disabled=this.busy
  }
  layout(study=false){
    const open=!$('chat').hidden
    document.body.classList.toggle('withChat',open)
    document.querySelector('.chatEntry').setAttribute('aria-pressed',open)
    this.pane(study?'studyPane':undefined)
    if(open){
      $('speech').hidden=true
      if(!study&&this.state==='off')call('warm')
      scroll()
    }
  }
  pane(id){
    if(id||$('chat').hidden||!$('voicePane').hidden)this.voice.stop()
    $('confirmChat').hidden=true
    const controls={studyPane:'study',historyPane:'history',prefsPane:'customize',voicePane:'voiceOptions',memoryPane:'memory'}
    for(const [key,button] of Object.entries(controls)){
      const panel=$(key)
      panel.hidden=key!==id||!panel.hidden
      $(button).setAttribute('aria-pressed',!panel.hidden)
    }
    if(!$('studyPane').hidden)this.study.open()
    else if(!$('memoryPane').hidden)this.memory.open()
    else if(!$('prefsPane').hidden){
      const p=this.data.prefs
      $('nickname').value=p.nickname;$('persona').value=p.style;$('extra').value=p.extra
      $('visionTalk').checked=p.vision;$('brief').checked=p.brief
    }else if(!$('chat').hidden&&$('historyPane').hidden&&$('voicePane').hidden)$('question').focus()
  }
  confirm(action,id){
    $('confirmChat').hidden=false
    $('confirmChat').querySelector('strong').textContent=action==='clear'?'清空当前对话？':'删除这段对话？'
    $('confirmChat').querySelector('p').textContent='这项操作无法撤销。单独保存的记忆不会删除。'
    $('yesDelete').onclick=()=>this.update(action,id)
    $('noDelete').focus()
  }
  async update(action,id){
    if(this.busy)return
    this.voice.stop()
    const data=await call(action,id)
    this.last='';$('speech').hidden=true
    $('question').value='';$('question').oninput()
    this.render(data);this.pane()
  }
  render(data){
    this.data=data
    this.memory.status(data.memory)
    $('threads').replaceChildren()
    for(const t of data.threads){
      const row=create('div','thread'),entry=create('button','',t.title)
      entry.onclick=()=>this.update('select',t.id)
      row.classList.toggle('current',t.id===data.id)
      row.append(entry,button('trash','删除这段对话',()=>this.confirm('delete',t.id)))
      $('threads').append(row)
    }
    $('clearChat').disabled=!data.turns.length
    $('hello').hidden=!!data.turns.length
    $('messages').replaceChildren()
    for(const turn of data.turns)this.turn(turn)
    this.notice(data.storage)
    this.controls();scroll()
  }
  notice(text){
    $('chatNotice').textContent=text||'';$('chatNotice').hidden=!text
  }
  turn({question,answer,stop,study}){
    const user=create('div','userText',question)
    const header=create('div','replyLabel')
    const mark=create('i')
    mark.innerHTML=icon('logo',14)
    header.append(mark,'小星')
    const reply=create('div','reply')
    if(answer){
      if(!stop&&!study){
        for(const [kind,label] of [['mistake','记错题'],['card','做卡片']]){
          const b=create('button','saveLesson',label)
          b.onclick=()=>this.study.fromChat(kind,question,answer)
          header.append(b)
        }
      }
      header.append(copy(answer))
      markdown(reply,answer)
      if(stop)reply.append(create('small','stopNote',stop))
    }else reply.append(create('small','typing','正在想…'))
    $('messages').append(user,header,reply)
    return reply
  }
  async submit(){
    const q=$('question').value.trim()
    if(this.busy||!q||this.sending)return
    this.voice.stop()
    this.sending=true
    try{
      if(await call('ask',q)){
        if($('question').value.trim()===q){$('question').value='';$('question').oninput()}
        $('question').focus()
      }
    }finally{this.sending=false}
  }
  onVision(name){
    if(!this.busy&&!this.sending&&!this.voice.active&&this.data.prefs.vision&&$('question').value===''&&!document.querySelector('.chatPane:not([hidden])')){
      call('event',name)
    }
  }
  start({question,event,recalled}){
    this.busy=true;this.event=event;this.question=question;this.answer='';this.pose=null
    this.voice.start({question,event})
    this.controls();this.notice(this.data.storage)
    if(event)return
    this.memory.start(recalled)
    this.last=''
    this.mind.express('thinking','none',120)
    $('hello').hidden=true
    this.out=this.turn({question})
    scroll()
  }
  token(piece){
    this.answer+=piece
    this.voice.answer(this.answer)
    if(this.event)return
    const box=$('chatScroll')
    const atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<48
    this.out.textContent=this.answer
    if(atEnd)scroll()
  }
  async finish(result){
    this.voice.answer(this.answer,result)
    if(this.mind.temporary===(this.pose?.emotion||'thinking'))this.mind.until=this.mind.t+(this.pose?3:0)
    if(this.event){
      this.busy=false;this.controls()
      if(this.answer&&!result.stop)this.speak(this.answer)
      if(result.error)this.notice(result.error)
      return
    }
    const box=$('chatScroll'),pos=box.scrollTop,atEnd=box.scrollHeight-pos-box.clientHeight<65
    const data=await call('view')
    this.busy=false
    this.render(data)
    if(!atEnd)box.scrollTop=pos
    if(!this.answer&&!$('question').value){
      $('question').value=this.question;$('question').oninput()
    }
    if(result.error)this.notice(result.error)
    if(this.answer&&!result.stop){
      this.last=this.answer;this.lastTime=Date.now()
      if($('chat').hidden)this.speak(this.answer)
    }
  }
  pet(){
    if(this.last&&Date.now()-this.lastTime<60000)this.speak(this.last)
  }
  speak(text){
    clearTimeout(this.bubbleTimer)
    const plain=text.replace(/[*#\x60]/g,'').replace(/\s+/g,' ').trim()
    $('toast').hidden=true
    $('speech').textContent=plain.slice(0,46)+(plain.length>46?'…':'')
    $('speech').hidden=false
    this.bubbleTimer=setTimeout(()=>$('speech').hidden=true,9000)
  }
}
