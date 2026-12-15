// From site/: node tools/stats.cjs ../build/2013-01.pgn.zst (Python 3.14)
const fs = require('node:fs')
const {createHash} = require('node:crypto')
const {execFileSync} = require('node:child_process')
const {Chess} = require('chess.js')
const {nodes} = require('../data/graph.json')
const source = 'https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst'
const hash = 'aa40b3671fa3cf1072eb182892cd90b0e1e003a4a5943492f64b77e7f3fd1635'
const file = process.argv[2] || '../build/2013-01.pgn.zst'
if(createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==hash) throw Error('Expected '+source)
const text = execFileSync(process.env.PYTHON || (process.platform==='win32'?'py':'python3'),
  ['-c',"import compression.zstd as z,sys; sys.stdout.buffer.write(z.open(sys.argv[1]).read())",file],
  {maxBuffer:256*1024*1024}).toString('utf8')
const initial = new Chess().fen().split(' ').slice(0,4).join(' ')
const data = {}, cache = new Map(), newCounts = ()=>({white:0,draws:0,black:0,sample:0})
const speeds = {}
let included=0,invalid=0
for(const pgn of text.split(/(?=^\[Event ")/m)){
  const speed = /^\[Event "Rated (Blitz|Rapid|Classical) game"\]/.exec(pgn)?.[1]?.toLowerCase()
  const result = {'1-0':'white','0-1':'black','1/2-1/2':'draws'}[/\[Result "(.*?)"\]/.exec(pgn)?.[1]]
  const white=Number(/\[WhiteElo "(\d+)"\]/.exec(pgn)?.[1]),black=Number(/\[BlackElo "(\d+)"\]/.exec(pgn)?.[1])
  const body=pgn.match(/^1\. (.*)$/m)?.[1]
  if(!speed || !result || !white || !black || !body || pgn.includes('[FEN ')) continue
  included++
  speeds[speed]=(speeds[speed]||0)+1
  let fen=initial
  const visited = new Set()
  for(const san of body.replace(/\{[^}]*\}/g,'').replace(/\d+\.+/g,'').trim().split(/\s+/)){
    if(!nodes[fen] || visited.has(fen) || ['1-0','0-1','1/2-1/2','*'].includes(san)) break
    visited.add(fen)
    if(!cache.has(fen)) {
      const legal=new Chess(fen+' 0 1').moves({verbose:true})
      cache.set(fen,new Map(legal.map(m=>[m.san,m.lan])))
    }
    const uci=cache.get(fen).get(san)
    if(!uci){invalid++;break}
    const elo=fen.split(' ')[1]==='w'?white:black
    const bucket=[2500,2200,2000,1800,1600,1400,1200,1000,0].find(x=>x<=elo)
    if(bucket>=1000) {
      const group=(data[fen]??={})[bucket+'-'+speed]??={...newCounts(),moves:{}}
      const move=group.moves[uci]??={uci,san,...newCounts()}
      for(const row of [group,move]) {row[result]++;row.sample++}
    }
    fen=nodes[fen].moves[uci]?.next
  }
}
for(const groups of Object.values(data))for(const group of Object.values(groups)){
  group.moves=Object.values(group.moves).sort((a,b)=>b.sample-a.sample)
  for(const move of group.moves) move.frequency=move.sample/group.sample
}
console.log({included,speeds,invalid,positions:Object.keys(data).length})
fs.writeFileSync('data/stats.json',JSON.stringify(data))
