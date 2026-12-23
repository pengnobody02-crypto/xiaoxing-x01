'use strict'
const path=require('node:path')
const {DatabaseSync}=require('node:sqlite')
const pad=n=>String(n).padStart(2,'0')
function dayAt(time,offset=0){
  const d=new Date(time)
  d.setDate(d.getDate()+offset)
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
}
class InputError extends Error{}
function check(ok,message='请检查输入内容。'){
  if(!ok)throw new InputError(message)
}
function date(s){
  check(typeof s==='string'&&/^(?:19|20|21)\d\d-\d\d-\d\d$/.test(s)&&dayAt(s+'T12:00:00')===s,'请检查日期。')
  return s
}
function field(value,length){
  check(typeof value==='string'&&value.trim()&&value.trim().length<=length,'请填写内容，最多 '+length+' 字。')
  return value.trim()
}
function key(id){
  check(Number.isSafeInteger(id)&&id>0)
  return id
}
const warning='学习库读写失败，已暂停学习功能。请退出后检查 data/study.sqlite。'
class Study{
  constructor(base,notify=()=>{},clock=Date.now){
    this.clock=clock;this.notify=notify
    try{
      const db=this.db=new DatabaseSync(path.join(base,'study.sqlite'))
      db.exec('PRAGMA busy_timeout=1000')
      db.exec(
        'CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,plan TEXT NOT NULL,due TEXT NOT NULL,done TEXT);'+
        'CREATE TABLE IF NOT EXISTS reviews(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,category TEXT NOT NULL,'+
        'front TEXT NOT NULL,back TEXT NOT NULL,created TEXT NOT NULL,due TEXT NOT NULL,level INTEGER DEFAULT 0,reviewed TEXT);'+
        'CREATE TABLE IF NOT EXISTS days(day TEXT PRIMARY KEY,ms INTEGER NOT NULL);'+
        'CREATE TABLE IF NOT EXISTS timer(id INTEGER PRIMARY KEY CHECK(id=1),total INTEGER,used INTEGER,since INTEGER);'+
        'INSERT OR IGNORE INTO timer VALUES(1,0,0,NULL);'+
        // Never count the gap since a crash or a previous launch.
        'UPDATE timer SET since=NULL WHERE since IS NOT NULL;')
      this.running=false
    }catch{this.fail()}
  }
  fail(){
    this.disabled=true;this.running=false
    try{this.db?.close()}catch{}
  }
  get(sql,...values){return this.db.prepare(sql).get(...values)}
  all(sql,...values){return this.db.prepare(sql).all(...values)}
  run(sql,...values){return this.db.prepare(sql).run(...values)}
  timer(){return this.get('SELECT total,used,since FROM timer WHERE id=1')}
  // Credit elapsed time exactly once, including when a session spans local midnight.
  settle(now){
    const t=this.timer()
    if(t.since===null)return
    if(now<t.since||now-t.since>90000){
      this.run('UPDATE timer SET since=NULL')
      return 'paused'
    }
    const end=Math.min(now,t.since+t.total-t.used)
    for(let start=t.since;start<end;){
      const d=new Date(start)
      const next=Math.min(end,d.setHours(24,0,0,0))
      this.run('INSERT INTO days VALUES(?,?) ON CONFLICT(day) DO UPDATE SET ms=ms+excluded.ms',dayAt(start),next-start)
      start=next
    }
    const used=t.used+end-t.since
    if(used===t.total){
      this.run('UPDATE timer SET total=0,used=0,since=NULL')
      return 'complete'
    }
    this.run('UPDATE timer SET used=?,since=?',used,now)
  }
  snapshot(now){
    const today=dayAt(now)
    const tasks=this.all('SELECT * FROM tasks ORDER BY done IS NOT NULL,due,plan,id DESC')
    const checks=new Set(tasks.map(t=>t.done).filter(Boolean))
    let streak=0
    for(let i=checks.has(today)?0:1;checks.has(dayAt(now,-i));i++)streak++
    const days=this.all('SELECT * FROM days WHERE day BETWEEN ? AND ?',dayAt(now,-6),today)
    const week=Array.from({length:7},(_,i)=>{
      const day=dayAt(now,i-6)
      return {day,ms:days.find(d=>d.day===day)?.ms||0,done:tasks.filter(t=>t.done===day).length}
    })
    const reviews=this.all('SELECT * FROM reviews ORDER BY due,id DESC')
    return {today,now,tomorrow:dayAt(now,1),tasks,week,streak,reviews,timer:this.timer()}
  }
  change(op,d,now){
    const t=this.timer()
    switch(op){
      case 'view':case 'tick':return
      case 'task':{
        const title=field(d.title,100),plan=date(d.plan),due=date(d.due)
        check(due>=plan,'截止日期不能早于计划日期。')
        if(d.id!==undefined)check(this.run('UPDATE tasks SET title=?,plan=?,due=? WHERE id=?',title,plan,due,key(d.id)).changes)
        else this.run('INSERT INTO tasks(title,plan,due) VALUES(?,?,?)',title,plan,due)
        return
      }
      case 'done':
        check(typeof d.done==='boolean')
        check(this.run('UPDATE tasks SET done=? WHERE id=? AND (done IS NULL)=?',d.done?dayAt(now):null,key(d.id),+d.done).changes,'任务状态已更新，请刷新。')
        return
      case 'removeTask':check(this.run('DELETE FROM tasks WHERE id=?',key(d.id)).changes);return
      case 'review':{
        check(d.kind==='mistake'||d.kind==='card')
        const category=field(d.category,36),front=field(d.front,1500),back=field(d.back,8000),due=date(d.due)
        if(d.id!==undefined){
          check(this.run('UPDATE reviews SET category=?,front=?,back=?,due=? WHERE id=? AND kind=?',
            category,front,back,due,key(d.id),d.kind).changes,'这条记录已不存在。')
        }else this.run('INSERT INTO reviews(kind,category,front,back,created,due) VALUES(?,?,?,?,?,?)',
          d.kind,category,front,back,dayAt(now),due)
        return
      }
      case 'removeReview':check(this.run('DELETE FROM reviews WHERE id=?',key(d.id)).changes);return
      case 'grade':{
        const record=this.get('SELECT * FROM reviews WHERE id=?',key(d.id))
        check(record&&typeof d.known==='boolean'&&record.due===d.due,'复习进度有变化，请重新查看。')
        const intervals=[1,3,7,14,30]
        const today=dayAt(now)
        check(record.reviewed!==today,'今天已经评过了，仍可查看答案。')
        const level=d.known?Math.min(record.level+1,intervals.length-1):0
        this.run('UPDATE reviews SET level=?,reviewed=?,due=? WHERE id=?',level,today,dayAt(now,intervals[level]),d.id)
        return
      }
      case 'start':
        check(!t.total,'已有专注计时，请先继续或结束。')
        check(Number.isInteger(d.minutes)&&d.minutes>=1&&d.minutes<=180,'专注时长请设为 1 到 180 分钟的整数。')
        this.run('UPDATE timer SET total=?,used=0,since=?',d.minutes*60000,now);return
      case 'pause':
        check(t.since!==null,'当前没有进行中的专注。')
        this.run('UPDATE timer SET since=NULL');return
      case 'resume':
        check(t.total&&t.since===null,'当前没有暂停的专注。')
        this.run('UPDATE timer SET since=?',now);return
      case 'end':
        check(t.total,'当前没有专注计时。')
        this.run('UPDATE timer SET total=0,used=0,since=NULL');return
      default:throw new InputError('不支持的学习操作。')
    }
  }
  command(op,data){
    if(this.disabled)return {error:warning}
    const now=this.clock()
    try{
      this.db.exec('BEGIN IMMEDIATE')
      const event=this.settle(now)
      let error
      try{this.change(op,data||{},now)}
      catch(e){if(e instanceof InputError)error=e.message;else throw e}
      const timer=this.timer()
      this.db.exec('COMMIT')
      this.running=timer.since!==null
      this.deadline=this.running?timer.since+timer.total-timer.used:0
      if(event||(!error&&op!=='view'&&op!=='tick'))this.notify({event,timer})
      if(op==='tick')return
      return {...this.snapshot(now),error}
    }catch{
      try{this.db.exec('ROLLBACK')}catch{}
      this.fail()
      this.notify({error:warning})
      return {error:warning}
    }
  }
  tick(){
    if(!this.running)return
    const now=this.clock()
    if(!this.next||now>=this.next||this.next-now>10000){
      this.command('tick')
      this.next=now+10000
    }else{
      const t=this.deadline
      if(t&&now>=t)this.command('tick')
    }
  }
  pause(){if(this.running)this.command('pause')}
  close(){
    if(this.disabled)return
    this.pause()
    if(!this.disabled)this.db.close()
    this.disabled=true
  }
}
module.exports={Study,dayAt}
