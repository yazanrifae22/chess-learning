'use strict'

// Geometry, immediate legal moves, and tactical inferences are deliberately separate.
const visionLayers = [
 ['pins','ربط بالملك','الخط البنفسجي بيمرّ بقطعة ساترة ملكها. ممكن تتحرّك عالخط إذا بقي الملك محمي.'],
 ['loose','أخذ بلا استرداد مباشر','علامة ! عالقطعة اللي فيك تاخدها وما في رد قانوني بياخد قطعتك فوراً. دير بالك من ردّ أقوى بمكان تاني.'],
 ['support','دعم هندسي','الخط الأزرق المنقّط بيصل القطعة المهدّدة بالقطع اللي بتغطّيها هندسياً، حتى لو كانت مربوطة.'],
 ['overload','ضغط عالمدافع','علامة ×٢ بتدلّ على مدافع وحيد هندسياً لأكتر من قطعة مهدّدة. افحص إذا فعلاً فيك تستفيد.'],
 ['fork','هجوم مزدوج','الأسهم البنفسجية لقطعة فيها أكتر من هدف قانوني غير بيادق. الخصم إله ردّ بعد نقلة وحدة.'],
 ['king','الملك والكشّ','الدائرة الزرقا لنقلة ملك قانونية من دون تبييت. + لمربع وصول نقلة كش و # لمات بنقلة.'],
 ['files','أعمدة مفتوحة ونص مفتوحة','الخط الأصفر المتصل لعمود بلا بيادق. المتقطّع لعمود فيه بيادق للخصم بس.'],
 ['weak','مربعات بلا غطاء بيدق','المعيّن الأصفر لمربع فاضي بين c3 و f6 بيراقبه خصمك وما بيغطّيه بيدق إلك حالياً.'],
 ['break','دفعات احتكاك','السهم البرتقالي لدفعة بيدق قانونية بصير فيها مقابيل بيدق خصم عالقطر. لازم تحسب الأخذ قبلها.']
]

function visionLegend(){
 return '<details><summary>خريطة الرقعة</summary><p>من جهة صاحب الدور. فعّل طبقة أو طبقتين حتى تضلّ الرقعة واضحة.</p>'+
  visionLayers.map(([key,title,description],i)=>
   `<label style="display:block;padding-block:6px"><input type="checkbox" style="width:19px;height:19px;margin:0 0 0 7px;vertical-align:middle" data-vision="${key}" ${i<2?'checked':''}>${title}<small style="display:block">${description}</small></label>`
  ).join('')+'<p data-vision-notes aria-live="polite"></p></details>'
}

