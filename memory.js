'use strict'
const memoryPrefix='naqla.skill.v1.'
const memoryDay=86400000
const skillNames={line:'مسار كامل',recall:'تذكّر نقلة',recognition:'كشف الفخ',execution:'تنفيذ التكتيك',defense:'الدفاع',strategy:'فهم الوضع',conversion:'متابعة اللعب'}
const skillRecords=new Map()
let memorySaved=true,sessionMinutes=60
try{
 sessionMinutes=Math.min(180,Math.max(10,Number(localStorage.getItem('naqla.minutes'))||60))
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i)
  if(!key?.startsWith(memoryPrefix))continue
  try{
   const r=JSON.parse(localStorage.getItem(key))
   if(r.version===1&&r.context&&Number.isFinite(r.next)&&Object.hasOwn(skillNames,r.skill))skillRecords.set(key,r)
  }catch{memorySaved=false}
 }
}catch{memorySaved=false}
function memoryItem(skill,id){
 return skillRecords.get(memoryPrefix+skill+'.'+id)||{
  version:1,skill,id,attempts:0,correct:0,wrong:0,hints:[0,0,0,0],times:0,ms:0,
  streak:0,ease:2.5,days:0,last:null,next:0,context:{}
 }
}
function memoryMastered(skill,id){return memoryItem(skill,id).streak>=4}
function saveSkill(r,context){
 const k=memoryPrefix+r.skill+'.'+r.id
 const pathId=courses[context.c]?.lines[context.l]?.id
 r.context={...context,pathId}
 skillRecords.set(k,r)
 try{localStorage.setItem(k,JSON.stringify(r))}catch{memorySaved=false}
 return r
}
function queueSkill(skill,id,context){
 const r=memoryItem(skill,id)
 r.next=Date.now()
 return saveSkill(r,context)
}
// SM-2 ease adjustment. Only due, unassisted recalls advance the interval.
function recordSkill(skill,id,ok,hint=0,ms=null,context={}){
 const now=Date.now(),r=memoryItem(skill,id)
 const h=Math.min(3,Math.max(0,Math.round(Number(hint)||0)))
 r.attempts++
 r[ok?'correct':'wrong']++
 r.last=now
 r.hints[h]++
 if(Number.isFinite(ms)&&ms>=0){r.times++;r.ms+=ms}
 const q=!ok?1:h?2:ms>60000?3:ms>20000?4:5
 if(q<3||now>=r.next){
  r.ease=Math.max(1.3,Math.min(3,r.ease+.1-(5-q)*(.08+(5-q)*.02)))
  r.streak=q<3?0:r.streak+1
  r.days=[0,1,6][r.streak]??Math.round(r.days*r.ease)
  r.next=now+(r.days*memoryDay||600000)
 }
 return saveSkill(r,context)
}
function memoryDue(){
 return [...skillRecords.values()].filter(r=>r.next<=Date.now()).sort((a,b)=>a.next-b.next)
}
function runReview(r){
 modal.close()
 const {pathId,p,trap,fen,answer}=r.context
 if(pathId){
  const x=all.find(x=>x.l.id===pathId)
  if(x){
   start(x.c,x.i,2,p!=null)
   if(p!=null)jump(p)
   window.scrollTo(0,0)
   return
  }
 }
 if(trap)return withCards(()=>launchTrap(trap,({recognition:'radar',defense:'escape'})[r.skill]||'punish'))
 if(fen&&r.context.strategy)return understand(fen)
 if(fen&&r.skill==='conversion')return openGame(fen,'engine',r.context.student)
 if(fen)return answer?customExercise(fen,answer):openGame(fen)
 openModal('تعذّرت المراجعة','ما لقينا هالتمرين بالنسخة الحالية.')
}
function dueReviews(){
 const due=memoryDue()
 openModal('مراجعة اليوم','<p>مستحقّ هلّق · '+due.length+'<br>بعد الغلط أو التلميح منرجع بعد عشر دقايق. بعد النجاح منراجع بعد يوم، بعدين ستّة، وبعدها حسب أدائك.</p>'+
  due.slice(0,50).map((r,i)=>'<button class="course" data-review="'+i+'">'+skillNames[r.skill]+'<span>أخطاء · '+r.wrong+'</span></button>').join('')+
  '<button class="primary" data-do="quiz">مجموعات المسارات</button>')
 for(const b of $('content').querySelectorAll('[data-review]'))b.onclick=()=>runReview(due[b.dataset.review])
}
function dashboard(){
 const records=[...skillRecords.values()],due=memoryDue()
 const rows=Object.entries(skillNames).map(([skill,name])=>{
  const list=records.filter(r=>r.skill===skill)
  const sum=k=>list.reduce((v,r)=>v+r[k],0)
  const n=sum('attempts'),t=sum('times')
  return '<tr><td>'+name+'</td><td>'+n+'</td><td>'+(n?Math.round(sum('correct')*100/n)+'%':'—')+'</td><td>'+(t?(sum('ms')/t/1000).toFixed(1):'—')+'</td></tr>'
 })
 const recentErrors=records.filter(r=>r.context.trap&&r.wrong&&!memoryMastered(r.skill,r.id)).sort((a,b)=>b.wrong-a.wrong)
 const masteredTraps=cardsAll.filter(t=>memoryMastered('execution',t.id)&&memoryMastered('recognition',t.id))
 const learning=courses.filter(c=>c.lines.some(l=>memoryItem('line',l.id).attempts))
 const complete=learning.filter(c=>c.lines.every(l=>memoryMastered('line',l.id)))
 const misses=records.filter(r=>r.skill==='execution').reduce((n,r)=>n+r.wrong,0)
 $('content').insertAdjacentHTML('afterbegin',
  '<section><h3>مهاراتك · '+masteredTraps.length+' فخ متقن</h3>'+
  (memorySaved?'':'<p role="alert">تعذّر حفظ أو قراءة بعض النتائج على هالجهاز.</p>')+
  '<p>عم تتدرّب على '+(learning.map(c=>c.name).join('، ')||'—')+' · افتتاحيات متقنة '+complete.length+'</p>'+
  '<p>الإتقان بعد أربع إجابات صحيحة بموعدها من دون مساعدة. للفخ لازم تميّزه وتنفّذه. الدقّة بتشمل الإجابات مع مساعدة.</p>'+
  '<table><thead><tr><th>المهارة</th><th>محاولات</th><th>دقّة</th><th>متوسط بالثواني</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>'+
  '<p>فرص ضاعت · '+misses+'</p><p id="weakPattern"></p>'+
  '<button class="primary" id="dueSkills">مراجعة اليوم · '+due.length+'</button>'+
  '<h3>جلستك المقترحة</h3><label for="minutes">المدّة بالدقايق (١٠–١٨٠)</label><input id="minutes" type="number" min="10" max="180" value="'+sessionMinutes+'"><div id="blocks"></div></section>')
 $('dueSkills').onclick=dueReviews
 $('weakPattern').textContent=[...new Set(recentErrors.map(r=>r.context.motif).filter(Boolean))].slice(0,3).join(' · ')
 function planBlocks(){
  const fresh=cardsAll.filter(t=>!memoryItem('execution',t.id).attempts)
  const tasks=[
   [due.length?'المراجعة المستحقّة':'استرجاع المسار',due.length?2:1,()=>due.length?runReview(due[0]):start(s.c,s.l,2)],
   [fresh.length?'فخ جديد':'تنفيذ',3,()=>launchTrap(pickRandom(fresh.length?fresh:traps).id,'punish')],
   ['رادار الفخاخ',3,()=>launchTrap(recentErrors.find(r=>cardsAll.some(t=>t.id===r.context.trap))?.context.trap||pickRandom(traps).id,'radar')],
   ['دفاع',2,()=>launchTrap(pickRandom(traps).id,'escape')],
   ['متابعة اللعب',2,()=>openGame(line().moves,'engine',side()?'b':'w')]
  ]
  const total=tasks.reduce((n,t)=>n+t[1],0)
  let used=0
  $('blocks').replaceChildren()
  for(const [name,weight,run] of tasks){
   const duration=Math.round(sessionMinutes*(used+weight)/total)-Math.round(sessionMinutes*used/total)
   used+=weight
   const b=document.createElement('button')
   b.className='course';b.textContent=name+' · '+duration+' د'
   b.onclick=()=>{modal.close();run()}
   $('blocks').append(b)
  }
 }
 $('minutes').onchange=e=>{
  sessionMinutes=Math.min(180,Math.max(10,Math.round(Number(e.target.value)||60)))
  e.target.value=sessionMinutes
  try{localStorage.setItem('naqla.minutes',String(sessionMinutes))}catch{memorySaved=false}
  planBlocks()
 }
 planBlocks()
}
