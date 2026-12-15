'use strict'
 
const favoriteTrap=t=>s.collection?.includes(t.id)
function toggleSaved(field,id){
 const ids=new Set(s[field]||[])
 if(ids.has(id))ids.delete(id);else ids.add(id)
 s[field]=[...ids]
 try{localStorage.setItem(key,JSON.stringify(s))}catch{$('save').textContent='الحفظ مو متاح'}
}
function preview(t){
 const board=boardString(new Chess(t.triggerId+' 0 1'))
 return '<span class="preview" dir="ltr" aria-hidden="true">'+Array.from(board,(_,i)=>{
  const p=board[t.side==='b'?63-i:i]
  return '<span style="background:'+((i+(i>>3))%2?'#8976ba':'#e8e4f6')+'">'+(p==='.'?'':'<svg width="100%" viewBox="0 0 40 40"><use href="#'+(p===p.toLowerCase()?'b':'w')+p.toLowerCase()+'"/></svg>')+'</span>'
 }).join('')+'</span>'
}
function trapRating(t,analysis,stats){
 const setup=analysis?.[t.setupId],side=t.side==='w'?1:-1
 const top=setup?.lines[0],cp=top?.cp
 const safety=setup?.stable&&setup.depth>=16&&cp!=null?Math.max(0,Math.min(1,1+side*cp/200)):null
 const group=stats?.[t.setupId]?.[bucket()]
 const hit=group?.moves.find(m=>m.san===t.mistake)
 const frequency=group?.sample>=30&&hit?hit.frequency:null
 const factors=[[25,safety],[20,frequency],[20,t.proof?Math.min(1,t.minGain/9):1],[15,(6-t.difficulty)/5],[10,safety],[10,setup?.stable?1:.5]]
 const used=factors.filter(([,v])=>v!=null)
 const weight=used.reduce((n,[w])=>n+w,0)
 return {score:Math.round(100*used.reduce((n,[w,v])=>n+w*v,0)/weight),weight,frequency,safety,group}
}
async function encyclopedia(c='',side=''){
 if(!cardsAll.length)return withCards(()=>encyclopedia(c,side))
 openModal('موسوعة الفخاخ',`
 <p>مات بنقلة أو شوكة ملك ووزير · فئة B مشروطة. منثبت المكسب ضمن النقلات المفحوصة بس. تجهيز الفخ اختياري وممكن يكون خطِر.</p>
 <div class="actions">
 <select aria-label="الافتتاح" id="tc"><option value="">كل الافتتاحيات</option>${selectOptions(courses.map((x,i)=>[i,x.name]))}</select>
 <select aria-label="المهاجم" id="ts"><option value="">اللونين</option><option value="w">الأبيض</option><option value="b">الأسود</option></select>
 <select aria-label="النمط" id="tm"><option value="">كل الأنماط</option>${selectOptions([...new Set(cardsAll.map(t=>t.motif))].map(x=>[x,x]))}</select>
 <select aria-label="الصعوبة" id="td"><option value="">كل المستويات</option>${selectOptions([...new Set(cardsAll.map(t=>t.difficulty))].sort().map(x=>[x,'صعوبة '+x]))}</select>
 <select aria-label="التصفية" id="tf">${selectOptions([['','كل التمارين'],['fav','★ مجموعتي'],['new','جديدة'],['done','جرّبتها'],['miss','غلطت فيها'],['sample','تكرار معروف'],['safety','سلامة بتقدير أولي'],['study','تجهيز من المكتبة']])}</select>
 </div><button id="sampleChange">عيّنة التكرار · ${bdi(bucket())}</button>
 <details><summary>كيف منرتّب الفخاخ؟</summary>نقاط تدريب مو احتمال فوز. سلامة التجهيز ٢٥ والرجوع ١٠ حسب أفضل ردّ ثابت للمحرّك من التعادل لخسارة بيدقين. التكرار ٢٠، المكسب ٢٠، السهولة ١٥ والدليل ١٠. منشيل الوزن المجهول ومنذكر مجموع الأوزان المستخدمة. التقدير تجريبي.</details>
 <div id="cards"></div>`)
 $('tc').value=c;$('ts').value=side
 $('sampleChange').onclick=()=>coverage(s.c,()=>encyclopedia(c,side))
 let evidence,stats
 const root=$('cards')
 let page=1
 function list(){
  const filter=$('tf').value
  const rows=cardsAll.map(t=>({t,...trapRating(t,evidence,stats),r:memoryItem('execution',t.id)})).filter(({t,r,frequency,safety})=>
   (!$('tc').value||t.c===+$('tc').value)&&(!$('ts').value||t.side===$('ts').value)&&(!$('tm').value||t.motif===$('tm').value)&&(!$('td').value||t.difficulty===+$('td').value)&&
   (!filter||({fav:favoriteTrap(t),new:!r.attempts,done:r.attempts,miss:r.wrong||memoryItem('recognition',t.id).wrong||memoryItem('defense',t.id).wrong,sample:frequency!=null,safety:safety!=null,study:t.setupStatus!=='experimental'})[filter]))
  rows.sort((a,b)=>b.weight-a.weight||b.score-a.score)
  const limit=40
  root.innerHTML='<p>'+rows.length+' تمرين</p>'+rows.slice(0,page*limit).map(({t,r,frequency,score,weight,safety,group})=>
   '<button class="course" data-card="'+t.id+'">'+preview(t)+'<span>'+(favoriteTrap(t)?'★ ':'')+courses[t.c].name+' · '+t.name+'<small>'+color(+(t.side==='b'))+' · صعوبة '+t.difficulty+'/5 · '+t.reward+'</small><small>التكرار '+(frequency==null?'مجهول':(frequency*100).toFixed(2)+'% من '+group.sample)+' · الأمان '+(safety==null?'غير محسوم':Math.round(100*safety)+'/100')+'</small><small>نقاط '+score+' · وزن متاح '+weight+' · نجاح '+r.correct+' / '+r.attempts+'</small></span></button>').join('')
  if(rows.length>page*limit){
   const b=document.createElement('button');b.textContent='عرض المزيد'
   b.onclick=()=>{page++;list()};root.append(b)
  }
 }
 root.onclick=e=>{const b=e.target.closest('[data-card]');if(b)launchTrap(b.dataset.card,'lesson')}
 for(const el of $('content').querySelectorAll('select'))el.onchange=list
 list()
 ;[evidence,stats]=await Promise.all([Promise.all([dataset('tactics'),dataset('fork-analysis')]).then(([a,b])=>({...a,...b})),dataset('stats')])
 if(root.isConnected)list()
}
function launchTrap(id,mode){
 const t=cardsAll.find(x=>x.id===id)
 if(!t)return encyclopedia()
 if(t.proof&&mode!=='lesson'&&mode!=='setup')return forkTraining(t,mode)
 const danger=mode==='escape',setup=mode==='setup',radar=mode==='radar'
 const variant=mode==='punish'?pickRandom([t,...t.variants]):t
 const negative=radar&&Math.random()<.5
 const response=negative?pickRandom(t.avoid):variant.mistake
 const startMoves=setup?t.setup.slice(0,-1):danger?t.setup:[...t.setup,response]
 const g=replay(startMoves)
 const titles={lesson:'الفخ خطوة بخطوة',radar:'رادار الفخاخ',escape:'اهرب من الفخ',punish:'عاقب الغلطة',setup:'حضّر الفخ'}
 const state=mountLab(g,titles[mode],'<div id="prompt"></div><div class="actions" id="task"></div><div id="proof"></div>',()=>launchTrap(id,mode),g.turn()==='b')
 const context={trap:id,motif:t.motif}
 function button(text,run,where='task'){
  const b=document.createElement('button');b.textContent=text;b.onclick=run;$(where).append(b)
  return b
 }
 function report(skill,ok){
  recordSkill(skill,id,ok,state.hint||0,Date.now()-state.started,context)
  state.started=Date.now()
 }
 function finish(msg){
  state.onMove=null;state.overlay='';paintLab()
  $('prompt').innerHTML=msg;$('task').replaceChildren()
  button('تمرين تاني',()=>randomTrap(mode)).className='primary'
  button('شرح الفخ',()=>launchTrap(id,'lesson'))
  button('تابع عالرقعة',()=>openGame(g.history()))
  button('اختبار شامل',mixed)
 }
 function arrow(m,colour){
  state.overlay=()=>arrowShape(indexOfSquare(m.from),indexOfSquare(m.to),state.flip,colour)
  paintLab()
 }
 if(mode==='lesson'){
  const history=[...t.setup,t.mistake,t.answer]
  let step=t.setup.length+1
  function show(n){
   step=n
   g.reset()
   for(const san of history.slice(0,n))g.move(san)
   const m=g.history({verbose:true}).at(-1)
   state.overlay=''
   if(m)arrow(m,n===history.length?'#cf89ff':n===history.length-1?'#ff9b37':'#36da90')
   paintLab()
   $('prompt').innerHTML='<h3>'+courses[t.c].name+' · '+t.name+'</h3>'+bdi(history.slice(0,n).join(' '))+'<p>'+(n===history.length?t.story:n===history.length-1?t.why:t.proof?'وين ممكن الحصان يهاجم الملك والوزير سوا؟':'راقب مربعات هروب الملك وشوف إذا فيك تسكّرها بكش.')+'</p>'
  }
  show(step)
  button('التجهيز',()=>show(t.setup.length));button('الغلطة',()=>show(history.length-1));button('العقاب',()=>show(history.length))
  button('السابق',()=>show(Math.max(0,step-1)));button('التالي',()=>show(Math.min(history.length,step+1)))
  button('اختبار',()=>launchTrap(id,'punish')).className='primary'
  button('دافع',()=>launchTrap(id,'escape'));button('حضّر',()=>launchTrap(id,'setup'))
  const fav=button(favoriteTrap(t)?'★ مجموعتي':'☆ إضافة',()=>{toggleSaved('collection',id);fav.textContent=favoriteTrap(t)?'★ مجموعتي':'☆ إضافة'})
  $('proof').innerHTML='<p>'+t.recovery+'</p><p>ردود بتتفادى الفكرة مباشرة · '+bdi(t.avoid.join(' '))+'</p>'+(t.setupStatus==='experimental'?'تجهيز تجريبي':'مثال من المكتبة')+' · ما عنا إثبات إنّه أفضل تجهيز أو إنّه صار بمباراة.'
  if(t.proof)$('proof').insertAdjacentHTML('afterbegin','<p>'+t.reward+'</p>'+t.proof.map(row=>'<p>'+bdi(row.filter(Boolean).join(' '))+'</p>').join(''))
  Promise.all([dataset(t.proof?'fork-analysis':'tactics'),engineAt(t.setupId)]).then(([a,e])=>{
   if(lab!==state)return
   const setup=a?.[t.setupId]||e,best=setup?.lines[0]
   if(best)$('proof').insertAdjacentHTML('beforeend','<p>للأبيض قبل الغلط '+formatEval(best)+' · أوّل ردّ بالمحرّك '+bdi(best.san)+' · عمق '+setup.depth+(setup.stable?'':' · غير مستقر')+(t.proof?'':' · بعد الغلط مات بنقلة، وبعد العقاب انتهت اللعبة.')+'</p>')
   if(best&&t.avoid.includes(best.san))button('جرّب ردّ المحرّك',()=>openGame([...t.setup,best.san]),'proof')
  })
  return
 }
 function punish(){
  $('prompt').innerHTML='الخصم لعب '+bdi(g.history().at(-1))+'، وين المات بنقلة؟'
  state.onMove=m=>{
   report('execution',m.san.endsWith('#'))
   if(m.san.endsWith('#')){g.move(m.san);finish('مات! '+t.story)}
   else $('feedback').textContent=m.san.endsWith('+')?'كش بس في ردّ. جرّب من جديد.':'ما في كش بهالنقلة.'
  }
  button('تلميح',()=>{state.hint=3;arrow(g.moves({verbose:true}).find(m=>m.san.endsWith('#')),'#37d98a')})
 }
 if(radar){
  $('prompt').innerHTML='آخر نقلة '+bdi(response)+' · في مات بنقلة؟'
  for(const [text,yes] of [['إي',true],['لا',false]])button(text,()=>{
   report('recognition',yes!==negative)
   $('task').replaceChildren()
   if(negative){
    const tryMove=g.moves().find(m=>m.replace(/[+#]/g,'')===t.answer.replace(/[+#]/g,''))
    const test=new Chess(g.fen())
    if(tryMove)test.move(tryMove)
    finish((yes?'انتبه، ':'صح، ')+'ما في مات فوري. '+(tryMove?'بعد '+bdi(tryMove)+' في ردّ مثل '+bdi(test.moves()[0]||'—'):'النقلة '+bdi(t.answer)+' مو متاحة بهالوضع.'))
   }else{
    $('prompt').textContent=(yes?'صح! ':'في مات. ')+'بأي قطعة بتعطيه؟'
    const mates=g.moves({verbose:true}).filter(m=>m.san.endsWith('#'))
    for(const piece of 'pnbrqk')button(labels[piece],()=>{
     const ok=mates.some(m=>m.piece===piece)
     $('feedback').textContent=ok?'صح!':'جرّب قطعة تانية.'
     if(ok){$('task').replaceChildren();punish()}else report('recognition',false)
    })
   }
  })
 }else if(danger){
  $('prompt').textContent='الخصم عم يهدّد بمات. العب أي نقلة بتمنع المات الفوري.'
  state.onMove=m=>{
   const ok=t.avoid.includes(m.san)
   report('defense',ok)
   if(ok){g.move(m.san);finish('تفاديت المات الفوري. مثلاً لو لعبت '+bdi(t.mistake)+' كان الردّ '+bdi(t.answer))}
   else{
    const test=new Chess(g.fen());test.move(m.san)
    $('feedback').innerHTML='هيك بيسكّرها بـ '+bdi(test.moves().find(m=>m.endsWith('#')))+'، جرّب غيرها.'
   }
  }
 }else if(setup){
  $('prompt').textContent='استرجع تجهيز المثال. مو مضمون يكون الأفضل.'
  state.onMove=m=>{
   if(m.san!==t.setup.at(-1)){$('feedback').textContent='قانونية، بس مو التجهيز المطلوب.';return}
   g.move(m.san)
   const avoid=Math.random()<.5
   g.move(avoid?t.avoid[0]:t.mistake);paintLab();$('task').replaceChildren();state.overlay=''
   if(avoid){
    $('prompt').textContent=t.recovery
    state.onMove=null
    button('تابع ضدّ المحرّك',()=>openGame(g.history(),'engine'))
   }else if(t.proof)forkTraining(t,'punish',true);else punish()
  }
  button('كشف التجهيز',()=>{state.hint=3;arrow(g.moves({verbose:true}).find(m=>m.san===t.setup.at(-1)),'#35db8c')})
 }else punish()
}
function randomTrap(mode){return withCards(()=>launchTrap(pickRandom(traps).id,mode))}
function forkTraining(t,mode,fromSetup=false){
 const defense=mode==='escape',radar=mode==='radar'
 const fake=radar&&Math.random()<.5
 const row=fromSetup?t:pickRandom([t,...t.variants])
 const move=fake?pickRandom(t.avoid):row.mistake
 const g=replay(defense?t.setup:[...t.setup,move])
 const context={trap:t.id,motif:t.motif}
 const state=mountLab(g,radar?'رادار الفخاخ':defense?'اهرب من الفخ':'عاقب الغلطة',
 '<p id="prompt"></p><div id="task" class="actions"></div>',()=>forkTraining(t,mode))
 function add(label,fn){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;$('task').append(b)
 }
 function mark(skill,ok){
  recordSkill(skill,t.id,ok,state.hint||0,Date.now()-state.started,context)
  state.started=Date.now()
 }
 function end(message){
  state.onMove=null;state.overlay='';paintLab()
  $('prompt').innerHTML=message
  $('feedback').textContent=''
  $('task').replaceChildren()
  add('الشرح',()=>launchTrap(t.id,'lesson'))
  add('تمرين تاني',()=>forkTraining(pickRandom(forks),mode))
  add('كمّل اللعب',()=>openGame(g.history()))
 }
 function train(){
  $('task').replaceChildren()
  $('prompt').innerHTML='بعد '+bdi(move)+'، اعمل شوكة بالحصان بتكسب الوزير. بدّك تكمل للأخذ بعد الكش.'
  let knight
  state.onMove=m=>{
   state.overlay=''
   if(!knight){
    if(!row.answers.includes(m.san)){
     mark('execution',false)
     $('feedback').textContent='ما حقّقت الشوكة المطلوبة. دور على كش بالحصان بيهدّد الوزير بنفس الوقت.'
     return
    }
    knight=m.to
    g.move(m.san)
    const reply=pickRandom(g.moves())
    g.move(reply)
    $('feedback').textContent=''
    $('prompt').innerHTML='الخصم ردّ بـ '+bdi(reply)+'، شو بتاخد هلّق؟'
    paintLab();return
   }
   if(m.from!==knight||m.captured!=='q'){
    mark('execution',false)
    $('feedback').textContent='وين صار الوزير بالنسبة للحصان؟'
    return
   }
   g.move(m.san)
   mark('execution',true)
   end('أخدت الوزير. '+t.story+' احسب ردّ الخصم قبل ما تعتبر الربح مضمون لنهاية المباراة.')
  }
  add('تلميح',()=>{
   const m=g.moves({verbose:true}).find(m=>knight?m.from===knight&&m.captured==='q':row.answers.includes(m.san))
   state.hint=3
   state.overlay=()=>arrowShape(indexOfSquare(m.from),indexOfSquare(m.to),state.flip,'#cf89ff')
   paintLab()
  })
 }
 if(defense){
  $('prompt').textContent='امنع شوكة ملك ووزير رابحة بالحصان، وتجنّب المات بنقلة.'
  state.onMove=m=>{
   const ok=t.avoid.includes(m.san)
   mark('defense',ok)
   if(ok){g.move(m.san);end('تفاديت الفكرة المباشرة. '+t.recovery)}
   else{
    const test=new Chess(g.fen());test.move(m.san)
    const answer=test.moves().find(x=>x.endsWith('#'))||forks.filter(x=>x.setupId===t.setupId).flatMap(x=>[x,...x.variants]).find(x=>x.mistake===m.san)?.answers[0]
    $('feedback').innerHTML=answer?'احسب '+bdi(answer)+' كمان.':'لسّا في خطر. انتبه للكشّات.'
   }
  }
 }else if(radar){
  $('prompt').innerHTML='الخصم لعب '+bdi(move)+'، في شوكة حصان عالملك والوزير بتضمن ربح مادّي لحدّ أول رد بعد أخذ الوزير؟'
  for(const [text,yes] of [['إي',true],['لا',false]])add(text,()=>{
   mark('recognition',yes!==fake)
   if(fake){
    const tryMove=g.moves().find(m=>m.replace(/[+#]/g,'')===t.answer.replace(/[+#]/g,''))
    const test=new Chess(g.fen())
    if(tryMove)test.move(tryMove)
    const reply=tryMove&&test.moves({verbose:true}).find(m=>{
     const x=new Chess(m.after)
     return !x.moves({verbose:true}).some(a=>a.piece==='n'&&a.captured==='q')
    })
    end((yes?'انتبه. ':'صح! ')+(reply?'بعد '+bdi(tryMove)+' الردّ '+bdi(reply.san)+' ما بيترك أخذة وزير بالحصان.':!tryMove?'قفزة '+bdi(t.answer)+' مو متاحة.':'ما في شوكة بتحقّق شروط التمرين. راجع موقع الملك والوزير واحسب الردّ بعد الأخذ.'))
   }else train()
  })
 }else train()
}