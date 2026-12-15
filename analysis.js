'use strict'
// A short, opt-in browser search. Its results are never written to the offline evidence.
function localSearch(state,fen,depth=10){
 return new Promise((resolve,reject)=>{
  const w=new Worker('vendor/stockfish-18-lite-single.js')
  let timer,score,finished=false
  function finish(data){
   if(finished)return
   clearTimeout(timer);finished=true
   w.terminate()
   if(state.cancelSearch===cancel)state.cancelSearch=null
   if(data)resolve(data);else reject(new Error('Engine unavailable'))
  }
  const cancel=()=>finish()
  state.cancelSearch?.()
  state.cancelSearch=cancel
  timer=setTimeout(cancel,30000)
  w.onerror=e=>{e.preventDefault();cancel()}
  w.onmessage=({data})=>{
   if(data==='uciok'){
    w.postMessage('position fen '+fen)
    w.postMessage('go depth '+depth)
   }
   if(data.startsWith('info depth ')&&!/bound/.test(data)){
    const match=data.match(/depth (\d+).*?score (cp|mate) (-?\d+).*? pv (.+)/)
    if(match){
     const [,d,type,v,pv]=match
     score={depth:+d,[type]:(fen.includes(' w ')?1:-1)*Number(v),pv:pv.split(' ')}
    }
   }
   if(data.startsWith('bestmove ')){
    const move=new Chess(fen).moves({verbose:true}).find(m=>m.lan===data.split(' ')[1])
    finish(score&&move?{...score,uci:move.lan,san:move.san}:null)
   }
  }
  w.postMessage('uci')
 })
}
function addEngineReport(state,history,player,result){
 const el=document.createElement('section')
 el.innerHTML='<button id="reviewLocal">فحص الافتتاح على جهازك</button><p>لحدّ ٢٤ نصف نقلة · ستوكفيش لايت، عمق مستهدف ١٠ · تقدير أوّلي.</p><div id="localFindings"></div>'
 $('findings').append(el)
 const run=$('reviewLocal'),out=$('localFindings')
 run.onclick=async()=>{
  run.disabled=true
  let first=false,last=null
  try{
   for(let i=0;i<Math.min(24,history.length);i++){
    const m=history[i]
    if(m.color!==player||new Chess(m.after).isGameOver())continue
    run.textContent='فحص النقلة '+(i+1)+'… اضغط رجوع للإلغاء'
    const a=await localSearch(state,m.before)
    const b=await localSearch(state,m.after)
    if(state!==lab)return
    const sign=player==='w'?1:-1
    last=b.cp==null?null:sign*b.cp
    if(a.san===m.san)continue
    const drop=a.cp!=null&&b.cp!=null?(a.cp-b.cp)*sign:null
    const mateRisk=b.mate*sign<0&&!(a.mate*sign<0)
    if(!(drop>=100||mateRisk))continue
    const div=document.createElement('div')
    const after=new Chess(m.after)
    const best=after.moves({verbose:true}).find(x=>x.lan===b.uci)
    const sacrifice=best?.to===m.to&&best.captured&&coachValues[best.captured]>(coachValues[m.captured]||0)
    const alt=new Chess(m.before).move(a.san)
    div.innerHTML='<p>'+(first?'':'أوّل تراجع مرصود · ')+bdi(m.san)+' · '+(sacrifice?'راجع احتمال خسارة قطعة. ':'')+
     'جرّب '+coachMove(alt)+'. بعد نقلتك الخصم فيه يلعب '+coachMove(best)+'. تقييم الأبيض '+formatEval(a)+' ← '+formatEval(b)+' · عمق '+a.depth+' / '+b.depth+'.</p>'
    first=true
    const button=document.createElement('button')
    button.textContent='أضف الاقتراح للمراجعة'
    button.onclick=()=>{
     queueSkill('recall',posKey(new Chess(m.before)),{fen:m.before,answer:a.san})
     button.textContent='انضاف'
    }
    div.append(button)
    out.append(div)
   }
   const won=player==='w'?'1-0':'0-1'
   out.append(first?'':'ما رصدنا تراجع بحدود بيدق أو أكتر بهالفحص المحدود. ')
   if(last>=100&&['1-0','0-1','1/2-1/2'].includes(result))out.append(result===won?'كنت متقدّم حسب آخر تقييم وفزت.':'كان إلك أفضلية حسب آخر تقييم بس النتيجة ما كانت فوز.')
   run.textContent='اكتمل الفحص الأولي'
  }catch{
   if(state===lab){run.disabled=false;run.textContent='تعذّر الفحص · جرّب مرّة تانية'}
  }
 }
}
function candidateText(g,row){
 const test=new Chess(g.fen()),m=test.move(row.san)
 const next=test.moves({verbose:true}).find(x=>x.lan===row.pv?.[1])
 return coachMove(m)+(next?' · من الردود '+coachMove(next):'')
}
function addLocalAnalysis(g,el,play){
 if(g.isGameOver())return
 const state=lab||{},fen=g.fen()
 const b=document.createElement('button');b.textContent='فحص محلي قصير'
 b.onclick=async()=>{
  b.disabled=true;b.textContent='عم نحسب…'
  try{
   const row=await localSearch(state,fen,12)
   if(b.isConnected&&g.fen()===fen){
    b.disabled=false
    b.innerHTML='للأبيض · '+formatEval(row)+' · عمق '+row.depth+' · '+candidateText(g,row)
    b.onclick=()=>{if(g.fen()===fen)play(row.san)}
   }
  }catch{b.textContent='المحرّك مو متاح'}
 }
 el.append(b)
}