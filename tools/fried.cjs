const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
const Rules=require('chess.js')
const {courses,moveIdea,positionSummary,hydrate,posKey}=Function('Rules',[
 read('data/library.js'),read('rules.js'),read('app.js').split(/\r?\n/).filter(s=>/^const (sq|labels|color|bdi)=/.test(s)).join('\n'),read('coach.js'),
 'return {courses,moveIdea,positionSummary,hydrate,posKey}'
].join('\n'))(Rules)
const engine=require('../data/engine.json')
const old=JSON.parse(read('lessons.js').replace(/^\s*const courses\s*=\s*/,'').replace(/;\s*$/,''))[0]
const strip=s=>s.replace(/<[^>]+>/g,'').replaceAll('|',' / ').replace(/\s+/g,' ').trim()
const score=m=>m.cp!=null?(m.cp>0?'+':'')+(m.cp/100).toFixed(2):'M'+m.mate
const report=[`# Fried Liver · 46 path review

## Scope and method
Reproduce with **node tools/fried.cjs** from site. Use **--all** for a text and end-position smoke test across the full library. Baseline text comes from lessons.js, preserved for comparison. The displayed coaching comes from coach.js applied to legal replays. The original course has no individual game citations. Classification remains experimental, optional. No moves were substituted on shallow evidence. All SAN in each row is evaluated from the position **before** that move. Scores in pawns favor White when positive. M is a search report in moves, never an independent proof of forced mate. Depth 7 is preliminary, including any suggested alternative. A tilde marks unstable root evidence. Engine source and stability method are in [the engine report](ENGINE_ANALYSIS_REPORT.md) and [raw data](data/engine.json). Review flags are a triage threshold of 1 pawn loss or more by the mover, regardless of color. No flag does not imply approval.

## Corrections
* In all 36 paths starting 4...d5 5.exd5, White's pawn **still occupies d5**. After ...Nxd5 the knight blocks instead. On the classical route Nxf7 forks queen and rook, but the bishop does not protect the knight. Acceptance is conditional.
* In the ten remaining paths the reply is ...Bc5 or ...Nxe4. These use a different coaching cue for Bxf7+, including why the king cannot take. Earlier templates also called g1 a corner. All lines now use named squares and separate geometric pressure from legal responses. Report rows give the before/after for each decision, including retained correct ideas. Geometry and legal reply generation are automated. Full human editorial review remains open.
* Path 18 keeps 9.Bxd7+ and 11.Nd3. At depth 20, 7.Qe2 and 8.Nf3 led the samples. At depth 24, 9.Nxe5 (+0.34) and 9.Bxd7+ (+0.33) were close. After the exchange, 10.Nxe5 led at depth 20. Black could also try 10...Qf5 (+0.39) instead of ...Qe6 (+0.49).
* On move 11, depth 24 returned Nf3 (+0.27), Nd3 (+0.25), d3 (+0.21), O-O (+0.02). Ranking was unstable. With 11.Nd3 the e-file opens. Black's highest-ranked reply in a fresh depth-24 search was ...Qd7 (+0.34), followed by ...O-O (+0.43) and ...c5 (+0.54). The restricted ...Qxe2+ scored +0.72. Now 12.Kxe2 is the only legal reply. White has an extra pawn, loses castling rights and should develop the queenside while watching central checks. Black can activate with ...Nc6 or ...O-O-O. With 11.O-O the knight remains on e5, blocking ...Qxe2+, and ...O-O-O led the fresh depth-24 search (+0.16). Separate root searches may disagree. Preserve Nd3 as an example alongside Nf3. Do not rank either as uniquely strongest.

## Per-path comparison
`]
let count=0
for(const [ci,c] of courses.entries()){
 if(ci&&!process.argv.includes('--all'))break
 for(const [li,l] of c.lines.entries()){
  hydrate(l)
  const summary=positionSummary(new Rules.Chess(l.fens.at(-1)))
  assert(summary&&!/undefined|NaN/.test(summary))
  const rows=[],flags=[]
  for(const [i,san] of l.moves.entries()){
   const after=strip(moveIdea(l,i))
   assert(after&&!/undefined|NaN/.test(after),after)
   count++
   if(ci)continue
   const before=strip(old.lines[li].reasons[i])
   const v=engine[posKey(new Rules.Chess(l.fens[i]))]
   const m=v.lines.find(x=>x.san===san)
   assert(m,san)
   const ply=(1+(i>>1))+(i%2?'...':'.')+san
   if(m.loss>=100)flags.push(ply+' ('+m.loss+' cp)')
   if(ply==='5.exd5'&&l.moves[7]==='d5')assert(after.includes('سادد'))
   rows.push('| '+[ply,score(m)+' d'+m.depth+(v.stable?'':' ~'),v.lines.filter(x=>x!==m).map(x=>x.san+' '+score(x)).join(', ')||'—',before||'—',after].join(' | ')+' |')
  }
  if(ci)continue
  report.push('### '+(li+1)+' · '+l.group+' · '+l.name,'','Legal example retained for comparison. '+(flags.length?'Recheck before recommending '+flags.join(', ')+'.':'No 100 cp flag. Strength unverified.'),'','| Original | White score | Alternatives | Before | Revised |','|---|---|---|---|---|',...rows,'',strip(summary),'')
 }
}
const g=new Rules.Chess(courses[0].lines[17].fens[20])
g.move('O-O')
assert(!g.moves().includes('Qxe2+'))
g.undo();g.move('Nd3');g.move('Qxe2+');assert.deepEqual(g.moves(),['Kxe2']);g.move('Kxe2')
assert.equal(g.board().flat().filter(x=>x?.type==='p').reduce((n,x)=>n+(x.color==='w'?1:-1),0),1)
const target=path.join(__dirname,'../FRIED_LIVER_CORRECTIONS.md')
const result=report.join('\n')
if(process.argv.includes('--check'))assert(read('FRIED_LIVER_CORRECTIONS.md')===result)
else fs.writeFileSync(target,result)
console.log(count,'move explanations checked. Polerio branches passed.')
