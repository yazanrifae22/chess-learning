'use strict'
// Inspect the moved piece on the resulting board. Sliding pieces stop at the first blocker.
function contacts(board,i){
 const piece=board[i],white=piece===piece.toUpperCase(),kind=piece.toLowerCase()
 const hits=[],guards=[],center=[]
 for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){
  if(!dx&&!dy)continue
  if(kind==='n'?Math.abs(dx*dy)!==2:Math.max(Math.abs(dx),Math.abs(dy))>1)continue
  if(kind==='p'&&(!dx||dy!==(white?-1:1)))continue
  if(kind==='r'&&dx&&dy||kind==='b'&&(!dx||!dy))continue
  for(let x=i%8+dx,y=(i>>3)+dy;x>=0&&x<8&&y>=0&&y<8;x+=dx,y+=dy){
   const j=y*8+x,p=board[j]
   if(p!=='.'){
    const target=labels[p.toLowerCase()]+' على '+bdi(sq(j))
    if((p===p.toUpperCase())===white)guards.push(target)
    else hits.push({target,rank:'pnbrqk'.indexOf(p.toLowerCase())})
    break
   }
   if([27,28,35,36].includes(j))center.push(bdi(sq(j)))
   if(!'qbr'.includes(kind))break
  }
 }
 return {hits:hits.sort((a,b)=>b.rank-a.rank).map(h=>h.target),guards,center}
}
function moveIdea(l,i){
 const m=l.moves[i], [a,b]=l.coords[i],before=l.boards[i],after=l.boards[i+1]
 if(m.endsWith('#'))return 'كش مات. لا يمكن أخذ القطعة المهاجمة أو حجب الكش أو نقل الملك إلى مربع آمن.'
 if(m.startsWith('O-O'))return 'يحتمي الملك في الجناح ويدخل الرخ إلى عمود '+bdi(m.startsWith('O-O-O')?'d':'f')+'. راقب ما إذا كانت بيادق الجناح قادرة على حمايته.'
 const {hits,guards,center}=contacts(after,b)
 const who=labels[before[a].toLowerCase()]
 const fromHome=a>>3===(i%2?0:7)
 let words=[]
 if(m.includes('x'))words.push('أخذ '+(labels[before[b].toLowerCase()]||'البيدق بالتجاوز')+' على '+bdi(sq(b)))
 if(m.endsWith('+'))words.push('كشّ يجبر الخصم على تأمين الملك')
 if(hits.length)words.push(who+' يهاجم '+hits.slice(0,2).join(' و'))
 else if(center.length)words.push(who+' يراقب '+center.join(' و')+' في الوسط')
 else if(guards.length)words.push(who+' يغطّي '+guards.slice(0,2).join(' و'))
 else if(fromHome)words.push('تخرج القطعة من الصف الخلفي وتفسح المجال لباقي القطع')
 else words.push('قارن خطوط '+who+' من '+bdi(sq(a))+' بخطوطه من '+bdi(sq(b))+' بعد النقلة')
 return words.join('. ')+'.'
}
function reason(i){
 const l=line()
 if(l.reasons.length)return l.reasons[i]
 let plan=i===l.point?l.plan:''
 if(l.notes&&[0,6,12].includes(i))plan=l.notes[i/6]
 return moveIdea(l,i)+(plan?' '+plan:'')
}
