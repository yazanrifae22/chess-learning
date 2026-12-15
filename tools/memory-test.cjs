const assert=require('node:assert/strict')
const vm=require('node:vm')
const code=require('node:fs').readFileSync(require('node:path').join(__dirname,'../memory.js'),'utf8')
const data=new Map([['naqla.v1','original']])
const localStorage={
 get length(){return data.size},
 key:i=>[...data.keys()][i], getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v)
}
let now=1000
const load=()=>{const c={Date:{now:()=>now},localStorage,courses:[]};vm.runInNewContext(code,c);return c}
let api=load()
const answer=(ok=true,hint=0)=>api.recordSkill('recognition','test',ok,hint,1000,{trap:'test'})
assert.equal(answer(false).wrong,1)
assert.equal(answer().streak,0)
now+=600000
assert.equal(api.memoryDue().length,1)
assert.equal(answer(true,2).streak,0)
assert.equal(api.memoryDue().length,0)
api=load()
for(let n=1;n<=4;n++){
 now=api.memoryItem('recognition','test').next
 assert.equal(answer().streak,n)
 assert.equal(answer().streak,n)
 assert.equal(api.memoryMastered('recognition','test'),n===4)
}
assert.equal(api.memoryMastered('execution','test'),false)
assert.equal(api.memoryItem('recognition','test').hints[2],1)
assert.equal(answer(false).streak,0)
api.queueSkill('strategy','other',{fen:'test'})
assert.equal(api.memoryDue().length,1)
assert.equal(data.get('naqla.v1'),'original')
console.log('Memory schedule, hints, mastery, persistence and isolation passed.')
