'use strict'
const bucket=()=>s.bucket||'1400-blitz'
const currentGame=()=>replay(line().moves.slice(0,s.p))
function shiftLine(n){start(s.c,(s.l+n+course().lines.length)%course().lines.length,0)}
$('prevLine').onclick=()=>shiftLine(-1)
$('nextLine').onclick=()=>shiftLine(1)
$('star').onclick=()=>{toggleSaved('favorites',line().id);render()}
$('courseTraps').onclick=()=>encyclopedia(s.c)
$('traps').onclick=()=>encyclopedia()
$('train').onclick=training
$('mixed').onclick=mixed
$('analysis').onclick=()=>openGame(s.mode===2?[]:line().moves.slice(0,s.p))
$('games').onclick=games
$('home').onclick=()=>{closeLab();render();window.scrollTo(0,0)}
$('quiz').onclick=$('review').onclick=dueReviews
$('continue').onclick=()=>openGame(line().moves.slice(0,s.p),'engine',side()?'b':'w')
$('savePosition').onclick=()=>savePosition(currentGame())
$('threat').onclick=()=>{showThreats=!showThreats;$('threat').setAttribute('aria-pressed',showThreats);draw()}
$('eval').onclick=()=>{
 if($('evalText').textContent){$('evalText').replaceChildren();return}
 evaluateAt(currentGame(),$('evalText'),m=>openGame([...line().moves.slice(0,s.p),m]))
}
$('full').onclick=async()=>{
 const game=document.querySelector('.game')
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await game.requestFullscreen()
 }catch{game.classList.toggle('expanded')}
}
function menu(title,items){
 openModal(title,items.map(([name],i)=>'<button class="course" data-menu="'+i+'">'+name+'<span>‹</span></button>').join(''))
 for(const b of $('content').querySelectorAll('[data-menu]'))b.onclick=()=>{modal.close();items[b.dataset.menu][1]()}
}
function randomOpponent(c=s.c){
 const x=pickRandom(courses[c].lines)
 openGame(x.moves.slice(0,Math.min(x.moves.length-1,Math.max(1,x.fork||4))),'club',courses[c].black?'b':'w')
}
function training(){
 loadCards()
 menu('التدريب',[
 ['تعلّم',()=>start(s.c,s.l,0)],['تدريب مع تلميحات',()=>start(s.c,s.l,1)],['اختبار الذاكرة',quiz],
 ['رادار الفخاخ',()=>randomTrap('radar')],['عاقب الغلطة',()=>randomTrap('punish')],
 ['اهرب من الفخ',()=>randomTrap('escape')],['حضّر الفخ',()=>randomTrap('setup')],
 ['خصم عشوائي',()=>randomOpponent()],['فهم الموقف',understand],
 ['كمّل المباراة',()=>openGame(line().moves,'engine',side()?'b':'w')],['نجاة بالافتتاح',survival],['اختبار شامل',mixed],
 ['شوكة الملك والوزير',()=>withCards(()=>launchTrap(pickRandom(forks).id,'punish'))],['رادار الشوكة',()=>withCards(()=>launchTrap(pickRandom(forks).id,'radar'))],['تغطية الافتتاح',()=>coverage(s.c)],['المفضّلة',()=>menu('المسارات المفضّلة',all.filter(x=>s.favorites?.includes(x.l.id)).map(x=>[x.l.name,()=>start(x.c,x.i,0)]))]
 ])
}
function understand(fen){
 const g=fen?new Chess(fen):replay(pickRandom(all).l.moves)
 const state=mountLab(g,'فهم الموقف','<p>مين متفوّق بالمادّة؟ احسب البيادق بنقطة، الحصان والفيل بثلاث، الرخ بخمس والوزير بتسع.</p><div class="actions" id="choices"></div>',()=>understand(g.fen()))
 const balance=g.board().flat().filter(Boolean).reduce((a,p)=>a+({p:1,b:3,n:3,r:5,q:9,k:0})[p.type]*(p.color==='w'?1:-1),0)
 for(const [i,name] of ['الأسود','تعادل','الأبيض'].entries()){
  const b=document.createElement('button');b.textContent=name
  b.onclick=()=>{
   const ok=Math.sign(balance)===i-1
   recordSkill('strategy',posKey(g),ok,0,Date.now()-state.started,{fen:g.fen(),strategy:true})
   $('labBody').innerHTML=(ok?'صح!':'راجع العدّ.')+positionSummary(g)+'<button id="more">سؤال جديد</button>'
   $('more').onclick=()=>understand()
  }
  $('choices').append(b)
 }
}
function survival(){
 const x=pickRandom(all.filter(x=>x.l.moves.some(m=>/^[K][a-hx]/.test(m))))
 const n=x.l.moves.findIndex(m=>/^K[a-hx]/.test(m))
 openGame(x.l.moves.slice(0,n+1),'engine',n%2?'b':'w','<p>الملك تحرّك وراح حق التبييت. وين فيك تحميه؟ احسب كشّات الخصم.</p>')
}
$('visionHost').innerHTML=visionLegend()
const mapToggle=$('visionHost').firstElementChild
mapToggle.onchange=mapToggle.ontoggle=()=>lab?paintLab():draw()
render()
function courseTools(c){
 const el=document.createElement('div')
 el.className='actions'
 const isBlack=courses[c].black
 const entries=[
 ['الفروع والتغطية',()=>coverage(c)],['فخاخي',()=>encyclopedia(c,isBlack?'b':'w')],['فخاخ الخصم',()=>encyclopedia(c,isBlack?'w':'b')],
 ['أخطاء الخصم',()=>encyclopedia(c,isBlack?'b':'w')],['دفاع قوي',()=>openGame(courses[c].lines[0].moves.slice(0,5),'engine',isBlack?'b':'w')],
 ['الخطة بعد الافتتاح',()=>understand(replay(courses[c].lines[0].moves).fen())],['مباراة نموذجية',()=>model(c)],['اختبار عملي',()=>randomOpponent(c)],
 ['اعتمد هالافتتاح',()=>{s[isBlack?'blackBook':'whiteBook']=c;modal.close();start(c,0,0)}]]
 for(const [text,run] of entries){
  const b=document.createElement('button');b.textContent=text;b.onclick=run;el.append(b)
 }
 $('search').before(el)
}
async function coverage(c,back){
 const moves=c===s.c?line().moves.slice(0,s.p):courses[c].lines[0].moves.slice(0,+!courses[c].black)
 const g=replay(moves)
 if(g.turn()===(courses[c].black?'b':'w')&&g.history().length)g.undo()
 openModal('تغطية ردود الخصم','<p>'+courses[c].name+' · دخول الافتتاح بيعتمد على ردود الخصم. التغطية هون للموقف المختار بس.</p><div dir="ltr">'+(g.history().join(' ')||'Start')+'</div><select id="bucket" aria-label="تصنيف اللاعب والوقت">'+selectOptions([1000,1200,1400,1600,1800,2000,2200,2500].flatMap(n=>['blitz','classical'].map(t=>[n+'-'+t,n+' · '+t])))+'</select><p>حدّ التصنيف الأدنى للاعب صاحب الدور · عيّنة تاريخية من ليشس، كانون الثاني ٢٠١٣. ما في رابد.</p><div id="counts"></div><button id="backStats">رجوع</button>')
 const root=$('counts')
 $('backStats').onclick=back||(()=>browse(c))
 $('bucket').value=bucket()
 const [stats,graph]=await Promise.all([dataset('stats'),dataset('graph')])
 if(!root.isConnected)return
 function show(){
  s.bucket=$('bucket').value
  try{localStorage.setItem(key,JSON.stringify(s))}catch{}
  const row=stats?.[posKey(g)]?.[bucket()],edges=graph?.nodes[posKey(g)]?.moves
  if(!row||!edges||row.sample<30){root.textContent='ما عنا عيّنة كافية · '+(row?.sample??'—');return}
  const covered=m=>edges[m.uci]?.lines.some(([ci])=>ci===c)
  const n=row.moves.filter(covered).reduce((a,b)=>a+b.sample,0)
  root.innerHTML='<h3>التغطية '+Math.round(100*n/row.sample)+'% من '+row.sample+'</h3><p>التكرار · فوز أبيض / تعادل / فوز أسود</p>'+row.moves.map(m=>'<p>'+(covered(m)?'✓':'غير مغطّى')+' '+bdi(m.san)+' · '+m.sample+' ('+(m.frequency*100).toFixed(1)+'%) · '+bdi([m.white,m.draws,m.black].join(' / '))+'</p>').join('')
 }
 $('bucket').onchange=show;show()
}
function games(){
 openModal('مبارياتي','<p>الصق مباراة واحدة أو موقف. التحليل بيضلّ عهالجهاز.</p><textarea id="pgn" dir="ltr" aria-label="PGN / FEN"></textarea><select id="player" aria-label="لونك"><option value="w">الأبيض</option><option value="b">الأسود</option></select><button class="primary" id="import">حلّل</button><input id="pgnFile" type="file" accept=".pgn,.txt"><p id="parseError" role="alert"></p><h3>مواقف محفوظة</h3>')
 $('import').onclick=()=>importText($('pgn').value,$('player').value)
 $('pgnFile').onchange=async e=>{const f=e.target.files[0];if(f&&f.size<200000)$('pgn').value=await f.text();else $('parseError').textContent='حمّل مباراة أقل من ٢٠٠ كيلوبايت.'}
 for(const fen of s.saved||[]){
  const b=document.createElement('button');b.className='course';b.dir='ltr';b.textContent=fen;b.onclick=()=>openGame(fen);$('content').append(b)
 }
}
async function model(c){
 const game=(await dataset('games'))?.find(x=>x.course===courses[c].en)
 if(!game)return openModal('المباراة','المصدر مو متاح.')
 gameReview(game.moves,Rules.DEFAULT_POSITION,courses[c].black?'b':'w',game.white+' · '+game.black+' · '+game.date+' · '+game.event+' · '+game.result,game.result)
}
function importText(text,player='w'){
 try{
  text=text.trim()
  if(!text||text.length>200000)throw Error()
  if(Rules.validateFen(text).ok)return openGame(text)
  const g=new Chess()
  g.loadPgn(text,{strict:true})
  const history=g.history({verbose:true})
  if(!history.length)throw Error()
  gameReview(g.history(),history[0].before,player,'مباراتي · '+(g.getHeaders().Result||'*'),g.getHeaders().Result)
 }catch{
  const el=modal.open?$('parseError'):$('feedback')
  if(el)el.textContent='تأكّد من صيغة المباراة والنقلات القانونية.'
 }
}
async function gameReview(moves,initial,player,title,result){
 const g=new Chess(initial)
 const history=moves.map(san=>g.move(san,{strict:true}))
 let p=0
 const state=mountLab(g,title,'<div class="actions"><button id="stepBack">السابق</button><button id="stepNext">التالي</button><button id="resume">كمّل</button></div><div id="comment"></div><div id="findings"></div>',()=>gameReview(moves,initial,player,title,result),player==='b')
 function step(i){
  p=i;g.load(i?history[i-1].after:initial);paintLab()
  $('stepBack').disabled=!p;$('stepNext').disabled=p===moves.length
  $('comment').innerHTML=bdi(p+' / '+moves.length+' '+moves.slice(Math.max(0,p-5),p).join(' '))+positionSummary(g)
 }
 $('stepBack').onclick=()=>step(p-1);$('stepNext').onclick=()=>step(p+1)
 $('resume').onclick=()=>openGame(g.fen(),'engine',player)
 step(0)
 const [graph,engine]=await Promise.all([dataset('graph'),dataset('engine'),loadCards()])
 if(lab!==state)return
 const c=(player==='w'?s.whiteBook:s.blackBook)??(side()===+(player==='b')?s.c:player==='w'?0:7)
 $('findings').textContent=courses[c].name+' · فحص المواقف المخزّنة بس. الخروج عن الفرع مو بالضرورة غلطة.'
 let left=false,loss=false,hits=0
 function note(i,msg,answer){
  const b=document.createElement('button');b.className='course'
  b.textContent=(i+1)+' · '+moves[i]+' · '+msg
  b.onclick=()=>step(i);$('findings').append(b)
  if(answer){
   const f=history[i].before,add=document.createElement('button')
   add.textContent='أضف للمراجعة · '+answer
   add.onclick=()=>{queueSkill('recall',posKey(new Chess(f)),{fen:f,answer});add.textContent='انضاف للمراجعة'}
   $('findings').append(add)
  }
 }
 for(const [i,m] of history.entries()){
  const k=posKey(new Chess(m.before)),edges=graph?.nodes[k]?.moves,r=engine?.[k]
  if(graph&&!left&&!edges?.[m.lan]?.lines.some(([ci])=>ci===c)){
   left=true
   note(i,m.color===player?'طلعت من افتتاحك':'الخصم غيّر الفرع',m.color===player?Object.values(edges||{}).find(e=>e.lines.some(([ci])=>ci===c))?.san:null)
  }
  if(m.color!==player){
   if(cardsAll.some(t=>t.setupId===k&&t.avoid.includes(m.san)))note(i,'الخصم تجنّب المات الفوري')
   continue
  }
  const fork=cardsAll.find(t=>t.proof&&t.triggerId===k)
  if(fork&&!fork.answers.includes(m.san))note(i,'فرصة شوكة ملك ووزير',fork.answer)
  const mate=new Chess(m.before).moves().find(x=>x.endsWith('#'))
  if(mate&&!m.san.endsWith('#'))note(i,'فاتك مات بنقلة',mate)
  const ev=r?.lines.find(x=>x.uci===m.lan)
  if(ev)hits++
  if(!loss&&ev?.loss>=100){
   loss=true
   note(i,'أوّل خسارة مرصودة فوق بيدق تقريباً · عمق '+r.depth+(r.depth<16||!r.stable?' · أولي وغير مؤكّد':''),r.lines[0].san)
  }
 }
 addEngineReport(state,history,player,result)
 $('findings').insertAdjacentHTML('beforeend','<p>نقلاتك مع تقييم مخزّن · '+hits+'</p>')
}
