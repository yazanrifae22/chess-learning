// Split the optional prose and source metadata by course. Retain the SAN index
// for synchronous cross-branch matching, recall tests and prefix searches.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.join(__dirname,'..','data')
function emit(name,body){
 const f=path.join(root,name)
 if(process.argv.includes('--check'))assert.equal(fs.readFileSync(f,'utf8').trim(),body.trim(),name)
 else fs.writeFileSync(f,body+'\n')
}
const courses=JSON.parse(fs.readFileSync(path.join(root,'library.js'),'utf8').replace(/^const courses = /,'').replace(/;\s*$/,''))
const catalog=courses.map(({lines,...course},i)=>{
 const detail={}
 const cards=lines.map(({id,name,group,moves,point,fork,refLength,sample,...other})=>{
  detail[id]=other
  return {id,name,group,moves:moves.join(' '),point,fork,refLength,sample}
 })
 emit('course-'+i+'.json',JSON.stringify(detail))
 return {...course,lines:cards}
})
emit('catalog.js','const courses = '+JSON.stringify(catalog)+';\nfor(const c of courses)for(const l of c.lines)l.moves=l.moves.split(" ")')
if(!process.argv.includes('--catalog')){
 const engine=JSON.parse(fs.readFileSync(path.join(root,'engine.json'),'utf8'))
 const groups=Array.from({length:32},()=>({}))
 for(const [k,v] of Object.entries(engine)){
  let hash=0
  for(const char of k)hash=(Math.imul(hash,31)+char.charCodeAt(0))|0
  groups[hash&31][k]=v
 }
 groups.forEach((g,i)=>emit('engine-'+i+'.json',JSON.stringify(g)))
 assert.deepEqual(Object.assign({},...groups),engine)
}
console.log('Runtime bundles checked',courses.length)