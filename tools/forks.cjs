// Rebuild with chess.js 1.4.0. Fast search uses its internal 0x88 board.
// The independent proof checker below uses public SAN and board operations.
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const assert = require('node:assert/strict')
const {Chess} = require('chess.js')
const file = name => path.join(__dirname, '..', name)
const read = name => fs.readFileSync(file(name), 'utf8')
const courses = JSON.parse(read('data/library.js').replace(/^\s*const courses\s*=\s*/, '').replace(/;\s*$/, ''))
const graph = require('../data/graph.json').nodes
const key = g => g.fen().split(' ').slice(0,4).join(' ')
const value = {p:1,n:3,b:3,r:5,q:9,k:0}
const gain = m => (value[m.captured] || 0) + (m.promotion ? value[m.promotion]-1 : 0)
const jumps = [-33,-31,-18,-14,14,18,31,33]
const hits = (a,b) => jumps.includes(a-b)
const queen = (g,x,color) => !(x & 0x88) && g._board[x]?.type==='q' && g._board[x].color===color
const sq = n => 'abcdefgh'[n%16]+(8-(n>>4))
function proofFor(g,m,a){
  const replies=g._moves(), proof=[]
  let minGain=Infinity
  if(!replies.length) return null
  for(const d of replies){
    if(d.to===a.to) return null
    g._makeMove(d)
    const captures=g._moves({piece:'n'}).filter(b=>b.from===a.to && b.captured==='q')
    if(!captures.length){g._undoMove();return null}
    const b=captures[0], capture=g._moveToSan(b,g._moves())
    g._makeMove(b)
    const counters=g._moves()
    let worst=null, bad=!counters.length
    for (const e of counters){
      g._makeMove(e)
      bad=g.isCheckmate()
      g._undoMove()
      if(bad) break
      if(!worst || gain(e)>gain(worst)) worst=e
    }
    if(!bad){
      minGain=Math.min(minGain,gain(a)+gain(b)-gain(m)-gain(d)-gain(worst))
      proof.push([null,capture,g._moveToSan(worst,counters)])
    }
    g._undoMove()
    g._undoMove()
    if(bad || minGain<1) return null
    proof.at(-1)[0]=g._moveToSan(d,replies)
  }
  return {proof,minGain}
}
function forksAfter(g,m){
  const found=[], king=g._kings[m.color]
  for(const a of g._moves({piece:'n'})){
    if(!hits(a.to,king)) continue
    const target=jumps.map(j=>j+a.to).find(x=>queen(g,x,m.color))
    if(target==null) continue
    g._makeMove(a)
    const result=proofFor(g,m,a)
    g._undoMove()
    if(result) found.push({...result,answer:g._moveToSan(a,g._moves()),king:sq(king),
      target:sq(target),from:sq(a.from),to:sq(a.to)})
  }
  return found
}
function immediateMate(g){
  return g._moves().some(m=>{
    g._makeMove(m)
    const yes=g.isCheckmate()
    g._undoMove()
    return yes
  })
}
const forks=[]
function inspect(setupId,setup,c,i,experimental=false){
  const g=new Chess(setupId+' 0 1'), legal=g._moves(), avoid=[], danger=[]
  const actual=Object.values(graph[setupId]?.moves||{}).map(e=>e.san)
  for(const m of legal){
    g._makeMove(m)
    const wins=forksAfter(g,m)
    if(wins.length){
      if(!immediateMate(g)) danger.push({m,wins,triggerId:key(g),side:g.turn()})
    }else avoid.push(m)
    g._undoMove()
  }
  if(!danger.length || !avoid.length) return
  const san=m=>g._moveToSan(m,legal)
  const natural=m=>8*actual.includes(san(m))+4*!!m.captured+2*(m.piece==='k')+Number(san(m).includes('O'))
  const order=(x,y)=>natural(y)-natural(x)
  const safe=avoid.sort(order).filter(m=>{
    g._makeMove(m)
    const ok=!immediateMate(g)
    g._undoMove()
    return ok
  }).map(san)
  if(!safe.length) return
  const groups=new Map()
  for(const {m,wins,triggerId,side} of danger.sort((x,y)=>order(x.m,y.m))){
    const mistake=san(m),answers=wins.map(w=>w.answer)
    const {from,to,king,target,answer,minGain,proof}=wins[0]
    const group=from+to+target+king
    const entry={mistake,answers,triggerId,proof,minGain}
    if(groups.has(group)){groups.get(group).variants.push(entry);continue}
    const id='fork-'+createHash('sha256').update(setupId+'|'+group).digest('hex').slice(0,20)
    const line=courses[c].lines[i]
    const lure=m.captured?'الأخذ مغري، بس شو كلفة النقلة؟ ':''
    const t={version:1,id,c,side,setupId,setup,...entry,answer,avoid:safe,variants:[],
      motif:'شوكة ملكية',name:'شوكة الحصان · '+king+' / '+target,tier:'B',difficulty:proof.length>2?4:3,
      reward:'صافي +'+minGain+' عالأقل لحدّ أول ردّ بعد أخذ الوزير',
      story:'تخيّل مثلّث بين الملك عـ '+king+' والوزير عـ '+target+' ومربّع القفزة '+to+'.',
      why:lure+'بعد النقلة من '+sq(m.from)+' لـ '+sq(m.to)+'، نطّ بالحصان من '+from+' لـ '+to+'. الكش بيجبر الخصم يردّ، وبكل ردّ قانوني فيك تاخد الوزير عـ '+target+'. حسبنا حتى أقوى أخذ مباشر بعدها، مو نتيجة المباراة.',
      recovery:'إذا لعب الخصم '+safe[0]+'، ما في شوكة ملك ووزير بتضمن ربح بهالحساب القصير. قبل القفزة شوف مين بيقدر ياخد الحصان وإذا الوزير لسا بمداه.',
      sourceLine:line.id,variation:line.name,classification:'verified tactical trap',
      setupStatus:experimental?'experimental':'library example',verification:'chess.js 1.4.0 exhaustive check evasions and immediate replies',
      safety:null,frequency:null,engine:null,conditional:true}
    groups.set(group,t)
    forks.push(t)
  }
}
function mine(){
  const nodes=Object.entries(graph).map(([fen,node])=>{
    const [c,i,ply]=Object.values(node.moves)[0]?.lines[0] || node.ends[0]
    return {fen,c,i,setup:courses[c].lines[i].moves.slice(0,ply)}
  })
  for(const {fen,c,i,setup} of nodes) inspect(fen,setup,c,i)
  console.log('Library',courses.map((course,c)=>forks.filter(t=>t.c===c).length))
  const missing=new Set(courses.flatMap((course,c)=>['w','b'].filter(side=>!forks.some(t=>t.c===c&&t.side===side)).map(side=>c+side)))
  const seen=new Set(Object.keys(graph))
  for(const {fen,c,i,setup} of nodes){
    const g=new Chess(fen+' 0 1')
    if(setup.length<6 || !missing.has(c+g.turn())) continue
    for(const a of g._moves({piece:'n'})){
      g._makeMove(a)
      const position=key(g), king=g._kings[g.turn()]
      // Potential royal fork after a quiet reply or one queen/king move.
      const near=jumps.some(j=>{
        const x=a.to+j
        return !(x&0x88) && (hits(x,king)||jumps.some(k=>queen(g,x+k,g.turn())))
      })
      const valid=near && !seen.has(position) && !immediateMate(g)
      g._undoMove()
      if(valid){
        seen.add(position)
        inspect(position,[...setup,g._moveToSan(a,g._moves())],c,i,true)
      }
    }
  }
}
// Independent verification. Compute final material from actual boards, not the
// gain() shortcut. Each branch includes every legal response to the check.
function material(g,side){
  return g.board().flat().reduce((n,p)=>p?n+value[p.type]*(p.color===side?1:-1):n,0)
}
function replay(g,san){
  const m=g.move(san,{strict:true})
  assert.equal(m.san,san)
  return m
}
function after(g,san,fn){
  const m=replay(g,san)
  try{return fn(m)} finally {g.undo()}
}
function guarantee(g,san,base,branch){
  return after(g,san,a=>{
    const targets=g.board().flat().filter(p=>p&&p.color!==a.color&&g.attackers(p.square,a.color).includes(a.to))
    if(a.piece!=='n'||!targets.some(p=>p.type==='k')||!targets.some(p=>p.type==='q')) return -Infinity
    const defenses=g.moves()
    if(!defenses.length) return -Infinity
    if(branch) assert.deepEqual(branch.map(b=>b[0]).sort(),[...defenses].sort())
    return Math.min(...defenses.map(d=>after(g,d,()=>{
      const b=branch?.find(r=>r[0]===d)
      const captures=g.moves({square:a.to,verbose:true}).filter(m=>m.piece==='n'&&m.captured==='q')
      return Math.max(...captures.map(m=>after(g,m.san,()=>{
        if(b) assert.equal(m.san,b[1])
        const legal=g.moves()
        if(!legal.length||legal.some(r=>r.endsWith('#'))) return -Infinity
        const worst=Math.min(...legal.map(r=>after(g,r,()=>material(g,a.color)-base)))
        if(b) assert.equal(after(g,b[2],()=>material(g,a.color)-base),worst)
        return worst
      })))
    })))
  })
}
function validate(t){
  const g=new Chess()
  t.setup.forEach(san=>replay(g,san))
  assert.equal(key(g),t.setupId)
  assert(t.avoid.length>0)
  const base=material(g,t.side)
  for(const entry of [t,...t.variants]){
    after(g,entry.mistake,()=>{
      assert.equal(key(g),entry.triggerId)
      assert.equal(g.turn(),t.side)
      assert(!g.moves().some(san=>san.endsWith('#')))
      assert(entry.minGain>0)
      assert.equal(guarantee(g,entry.answers[0],base,entry.proof),entry.minGain)
      for(const san of entry.answers.slice(1)) assert(guarantee(g,san,base)>0)
    })
  }
  for(const san of t.avoid) after(g,san,()=>{
    const legal=g.moves()
    assert(!legal.some(m=>m.endsWith('#')))
    for (const m of legal.filter(m=>/^N.*\+$/.test(m))) assert(guarantee(g,m,base)<=0)
  })
}
const checking=process.argv.includes('--check')
if(checking) forks.push(...JSON.parse(read('data/forks.js').replace(/^const forks = /,'')))
else mine()
assert.equal(new Set(forks.map(t=>t.id)).size,forks.length)
assert.equal(new Set(forks.map(t=>t.c)).size,courses.length)
forks.forEach(validate)
const report=[
  '# Royal knight forks',
  '',
  'Run `node tools/forks.cjs` to mine and validate, or `node tools/forks.cjs --check` to replay the shipped evidence using chess.js 1.4.0. These optional mistake examples are not claims of theory, setup soundness, frequency, engine approval or a won game.',
  '',
  'Every graph position was searched for legal deviations permitting a knight to check the king while attacking the queen. If a course lacked one attacking color, the search also tried an extra knight move from course positions after at least six plies, filtered by proximity to the king or queen. These extra setups are experimental. Transpositions use the first associated course. B indicates conditional, situational play.',
  '',
  'The proof starts **before** the mistake and includes that move, the fork, every legal check evasion, capture of the queen by the same knight and the immediate reply maximizing opposing material gain, including captures elsewhere and promotions. Every immediate reply is tested, one worst witness is stored. Pawns count 1, bishops and knights 3, rooks 5 and queens 9. Checkmate on the immediate counter is excluded. No gain beyond this five-ply horizon is established. Avoidances rule out this specific positive-gain fork test and mate in one, not other dangerous tactics.',
  '',
  forks.length+' cards and '+forks.reduce((n,t)=>n+t.variants.length,0)+' additional triggers grouped by setup, knight move and targets. Every variant stores its own proof and material floor for its first listed answer.',
  '',
  '| Course | White forks | Black forks | Experimental cards |',
  '|---|---:|---:|---:|',
  ...courses.map((course,c)=>{
    const list=forks.filter(t=>t.c===c)
    return '| '+[course.en,...['w','b'].map(s=>list.filter(t=>t.side===s).length),list.filter(t=>t.setupStatus==='experimental').length].join(' | ')+' |'
  }),''
].join('\n')
if(!checking){
  fs.writeFileSync(file('data/forks.js'),'const forks = '+JSON.stringify(forks)+'\n')
  fs.writeFileSync(file('FORKS.md'),report)
}
console.log(report)
