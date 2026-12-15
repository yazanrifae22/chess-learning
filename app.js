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
const key='naqla.v1'
let s={c:0,l:0,p:10,mode:0,flip:false,guide:true,errors:0,helped:false,results:{}}
try{
 const saved=JSON.parse(localStorage.getItem(key))
 if(saved && courses[saved.c]?.lines[saved.l]?.moves.length>=saved.p && saved.p>=0 && [0,1,2].includes(saved.mode) && saved.results) Object.assign(s,saved)
 else {
  const prior=JSON.parse(localStorage.getItem('fried46-v1')||'{}')
  for(const [i,v] of Object.entries(prior)) s.results['0-'+i]={clean:v.clean||0,wrong:v.wrong||0}
 }
}catch{}
const course=()=>courses[s.c], line=()=>course().lines[s.l], side=()=>Number(s.c>5)
const id=()=>s.c+'-'+s.l
const done=()=>s.p>=line().moves.length
const result=()=>s.results[id()]??={clean:0,wrong:0}
const sq=i=>'abcdefgh'[i%8]+(8-(i>>3))
const view=i=>s.flip?63-i:i
const labels={p:'البيدق',n:'الحصان',b:'الفيل',r:'الرخ',k:'الملك',q:'الوزير'}
const color=i=>i%2?'الأسود':'الأبيض'
const bdi=t=>'<bdi dir="ltr">'+t+'</bdi>'
let selected=-1,hint=false,notice=''
function action(i){
 const l=line(),[a,b]=l.coords[i],m=l.moves[i]
 if(m.startsWith('O-O'))return 'التبييت جهة '+(m.startsWith('O-O-O')?'الوزير':'الملك')
 return labels[l.boards[i][a].toLowerCase()]+' من '+bdi(sq(a))+' إلى '+bdi(sq(b))
}
function reason(i){
 const l=line(),m=l.moves[i]
 if(l.reasons.length)return l.reasons[i]
 const note=l.notes[i<6?0:i<12?1:2]
 const extra=m.endsWith('+')?'كشّ، يجب تأمين الملك. ':m.includes('x')?'أخذ على '+bdi(sq(l.coords[i][1]))+'. ':m.startsWith('O-O')?'يبتعد الملك عن الوسط وينشط الرخ. ':''
 return extra+(i%2===side()?'':'خطة '+color(side())+' هنا — ')+note
}
function draw(){
 const l=line(),board=l.boards[s.p],last=l.coords[s.p-1]||[]
 $('board').innerHTML=Array.from({length:64},(_,i)=>{
  const j=view(i),p=board[j],t=p.toLowerCase(),empty=p==='.',black=p===t
  const cls=[(i+(i>>3))%2?'dark':'',last.includes(j)?'last':'',selected===j?'selected':''].join(' ')
  const name=empty?'':labels[t]+' '+color(+black)
  return `<button data-square="${j}" aria-label="${sq(j)} ${name}" class="${cls}">${empty?'':'<svg viewBox="0 0 40 40"><use href="#'+(black?'b':'w')+t+'"/></svg>'}${i%8===0?'<small>'+sq(j)[1]+'</small>':''}${i>=56?'<small class="file">'+sq(j)[0]+'</small>':''}</button>`
 }).join('')
 $('arrow').innerHTML=''
 if(!done()&&(s.mode===0?s.guide:hint&&s.mode===1)){
  const [a,b]=l.coords[s.p].map(view),x=a%8*100+50,y=(a>>3)*100+50
  const dx=b%8*100+50-x,dy=(b>>3)*100+50-y,d=Math.hypot(dx,dy)
  $('arrow').innerHTML=`<g transform="translate(${x} ${y}) rotate(${Math.atan2(dy,dx)*180/Math.PI})" fill="#ffb534"><path d="M22 -8H${d-41}V-22L${d-6} 0 ${d-41} 22V8H22Z"/></g>`
 }
}
function render(){
 const l=line(),end=done(),learn=!s.mode,show=learn||end,exam=s.mode===2
 $('title').textContent=course().name
 $('english').textContent=course().en
 tabs.forEach((b,i)=>{b.classList.toggle('active',s.mode===i);b.setAttribute('aria-pressed',s.mode===i)})
 $('line').innerHTML=course().lines.map((o,i)=>`<option value="${i}">${s.results[s.c+'-'+i]?.clean?'✓ ':''}${o.group?o.group+' · ':''}${o.name}</option>`).join('')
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
 $('cue').textContent=l.hint||course().cue
 $('guide').hidden=!learn||end
 $('guide').innerHTML=icon('eye')+(s.guide?'إخفاء السهم':'إظهار السهم')
 $('moves').innerHTML=l.moves.slice(0,show?undefined:s.p).map((m,i)=>(i%2?'':'<small>'+(i/2+1)+'.</small>')+`<button data-step="${i}" class="${i===s.p?'current':i>s.p?'future':''}" ${learn?'':'disabled'}>${m}</button>`).join('')||'—'
 const focus=$('moves').querySelector('.current')||$('moves').lastElementChild
 if(focus)$('moves').scrollTop+=focus.getBoundingClientRect().top-$('moves').getBoundingClientRect().top-40
 $('prev').hidden=!learn
 $('prev').disabled=!s.p
 $('next').disabled=!end&&exam
 $('next').innerHTML=end?(learn?'ابدأ التدريب':'المسار التالي'):learn?'التالي'+icon('left'):exam?'العب على الرقعة':'تلميح'+icon('bulb')
 $('branch').hidden=!learn
 $('details').hidden=!show
 if(!show)$('details').open=false
 $('story').innerHTML=show?'<p>'+(l.story||l.notes.join(' '))+'</p>'+l.moves.map((m,i)=>`<button data-step="${i}">${i+1} · ${color(i)} ${bdi(m)} — ${action(i)}</button><p>${reason(i)}</p>`).join(''):''
 draw()
 try{localStorage.setItem(key,JSON.stringify(s));$('save').textContent='يُحفظ تقدّمك تلقائيًا على هذا المتصفح'}catch{$('save').textContent='الحفظ المحلي غير متاح في هذا المتصفح'}
}
function jump(p){s.p=p;hint=false;selected=-1;notice='';render()}
function start(c=s.c,l=s.l,mode=s.mode){
 Object.assign(s,{c,l,mode,errors:0,helped:false,flip:c>5})
 jump(mode?side():0)
}
function advance(){
 s.p++
 if(s.mode&&!done())s.p++
 if(done()&&s.mode&&!s.errors&&!s.helped)result().clean++
 jump(s.p)
}
$('board').onclick=e=>{
 const cell=e.target.closest('button')
 if(!cell||done())return
 const i=+cell.dataset.square,p=line().boards[s.p][i]
 if(p!=='.'&&(p===p.toLowerCase())===Boolean(s.p%2)){
  selected=selected===i?-1:i
  draw();return
 }
 if(selected<0)return
 const [a,b]=line().coords[s.p]
 if(selected===a&&i===b)return advance()
 if(s.mode){s.errors++;result().wrong++}
 selected=-1;notice='هذه النقلة خارج المسار. حاول من جديد.';render()
}
$('next').onclick=()=>{
 if(done())return s.mode?start(s.c,(s.l+1)%course().lines.length):start(s.c,s.l,1)
 if(!s.mode)return advance()
 if(s.mode===1){hint=s.helped=true;notice='';render()}
}
$('prev').onclick=()=>jump(Math.max(0,s.p-1))
$('restart').onclick=()=>start()
$('flip').onclick=()=>{s.flip=!s.flip;render()}
$('guide').onclick=()=>{s.guide=!s.guide;render()}
$('line').onchange=e=>start(s.c,+e.target.value)
$('branch').onclick=()=>{
 const l=line()
 if(!s.c)return jump(['Traxler','Ponziani-Steinitz'].includes(l.group)?8:10)
 let i=0
 while(i<l.moves.length&&course().lines.every(o=>o.moves[i]===l.moves[i]))i++
 jump(i)
}
$('random').onclick=()=>start(s.c,(s.l+1+Math.floor(Math.random()*(course().lines.length-1)))%course().lines.length)
tabs.forEach((b,i)=>b.onclick=()=>{if(s.mode!==i)start(s.c,s.l,i)})
$('moves').onclick=$('story').onclick=e=>{
 const b=e.target.closest('button')
 if(!b||s.mode&&!done())return
 s.mode=0;jump(+b.dataset.step)
 if($('story').contains(b)||e.currentTarget===$('story'))$('board').scrollIntoView({block:'center'})
}
const modal=document.querySelector('dialog')
function openModal(title,html){
 $('modalTitle').textContent=title;$('content').innerHTML=html;modal.showModal();modal.scrollTop=0
}
$('close').onclick=()=>modal.close()
$('home').onclick=()=>window.scrollTo({top:0,behavior:'smooth'})
$('change').onclick=$('library').onclick=()=>{
 openModal('مكتبة الافتتاحيات',courses.map((c,i)=>{
 const n=c.lines.filter((_,j)=>s.results[i+'-'+j]?.clean).length
 return (i===0?'<h3>مجموعة خاصة</h3>':i===1?'<h3>بالأبيض</h3>':i===6?'<h3>بالأسود</h3>':'')+`<button class="course" data-course="${i}"><span>${c.name}<small>${c.en}</small></span><bdi>${n} / ${c.lines.length}</bdi></button>`
 }).join(''))
}
$('stats').onclick=()=>{
 let n=0,total=0,errors=0,review=[]
 courses.forEach((c,i)=>c.lines.forEach((l,j)=>{
 total++
 const r=s.results[i+'-'+j]
 if(r?.clean)n++
 if(r?.wrong){errors+=r.wrong;review.push({i,j,wrong:r.wrong})}
 }))
 openModal('تقدّمي',`<h3>أتقنت ${n} من ${total} مسارًا</h3><p>يُحسب المسار بعد إتمام التدريب أو الاختبار بلا خطأ أو تلميح.</p><h3>أخطاء التدريب والاختبار · ${errors}</h3>`+review.sort((a,b)=>b.wrong-a.wrong).map(({i,j,wrong})=>`<button class="course" data-course="${i}" data-line="${j}">${courses[i].name} · ${courses[i].lines[j].name}<span>${wrong}</span></button>`).join('')+'<p>تظهر هنا المسارات التي أخطأت فيها لتعيد التدريب عليها.</p>')
}
$('content').onclick=e=>{
 const b=e.target.closest('[data-course]')
 if(!b)return
 modal.close();start(+b.dataset.course,+b.dataset.line||0,b.dataset.line?1:0);window.scrollTo(0,0)
}
$('help').onclick=()=>openModal('كيف تتعلّم؟','<h3>١ · تعلّم</h3><p>اقرأ الفكرة واتبع السهم. اضغط على رمز النقلة لترى الوضع قبلها، أو استخدم السابق والتالي. زر السهم الدائري يعيدك للبداية.</p><h3>٢ · تدرّب</h3><p>اختر القطعة ثم وجهتها. للتبييت حرّك الملك مربعين. إذا نسيت النقلة، اطلب تلميحًا.</p><h3>٣ · اختبر نفسك</h3><p>العب المسار من الذاكرة دون تلميحات. قد تكون هناك نقلات أخرى سليمة خارج هذا المسار.</p><h3>رموز الشطرنج</h3><p dir="rtl">K ملك · Q وزير · R رخ · B فيل · N حصان · × أخذ · + كش · # مات · O-O تبييت قصير</p><p>النقلات بالاستعانة بـ <a href="https://github.com/lichess-org/chess-openings">Lichess</a>، والقطع من Cburnett وRfc1394 بتعديل shaack وفق <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</p>')
render()
