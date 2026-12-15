'use strict'
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const http=require('node:http')
const fs=require('node:fs/promises')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.json':'application/json','.woff2':'font/woff2'}
const server=http.createServer(async(req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname
 const f=path.resolve(root,'.'+(name==='/'?'/index.html':name))
 try{
  if(!f.startsWith(root+path.sep))throw Error()
  const body=await fs.readFile(f)
  res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'}).end(body)
 }catch{res.writeHead(404).end()}
})
async function main(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+server.address().port
 const errors=[]
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const p=await browser.newPage()
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
  const click=x=>p.locator(x).click()
  const ok=async(fn,msg)=>assert(await p.evaluate(fn),msg)
  const move=async m=>{
   assert(m)
   for(const sq of [m.from,m.to])await click('#board [aria-label^="'+sq+' "]')
  }
  const train=async i=>{await click('#train');await click('[data-menu="'+i+'"]')}
  const fit=()=>ok(()=>document.documentElement.scrollWidth<=innerWidth &&
    document.querySelectorAll('#board button').length===64 &&
    [...document.querySelectorAll('#board button')].every(b=>Math.abs(b.offsetWidth-b.offsetHeight)<=1),'layout')
  await p.goto(url)
  await p.evaluate(()=>{localStorage.clear();localStorage.setItem('naqla.v1',JSON.stringify({c:0,l:0,mode:0,p:0,results:{'0-0':{clean:2,wrong:1}}}))})
  await p.reload()
  await p.evaluate(()=>document.fonts.ready)
  await ok(()=>result().clean===2&&result().wrong===1&&localStorage.getItem('naqla.backup.v1')===localStorage.getItem('naqla.v1'),'migration')
  for(const [width,height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1440,900]]){
   await p.setViewportSize({width,height})
   await fit()
   console.log('Board layout passed',width,height)
  }
  await click('#flip')
  await ok(()=>$('board').firstElementChild.dataset.square==='63','flip')
  await click('#flip')
  await click('#library');await click('[data-folder="7"]');await click('.course[data-learn="7-0"]')
  await ok(()=>s.c===7&&s.flip,'black course')
  await train(1)
  for(let n=1;n<=3;n++){await click('#next');assert.equal(await p.evaluate(()=>hintLevel),n)}
  await p.evaluate(()=>start(0,0,1))
  await move({from:'e2',to:'e4'})
  await ok(()=>s.p===2&&s.mode===1,'guided play')
  await p.reload()
  await ok(()=>s.p===2&&s.mode===1,'reload')
  await click('.tabs button:nth-child(3)')
  await ok(()=>$('line').hidden&&!$('arrow').innerHTML&&!$('san').textContent&&!$('details').open,'hidden exam')
  await move({from:'d2',to:'d4'})
  await ok(()=>!s.p&&s.errors===1,'strict recall')
  await train(0)
  console.log('Migration, selection, orientation, hints, recall, persistence passed')
  await p.setViewportSize({width:360,height:800})
  await click('#traps')
  await p.selectOption('#tc','0')
  await p.selectOption('#ts','w')
  await ok(()=>[...document.querySelectorAll('[data-card]')].every(b=>cardsAll.some(t=>t.id===b.dataset.card&&t.c===0&&t.side==='w')),'trap filter')
  const motif=await p.evaluate(()=>traps.find(t=>!t.c&&t.side==='w').motif)
  await p.selectOption('#tm',motif)
  await p.locator('[data-card]').first().click()
  await fit()
  await p.locator('#task button.primary').click()
  const mate=()=>p.evaluate(()=>lab.game.moves({verbose:true}).find(m=>m.san.endsWith('#')))
  await move(await mate())
  await ok(()=>lab.game.isCheckmate(),'punishment')
  const fork=await p.evaluate(()=>{launchTrap(forks[0].id,'punish');return lab.game.moves({verbose:true}).find(m=>m.piece==='n'&&m.san.endsWith('+')&&m.to==='d4')})
  await move(fork)
  await move(await p.evaluate(()=>lab.game.moves({verbose:true}).find(m=>m.piece==='n'&&m.captured==='q')))
  await ok(()=>!lab.onMove,'fork won queen')
  await train(5)
  await move(await p.evaluate(()=>lab.game.moves({verbose:true}).find(m=>!gAfterMate(lab.game,m.san))))
  await ok(()=>!lab.onMove,'defense')
  await train(6)
  await click('#task button')
  await ok(()=>!!$('arrow').innerHTML,'setup hint')
  await train(3)
  const m=await mate()
  await click('#task button:nth-child('+(m?1:2)+')')
  if(m){
   await p.locator('#task button').filter({hasText:await p.evaluate(k=>labels[k],m.piece)}).first().click()
   await move(m)
  }
  await ok(()=>!lab.onMove,'radar')
  await train(8);await click('#choices button:first-child')
  await p.waitForSelector('#more')
  await train(7);await p.waitForSelector('#profile')
  await train(10);await p.waitForSelector('#profile')
  await click('#mixed')
  await ok(()=>!!lab||s.mode===2,'mixed')
  console.log('Trap filters, punishment, defense, setup hint, radar, understanding, random/survival/mixed entry passed')
  await click('#games')
  await p.fill('#pgn','1. e5')
  await click('#import');await ok(()=>!!$('parseError').textContent,'bad PGN')
  await p.fill('#pgn','1. e4 e5 2. Nf3 Nc6 *')
  await click('#import')
  await click('#stepNext')
  await ok(()=>lab.game.get('e4')?.type==='p','PGN replay')
  await fit()
  await click('#games')
  await p.fill('#pgn','rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
  await click('#import')
  await p.selectOption('#profile','engine')
  await p.selectOption('#depth','4')
  await move({from:'e2',to:'e4'})
  await p.waitForFunction(()=>lab.game.history().length===2||$('profile').value==='free',null,{timeout:30000})
  await ok(()=>lab.game.history().length===2&&$('profile').value==='engine','worker move')
  await click('#undo');await ok(()=>!lab.game.history().length,'undo')
  await click('#redo');await ok(()=>lab.game.history().length===2,'redo')
  await click('#savePos');await click('#close')
  await click('#home');await click('#stats');await p.waitForSelector('#minutes')
  console.log('Invalid and valid PGN, FEN, Stockfish worker reply, undo/redo, save, dashboard passed')
  await click('#close')
  await p.evaluate(()=>{window.Worker=class{ constructor(){throw Error('test unavailable worker')} };openGame([],'engine')})
  await move({from:'e2',to:'e4'})
  await ok(()=>$('profile').value==='free'&&!lab.busy&&$('feedback').textContent,'engine fallback')
  await move({from:'e7',to:'e5'})
  await ok(()=>lab.game.history().length===2,'manual fallback')
  for(const name of ['beginner','club','advanced','aware']){
   await p.evaluate(profile=>openGame([],profile),name)
   await move({from:'e2',to:'e4'})
   await p.waitForFunction(()=>!lab.busy)
   await ok(()=>lab.game.history().length===2,'adaptive reply '+name)
  }
  await p.evaluate(()=>start(0,0,1))
  const alt=await p.evaluate(()=>{
   for(const c of courses){
    for(const l of c.lines){
     for(let p=+c.black;p<l.moves.length;p+=2){
      if(!c.lines.some(other=>other.moves.length>p && other.moves[p]!==l.moves[p] && other.moves.slice(0,p).join()===l.moves.slice(0,p).join())) continue
      start(courses.indexOf(c),c.lines.indexOf(l),1)
      jump(p)
      const x=matchingLines().find(x=>x.l.moves[x.p]!==line().moves[p])
      if(x)return {i:x.i,m:new Chess(line().fens[p]).move(x.l.moves[x.p])}
     }
    }
   }
  })
  await move(alt.m)
  assert.equal(await p.evaluate(()=>s.l),alt.i)
  await ok(()=>!s.errors,'adaptive alternative accepted')
  console.log('Simulated unavailable Worker, manual fallback, four adaptive replies and branch switching passed')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{server.close();server.closeAllConnections()})

