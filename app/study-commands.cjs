'use strict'
const {dayAt}=require('./study.cjs')
const subjects=['数学二','控制工程 / 871','Python','AI','其他']
const methods={
  explain:['分步讲解','先点明需要的前置知识和适用条件，再分步推导，解释每一步的依据，最后用简单例子验算，并给一道自测题。'],
  answer:['知识问答','先直答，再说明理由、适用条件与一个易错点。信息不足先追问。'],
  quiz:['练习出题','出一道条件充分、可独立求解的练习，说明考点和作答要求。先只给题目，等我作答后再批改和讲解。'],
  plan:['制定计划','结合我提供的时间和目标，把任务拆成 2 至 4 个有时长和验收标准的步骤。只给建议，提醒我在学习面板添加任务，不要声称已添加。']
}
function tutor(d){
  if(!d||!subjects.includes(d.subject)||!Object.hasOwn(methods,d.method)||typeof d.topic!=='string')return
  const topic=d.topic.trim()
  if(!topic||topic.length>1000)return
  const [title,style]=methods[d.method]
  return {question:'【'+d.subject+' · '+title+'】'+topic,
    hint:'本轮为学习辅导。'+style+'公式优先用易读的纯文本和数学符号。不要虚构教材出处或考试范围，不确定时标明。'}
}
function number(text){
  if(!text)return 25
  if(text==='半小时')return 30
  if(/^\d+$/.test(text))return Number(text)
  const s=text.replaceAll('两','二').replaceAll('〇','零')
  const digits='零一二三四五六七八九'
  if(!s.includes('十')&&!s.includes('百'))return Number([...s].map(c=>digits.indexOf(c)).join(''))
  const m=/^(?:([一二三四五六七八九])百)?零?(?:([一二三四五六七八九]?)十)?([一二三四五六七八九])?$/.exec(s)
  if(!m)return NaN
  return (m[1]?digits.indexOf(m[1])*100:0)+(m[2]===undefined?0:(digits.indexOf(m[2])||1)*10)+digits.indexOf(m[3]||'零')
}
function length(ms){
  const min=Math.floor(ms/60000),sec=Math.floor(ms/1000)%60
  return (min?min+' 分钟':'')+(!min||sec?' '+sec+' 秒':'')
}
// Only explicit user commands take this route. Model output and vision events never enter it.
function command(study,input,turns,session={}){
  const q=input.trim().replace(/^(?:小星){1,2}[，,\s]*/,'').replace(/^(?:请)?(?:帮我)?/,'').replace(/[。！!？?，,.\s]+$/,'')
  const plain=q.replace(/[\s，,]/g,'')
  const previous=session.quiz
  session.quiz=null
  const save=/^(?:把这(?:个|道)?(?:知识点|道题|题)?记下来|保存(?:为)?知识卡片|加入知识卡片|保存(?:到)?错题本|加入错题本|把这道题加入错题本)$/.test(plain)
  if(save){
    const last=turns.at(-1)
    if(!last||last.study||!last.answer||last.stop)return '请先在当前对话完成一轮问答，或到学习面板手动填写。'
    const mistake=plain.includes('错题')
    const category=subjects.find(s=>last.question.startsWith('【'+s+' · '))||'其他'
    const result=study.command('review',{kind:mistake?'mistake':'card',category,front:last.question,
      back:last.answer,due:dayAt(study.clock(),1)})
    return result.error||'已将上一轮问答保存到'+(mistake?'错题本':'知识卡片')+'，明天复习。请核对答案。'
  }
  if(/^(?:考考我(?:昨天学的内容|昨天的知识点|今天的知识点)?|开始复习|复习(?:错题|知识卡片))$/.test(plain)){
    const v=study.command('view')
    if(v.error)return v.error
    const yesterday=dayAt(v.now,-1),kind=plain.includes('错题')?'mistake':plain.includes('卡片')?'card':null
    const item=v.reviews.find(r=>(!kind||r.kind===kind)&&(plain.includes('昨天')?r.created===yesterday:
      plain.includes('今天')?r.created===v.today:r.due<=v.today)&&r.reviewed!==v.today)
    if(!item)return '没有符合条件的待复习条目。可以在学习助手里添加错题或知识卡片。'
    session.quiz={id:item.id,due:item.due}
    return '来试试这道题：'+item.front+'。想好后说“查看答案”。'
  }
  if(previous&&/^(?:查看答案|显示答案|公布答案|记住了|掌握了|没记住|忘了)$/.test(plain)){
    const v=study.command('view')
    if(v.error)return v.error
    const item=v.reviews.find(r=>r.id===previous.id&&r.due===previous.due)
    if(!item)return '复习记录已变化，请重新抽查。'
    if(plain.endsWith('答案')){
      session.quiz={...previous,revealed:true}
      return '参考答案：'+item.back+'。请自评“记住了”或“没记住”。'
    }
    if(!previous.revealed){session.quiz=previous;return '请先说“查看答案”再自评。'}
    const result=study.command('grade',{id:item.id,due:item.due,known:['记住了','掌握了'].includes(plain)})
    return result.error||'已记录，下次复习日期是 '+result.reviews.find(r=>r.id===item.id).due+'。'
  }
  const timer=/^(?:开始|开启|启动)(?:专注(?:学习|计时)?|番茄钟)(?:(半小时)|(\d+|[零〇一二两三四五六七八九十百]+)(?:分钟|分))?$/.exec(plain)
  if(timer){
    const minutes=number(timer[1]||timer[2])
    return study.command('start',{minutes}).error||'已开始 '+minutes+' 分钟专注，到点提醒你休息。'
  }
  const change=/^(暂停|继续|恢复|结束|停止)(?:专注(?:学习|计时)?|番茄钟)$/.exec(plain)
  if(change){
    const action={暂停:'pause',继续:'resume',恢复:'resume',结束:'end',停止:'end'}[change[1]]
    const v=study.command(action)
    return v.error||{pause:'专注已暂停。',resume:'继续专注吧。',end:'本轮已结束，今天已专注'+length(v.week.at(-1).ms)+'。'}[action]
  }
  if(/^(?:我?今天我?(?:一共)?(?:学习|学|专注)(?:了)?(?:多久|多长时间|多少分钟)|(?:查询|查看)?今天的?(?:学习|专注)时长)$/.test(plain)){
    const v=study.command('view')
    return v.error||'今天已专注 '+length(v.week.at(-1).ms)+'，完成 '+v.week.at(-1).done+' 项任务。'
  }
  if(/^(?:查看|查询)?(?:本周|最近七天|近七天)(?:的)?学习周报$|^学习周报$/.test(plain)){
    const v=study.command('view')
    return v.error||'最近七天共专注 '+length(v.week.reduce((s,d)=>s+d.ms,0))+'，连续打卡 '+v.streak+' 天。'
  }
  const task=/^(?:添加|新建|新增|记录)(今天|明天|后天)?的?(?:学习)?任务[：:，,\s]*(.+)$/.exec(q)
  if(task){
    const title=task[2].trim(),day=dayAt(study.clock(),{今天:0,明天:1,后天:2}[task[1]]||0)
    return study.command('task',{title,plan:day,due:day}).error||'已添加'+(task[1]||'今天')+'的任务：'+title+'。'
  }
  const done=/^(?:完成|打卡)(?:学习)?任务[：:，,\s]*(.+)$/.exec(q)
  if(done){
    const v=study.command('view')
    if(v.error)return v.error
    const matches=v.tasks.filter(t=>!t.done&&t.title===done[1].trim())
    if(matches.length!==1)return '没有找到唯一匹配的未完成任务，请在学习面板核对。'
    return study.command('done',{id:matches[0].id,done:true}).error||'已打卡：'+matches[0].title+'。'
  }
  const query=/^(?:查看|查询)?(今天|明天)(?:的)?(?:学习)?任务(?:有哪些|是什么)?$/.exec(plain)
  if(query){
    const v=study.command('view')
    if(v.error)return v.error
    const day=dayAt(v.now,query[1]==='明天'?1:0)
    const list=v.tasks.filter(t=>!t.done&&(t.plan===day||day===v.today&&t.plan<day))
    return list.length?query[1]+'待办 '+list.length+' 项：'+list.slice(0,5).map(t=>t.title).join('、')+'。':query[1]+'没有待办任务。'
  }
}
module.exports={command,tutor}
