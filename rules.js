'use strict'
const {Chess}=Rules
const posKey=g=>g.fen().split(' ').slice(0,4).join(' ')
const indexOfSquare=q=>(8-Number(q[1]))*8+q.charCodeAt(0)-97
const boardString=g=>g.board().flat().map(x=>!x?'.':x.color==='w'?x.type.toUpperCase():x.type).join('')
const pickRandom=list=>list[Math.floor(Math.random()*list.length)]
const loads=new Map()
function dataset(name){
 if(!loads.has(name))loads.set(name,fetch('data/'+name+'.json').then(r=>{
  if(!r.ok)throw Error(r.status)
  return r.json()
 }).catch(()=>{loads.delete(name);return null}))
 return loads.get(name)
}
function replay(moves){
 const g=new Chess()
 for(const m of moves)g.move(m,{strict:true})
 return g
}
function hydrate(l){
 if(l.fens)return
 const g=new Chess()
 l.fens=[g.fen()];l.coords=[];l.boards=[boardString(g)]
 for(const san of l.moves){
  const m=g.move(san,{strict:true})
  if(m.san!==san)throw Error(san)
  l.fens.push(g.fen());l.coords.push([m.from,m.to].map(indexOfSquare));l.boards.push(boardString(g))
 }
}
for(const c of courses)for(const l of c.lines){
 for(const prop of ['boards','coords'])Object.defineProperty(l,prop,{
  configurable:true,get(){hydrate(l);return this[prop]},
  set(value){Object.defineProperty(this,prop,{value})}
 })
}
function legalClick(g,from,to){
 const moves=g.moves({square:sq(from),verbose:true}).filter(m=>m.to===sq(to))
 if(moves.length<2)return moves[0]
 const promotion=prompt('اختار الترقية  Q وزير · R رخ · B فيل · N حصان','Q')?.trim().toLowerCase()
 return moves.find(m=>m.promotion===promotion)
}
function formatEval(row,black=false){
 if(!row)return 'غير متاح'
 const mult=black?-1:1
 return bdi(row.mate!=null?'M'+mult*row.mate:row.cp!=null?(mult*row.cp/100).toFixed(2):'—')
}
function arrowShape(a,b,flip,fill,dashed=false){
 if(flip){a=63-a;b=63-b}
 const x=a%8*100+50,y=(a>>3)*100+50,dx=b%8*100+50-x,dy=(b>>3)*100+50-y,d=Math.hypot(dx,dy)
 return '<g transform="translate('+x+' '+y+') rotate('+Math.atan2(dy,dx)*180/Math.PI+')" fill="'+fill+'"><path stroke="'+fill+'" stroke-width="14" '+(dashed?'stroke-dasharray="14 8"':'')+' d="M22 0H'+(d-34)+'"/><path d="M'+(d-38)+' -22L'+(d-6)+' 0 '+(d-38)+' 22Z"/></g>'
}
function threats(g,flip){
 return g.moves({verbose:true}).filter(m=>m.captured).map(m=>arrowShape(indexOfSquare(m.from),indexOfSquare(m.to),flip,'#fb525c',true)).join('')
}
function coachHint(l,p,n){
 const m=l.moves[p]
 if(n===1)return m.includes('#')?'دوّر على مات بنقلة':m.includes('+')?'فتّش عن كش':m.includes('x')?'أي قطعة فيك تاخدها؟':m.startsWith('O-O')?'أمّن ملكك':'جرّب تلاقي نقلة باتجاه عمود '+bdi(sq(l.coords[p][1])[0])
 return 'جرّب '+labels[l.boards[p][l.coords[p][0]].toLowerCase()]+' على '+bdi(sq(l.coords[p][0]))
}
async function engineAt(k){
 let hash=0
 for(const char of k)hash=(Math.imul(hash,31)+char.charCodeAt(0))|0
 return (await dataset('engine-'+(hash&31)))?.[k]
}
async function courseDetail(c){
 const course=courses[c]
 if(course.loaded)return
 const details=await dataset('course-'+c)
 if(!details||!course.lines.every(l=>details[l.id]))return
 for(const l of course.lines)Object.assign(l,details[l.id])
 course.loaded=true
 if(s.c===c&&!lab){
  if($('details').open)renderStory()
  if(!s.mode&&!done()&&c!==0)$('cue').textContent=line().hint||line().plan||course.cue
 }
}
const scripts=new Map()
function loadDeck(name){
 if(!scripts.has(name))scripts.set(name,new Promise((resolve,reject)=>{
  const el=document.createElement('script')
  el.onload=()=>resolve(true)
  el.onerror=()=>{scripts.delete(name);reject(Error(name))}
  el.src='data/'+name+'.js'
  document.head.append(el)
 }))
 return scripts.get(name)
}
let cardsAll=[]
async function loadCards(){
 if(cardsAll.length)return true
 try{
  await Promise.all(['traps','forks'].map(loadDeck))
  cardsAll=[...traps,...forks]
  return true
 }catch{return false}
}
async function withCards(run){
 if(cardsAll.length||await loadCards())return run()
 openModal('تعذّر تحميل الفخاخ','تأكّد من الاتصال وجرّب مرّة تانية.')
}