const $=id=>document.getElementById(id)
const call=data=>window.star.chat('memory',data)
const labels={fact:'关于我',goal:'目标',like:'偏好',diary:'日记'}
const el=(tag,text,cls='')=>{
  const node=document.createElement(tag)
  node.className=cls;node.textContent=text
  return node
}
const action=(text,fn)=>{
  const b=el('button',text)
  b.onclick=fn
  return b
}
const day=at=>new Date(at).toLocaleDateString('sv-SE')
export class MemoryPanel{
  constructor(chat){
    this.chat=chat
    $('memory').onclick=()=>chat.pane('memoryPane')
    $('memoryBack').onclick=()=>chat.pane()
    $('memorySwitch').onclick=()=>this.change({op:'toggle',enabled:!this.data.enabled})
    $('memAdd').onclick=()=>this.edit({kind:this.journal?'diary':'fact',text:''})
    $('memList').onclick=()=>this.show(false)
    $('memJournal').onclick=()=>this.show(true)
    $('memCancel').onclick=$('memNo').onclick=()=>this.show(this.journal)
    $('memEditor').onsubmit=e=>{
      e.preventDefault()
      this.change({op:'save',kind:$('memKind').value,text:$('memText').value,id:this.id})
    }
    $('memClear').onclick=()=>this.confirm('清空所有记忆、日记和成长统计？',{op:'clear'})
    $('reviewNote').onclick=()=>{
      if(chat.busy)return
      this.review=true
      chat.pane('memoryPane')
    }
    $('skipNote').onclick=()=>{
      $('memoryHint').hidden=true
      this.suggestion=null
      call({op:'dismiss'})
    }
  }
  status(state){
    this.suggestion=state.suggestion
    $('memory').classList.toggle('enabled',state.enabled)
    $('memory').title=state.error||('记忆与成长 · '+(state.enabled?'已开启':'未开启'))
    $('memoryHint').hidden=!state.suggestion
    if(state.suggestion)$('reviewNote').textContent=state.suggestion.kind==='diary'?'写进成长日记？ 查看并确认':'要记住这件事吗？ 查看并确认'
  }
  start(count){
    $('memoryHint').hidden=true
    if(count)this.chat.toast('本次参考了 '+count+' 条记忆')
  }
  async open(){
    const review=this.review
    this.review=false
    this.page('memHome')
    this.data=await call()
    this.show(false)
    if(review&&this.data.suggestion)this.edit(this.data.suggestion)
  }
  page(id){
    for(const key of ['memHome','memEditor','memConfirm'])$(key).hidden=key!==id
    $('memNotice').textContent=''
    $('memoryPane').scrollTop=0
  }
  async change(req){
    if(this.pending)return
    this.pending=true
    try{
      const state=await call(req)
      if(state.warning){$('memNotice').textContent=state.warning;return}
      this.data=state
      this.status(state)
      if(state.boundary){
        this.chat.last='';$('speech').hidden=true
      }
      this.show(req.op==='save'?req.kind==='diary':this.journal)
      if(!state.error)this.chat.toast(state.boundary?'已更新，下一条从新上下文开始':req.op==='save'?'小星记住啦':'记忆设置已更新')
    }finally{this.pending=false}
  }
  edit({kind,text,id}){
    this.page('memEditor')
    this.id=id
    $('memKind').value=kind
    $('memText').value=text
    $('memTip').textContent='最多 140 字。请勿填写敏感信息。保存后小星能在其他对话中参考这条内容。'+
      (id?'修改将开启新的对话上下文，原记录仍可查看。':'')
    $('memText').focus()
  }
  confirm(title,req){
    this.page('memConfirm')
    $('memAction').textContent=title
    $('memYes').onclick=()=>this.change(req)
    $('memNo').focus()
  }
  show(journal){
    this.page('memHome')
    this.journal=journal
    const {enabled,error,items,days,growth}=this.data
    $('memorySwitch').setAttribute('aria-checked',enabled)
    $('memorySwitch').disabled=!!error
    $('memoryState').textContent=error||(enabled?'只保存你确认的内容。每天统计对话次数和交流习惯，供小星调整回答。':
      '已关闭。开启后，小星可跨对话回忆你确认的内容，并记录每天的互动次数和交流习惯。')
    $('memAdd').disabled=!enabled
    $('memClear').hidden=!items.length&&!days.length
    $('memList').setAttribute('aria-pressed',!journal)
    $('memJournal').setAttribute('aria-pressed',journal)
    const growthBox=$('memGrowth'),rows=$('memRows')
    growthBox.hidden=!journal
    rows.replaceChildren()
    if(journal&&days.length){
      growthBox.replaceChildren(el('strong','一起度过 '+days.length+' 天'),
        el('p','最近 '+growth.days+' 个互动日聊了 '+growth.total+' 轮，其中学习话题 '+growth.learn+' 轮。'),
        el('p',growth.habits.length?'小星的变化 · '+growth.habits.join('，')+'。':'多聊几次后，小星会逐渐适应你的交流习惯。'))
    }else growthBox.hidden=true
    const entries=items.filter(x=>(x.kind==='diary')===journal)
    if(journal){
      entries.push(...days)
      entries.sort((a,b)=>(b.day||day(b.created)).localeCompare(a.day||day(a.created)))
    }
    for(const item of entries){
      const card=el('article','',item.day?'memEntry daily':'memEntry')
      const row=el('div','','memRow')
      if(item.day){
        row.append(el('strong',item.day+' · 互动'),action('移除',()=>this.confirm('移除这一天的成长统计？',{op:'removeDay',day:item.day})))
        card.append(row,el('div','聊了 '+item.turns+' 轮，其中学习话题 '+item.learn+' 轮。'))
      }else{
        row.append(el('strong',labels[item.kind]+' · '+day(item.created)))
        if(enabled)row.append(action('修改',()=>this.edit(item)))
        row.append(action('删除',()=>this.confirm('删除这条'+labels[item.kind]+'？',{op:'delete',id:item.id})))
        card.append(row,el('div',item.text))
      }
      rows.append(card)
    }
    if(!entries.length)rows.append(el('p',journal?'还没有日记。可以手动记下值得纪念的一天。':
      enabled?'点「＋ 新增」，或聊天时说“记住我的目标是……”再确认。':'开启后可以添加目标、偏好和个人信息。','memEmpty'))
  }
}
