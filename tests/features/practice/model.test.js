import {test} from 'node:test'
import assert from 'node:assert/strict'
import {
  PRESETS, INITIAL, parseKey, createSession, practiceAction, restoreSession,
  isValidConfig, groupQuestions, questionPage, questionPageSize,
} from '../../../src/features/practice/model.js'
import {scoreSession, format} from '../../../src/shared/scoring.js'

for (const raw of ['1. A\n2. B\n3. C\n4. A\n5. D', 'A, B, C, A, D',' A  b \tc\n A d ','ABCAD','1-A, 2-B, 3-C, 4-A, 5-D','3. C  4:a 1) A\n2 – b\n5 (d)']) {
  test('parse ' + JSON.stringify(raw), () => {
    assert.deepEqual(parseKey(raw,5).answers, [...'ABCAD'])
  })
}
for (const [raw, pattern] of [
  ['1-A 2-B 2-C', /more than once/],['3-C,1-B',/Missing question 2/],
  ['1-A, 2-J, 3-F',/Invalid option at question 2/],['1-A 0-D 3-B',/outside/],
  ['A,D,C,B',/extra/],['A,,B,C',/empty/],['EBC',/Invalid/],['AB',/missing/],
  ['A B 3.C',/numbered/],['1.X 2.A 3.B',/Invalid/],['1-A, 2-B, 4-C',/outside/],['',/Paste/]
]) test('reject ' + JSON.stringify(raw),()=>assert.match(parseKey(raw,3).error,pattern))

for (const n of [...PRESETS,1,17,1000]) test('round trip '+n+' answers',()=>{
  const key = Array.from({length:n},(_,i)=>'ABCD'[i%4])
  const raw = key.map((v,i)=>(i+1)+'-'+v).reverse().join(', ')
  assert.deepEqual(parseKey(raw,n).answers,key)
  const session = key.reduce(practiceAction,createSession({...INITIAL,count:String(n)}))
  const loaded = restoreSession(JSON.stringify(session))
  assert.equal(loaded.position,n)
  const result=scoreSession(loaded,parseKey(key.join(''),n).answers)
  assert.equal(result.correct,n)
  assert.equal(result.percentage,100)
})
test('editing a previous answer, clearing and flagging do not shift the sheet',()=>{
  const sheet=createSession({...INITIAL,count:'4'})
  const updated=['A','flag','next','C',1,'B',3,'clear','next','next'].reduce(practiceAction,sheet)
  assert.deepEqual(updated.answers,{1:'B'})
  assert.deepEqual(updated.flags,{2:true})
  assert.equal(updated.position,4)
  assert.equal(practiceAction(updated,0).position,1)
  assert.deepEqual(sheet.answers,{})
})
for (const count of [10,20,30,40,50,100,150]) test('groups all '+count+' questions in fives',()=>{
  const groups=groupQuestions(count)
  assert.deepEqual(groups.flat(),Array.from({length:count},(_,i)=>i+1))
  assert.ok(groups.every(group=>group.length<=5))
})
test('question pages fit the requested size and include a partial last page',()=>{
  assert.deepEqual(questionPage(30,1,20),{start:1,end:20,page:0,totalPages:2})
  assert.deepEqual(questionPage(30,21,20),{start:21,end:30,page:1,totalPages:2})
  assert.deepEqual(questionPage(30,16,5),{start:16,end:20,page:3,totalPages:6})
})
test('question page size adapts at small, medium, and wide viewport boundaries',()=>{
  for (const width of [320,680]) assert.equal(questionPageSize(width),5)
  for (const width of [681,1024,1200]) assert.equal(questionPageSize(width),10)
  for (const width of [1201,1202,1543]) assert.equal(questionPageSize(width),20)
})
test('real fractions, skipped questions and accuracy',()=>{
  const sheet=createSession({count:'5',reward:'2',penalty:'1/3'})
  const s = ['B','A','C','B'].reduce(practiceAction,sheet)
  const r=scoreSession(s,[...'ABCDC'])
  assert.equal(r.skipped,1)
  assert.equal(r.attempted,4)
  assert.equal(r.correct,1)
  assert.equal(r.incorrect,3)
  assert.equal(r.accuracy,25)
  assert.equal(r.score,1)
  assert.equal(r.percentage,10)
})
test('negative score is preserved, rounded only for display',()=>{
  const s=practiceAction(createSession({count:'1',reward:'1',penalty:'1/3'}),'D')
  const result=scoreSession(s,['A'])
  assert.equal(format(result.score),'-0.33')
  assert.equal(format(result.percentage),'-33.33')
})
test('no attempts has no accuracy',()=>{
  const result=scoreSession(createSession({...INITIAL,count:'3'}),[...'ABC'])
  assert.equal(result.accuracy,null)
  assert.equal(result.percentage,0)
  assert.equal(result.skipped,3)
})
test('no penalty and non-unit reward',()=>{
  const s=['A','B','A'].reduce(practiceAction,createSession({count:'3',reward:'1.5',penalty:'0'}))
  const r=scoreSession(s,[...'ABC'])
  assert.equal(r.score,3)
  assert.equal(r.total,4.5)
  assert.equal(format(r.accuracy),'66.67')
})
test('bad numeric settings and invalid saved data',()=>{
  for (const problem of [{reward:'0'},{penalty:'-1'},{penalty:'1/0'},{count:'-1'},{count:'2.3'},{count:'0'},{count:''}])
    assert.equal(isValidConfig({...INITIAL,...problem}),false)
  assert.equal(restoreSession('malformed'),null)
  assert.equal(restoreSession(JSON.stringify({...createSession(INITIAL),position:101})),null)
  const loaded=restoreSession(JSON.stringify({...createSession(INITIAL),page:'results',key:'B'}))
  assert.equal(loaded.page,'key')
  const unscored=restoreSession(JSON.stringify({...createSession(INITIAL),page:'results',key:''}))
  assert.equal(unscored.page,'results')
})

test('custom decimal penalties and exact fractions',()=>{
  const config={count:'4',reward:'3/2',penalty:'.25'}
  assert.equal(isValidConfig(config),true)
  const s=['B','C','A','D'].reduce(practiceAction,createSession(config))
  const r=scoreSession(s,[...'BBBD'])
  assert.equal(format(r.score),'2.5')
  assert.equal(r.total,6)
  assert.equal(format(r.percentage),'41.67')
})

