// Offline search only. Fast enumeration uses chess.js 1.4.0 internals.
// Publication replays the concrete proof through the public SAN interface.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {Chess} = require('chess.js')
const file = name => path.join(__dirname, '..', name)
const read = name => fs.readFileSync(file(name), 'utf8')
const courses = JSON.parse(read('data/library.js').replace(/^\s*const courses\s*=\s*/, '').replace(/;\s*$/, ''))
const graph = require('../data/graph.json').nodes
const key = game => game.fen().split(' ').slice(0,4).join(' ')
function mateMoves(g) {
  const ms = g._moves(), mates = []
  for(const a of ms) {
    g._makeMove(a)
    if (g.isCheckmate()) mates.push(a)
    g._undoMove()
  }
  return mates.map(m=>g._moveToSan(m,ms))
}
function triggers(found,setupId,c,setup,refs) {
    const g = new Chess(setupId+' 0 1'), legal=g._moves(), danger=[], avoid=[]
    for (const m of legal) {
      g._makeMove(m)
      const answers=mateMoves(g)
      g._undoMove()
      if (answers.length) danger.push({mistake:g._moveToSan(m,legal), answers})
      else avoid.push(m)
    }
    if(!avoid.length || !danger.length) return
    found.push({setupId,c,setup,refs,danger,avoid:avoid.map(m=>g._moveToSan(m,legal))})
}
function mine() {
  const found = []
  for(const [setupId,node] of Object.entries(graph)) {
    const refs = [...Object.values(node.moves).flatMap(e=>e.lines),...node.ends||[]]
    const [c,i,ply] = refs[0], line = courses[c].lines[i]
    const setup = line.moves.slice(0,ply)
    if(setup.length<5) continue
    triggers(found,setupId,c,setup,refs)
  }
  return found
}
function expand(rows) {
  const missing = new Set(courses.flatMap((course,c)=>['w','b'].filter(side=>
    !rows.some(r=>r.c===c && new Chess(r.setupId+' 0 1').turn()!==side)).map(side=>c+side)))
  const seen = new Set(rows.map(r=>r.setupId))
  for(const [fen,node] of Object.entries(graph)){
    const g = new Chess(fen+' 0 1'), [c,i,ply] = Object.values(node.moves)[0]?.lines[0] || node.ends[0]
    const line=courses[c].lines[i], setup=line.moves.slice(0,ply)
    if(setup.length<6 || !missing.has(c+g.turn())) continue
    const ms=g._moves()
    for (const m of ms) {
      if(!['b','n','q','r'].includes(m.piece)) continue
      g._makeMove(m)
      const position=key(g)
      if(!g.isCheck() && !seen.has(position)) {
        // A hypothetical pass is a search heuristic only. Keep real legal branches exclusively.
        const ghost = new Chess(position+' 0 1')
        ghost.setTurn(m.color)
        if (mateMoves(ghost).length && !mateMoves(g).length) {
          seen.add(position)
          g._undoMove()
          triggers(rows,position,c,[...setup,g._moveToSan(m,ms)],[[c,i,ply]])
          continue
        }
      }
      g._undoMove()
    }
  }
  return rows
}
const names={q:'الوزير',r:'الرخ',n:'الحصان',b:'الفيل',p:'البيدق',k:'الملك'}
const rows=expand(mine())
const traps=[]
for(const {setupId,c,setup,refs,danger,avoid} of rows){
  const game=new Chess()
  for(const san of setup) game.move(san,{strict:true})
  assert.equal(key(game),setupId)
  const actual = Object.values(graph[setupId]?.moves||{}).map(e=>e.san)
  const natural = m=>Number(actual.includes(m))*8+Number(m.includes('x'))*4+Number(m.startsWith('K'))*2+Number(m.startsWith('O'))
  avoid.sort((a,b)=>natural(b)-natural(a))
  for(const san of avoid) {
    game.move(san,{strict:true})
    assert(!game.moves().some(s=>s.endsWith('#')))
    game.undo()
  }
  const groups = new Map()
  for(const {mistake,answers} of danger.sort((a,b)=>natural(b.mistake)-natural(a.mistake))){
    const m=game.move(mistake,{strict:true}), answer=answers[0], side=game.turn(), triggerId=key(game)
    assert.deepEqual(game.moves().filter(s=>s.endsWith('#')).sort(),[...answers].sort())
    const a=game.move(answer,{strict:true})
    assert(game.isCheckmate())
    const king=game.board().flat().find(p=>p?.type==='k' && p.color===m.color).square
    const attackers=game.attackers(king,side)
    game.undo()
    game.undo()
    const group=a.lan
    const entry={mistake,triggerId,answers}
    if(groups.has(group)){groups.get(group).variants.push(entry);continue}
    const id='mate-'+createHash('sha256').update(setupId+'|'+group).digest('hex').slice(0,20)
    const motif=attackers.length>1?'كش مزدوج':!attackers.includes(a.to)?'كش بالكشف':'مات بـ'+names[a.piece]
    const story='عيونك عالملك بـ '+king+'، وتذكّر طريق '+names[a.piece]+' من '+a.from+' لـ '+a.to+' . الكش جايي من '+attackers.join(' و ')+'.'
    const lure=m.captured?'أخذ '+names[m.captured]+' ممكن يغري الخصم. ':m.piece==='k'?'ممكن يفكّر إنّه هيك عم يأمّن الملك. ':''
    const why=lure+'شوف شو صار بعد ما الخصم حرّك '+names[m.piece]+' من '+m.from+' لـ '+m.to+'. صار فيك تعطي مات بنقلة. الملك ما عنده مهرب، ولا في ردّ قانوني بيشيل الكش.'
    const recovery='إذا لعب الخصم '+avoid[0]+' ما عاد في مات بنقلة. ارجع عدّ الكشّات وشوف إذا قطعتك عـ '+a.from+' بعدها موجودة وبأمان. هاد دفاع ضدّ المات الفوري بس.'
    const line=courses[c].lines[refs[0][1]]
    const t={version:1,id,c,side,setupId,setup,...entry,answer,avoid,variants:[],motif,
      tier:'B',difficulty:attackers.includes(a.to)?1:2,reward:'مات بنقلة',name:motif+' · '+a.to+' / '+king,
      story,why,recovery,sourceLine:line.id,variation:line.name,classification:'verified tactical trap',
      setupStatus:graph[setupId]?'library example':'experimental',verification:'chess.js 1.4.0 checkmate',
      safety:null,frequency:null,engine:null,conditional:true}
    traps.push(t)
    groups.set(group,t)
  }
}
assert.equal(new Set(traps.map(t=>t.id)).size,traps.length)
const output='const traps = '+JSON.stringify(traps,null,0)+'\n'
const report=[
  '# Conditional mate exercises',
  '',
  'Run `node tools/traps.cjs` after rebuilding the position graph. This checks every legal defense at graph nodes after at least five plies and every immediate reply. When a color is missing, it also searches for a non-checking piece move threatening mate from positions after six plies. A hypothetical pass filters search candidates only. Published sequences use actual legal moves.',
  '',
  traps.length+' cards from '+rows.length+' positions cover '+rows.reduce((n,r)=>n+r.danger.length,0)+' mate-in-one mistakes. Alternative mistakes with the same first mating move share a card. Every answer is checkmate by legal replay. Every avoidance rules out mate in one only. B denotes a situational tactic and does not grade the setup as sound. No frequency, optimal defense, engine score or real-game attribution is inferred. Experimental setups remain optional. Difficulty is an instructional estimate. No search for longer forced combinations is implied.',
  '',
  '| Course | White attacks | Black attacks | Experimental setups (cards) |',
  '|---|---:|---:|---:|',
  ...courses.map((course,c)=>{
    const group=traps.filter(t=>t.c===c)
    return '| '+[course.en,...['w','b'].map(s=>group.filter(t=>t.side===s).length),group.filter(t=>t.setupStatus==='experimental').length].join(' | ')+' |'
  }),
  '',
  '| ID | Course | Example mistake | Mate | Avoidance example |',
  '|---|---|---|---|---|',
  ...traps.map(t=>'| '+[t.id,courses[t.c].en,t.mistake,t.answer,t.avoid[0]].join(' | ')+' |'),''
].join('\n')
for(const [name,content] of [['data/traps.js',output],['TRAP_CATALOG.md',report]]){
  if(process.argv.includes('--check')) assert.equal(read(name).replaceAll('\r\n','\n'),content)
  else fs.writeFileSync(file(name),content)
}
console.log(report.split('\n').slice(0,26).join('\n'))
