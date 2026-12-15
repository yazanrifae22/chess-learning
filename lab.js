'use strict'
let lab=null
function closeLab(){
 lab?.worker?.terminate();lab?.cancelSearch?.()
 if($('mapLab')?.firstElementChild)$('visionHost').append($('mapLab').firstElementChild)
 lab=null
 document.body.classList.remove('inlab')
 $('lab').replaceChildren()
}
function mountLab(game,title,html,reset,black=game.turn()==='b'){
 modal.close()
 closeLab()
 $('restart').disabled=false
 lab={game,flip:black,selected:-1,reset,overlay:'',started:Date.now()}
 document.body.classList.add('inlab')
 $('lab').innerHTML='<div class="row"><h2></h2><button id="leave">رجوع للدرس</button></div><div id="labBody">'+html+'</div><p id="feedback" aria-live="polite"></p>'
 $('lab').querySelector('h2').textContent=title
 $('leave').onclick=()=>{closeLab();render()}
 paintLab()
 window.scrollTo(0,0)
 return lab
}
function paintLab(){
 const {game:g,flip,selected}=lab,last=g.history({verbose:true}).at(-1)
 paint(boardString(g),last?[last.from,last.to].map(indexOfSquare):[],flip,selected)
 $('arrow').innerHTML=(lab.overlay instanceof Function?lab.overlay():lab.overlay)+(lab.threats?threats(g,flip):'')+($('mapLab')?.firstElementChild?.open?vision(g,flip):'')
}
function labClick(e){
 const b=e.target.closest('button')
 if(!b||!lab.onMove||lab.busy||lab.game.isGameOver())return
 const i=+b.dataset.square,g=lab.game
 if(g.get(sq(i))?.color===g.turn()){
  lab.selected=lab.selected===i?-1:i;paintLab();return
 }
 if(lab.selected===-1)return
 const m=legalClick(g,lab.selected,i)
 lab.selected=-1
 paintLab()
 if(!m){$('feedback').textContent='هالنقلة مو قانونية، جرّب من جديد.';return}
 lab.onMove(m)
}
const selectOptions=(entries)=>entries.map(([key,title])=>'<option value="'+key+'">'+title+'</option>').join('')
function customExercise(fen,answer){
 const g=new Chess(fen)
 const state=mountLab(g,'قرار من مباراتك','جرّب تتذكّر النقلة المقترحة. هالتمرين للاسترجاع.<button id="showAnswer">كشف الحل</button>',()=>customExercise(fen,answer))
 $('showAnswer').onclick=()=>{state.hint=3;$('feedback').textContent=answer}
 state.onMove=m=>{
  const ok=m.san===answer
  recordSkill('recall',posKey(g),ok,state.hint||0,Date.now()-state.started,{fen,answer})
  $('feedback').textContent=ok?'صح!':'نقلة قانونية، جرّب الاقتراح التاني.'
  if(ok){g.move(m.san);state.onMove=null;paintLab()}
 }
}
const profiles=[['free','تحليل حر'],['beginner','مبتدئ'],['club','نادي'],['advanced','متقدّم'],['aware','حذر من الفخاخ'],['engine','Stockfish 18 Lite']]
function openGame(initial=[],profile='free',student,extra=''){
 const g=Array.isArray(initial)?replay(initial):new Chess(initial)
 student??=g.turn()
 let eligible=profile==='engine'
 const base=g.history().length,redo=[]
 const state=mountLab(g,'ملعب التحليل',`
 <label for="profile">الخصم · محاكاة تقريبية</label><select id="profile">${selectOptions(profiles)}</select>
 <label id="strength">عمق المحرّك <select id="depth">${[4,8,12,16].map(x=>'<option>'+x+'</option>').join('')}</select></label>
 <div id="gameStatus" class="coach"></div>
 <div class="actions"><button id="undo">تراجع</button><button id="redo">إعادة</button><button id="showThreats">⇢ الأخذ القانوني</button><button id="savePos">حفظ الموقف</button><button id="look">تقييم</button></div>
 <div id="mapLab"></div><div id="candidates"></div><div id="gameMoves" dir="ltr"></div>
 <details><summary>استيراد وتصدير FEN / PGN</summary><textarea dir="ltr" id="notation" aria-label="FEN / PGN"></textarea>
 <div class="actions"><button id="exportFen">FEN</button><button id="exportPgn">PGN</button><button id="loadGame">استيراد</button></div></details>${extra}`,()=>openGame(initial,$('profile').value,student,extra),student==='b')
 const active=()=>state===lab
 $('mapLab').append($('visionHost').firstElementChild)
 $('profile').value=profile
 $('depth').value='8'
 function stop(){
  state.worker?.terminate();state.worker=null;state.busy=false;state.ticket=(state.ticket||0)+1
  clearTimeout(state.timer);state.selected=-1
 }
 function play(m){
  redo.length=0;g.move(m);refresh()
 }
 function fail(msg){
  if(!active())return
  stop();$('profile').value='free';refresh();$('feedback').textContent=msg
 }
 function engine(){
  try{
   const w=state.worker=new Worker('vendor/stockfish-18-lite-single.js')
   const failure=()=>{if(active()&&state.worker===w)fail('المحرّك مو متاح. فيك تكمّل عالطرفين.')}
   state.timer=setTimeout(failure,45000)
   w.onerror=failure
   w.onmessage=e=>{
    if(!active()||state.worker!==w)return
    if(e.data==='uciok'){
     const history=g.history({verbose:true})
     w.postMessage('position fen '+(history[0]?.before||g.fen())+(history.length?' moves '+history.map(m=>m.lan).join(' '):''))
     w.postMessage('go depth '+$('depth').value)
    }
    if(e.data.startsWith('bestmove ')){
     const m=g.moves({verbose:true}).find(m=>m.lan===e.data.split(' ')[1])
     if(!m)return failure()
     play(m.san)
    }
   }
   w.postMessage('uci')
  }catch{fail('شغّل الموقع عبر HTTP ليشتغل المحرّك.')}
 }
 async function respond(ticket){
  if(profile==='engine')return engine()
  const k=posKey(g)
  const [graph,stats,ev]=await Promise.all([dataset('graph'),dataset('stats'),engineAt(k),profile==='aware'?loadCards():true])
  if(!active()||ticket!==state.ticket)return
  const edges=graph?.nodes[k]?.moves||{}
  const group=stats?.[k]?.[({beginner:'1000',club:'1400',advanced:'1800',aware:'1800'})[profile]+'-blitz']
  let list=Object.keys(edges)
  const book=group?.sample>=30?group.moves.filter(m=>edges[m.uci]):[]
  let reply
  if(profile==='aware'){
   const dangers=cardsAll.filter(t=>t.setupId===k)
   const safe=m=>!dangers.some(t=>t.mistake===m.san)&&!gAfterMate(g,m.san)
   const candidates=g.moves({verbose:true}).filter(safe)
   reply=candidates.find(m=>m.lan===ev?.lines[0]?.uci)||pickRandom(candidates.filter(m=>edges[m.lan]))||pickRandom(candidates)
  }else if(profile==='advanced'&&ev?.lines.length)reply=ev.lines[0]
  else if(book.length){
   let n=Math.random()*book.reduce((a,b)=>a+b.sample,0)
   reply=book.find(m=>(n-=m.sample)<0)
  }
  reply??=edges[pickRandom(list)]
  if(!reply)return fail('خلصت فروع المكتبة هون. اختار المحرّك لتكمّل.')
  const source=book.includes(reply)?'عيّنة بليتز تاريخية':profile==='advanced'&&ev?'فحص آلي أولي':'محاكاة من الفروع أو ردّ قانوني'
  play(reply.san)
  $('feedback').textContent=source
 }
 function refresh(auto=true){
  stop()
  const over=g.isGameOver(),mate=g.isCheckmate()
  profile=$('profile').value
  $('strength').hidden=profile!=='engine'
  $('gameStatus').innerHTML=over?(mate?'كش مات · فاز '+color(+(g.turn()==='w')):'تعادل'):'دور '+color(+(g.turn()==='b'))+(g.isCheck()?' · كش':'')
  $('gameMoves').textContent=g.history().join(' ')
  $('feedback').textContent='';$('candidates').replaceChildren()
  $('undo').disabled=g.history().length<=base
  $('redo').disabled=!redo.length
  paintLab()
  if(over&&eligible&&profile==='engine'&&!state.scored&&g.history().length>base){
   recordSkill('conversion',posKey(new Chess(state.initial)),mate&&g.turn()!==student,0,Date.now()-state.started,{fen:state.initial,student})
   state.scored=true
  }
  if(!over&&profile!=='free'&&g.turn()!==student&&auto){
   state.busy=true;$('gameStatus').append(' · عم يفكّر…');respond(state.ticket)
  }
 }
 state.initial=g.fen()
 state.onMove=m=>play(m.san)
 $('profile').onchange=()=>{eligible=false;refresh()}
 $('depth').onchange=()=>refresh()
 $('undo').onclick=()=>{
  eligible=false
  do{redo.push(g.undo().san)}while(profile!=='free'&&g.turn()!==student&&g.history().length>base)
  refresh(false)
 }
 $('redo').onclick=()=>{
  do{g.move(redo.pop())}while(profile!=='free'&&g.turn()!==student&&redo.length)
  refresh()
 }
 $('savePos').onclick=()=>savePosition(g)
 $('look').onclick=()=>{eligible=false;evaluateAt(g,$('candidates'),m=>{if(!state.busy&&!g.isGameOver())play(m)})}
 $('showThreats').onclick=()=>{state.threats=!state.threats;paintLab()}
 $('exportFen').onclick=()=>$('notation').value=g.fen()
 $('exportPgn').onclick=()=>$('notation').value=g.pgn()
 $('loadGame').onclick=()=>importText($('notation').value)
 refresh()
}
function gAfterMate(g,san){
 const t=new Chess(g.fen());t.move(san)
 return t.moves().some(m=>m.endsWith('#'))
}
function savePosition(g){
 s.saved=[...new Set([g.fen(),...(s.saved||[])])]
 try{localStorage.setItem(key,JSON.stringify(s));openModal('تم الحفظ','بتلاقي الموقف ضمن مبارياتي.')}catch{openModal('تعذّر الحفظ','تأكّد من مساحة التخزين.')}
}
async function evaluateAt(g,el,play){
 const k=posKey(g),stamp=el.requestId=Symbol(),r=await engineAt(k)
 if(!el.isConnected||el.requestId!==stamp||posKey(g)!==k)return
 el.innerHTML=r?'من جهة الأبيض · عمق '+r.depth+(r.depth<16?' · فحص أولي':'')+(r.stable?'':' · غير مستقر'):'ما في تقييم مخزّن لهالموقف.'
 for(const m of r?.lines.slice(0,5)||[]){
  const b=document.createElement('button')
  b.innerHTML=bdi(m.san)+' · '+formatEval(m)+(g.turn()==='b'?' · للأسود '+formatEval(m,true):'')
  b.title=candidateText(g,m).replace(/<[^>]+>/g,'')
  b.onclick=()=>{if(posKey(g)===k)play(m.san)}
  el.append(b)
 }
 if(r?.lines.length)el.insertAdjacentHTML('beforeend','<p>'+candidateText(g,r.lines[0])+'</p>')
 addLocalAnalysis(g,el,play)
}