'use strict'
const syllabus=[0,11,12,13,14,7,15,16,17,18]
const extras=[1,2,3,4,5,6,8,9,10]
const all=[...syllabus,...extras].flatMap(c=>courses[c].lines.map((l,i)=>({c,i,k:c+'-'+i,l})))
const statusOf=x=>s.results[x.l.id]||{}
const finished=x=>statusOf(x).finished||statusOf(x).clean
const mastered=x=>memoryMastered('line',x.l.id)
const inCourse=c=>all.filter(x=>x.c===c)
function matchingLines(){
 hydrate(line())
 const current=posKey(new Chess(line().fens[s.p]))
 const results=[]
 for(const x of inCourse(s.c)){
  if(x.i===s.l)continue
  hydrate(x.l)
  const p=x.l.fens.findIndex((f,i)=>i<x.l.moves.length&&f.split(' ').slice(0,4).join(' ')===current)
  if(p>=0)results.push({...x,p})
 }
 return results
}
$('options').onclick=e=>{
 const b=e.target.closest('[data-alt]')
 if(!b||s.mode)return
 s.l=Number(b.dataset.alt)
 jump(Number(b.dataset.p))
}
const dateKey=(offset=0)=>{
 const d=new Date();d.setDate(d.getDate()+offset)
 return [d.getFullYear(),... [d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0'))].join('-')
}
const emptyDay=()=>({ids:[],right:0,wrong:0,tests:0,passed:0})
const day=()=>s.days[dateKey()]??=emptyDay()
const due=x=>finished(x)&&(!statusOf(x).due||statusOf(x).due<=dateKey())
function critical(){
 const l=line()
 let p=l.point??(s.c?l.fork:['Traxler','Ponziani-Steinitz'].includes(l.group)?8:10)
 if(p%2!==side())p++
 return p<l.moves.length?p:p-2
}
function recordMove(ok){
 day()[ok?'right':'wrong']++
 if(!ok){result().due=dateKey();result().stage=0;result().miss=s.p}
}
function finishLine(){
 const r=result(),d=day(),pass=!s.errors&&!s.helped
 if(!s.partial)r.finished=true
 if(!d.ids.includes(id()))d.ids.push(id())
 if(!s.mode)return
 if(s.mode===2){d.tests++;if(pass)d.passed++}
 if(!s.partial&&s.mode===2)recordSkill('line',line().id,pass,s.helped?3:0,null,{c:s.c,l:s.l})
 if(pass&&!s.partial)r.clean=(r.clean||0)+1
 if(pass){
  if(r.last!==dateKey()||!r.stage)r.stage=Math.min(5,(r.stage||0)+1)
  r.last=dateKey()
  r.due=dateKey([1,3,7,14,30][r.stage-1])
  delete r.miss
 }else{r.stage=0;r.due=dateKey()}
}
function renderStudyHeader(){
 const choices=new Map()
 if(!s.mode&&!done())for(const x of matchingLines()){
  const m=x.l.moves[x.p]
  if(m!==line().moves[s.p]&&!choices.has(m))choices.set(m,x)
 }
 $('options').hidden=!choices.size
 $('options').innerHTML=choices.size?'جرّب فرعًا آخر من هنا '+[...choices].map(([m,i])=>'<button dir="ltr" data-alt="'+i.i+'" data-p="'+i.p+'">'+m+'</button>').join(''):''
 const d=s.days[dateKey()]||emptyDay()
 $('today').innerHTML=icon('chart')+'هدف اليوم '+bdi(d.ids.length+' / '+s.goal)
 $('review').innerHTML=icon('shuffle')+'مراجعة اليوم · '+memoryDue().length
 const entries=inCourse(s.c),hide=s.mode===2&&!done()
 $('lineLabel').textContent=s.session?'اختبار عشوائي · '+(s.session.n+1)+' من '+s.session.list.length+' · مسار '+(s.l+1):
 (s.partial?'موقف حاسم':'المسارات المكتملة')+' · '+entries.filter(finished).length+' من '+entries.length
 $('line').hidden=hide
 $('browse').hidden=hide
 $('line').innerHTML=hide?'':entries.map(x=>'<option value="'+x.i+'">'+(mastered(x)?'★ ':finished(x)?'✓ ':'')+(x.l.group&&!x.l.sample?x.l.group+' · ':'')+x.l.name+'</option>').join('')
 $('drillTools').hidden=!!s.mode&&!done()
 $('random').hidden=!!s.session
 $('restart').disabled=!!s.session&&done()
 $('english').textContent=course().en+' · '+(syllabus.includes(s.c)?'1500+':'BONUS')
}
function grade(c,l){
 const [easy,attack]=l?.rating||c.rating
 return 'سهولة التعلّم '+bdi(easy+'/5')+'　الهجوم '+bdi(attack+'/5')
}
function plan(){
 const c=course(),l=line()
 const source=!course().loaded?'تفاصيل المصدر مو محمّلة.':l.sample?'من مباريات <a href="https://www.pgnmentor.com/files.html">PGN Mentor</a> · '+l.source+'<br>ظهر أول '+l.depth+' نصف نقلة في '+l.sample+' مباراة ضمن العيّنة. التكملة مثال من اللعب الفعلي.':
 l.source?'مرجع <a href="https://github.com/lichess-org/chess-openings">Lichess</a> · '+l.source+(l.refLength<l.moves.length?'، ثم تكملة تدريبية بعد '+l.refLength+' نصف نقلة.':''):
 !s.c?'المجموعة الأصلية لهجوم الكبد المقلي وردود دفاع الحصانين. بعض الخطوط تعرض أخطاء الخصم.':'مسار تدريبي من المكتبة الأولى.'
 return '<h3>'+c.name+' · '+l.name+'</h3><div class="grades">'+grade(c,l)+'</div><p>'+c.cue+'</p><p>'+(s.c===0?'راقب طريق الفيل باتجاه f7 قبل أي تضحية.':l.story||l.plan||l.notes?.join(' ')||'')+'</p>'+
 '<h3>توقّف وفكّر</h3><p>بعد '+bdi(l.moves[critical()-1]||'—')+'، ما ردّ '+color(side())+'؟</p><p>'+(s.c===0?'احسب الردود القانونية على الكش.':l.warning||c.warning||l.hint||l.notes?.[2]||'افحص الكش والأخذ والتهديد قبل نقل القطعة.')+'</p>'+
 '<button class="primary" data-do="drill">جرّب الموقف الآن</button><h3>مصدر المسار</h3><p>'+(l.eco?l.eco+' · ':'')+source+'</p><small>درجات السهولة والهجوم تقديرية للتعلّم. المسارات أمثلة ولا تضمن أفضل نقلة في كل وضع.</small>'
}
function renderStory(){
 if(s.mode&&!done()){$('story').innerHTML='';return}
 $('story').innerHTML=plan()+line().moves.map((m,i)=>`<button data-step="${i}">${i+1} · ${color(i)} ${bdi(m)} — ${action(i)}</button><p>${reason(i)}</p>`).join('')
}
$('details').ontoggle=()=>{if($('details').open)renderStory()}
function folder(c){
 const course=courses[c],list=inCourse(c),n=list.filter(finished).length
 return `<button class="course" data-folder="${c}"><span>${course.name}<small>${course.en}</small><small>${grade(course)}</small></span><span>${bdi(n+' / '+list.length)}<progress value="${n}" max="${list.length}"></progress></span></button>`
}
function library(){
 openModal('مكتبة الافتتاحيات','<p>مكتبة اختيارية · الأمثلة غير معتمدة كتوصيات · ٥٤٦ مسارًا. الدرجات تقديرية من خمس نقاط، والأعلى أسهل أو أكثر هجومية.</p><h3>بالأبيض · ٢٥١ مسارًا</h3>'+syllabus.slice(0,5).map(folder).join('')+'<h3>بالأسود · ٢٩٥ مسارًا</h3>'+syllabus.slice(5).map(folder).join('')+'<h3>مكتبة إضافية · ٨١ مسارًا</h3>'+extras.map(folder).join(''))
}
function browse(c){
 courseDetail(c)
 const list=inCourse(c),n=list.filter(finished).length,next=list.find(x=>!finished(x))
 openModal(courses[c].name,`<button data-do="library">← كل الافتتاحيات</button><p>${courses[c].cue}</p><p>مكتمل ${n} من ${list.length} · متقن ${list.filter(mastered).length}</p><div class="row"><button class="primary" data-learn="${(next||list[0]).k}">${next?'تابع التعلّم':'ابدأ من جديد'}</button><button data-test="${c}" ${n?'':'disabled'}>اختبر المكتمل</button></div><input id="search" placeholder="ابحث باسم الفرع أو النقلة" aria-label="بحث"><div id="matches"></div>`)
 courseTools(c);function filter(){
  let last=''
  $('matches').innerHTML=list.filter(x=>(x.l.name+' '+(x.l.group||'')+' '+x.l.moves.join(' ')).toLowerCase().includes($('search').value.toLowerCase().trim())).map(x=>{
   const g=x.l.group||'المسارات الرئيسية',heading=g===last?'':'<h3>'+g+'</h3>'
   last=g
   const r=statusOf(x)
   return heading+`<button class="course" data-learn="${x.k}"><span>${x.i+1}. ${x.l.name}<small dir="ltr">${x.l.moves.slice(Math.max(0,(x.l.point||x.l.fork)-2),(x.l.point||x.l.fork)+3).join(' ')}</small></span><span>${mastered(x)?'★':finished(x)?'✓':'‹'}<small>${r.due||''}</small></span></button>`
  }).join('')||'<p>لا يوجد مسار مطابق.</p>'
 }
 $('search').oninput=filter;filter()
}
function pools(){
 const completed=new Set(courses.map((c,i)=>i).filter(i=>inCourse(i).every(finished)))
 return [
  ['مراجعات مستحقّة',all.filter(due)],
  ['كل المسارات المكتملة',all.filter(finished)],
  ['افتتاحيات أتممت كل مساراتها',all.filter(x=>completed.has(x.c))],
  ['المكتمل من الافتتاح الحالي',inCourse(s.c).filter(finished)],
  ['مواقف أخطأت فيها',all.filter(x=>statusOf(x).miss!=null)],
  ['تحدّي المكتبة الاختياري',all.filter(x=>syllabus.includes(x.c))]
 ]
}
function quiz(){
 openModal('اختبار عشوائي','<p>اختر مجموعة. تتغيّر الأسئلة في كل جولة دون تكرار المسار.</p><div class="row"><label for="length">عدد الأسئلة</label><select id="length"><option>5</option><option>10</option><option>20</option><option value="999">الكل</option></select></div><select id="kind" aria-label="نمط الاختبار"><option value="spot">من الموقف الحاسم</option><option value="full">المسار من البداية</option></select>'+
 pools().map(([name,list],i)=>`<button class="course" data-pool="${i}" ${list.length?'':'disabled'}>${name}<span>${list.length}</span></button>`).join('')+
 '<p>أكمل مسارًا إلى نهايته لتفتحه للمراجعة. إتمام كل مسارات افتتاح يضيفه لاختبار الافتتاحيات المكتملة.</p>')
}
function begin(list,mistakes=false){
 const keys=list.map(x=>x.k)
 for(let i=keys.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));[keys[i],keys[j]]=[keys[j],keys[i]]
 }
 if(!keys.length)return quiz()
 const session={list:keys.slice(0,Number($('length')?.value||5)),partial:$('kind')?.value!=='full',mistakes,n:0,passed:0,failed:[]}
 modal.close();ask(session)
}
function ask(session){
 const [c,i]=session.list[session.n].split('-').map(Number)
 start(c,i,2,session.partial,session)
 if(session.partial&&session.mistakes&&result().miss!=null)jump(result().miss)
 window.scrollTo(0,0)
}
function nextQuestion(){
 const t=s.session
 if(s.errors||s.helped)t.failed.push(s.c+'-'+s.l);else t.passed++
 if(++t.n<t.list.length)return ask(t)
 s.session=null;render()
 openModal('نتيجة الاختبار','<h3>بلا أخطاء '+t.passed+' من '+t.list.length+'</h3><p>أقرب مراجعة ناجحة بعد يوم، ثم ٣ و٧ و١٤ و٣٠ يومًا. الأخطاء تعود اليوم.</p>'+t.failed.map(k=>{const x=all.find(x=>x.k===k);return '<button class="course" data-learn="'+k+'">'+courses[x.c].name+' · '+x.l.name+'</button>'}).join('')+'<button class="primary" data-do="quiz">اختبار آخر</button>')
}
function reveal(){
 s.helped=true;result().miss=s.p;result().due=dateKey();result().stage=0
 hintLevel=3;hint=true;notice='كشفت الحلّ. نفّذ النقلة ثم أكمل من الذاكرة.';render()
}
function stats(){
 const keys=Object.keys(s.days).sort().reverse()
 const active=d=>d&&(d.ids.length||d.right||d.wrong)
 let streak=0,offset=active(s.days[dateKey()])?0:-1
 while(active(s.days[dateKey(offset--)]))streak++
 const core=all.filter(x=>syllabus.includes(x.c))
 const rows=[...new Set([dateKey(),...keys])]
 openModal('تقدّمي اليومي',`<h3>مسارات المكتبة · ${core.filter(finished).length} من 546</h3><progress max="546" value="${core.filter(finished).length}"></progress>
 <p>إتقان المنهج ★ ${core.filter(mastered).length} · كل المكتبة ${all.filter(mastered).length} من ${all.length}</p>
 <p>أيام متتالية ${streak} · مستحقّ الآن ${memoryDue().length}</p>
 <div class="row"><label for="goal">هدف اليوم بالمسارات</label><select id="goal">${[1,3,5,10,15,20].map(n=>'<option '+(s.goal===n?'selected':'')+'>'+n+'</option>').join('')}</select></div>
 <button class="primary" data-do="quiz">ابدأ المراجعة</button>
 <h3>آخر سبعة أيام</h3><div class="week">${Array.from({length:7},(_,i)=>{
 const k=dateKey(i-6),n=s.days[k]?.ids.length||0
 return '<div>'+n+'<i style="height:'+Math.max(3,Math.min(68,68*n/s.goal))+'px"></i>'+k.slice(8)+'</div>'
 }).join('')}</div>
 <table><thead><tr><th>التاريخ</th><th>مسارات</th><th>الدقّة</th><th>نجاح الاختبار</th></tr></thead><tbody>${rows.map(k=>{
 const d=s.days[k]||emptyDay(),n=d.wrong+d.right
 return '<tr><td dir="ltr">'+k+'</td><td>'+d.ids.length+'</td><td>'+(n?Math.round(d.right*100/n)+'%':'—')+'</td><td>'+bdi(d.passed+' / '+d.tests)+'</td></tr>'
 }).join('')}</tbody></table>
 <p>يُحسب كل مسار مرة يوميًا عند بلوغ النهاية، حتى في تدريب المواقف. الدقّة نسبة النقلات الصحيحة في التدريب والاختبار. النجمة للاسترجاع الناجح بمراجعات متباعدة.</p>
 <h3>حسب الافتتاح</h3>${[...syllabus,...extras].map(folder).join('')}`)
 dashboard();$('goal').onchange=e=>{s.goal=Number(e.target.value);try{localStorage.setItem(key,JSON.stringify(s))}catch{}render();stats()}
}
function drill(){modal.close();start(s.c,s.l,1,true);window.scrollTo(0,0)}
$('content').onclick=e=>{
 const b=e.target.closest('button')
 if(!b)return
 const d=b.dataset
 if(d.do)return ({library,quiz,drill})[d.do]()
 if(d.folder!=null)return browse(+d.folder)
 if(d.learn){modal.close();const [c,i]=d.learn.split('-').map(Number);start(c,i,0);window.scrollTo(0,0)}
 if(d.pool!=null)begin(pools()[+d.pool][1],d.pool==='4')
 if(d.test!=null)begin(inCourse(+d.test).filter(finished))
}
$('story').addEventListener('click',e=>{if(e.target.closest('[data-do="drill"]'))drill()})
$('info').onclick=async()=>{await courseDetail(s.c);openModal('الخطة والمستوى',plan())}
$('drill').onclick=drill
$('browse').onclick=()=>browse(s.c)
$('quiz').onclick=$('review').onclick=quiz
$('stats').onclick=$('today').onclick=()=>withCards(stats)
$('library').onclick=$('change').onclick=library
