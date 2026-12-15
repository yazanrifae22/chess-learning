// Node 24, Python 3 (zipfile only). From site/: node tools/games.cjs ../build
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {Chess} = require('chess.js')
const {createHash} = require('node:crypto')
const courses = JSON.parse(fs.readFileSync('lessons.js','utf8').split(/=\s*(?=\[)/)[1].trim().replace(/;$/, ''))
const archives = [
  ['TwoKnights', 0, 11], ['GiuocoPiano',0,8], ['RuyLopezBerlin',1,8],
  ['QGDExchange',0,8], ['London2g6',1,6], ['EnglishSymFourKnights',0,4],
  ['SicilianNajdorf6Bg5',0,11], ['Caro-KannClassic',0,8], ['FrenchAdvance',0,10],
  ['KIDClassical',0,11], ['NimzoClOther',0,7], ['Vienna',0,5],
  ['SicilianAlapin2Nf6',0,6], ['FrenchAdvance',0,11], ['Caro-KannAdv',0,8],
  ['SlavMain',0,9], ['TwoKnights',0,11], ['London2e6',0,7], ['BudapestGambit',0,8]
]
const games = []
for(const [i,[archive,line,n]] of archives.entries()){
  const file = path.join(process.argv[2] || '../build', archive+'.zip')
  if(!fs.existsSync(file)){ console.warn('Missing',file); continue }
  const course = courses[i].en, prefix = courses[i].lines[line].moves.slice(0,n)
  const data = execFileSync(process.env.PYTHON || (process.platform==='win32'?'py':'python3'),
    ['-c','import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); sys.stdout.buffer.write(z.read(z.namelist()[0]))',file],
    {maxBuffer:256*1024*1024}).toString('latin1')
  const sha256 = createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  let index = 0
  for (const raw of data.split(/(?=^\[Event ")/m)){
    if(!raw.startsWith('[Event "')) continue
    index++
    if(!/\[WhiteElo "[2-3]\d{3}"\]/.test(raw) || !/\[BlackElo "[2-3]\d{3}"\]/.test(raw)) continue
    const body = raw.slice(raw.indexOf('\n1.')).replace(/\d+\./g,'').trim().split(/\s+/)
    if(!prefix.every((san,j)=>san===body[j]) || body.length<25 || body.length>121) continue
    const game = new Chess()
    try { game.loadPgn(raw.trim(), {strict:true}) } catch { continue }
    const {White:white, Black:black, Event:event, Date:date, Result:result, Site:site, Round:round} = game.getHeaders()
    const moves = game.history()
    if(![white,black,date,event].every(s=>s && s!=='?' && !/analy|anonymous|^NN$|consultation/i.test(s)) || !['1-0','0-1','1/2-1/2'].includes(result) ||
       result!==body.pop() || body.join(' ')!==moves.join(' ') ||
       games.some(g=>g.moves.join(' ')===moves.join(' '))) continue
    games.push({course,path:prefix,moves,white,black,event,site,round,date,result,
      source:'https://www.pgnmentor.com/openings/'+archive+'.zip',sha256,index,classification:'real-game continuation'})
    console.log(course,white,black,index)
    break
  }
  if(!games.some(g=>g.course===course)) console.warn('No match',course)
}
if(games.length<19 && !process.argv.includes('--partial')) throw Error('Incomplete collection. Check archives.')
fs.writeFileSync('data/games.json',JSON.stringify(games,null,2)+'\n')