function inspectBoard(g){
 const result=Object.fromEntries(visionLayers.map(([key])=>[key,[]]))
 const pieces=g.board().flat().filter(Boolean)
 const turn=g.turn(),other=turn==='w'?'b':'w'
 const square=(x,y)=>'abcdefgh'[x]+(y+1)
 const points=q=>[q.charCodeAt(0)-97,Number(q[1])-1]
 const legal=g.moves({verbose:true})

 // Look from each king along each ray, stopping at the first two occupied cells.
 for(const king of pieces.filter(p=>p.type==='k')){
  const [kx,ky]=points(king.square)
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
   if(!dx&&!dy)continue
   let blocker
   for(let x=kx+dx,y=ky+dy;x>=0&&x<8&&y>=0&&y<8;x+=dx,y+=dy){
    const q=square(x,y),piece=g.get(q)
    if(!piece)continue
    if(!blocker&&piece.color===king.color){blocker=q;continue}
    if(blocker&&piece.color!==king.color&&(dx&&dy?'bq':'rq').includes(piece.type)){
     result.pins.push([q,king.square,blocker])
    }
    break
   }
  }
 }
 const threats=new Set(),defended=new Map(),targets=new Map()
 for(const m of legal){
  if(m.piece==='k'&&!m.isKingsideCastle()&&!m.isQueensideCastle())result.king.push([m.to,'○',m.san])
  if(/[+#]$/.test(m.san))result.king.push([m.to,m.san.at(-1),m.san])
  if(m.piece==='p'&&!m.captured&&!m.promotion && g.attackers(m.to,other).some(q=>g.get(q)?.type==='p')){
   result.break.push([m.from,m.to])
  }
  if(!m.captured)continue
  const victim=m.isEnPassant()?m.to[0]+m.from[1]:m.to
  threats.add(victim)
  if(m.captured!=='p'){
   if(!targets.has(m.from))targets.set(m.from,new Set())
   targets.get(m.from).add(victim)
  }
  // Use the resulting position: recapture may be impossible because of a pin,
  // or newly possible because the capture opened a line.
  const next=new Chess(m.after)
  if(!next.moves({verbose:true}).some(r=>r.to===m.to&&r.captured)){
   result.loose.push([victim,m.san])
  }
 }
 for(const victim of threats){
  const guards=g.attackers(victim,other)
  for(const guard of guards)result.support.push([guard,victim])
  if(guards.length===1){
   if(!defended.has(guards[0]))defended.set(guards[0],[])
   defended.get(guards[0]).push(victim)
  }
 }
 for(const [guard,list] of defended)if(list.length>1)result.overload.push([guard,...list])
 for(const [q,list] of targets)if(list.size>1)for(const t of list)result.fork.push([q,t])
 for(const file of 'abcdefgh'){
  const pawns=pieces.filter(p=>p.type==='p'&&p.square[0]===file)
  if(!pawns.some(p=>p.color===turn))result.files.push([file+'1',file+'8',pawns.length?'◌':'│'])
 }
 for(const file of 'cdef')for(let rank=3;rank<=6;rank++){
  const q=file+rank
  if(!g.get(q)&&g.isAttacked(q,other)&&!g.attackers(q,turn).some(a=>g.get(a)?.type==='p'))result.weak.push([q])
 }
 return result
}

let lastVision
function vision(g,flip){
 const controls=[...document.querySelectorAll('input[data-vision]')]
 const active=controls.filter(el=>el.checked).map(el=>el.dataset.vision)
 const key=g.fen()
 if(!lastVision||lastVision.key!==key)lastVision={key,marks:inspectBoard(g)}
 const marks=lastVision.marks
 const notes=visionLayers.filter(([k])=>active.includes(k)).map(([k,title])=>
  title+' · '+(marks[k].map(group=>'\u2066'+group.join(' → ')+'\u2069').join('، ')||'ما في'))
 for(const host of document.querySelectorAll('[data-vision-notes]'))host.textContent=notes.join(' / ')
 const point=q=>{
  const i=flip?63-indexOfSquare(q):indexOfSquare(q)
  return [i%8*100+50,Math.floor(i/8)*100+50]
 }
 const line=(a,b,color,dash,width)=>{
  const [x,y]=point(a),[u,v]=point(b)
  return `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" opacity=".79"/>`
 }
 const badge=(q,icon,color,offset)=>{
  const [x,y]=point(q)
  return `<g transform="translate(${x+offset} ${y-28})"><circle r="19" fill="#141323" stroke="${color}" stroke-width="4"/><text direction="ltr" text-anchor="middle" y="9" fill="${color}" font-family="Arial" font-size="26" font-weight="bold">${icon}</text></g>`
 }
 let svg=''
 if(active.includes('files'))for(const [a,b,type] of marks.files)svg+=line(a,b,'#ffd748',type==='│'?'none':'24 14',11)
 if(active.includes('support'))for(const [a,b] of marks.support)svg+=line(a,b,'#1d6aff','5 10',9)
 if(active.includes('pins'))for(const [a,b,c] of marks.pins)svg+=line(a,b,'#8628db','24 6',9)+badge(c,'↔','#e0a2ff',0)
 for(const k of ['fork','break'])if(active.includes(k))for(const [a,b] of marks[k]){
  svg+=arrowShape(indexOfSquare(a),indexOfSquare(b),flip,k==='fork'?'#9a31eb':'#ff922b',k==='fork')
 }
 if(active.includes('weak'))for(const [q] of marks.weak)svg+=badge(q,'◇','#ffe57e',0)
 if(active.includes('king'))for(const [q,icon] of marks.king)svg+=badge(q,icon,icon==='○'?'#78d2ff':'#ff8678',icon==='○'?-28:28)
 if(active.includes('overload'))for(const [q] of marks.overload)svg+=badge(q,'×2','#8cd7ff',-28)
 if(active.includes('loose'))for(const [q] of marks.loose)svg+=badge(q,'!','#ffab54',28)
 return svg
}
