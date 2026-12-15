'use strict'
// Independent consumer checks. Only public chess.js methods are used.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {Chess} = require('chess.js')
const read = (file, name) => JSON.parse(fs.readFileSync(__dirname+'/../data/'+file, 'utf8')
  .replace(new RegExp('^\\s*const\\s+'+name+'\\s*=\\s*'), '').replace(/;\s*$/, ''))
const courses = read('library.js', 'courses')
const traps = read('traps.js', 'traps')
const {nodes} = require('../data/graph.json')
const games = require('../data/games.json')
const stats = require('../data/stats.json')
const engine = require('../data/engine.json')
const key = g => g.fen().split(' ').slice(0,4).join(' ')
function replay(moves) {
  const game = new Chess()
  for (const san of moves) {
    assert(!game.isGameOver(), 'Moves after game over')
    assert.equal(game.move(san,{strict:true}).san, san)
  }
  return game
}
const seen = new Set(), setups = new Map()
let variants = 0, defenses = 0, histories = 0, groups = 0
for (const t of traps) {
  assert(!seen.has(t.id))
  seen.add(t.id)
  const source = courses[t.c].lines.find(l => l.id===t.sourceLine)
  assert(source)
  const n = t.setup.length-Number(t.setupStatus==='experimental')
  assert.deepEqual(t.setup.slice(0,n), source.moves.slice(0,n))
  const g = replay(t.setup)
  assert.equal(key(g),t.setupId)
  assert.notEqual(g.turn(),t.side)
  assert(t.answers.includes(t.answer))
  assert(t.conditional)
  assert(t.avoid.length)
  const tested = setups.get(t.setupId) || new Set()
  setups.set(t.setupId,tested)
  for (const san of t.avoid) {
    if (tested.has(san)) continue
    g.move(san,{strict:true})
    assert(!g.moves().some(m=>m.endsWith('#')), 'Avoidance allows mate: '+san)
    g.undo()
    tested.add(san)
    defenses++
  }
  for (const x of [t,...t.variants]) {
    assert(!t.avoid.includes(x.mistake))
    g.move(x.mistake,{strict:true})
    assert.equal(key(g),x.triggerId)
    assert.equal(g.turn(),t.side)
    assert(x.answers.length)
    assert.deepEqual([...x.answers].sort(),g.moves().filter(m=>m.endsWith('#')).sort())
    for (const san of x.answers) {
      g.move(san,{strict:true})
      assert(g.isCheckmate())
      assert.equal(g.moves().length,0)
      g.undo()
    }
    g.undo()
    tested.add(x.mistake)
    variants++
  }
}
for(const [id,tested] of setups) {
  assert.deepEqual(new Set(new Chess(id+' 0 1').moves()),tested,id)
}
console.log('Cards, unique setups, mistake entries, distinct avoidances:',traps.length,setups.size,variants,defenses)
for(const game of games){
  assert(courses.some(c=>c.en===game.course))
  assert.deepEqual(game.moves.slice(0,game.path.length),game.path)
  const g = replay(game.moves)
  if(g.isCheckmate()) assert.equal(game.result,g.turn()==='w'?'0-1':'1-0')
  const imported = new Chess()
  imported.loadPgn(g.pgn(),{strict:true})
  assert.equal(imported.fen(),g.fen())
  histories++
}
for(const [fen,groupsByRating] of Object.entries(stats)){
  assert(nodes[fen])
  const moves = new Map(new Chess(fen+' 0 1').moves({verbose:true}).map(m=>[m.lan,m.san]))
  for(const [bucket,r] of Object.entries(groupsByRating)){
    assert(/^\d+-(blitz|rapid|classical)$/.test(bucket))
    for(const field of ['white','draws','black','sample']){
      assert.equal(r[field],r.moves.reduce((s,m)=>s+m[field],0))
    }
    for(const m of r.moves) {
      assert.equal(m.sample,m.white+m.draws+m.black)
      assert(Math.abs(m.frequency-m.sample/r.sample)<1e-8)
      assert.equal(moves.get(m.uci),m.san)
    }
    groups++
  }
}
console.log('Model game round trips and historical groups:',histories,groups)
let discrepancies = 0, edges = 0, risks = 0
for(const [fen,node] of Object.entries(nodes)){
  const r = engine[fen]
  assert.equal(r.engine,'Stockfish 18')
  assert(Number.isFinite(Date.parse(r.date)))
  const sign = fen.split(' ')[1]==='w'?1:-1
  for(const [uci,edge] of Object.entries(node.moves)){
    const m = r.lines.find(m=>m.uci===uci)
    assert(m && m.depth>0 && m.nodes>0)
    assert.equal(m.san,edge.san)
    assert.equal(m.pv[0],uci)
    const top = r.lines[0]
    if(m.cp!=null && top.cp!=null){
      const diff = (top.cp-m.cp)*sign
      assert.equal(m.loss,Math.max(0,diff))
      if(diff<0)discrepancies++
      if(diff>=100)risks++
    }else assert.equal(m.loss,null)
    edges++
  }
}
console.log('Engine-covered edges, restricted move beating first PV, loss >=100cp:',edges,discrepancies,risks)
const ep = replay(['e4','a5','e5','d5'])
assert(ep.move('exd6').isEnPassant())
assert(!ep.get('d5'))
ep.undo()
assert(key(ep).endsWith(' d6'))
const castle = replay(['e4','e5','Nf3','Nc6','Bc4','Nf6','O-O'])
assert.equal(castle.get('f1').type,'r')
assert.equal(castle.fen().split(' ')[2],'kq')
const promotion = new Chess('8/P7/8/8/8/8/4k3/K7 w - - 0 1')
assert.equal(promotion.moves({square:'a7'}).length,4)
assert.equal(promotion.move('a8=N').promotion,'n')
assert(replay(['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8']).isThreefoldRepetition())
assert(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').isStalemate())
console.log('EP, undo, castling, promotion, repetition, stalemate passed')
const line = 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ Bd7 Qe2 Be7 Nf3 Nxd5 Bxd7+ Qxd7 Nxe5 Qe6'.split(' ')
const blocked = replay(line.slice(0,9))
assert.equal(blocked.get('d5').type,'p')
assert(!blocked.attackers('f7','w').includes('c4'))
const comparison = replay(line)
const root = engine[key(comparison)]
assert(root.depth>=24)
for(const candidate of ['Nd3','Nf3','d3','O-O']) assert(root.lines.some(m=>m.san===candidate))
comparison.move('O-O')
assert(!comparison.moves().includes('Qxe2+'))
comparison.undo()
comparison.move('Nd3')
comparison.move('Qxe2+')
assert.deepEqual(comparison.moves(),['Kxe2'])
comparison.move('Kxe2')
assert(!comparison.fen().split(' ')[2].match(/[KQ]/))
assert.equal(comparison.board().flat().filter(p=>p?.type==='q').length,0)
const pinned = new Chess('4r2k/8/8/8/8/2p5/4N3/4K3 w - - 0 1')
assert(pinned.attackers('c3','w').includes('e2'))
assert(!pinned.moves({square:'e2'}).includes('Nxc3'))
console.log('Blocked c4–f7, Polerio comparison, legal capture vs geometric pin passed')
