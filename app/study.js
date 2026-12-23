import {quietTime} from './companion.js'
const $=id=>document.getElementById(id)
const make=(tag,text,cls)=>{
  const e=document.createElement(tag)
  if(text!=null)e.textContent=text
  if(cls)e.className=cls
  return e
}
const button=(text,click,cls)=>{
  const b=make('button',text,cls)
  b.type='button';b.onclick=click
  return b
}
function duration(ms){
  const m=Math.floor(ms/60000),s=Math.floor(ms/1000)%60
  return (m?m+' 分':'')+(s||!m?s+' 秒':'')
}
const pad=n=>String(n).padStart(2,'0')
export class StudyPanel{
  constructor(chat){
    this.chat=chat;this.page='plan'
    this.availability(false)
    $('study').onclick=()=>chat.pane('studyPane')
    $('stBack').onclick=()=>chat.pane()
    for(const b of $('stTabs').children)b.onclick=()=>this.tab(b.dataset.tab)
    for(const b of document.querySelectorAll('[data-min]'))b.onclick=()=>{
      $('stMinutes').value=b.dataset.min;this.clock()
    }
    $('stMinutes').oninput=()=>this.clock()
    $('stAdd').onclick=()=>this.editTask()
    $('stCancel').onclick=()=>$('stForm').hidden=true
    $('stDate').onchange=()=>{
      if($('stDue').value<$('stDate').value)$('stDue').value=$('stDate').value
    }
    $('stForm').onsubmit=async e=>{
      e.preventDefault()
      const ok=await this.act('task',{id:this.taskId,title:$('stTitle').value,plan:$('stDate').value,due:$('stDue').value})
      if(ok){
        $('stForm').hidden=true;this.filter($('stDate').value)
      }
    }
    $('stFilter').onchange=()=>this.filter($('stFilter').value)
    $('stCurrent').onclick=()=>this.filter(this.data.today)
    $('stAll').onclick=()=>this.filter('')
    $('stDueNow').onclick=()=>{this.onlyDue=true;this.tab(this.dueKind)}
    $('stNew').onclick=()=>this.editReview()
    $('stDiscard').onclick=()=>$('stRecord').hidden=true
    $('stClass').onchange=()=>this.reviews()
    $('stOnly').onclick=()=>{this.onlyDue=true;this.reviews()}
    $('stEvery').onclick=()=>{this.onlyDue=false;this.reviews()}
    $('stRecord').onsubmit=async e=>{
      e.preventDefault()
      const d={id:this.reviewId,kind:this.page,category:$('stCategory').value,front:$('stFront').value,
        back:$('stAnswer').value,due:$('stNext').value}
      if(await this.act('review',d)){
        $('stRecord').hidden=true
        this.onlyDue=false;$('stClass').value='';this.reviews()
        $('studyPane').scrollTop=0
      }
    }
    $('stExample').onclick=()=>{
      $('stTopic').value=$('stMethod').value==='plan'?'明天有 90 分钟，帮我安排复习任务。':
        ['用分部积分法计算 ∫ x sin x dx','一阶系统时间常数与阶跃响应的关系','用列表推导式筛出偶数','训练集和验证集的区别','怎样利用间隔复习提高记忆效率？'][$('stSubject').selectedIndex]
    }
    $('stTutor').onsubmit=async e=>{
      e.preventDefault()
      const topic=$('stTopic').value.trim()
      if(!topic)return this.problem('请先填写题目或知识点。')
      if(this.chat.busy||this.chat.sending||$('question').value.trim())return this.problem('请先处理对话中的草稿或等待回答结束。')
      const request={topic,subject:$('stSubject').value,method:$('stMethod').value}
      this.chat.sending=true
      try{
        if(await window.star.chat('tutor',request))this.chat.pane()
        else this.problem('请等小星回答结束后重试。')
      }finally{this.chat.sending=false}
    }
    window.star.listen((action,value)=>{
      if(action==='study-unlocked'){this.refresh();return}
      if(action!=='study-change')return
      if(value.error){this.availability(false,value.error);return}
      const wasRunning=this.running
      this.setTimer(value.timer)
      if(wasRunning&&!this.running&&this.care){
        const plan=this.care.plan,now=new Date()
        plan.since=plan.touch=+now
        if(value.event==='complete'&&!quietTime(this.care.config,now.getHours()*60+now.getMinutes())){
          this.care.config.last=+now
          this.care.save()
          this.chat.toast('本轮专注完成，起来活动一下吧！',8000)
          window.star.send('focus-finished')
        }
      }
      if(!$('studyPane').hidden)this.refresh()
    })
    window.star.study('view').then(v=>{
      if(v.timer)this.draw(v)
      else this.availability(false,v.error)
    })
    setInterval(()=>{
      if(this.running)this.clock()
      if($('studyPane').hidden||!this.data)return
      const now=new Date()
      if(now.toDateString()!==new Date(this.data.now).toDateString()||this.running&&Date.now()-this.data.now>=30000)this.refresh()
    },1000)
  }
  availability(ready,msg){
    const restored=this.offline&&ready
    this.offline=ready?'':msg
    if(restored)this.problem()
    for(const id of ['stPlan','stReview','stWeek']){
      $(id).inert=!ready
      $(id).style.opacity=ready?'':'0.5'
    }
    if(!ready){
      this.setTimer({total:0,since:null,used:0})
      this.problem(msg)
    }
  }
  problem(msg){
    msg=msg||this.offline
    $('stError').textContent=msg||'';$('stError').hidden=!msg
    if(msg)$('studyPane').scrollTop=0
  }
  async refresh(){
    const data=await window.star.study('view')
    if(data.error)this.availability(false,data.error)
    else this.draw(data)
  }
  async act(op,d){
    if(this.saving||this.offline)return false
    this.saving=true
    try{
      const result=await window.star.study(op,d)
      this.problem(result.error)
      if(result.timer)this.draw(result)
      return !result.error
    }finally{this.saving=false}
  }
  open(){
    this.problem()
    this.tab(this.page)
    this.refresh()
  }
  tab(page){
    if(page!==this.page){
      this.revealed=null;$('stRecord').hidden=true;$('stClass').value=''
    }
    this.page=page
    for(const b of $('stTabs').children)b.setAttribute('aria-pressed',b.dataset.tab===page)
    for(const e of document.querySelectorAll('#studyPane [data-study]'))e.hidden=!e.dataset.study.split(' ').includes(page)
    $('studyPane').scrollTop=0
    this.problem()
    if(this.data)this.renderPage()
  }
  draw(data){
    this.availability(true)
    if(!this.data||(this.filterDay===this.data.today&&this.data.today!==data.today))this.filterDay=data.today
    this.data=data
    this.setTimer(data.timer)
    this.renderPage()
  }
  renderPage(){
    if(this.page==='plan'){
      $('stToday').textContent='今日 '+duration(this.data.week.at(-1).ms)
      const due=this.data.reviews.filter(r=>r.due<=this.data.today)
      this.dueKind=due[0]?.kind
      $('stDueNow').hidden=!due.length
      $('stDueNow').textContent='待复习 '+due.length+' 条　·　开始抽查 ›'
      this.tasks()
    }else if(this.page==='week')this.week()
    else if(['mistake','card'].includes(this.page))this.reviews()
  }
  setTimer(timer){
    this.timer=timer;this.running=timer.since!==null
    const actions=$('stActions'),mode=!timer.total?'start':this.running?'pause':'resume'
    if(actions.dataset.mode!==mode){
      actions.dataset.mode=mode
      $('stStatus').textContent={start:'专注计时',pause:'正在专注',resume:'已暂停'}[mode]
      $('stPick').hidden=!!timer.total;$('stProgress').hidden=!timer.total
      actions.replaceChildren(button({start:'开始专注',pause:'暂停',resume:'继续'}[mode],
        ()=>this.act(mode,{minutes:$('stMinutes').valueAsNumber}),'stBlue'))
      if(timer.total)actions.append(button('结束',()=>this.act('end')))
    }
    this.clock()
  }
  clock(){
    const t=this.timer
    if(!t)return
    const used=t.used+(this.running?Math.max(0,Date.now()-t.since):0)
    const seconds=t.total?Math.max(0,Math.ceil((t.total-used)/1000)):$('stMinutes').valueAsNumber*60
    const label=Number.isInteger(seconds)&&seconds>0&&seconds<=10800?pad(Math.floor(seconds/60))+':'+pad(seconds%60):'00:00'
    $('stClock').textContent=label
    $('stProgress').value=t.total?Math.min(1,used/t.total):0
    $('focusPill').hidden=!t.total
    $('focusPill').textContent=(this.running?'专注 ':'已暂停 ')+label
    for(const b of document.querySelectorAll('[data-min]'))b.setAttribute('aria-pressed',+b.dataset.min===seconds/60)
  }
  filter(day){this.filterDay=day;this.tasks()}
  editTask(t){
    this.taskId=t?.id
    $('stTitle').value=t?.title||''
    $('stDate').value=t?.plan||this.filterDay||this.data.today
    $('stDue').value=t?.due||$('stDate').value
    $('stForm').hidden=false;$('stTitle').focus()
  }
  remove(b,op,id){
    if(b.dataset.ready)return this.act(op,{id})
    b.textContent='确认删除';b.dataset.ready='yes'
    b.onblur=()=>{b.textContent='删除';delete b.dataset.ready}
  }
  tasks(){
    const {tasks,today}=this.data,day=this.filterDay
    $('stFilter').value=day
    const list=tasks.filter(t=>!day||t.plan===day||(day===today&&t.plan<today&&!t.done))
    const count=list.filter(t=>t.done).length
    $('stHeading').textContent=(!day?'全部':day===today?'今日':'当日')+'任务  '+count+' / '+list.length
    const box=$('stTasks');box.replaceChildren()
    if(!list.length)box.append(make('p','还没有任务。先为自己定一个小目标吧。','stEmpty'))
    for(const t of list){
      const row=make('div',null,'stBox stTask'),done=!!t.done
      const status=button(done?'✓':'',()=>this.act('done',{id:t.id,done:!done}),'stCheck')
      status.setAttribute('aria-label',(done?'取消打卡 ':'完成 ')+t.title)
      status.setAttribute('aria-pressed',done)
      const title=make('strong',t.title),info=make('div'),line=make('div',null,'stLine')
      const late=!done&&t.due<today
      info.append(title,make('small',done?t.done+' 完成':(t.plan!==day?t.plan.slice(5)+' 计划 · ':'')+t.due+(late?' 已逾期':' 截止'),late?'stLate':''))
      line.append(status,info,button('编辑',()=>this.editTask(t)),button('删除',e=>this.remove(e.currentTarget,'removeTask',t.id),'stDelete'))
      row.append(line);box.append(row)
    }
  }
  fromChat(kind,question,answer){
    const subject=[...$('stSubject').options].find(o=>question.startsWith('【'+o.value+' · '))?.value
    this.chat.pane('studyPane')
    if(this.offline)return
    this.tab(kind)
    this.editReview({front:question,back:answer,category:subject||'其他'})
  }
  editReview(item={}){
    const mistake=this.page==='mistake'
    this.reviewId=item.id
    $('stCategory').value=item.category||$('stClass').value||$('stSubject').value
    $('stFront').value=item.front||''
    $('stAnswer').value=item.back||''
    $('stNext').value=item.due||this.data?.tomorrow||''
    $('stFrontTitle').textContent=mistake?'原题':'问题或知识点'
    $('stBackTitle').textContent=mistake?'正确解法与错因':'答案或要点'
    $('stRecord').hidden=false
    $('stFront').focus()
    $('studyPane').scrollTop=0
  }
  reviews(){
    const {reviews,today,tomorrow}=this.data
    if(!$('stRecord').hidden&&!$('stNext').value)$('stNext').value=tomorrow
    const items=reviews.filter(r=>r.kind===this.page),select=$('stClass')
    const categories=[...new Set(items.map(r=>r.category))]
    const chosen=categories.includes(select.value)?select.value:''
    select.replaceChildren(new Option('全部分类',''),...categories.map(c=>new Option(c,c)))
    select.value=chosen
    const filtered=items.filter(r=>!chosen||r.category===chosen)
    const due=filtered.filter(r=>r.due<=today)
    const mistake=this.page==='mistake'
    $('stKind').textContent=(mistake?'错题本':'知识卡片')+' · '+filtered.length
    $('stNew').textContent=mistake?'＋ 添加错题':'＋ 添加卡片'
    $('stOnly').textContent='到期 '+due.length
    $('stOnly').setAttribute('aria-pressed',!!this.onlyDue)
    $('stEvery').setAttribute('aria-pressed',!this.onlyDue)
    const list=this.onlyDue?due:filtered,box=$('stList')
    box.replaceChildren()
    if(!list.length)box.append(make('p',this.onlyDue?'本分类没有到期内容。':'可以手动添加，也可以从对话中保存问答。','stEmpty'))
    for(const item of list){
      const card=make('article',null,'stBox stItem'),line=make('div',null,'stLine')
      line.append(make('small',item.category),make('small',item.due+' 复习',item.due<=today?'stLate':''))
      const show=this.revealed===item.id
      const actions=make('div',null,'stLine')
      actions.append(button(show?'收起答案':'查看答案',()=>{
        this.revealed=show?null:item.id;this.reviews()
      }),button('编辑',()=>this.editReview(item)),button('删除',e=>this.remove(e.currentTarget,'removeReview',item.id),'stDelete'))
      card.append(line,make('div',item.front,'stFront'),actions)
      if(show){
        const score=make('div',null,'stLine')
        const grade=async known=>{
          if(await this.act('grade',{id:item.id,due:item.due,known})){
            this.revealed=null;this.reviews()
            const next=this.data.reviews.find(r=>r.id===item.id)
            if(next)this.chat.toast('下次复习 · '+next.due)
          }
        }
        card.append(make('div',item.back,'stSolution'))
        if(item.reviewed===today)score.append(make('small','今日已评 · 下次 '+item.due))
        else score.append(button('没记住 · 明天再练',()=>grade(false)),button('记住了',()=>grade(true),'stBlue'))
        card.append(score)
      }
      box.append(card)
    }
  }
  week(){
    const {week,streak}=this.data,box=$('stWeek'),today=week.at(-1)
    const sum=week.reduce((n,d)=>n+d.ms,0),max=Math.max(60000,...week.map(d=>d.ms))
    const card=make('div',null,'stFocus')
    card.append(make('strong','近 7 天专注 · '+duration(sum)),make('p','今日 '+duration(today.ms)+'　完成 '+today.done+' 项　连续打卡 '+streak+' 天'))
    const chart=make('div',null,'stBox')
    chart.append(make('strong','每日专注与打卡'))
    for(const d of week){
      const line=make('div',null,'stLine stBar'),bar=make('progress')
      bar.max=max;bar.value=d.ms;bar.setAttribute('aria-label',d.day+' 专注时长')
      line.append(make('span',d===today?'今天':d.day.slice(5)),bar,make('span',duration(d.ms)),make('span',d.done+' 项'))
      chart.append(line)
    }
    box.replaceChildren(card,chart,make('p','每天完成至少一项任务即打卡。时长只统计专注计时，暂停和休息不计入。'))
  }
}
