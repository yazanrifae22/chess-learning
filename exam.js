'use strict'
// An examination keeps its own queue so lesson state is available again on exit.
function mixed(){
 if(!cardsAll.length)return withCards(mixed)
 const rounds=['recall','recognition','execution','defense','strategy','continuation']
 for(let i=rounds.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));[rounds[i],rounds[j]]=[rounds[j],rounds[i]]
 }
 let i=0
 const results=[]
 function question(){
  const skill=rounds[i],familiar=all.filter(finished)
  const x=skill==='recall'?pickRandom(familiar.length?familiar:[all.find(x=>x.l.id===line().id)]):pickRandom(all)
  const l=x.l
  hydrate(l)
  const t=pickRandom(skill==='execution'?forks:traps)
  const ply=l.point??l.fork,side=Number(courses[x.c].black)
  const pos=ply%2===side?ply:ply+1<l.moves.length?ply+1:ply-1
  const yes=Math.random()<.5
  const moves={
   recall:l.moves.slice(0,pos),recognition:[...t.setup,yes?t.mistake:pickRandom(t.avoid)],
   execution:[...t.setup,t.mistake],defense:t.setup,strategy:l.moves,continuation:l.moves
  }[skill]
  const g=replay(moves),k=posKey(g)
  const state=mountLab(g,'اختبار شامل · '+(i+1)+' / '+rounds.length,
   '<p id="question"></p><div id="choices" class="actions"></div>',mixed)
  $('restart').disabled=true
  const context=['recognition','execution','defense'].includes(skill)?{trap:t.id,motif:t.motif}:
   skill==='recall'?{c:x.c,l:x.i,p:pos}:{fen:g.fen(),strategy:true}
  function button(text,run){
   const b=document.createElement('button');b.textContent=text;b.onclick=run;$('choices').append(b)
  }
  function finish(ok,message,scored=true){
   if(state!==lab||state.ended)return
   state.ended=true
   state.onMove=null
   const elapsed=Date.now()-state.started
   const target=skill==='continuation'?'strategy':skill
   if(scored)recordSkill(target,context.trap||k,ok,0,elapsed,context)
   results.push({title:skill==='continuation'?'متابعة اللعب':skillNames[skill],ok,scored,elapsed})
   $('feedback').textContent=''
   $('question').innerHTML=(scored?(ok?'صح! ':'راجع الفكرة. '):'')+message
   $('choices').replaceChildren()
   button(i===rounds.length-1?'النتيجة':'السؤال التالي',()=>{
    if(++i<rounds.length)return question()
    const counted=results.filter(r=>r.scored)
    $('labBody').innerHTML='<h3>النتيجة · '+counted.filter(r=>r.ok).length+' / '+counted.length+'</h3>'+
      results.map(r=>'<p>'+(r.scored?r.ok?'✓':'×':'—')+' '+r.title+' · '+Math.round(r.elapsed/1000)+' ث</p>').join('')+
      '<button class="primary" id="again">اختبار جديد</button>'
    $('again').onclick=mixed
   })
  }
  const prompt=$('question')
  if(skill==='recall'){
   prompt.textContent='استرجع نقلة المسار اللي تمرّنت عليه. هاد اختبار ذاكرة، والخروج عنه ممكن يكون سليم.'
   state.onMove=m=>{
    const candidates=matchingExamMoves(k,x.c)
    if(candidates.size>1&&m.san!==l.moves[pos]&&candidates.has(m.san)){
     finish(true,'نقلة مسجّلة بفرع تاني. المثال بهالجولة '+bdi(l.moves[pos])+'.',false);return
    }
    finish(m.san===l.moves[pos],moveIdea(l,pos)+' '+bdi(l.moves[pos]))
   }
  }else if(skill==='recognition'){
   prompt.innerHTML='بعد '+bdi(moves.at(-1))+' في مات بنقلة؟'
   for(const [text,choice] of [['إي',true],['لا',false]])button(text,()=>finish(choice===yes,yes?t.why+' '+bdi(t.answer):'ما في مات فوري. لو الخصم لعب '+bdi(t.mistake)+' كان في '+bdi(t.answer)))
  }else if(skill==='execution'){
   prompt.textContent='شو الكش اللي بيسمح للحصان ياخد الوزير بعد أي رد؟'
   state.onMove=m=>finish(t.answers.includes(m.san),t.why+' '+bdi(t.answer))
  }else if(skill==='defense'){
   prompt.textContent='امنع المات بنقلة.'
   state.onMove=m=>finish(t.avoid.includes(m.san),t.recovery)
  }else if(skill==='strategy'){
   const safe=g.moves({verbose:true}).filter(m=>m.piece==='k'&&!m.san.includes('O-O'))
   prompt.textContent='في الملك يتحرّك حركة قانونية من دون تبييت؟'
   for(const [text,choice] of [['إي',true],['لا',false]])button(text,()=>finish(choice===!!safe.length,safe.length?'مثلاً '+coachMove(safe[0]):'الملك ما عنده نقلة قانونية لحاله. هاد مو دليل على المات.'))
  }else{
   prompt.textContent='عم نحضّر سؤال المتابعة…'
   engineAt(k).then(r=>{
    if(state!==lab)return
    if(!r?.stable||r.depth<16||r.lines.length<2||r.lines[0].cp==null){
     prompt.textContent='قبل ما تكمّل، فيك تعطي كش بهالدور؟'
     const check=g.moves({verbose:true}).find(m=>/[+#]$/.test(m.san))
     for(const [text,v] of [['إي',true],['لا',false]])button(text,()=>finish(v===!!check,check?coachMove(check):'ما في كش قانوني بهالدور.'))
     return
    }
    prompt.textContent='أي متابعة بتبقى ضمن ثلث بيدق من أول اقتراح بالفحص؟'
    const choices=r.lines.filter(m=>m.loss!=null).slice(0,3)
    const first=pickRandom(choices)
    for(const m of [first,...choices.filter(m=>m!==first)])button(m.san,()=>finish(m.loss<=33,'بعمق '+r.depth+'، أول اقتراح '+candidateText(g,r.lines[0])+' · فرق اختيارك '+(m.loss/100).toFixed(2)+' بيدق.'))
   })
  }
 }
 question()
}
function matchingExamMoves(k,c){
 const set=new Set()
 for(const x of inCourse(c)){
  hydrate(x.l)
  for(const [i,m] of x.l.moves.entries())if(x.l.fens[i].split(' ').slice(0,4).join(' ')===k)set.add(m)
 }
 return set
}