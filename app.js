'use strict'
const $ = id => document.getElementById(id)
const paths = {
 board:'M3 3h18v18H3z M3 12h18 M12 3v18 M5 5h5v5H5z M14 14h5v5h-5z',
 book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
 chart:'M4 20v-7m8 7V4m8 16V9',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.1',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 restart:'M3 4v6h6M3 10a9 9 0 1 1 1 7', right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',
 flip:'M3 9l4-4 4 4M7 5v14m6-4 4 4 4-4M17 19V5',
 target:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.2',
 medal:'M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M7 14 5 22l7-3 7 3-2-8',
 bulb:'M9 18c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9zM10 22h4',
 eye:'M2 12Q12-4 22 12 12 28 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 branch:'M6 3v18M6 15q12 0 12-10m-4 4 4-5 4 5',shuffle:'M3 6h3c6 0 6 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
 close:'M5 5l14 14M5 19 19 5'
}
const icon = name => '<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
document.body.insertAdjacentHTML('afterbegin',pieces)
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)))
const tabs=[...document.querySelectorAll('.tabs button')]
const key='naqla.v2'
try{
 if(!localStorage.getItem(key)){
  const prev=localStorage.getItem('naqla.v1')
  if(prev)localStorage.setItem('naqla.backup.v1',prev)
 }
}catch{}
let s={days:{},goal:5,session:null,partial:false,c:0,l:0,p:10,mode:0,flip:false,guide:true,errors:0,helped:false,results:{}}
try{
 const saved=JSON.parse(localStorage.getItem(key)||localStorage.getItem('naqla.v1'))
 if(saved && courses[saved.c]?.lines[saved.l]?.moves.length>=saved.p && saved.p>=0 && [0,1,2].includes(saved.mode) && saved.results) Object.assign(s,saved)
 else {
  const prior=JSON.parse(localStorage.getItem('fried46-v1')||'{}')
  for(const [i,v] of Object.entries(prior)) s.results['0-'+i]={clean:v.clean||0,wrong:v.wrong||0}
 }
}catch{}
if(s.lineId){
 const c=courses.findIndex(course=>course.lines.some(l=>l.id===s.lineId))
 if(c>=0){s.c=c;s.l=courses[c].lines.findIndex(l=>l.id===s.lineId)}
 else Object.assign(s,{p:0,mode:0,session:null})
}
for(const [ci,c] of courses.entries())for(const [li,l] of c.lines.entries()){
 const old=ci+'-'+li
 if(s.results[old]){s.results[l.id]??=s.results[old];delete s.results[old]}
}
for(const d of Object.values(s.days)){
 d.ids=[...new Set((d.ids||[]).map(k=>{
  const [ci,li]=k.split('-');return courses[ci]?.lines[li]?.id||k
 }))]
}
const course=()=>courses[s.c], line=()=>course().lines[s.l], side=()=>Number(course().black)
const id=()=>line().id
const done=()=>s.p>=line().moves.length
const result=()=>s.results[id()]??={clean:0,wrong:0}
const sq=i=>'abcdefgh'[i%8]+(8-(i>>3))
const view=i=>s.flip?63-i:i
const labels={p:'البيدق',n:'الحصان',b:'الفيل',r:'الرخ',k:'الملك',q:'الوزير'}
const color=i=>i%2?'الأسود':'الأبيض'
const bdi=t=>'<bdi dir="ltr">'+t+'</bdi>'
let hintLevel=0,moveStart=Date.now(),showThreats=false
let selected=-1,hint=false,notice=''
function action(i){
 const l=line(),[a,b]=l.coords[i],m=l.moves[i]
 if(m.startsWith('O-O'))return 'التبييت جهة '+(m.startsWith('O-O-O')?'الوزير':'الملك')
 return labels[l.boards[i][a].toLowerCase()]+' من '+bdi(sq(a))+' إلى '+bdi(sq(b))
}
function draw(){
 const l=line(),board=l.boards[s.p],last=l.coords[s.p-1]||[]
 paint(board,last,s.flip,selected)
 $('arrow').innerHTML=''
 if(!done()&&(s.mode===0?s.guide:hint&&s.mode===1)){
  $('arrow').innerHTML=arrowShape(...l.coords[s.p],s.flip,'#35db8c')
 }
 if(hintLevel===2&&!done())$('board').children[view(l.coords[s.p][0])].classList.add('selected')
 if($('visionHost').firstElementChild?.open&&!s.mode)$('arrow').innerHTML+=vision(new Chess(l.fens[s.p]),s.flip)
 if(showThreats&&s.mode===0)$('arrow').innerHTML+=threats(new Chess(l.fens[s.p]),s.flip)
}
function paint(board,last,flipped,selected){
 const view=i=>flipped?63-i:i
 $('board').innerHTML=Array.from({length:64},(_,i)=>{
  const j=view(i),p=board[j],t=p.toLowerCase(),empty=p==='.',black=p===t
  const cls=[(i+(i>>3))%2?'dark':'',last.includes(j)?'last':'',selected===j?'selected':''].join(' ')
  const name=empty?'':labels[t]+' '+color(+black)
  return `<button data-square="${j}" aria-label="${sq(j)} ${name}" class="${cls}">${empty?'':'<svg viewBox="0 0 40 40"><use href="#'+(black?'b':'w')+t+'"/></svg>'}${i%8===0?'<small>'+sq(j)[1]+'</small>':''}${i>=56?'<small class="file">'+sq(j)[0]+'</small>':''}</button>`
 }).join('')
}
function render(){
 if(lab)return
 const l=line(),end=done(),learn=!s.mode,show=learn||end,exam=s.mode===2
 hydrate(l)
 courseDetail(s.c)
 s.lineId=l.id
 $('title').textContent=exam&&!end?'اختبار الذاكرة':course().name
 $('english').textContent=course().en
 tabs.forEach((b,i)=>{b.classList.toggle('active',s.mode===i);b.setAttribute('aria-pressed',s.mode===i)})
 renderStudyHeader()
 if(exam&&!end){$('english').textContent='';$('lineLabel').textContent='استرجاع المسار المحدّد'}
 $('visionHost').hidden=!!s.mode
 $('extra').hidden=exam&&!end
 $('endPlan').hidden=!end
 if(end){
  const g=new Chess(l.fens[s.p])
  $('endPlan').innerHTML=positionSummary(g)+'<div id="endCandidates"></div>'
  if(!g.isGameOver())evaluateAt(g,$('endCandidates'),m=>openGame([...l.moves,m]))
 }
 $('star').textContent=s.favorites?.includes(l.id)?'★':'☆'
 $('evidence').textContent=exam&&!end?'استرجع النقلات بالترتيب':(l.sample?'مثال من مباراة':l.refLength===l.moves.length?'مرجع افتتاح':'مثال تدريبي')+' · اختياري · قوّة النقلات غير مؤكّدة'
 $('evalText').requestId=null;$('evalText').textContent=''
 $('line').value=s.l
 $('turn').textContent=end?'اكتمل المسار':'دور '+color(s.p)
 $('turn').className=s.p%2?'black':''
 $('counter').textContent=s.p+' من '+l.moves.length+' نقلة'
 $('progress').max=l.moves.length
 $('progress').value=s.p
 $('action').innerHTML=end?(learn?'أحسنت، راجع المسار من ذاكرتك':s.errors||s.helped?'أكملت المسار، جرّبه دون مساعدة':'أحسنت! مسار بلا أخطاء'):learn||hint?action(s.p):'العب نقلة '+color(side())
 $('san').textContent=!end&&(learn||hint)?l.moves[s.p]:''
 $('reason').innerHTML=notice||(end?(learn?'انتقل إلى التدريب لتلعب بقطع '+color(side())+'.':'عدد الأخطاء في هذه الجولة '+s.errors):learn||hint?reason(s.p):'اختر القطعة ثم اضغط على المربع المقصود. سيلعب الخصم تلقائيًا.')
 $('cue').parentElement.hidden=!show
 $('cue').textContent=!show?'':s.c===0?'قبل ما تقرّب عالملك، عدّ مين عم يحمي f7 وشوف إذا طريق الفيل مفتوح.':l.hint||l.plan||course().cue
 $('guide').hidden=!learn||end
 $('guide').innerHTML=icon('eye')+(s.guide?'إخفاء السهم':'إظهار السهم')
 $('moves').innerHTML=l.moves.slice(0,show?undefined:s.p).map((m,i)=>(i%2?'':'<small>'+(i/2+1)+'.</small>')+`<button data-step="${i}" class="${i===s.p?'current':i>s.p?'future':''}" ${learn?'':'disabled'}>${m}</button>`).join('')||'—'
 const focus=$('moves').querySelector('.current')||$('moves').lastElementChild
 if(focus)$('moves').scrollTop+=focus.getBoundingClientRect().top-$('moves').getBoundingClientRect().top-40
 $('prev').hidden=!learn
 $('prev').disabled=!s.p
 $('next').disabled=false
 $('next').innerHTML=end?(s.session?'متابعة الاختبار':learn?'ابدأ التدريب':'المسار التالي'):learn?'التالي'+icon('left'):exam?'كشف الحلّ':'تلميح '+Math.min(3,hintLevel+1)+'/3'+icon('bulb')
 $('branch').hidden=!learn
 $('details').hidden=!show
 if(!show){$('details').open=false;$('story').replaceChildren()}
 if($('details').open)renderStory()
 draw()
 try{localStorage.setItem(key,JSON.stringify(s));$('save').textContent='يُحفظ تقدّمك تلقائيًا على هذا المتصفح'}catch{$('save').textContent='الحفظ المحلي غير متاح في هذا المتصفح'}
}
function jump(p){moveStart=Date.now();hintLevel=0;s.p=p;hint=false;selected=-1;notice='';render()}
function start(c=s.c,l=s.l,mode=s.mode,partial=false,session=null){
 closeLab();Object.assign(s,{c,l,mode,errors:0,helped:false,flip:courses[c].black,partial,session})
 jump(partial?critical():mode?side():0)
}
function advance(){
 if(s.mode)recordSkill('recall',posKey(new Chess(line().fens[s.p])),true,hintLevel,Date.now()-moveStart,{c:s.c,l:s.l,p:s.p})
 s.p++
 if(s.mode){recordMove(true);if(!done())s.p++}
 if(done())finishLine()
 jump(s.p)
}
$('board').onclick=e=>{
 if(lab)return labClick(e)
 const cell=e.target.closest('button')
 if(!cell||done())return
 const i=+cell.dataset.square,p=line().boards[s.p][i]
 if(p!=='.'&&(p===p.toLowerCase())===Boolean(s.p%2)){
  selected=selected===i?-1:i
  draw();return
 }
 if(selected<0)return
 const [a,b]=line().coords[s.p]
 if(selected===a&&i===b&&!line().moves[s.p].includes('='))return advance()
 const game=new Chess(line().fens[s.p]),m=legalClick(game,selected,i)
 selected=-1
 if(!m){notice='هالحركة مو قانونية بهالوضع.';render();return}
 if(m.san===line().moves[s.p])return advance()
 const alt=matchingLines().find(x=>x.l.moves[x.p]===m.san)
 if(alt&&s.mode!==2){
  if(alt.p!==s.p||line().moves.slice(0,s.p).join()!==alt.l.moves.slice(0,alt.p).join())s.partial=true
  s.l=alt.i;s.p=alt.p
  advance();return
 }
 if(s.mode===2){
  s.errors++;result().wrong=(result().wrong||0)+1;recordMove(false)
  recordSkill('recall',posKey(game),false,hintLevel,Date.now()-moveStart,{c:s.c,l:s.l,p:s.p})
  notice='نقلة قانونية، بس الاختبار عم يطلب المسار اللي اخترته.'
 }else{
  if(s.mode)s.helped=true
  notice='نقلة قانونية خارج هالمسار. ما حسبناها غلط. <button id="exploreMove">جرّبها بالتحليل</button>'
 }
 render()
 if($('exploreMove')){
  const played=[...line().moves.slice(0,s.p),m.san]
  $('exploreMove').onclick=()=>openGame(played)
  const target=$('exploreMove')
  engineAt(posKey(game)).then(r=>{
   if(!target.isConnected)return
   const row=r?.lines.find(x=>x.uci===m.lan)
   if(row)target.before('تقييم الأبيض بعمق '+row.depth+' ',Object.assign(document.createElement('bdi'),{textContent:row.cp!=null?(row.cp/100).toFixed(2):'M'+row.mate}),r.stable?'':' · غير مستقر')
  })
 }
}
$('next').onclick=()=>{
 if(done()&&s.session)return nextQuestion()
 if(done())return s.mode?start(s.c,(s.l+1)%course().lines.length):start(s.c,s.l,1)
 if(!s.mode)return advance()
 if(s.mode===1){s.helped=true;hintLevel=Math.min(3,hintLevel+1);hint=hintLevel===3;notice=hint?'':coachHint(line(),s.p,hintLevel);render()}
 else reveal()
}
$('prev').onclick=()=>jump(Math.max(0,s.p-1))
$('restart').onclick=()=>lab?lab.reset():start(s.c,s.l,s.mode,s.partial,s.session)
$('flip').onclick=()=>{if(lab){lab.flip=!lab.flip;return paintLab()}s.flip=!s.flip;render()}
$('guide').onclick=()=>{s.guide=!s.guide;render()}
$('line').onchange=e=>start(s.c,+e.target.value)
$('branch').onclick=()=>jump(critical())
$('random').onclick=()=>start(s.c,(s.l+1+Math.floor(Math.random()*(course().lines.length-1)))%course().lines.length)
tabs.forEach((b,i)=>b.onclick=()=>{if(s.mode!==i)start(s.c,s.l,i)})
$('moves').onclick=$('story').onclick=e=>{
 const b=e.target.closest('[data-step]')
 if(!b||!b.hasAttribute("data-step")||s.mode&&!done())return
 s.mode=0;s.session=null;s.partial=false;jump(+b.dataset.step)
 if($('story').contains(b)||e.currentTarget===$('story'))$('board').scrollIntoView({block:'center'})
}
const modal=document.querySelector('dialog')
function openModal(title,html){
 $('modalTitle').textContent=title;$('content').innerHTML=html;modal.showModal();modal.scrollTop=0
}
$('close').onclick=()=>modal.close()
$('home').onclick=()=>window.scrollTo({top:0,behavior:'smooth'})
$('help').onclick=()=>openModal('كيف تتعلّم؟','<h3>١ · تعلّم</h3><p>اقرأ الفكرة واتبع السهم. اضغط على رمز النقلة لترى الوضع قبلها، أو استخدم السابق والتالي. زر السهم الدائري يعيدك للبداية.</p><h3>٢ · تدرّب</h3><p>اختر القطعة ثم وجهتها. للتبييت حرّك الملك مربعين. إذا نسيت النقلة، اطلب تلميحًا.</p><h3>٣ · اختبر نفسك</h3><p>العب المسار من الذاكرة دون تلميحات. قد تكون هناك نقلات أخرى سليمة خارج هذا المسار.</p><h3>رموز الشطرنج</h3><p dir="rtl">K ملك · Q وزير · R رخ · B فيل · N حصان · × أخذ · + كش · # مات · O-O تبييت قصير</p><p>النقلات بالاستعانة بـ <a href="https://github.com/lichess-org/chess-openings">Lichess</a>، والقطع من Cburnett وRfc1394 بتعديل shaack وفق <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>')
