import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PRESETS, INITIAL, parseKey, createSession, practiceAction, restoreSession, isValidConfig, scoreSession, format} from '../src/model.js'
import {normalizeBank, orderQuestions, summarizeAttempt, localizedText} from '../src/bankModel.js'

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

test('normalizes bilingual bank text, generated IDs, labels, and option keys',()=>{
  const bank=normalizeBank({subjects:[{
    name:{en:'Mathematics',hi:'गणित'},
    topics:[{name:'Algebra',questions:[
      {question:{en:'Solve x + 2 = 5\nShow your work.',hi:'x + 2 = 5 हल करें'},options:['1','3','5','7'],answer:'b'},
      {text:'What is 2 × 2?',options:{A:'3',B:{en:'4',hi:'४'}},correctAnswer:'B'}
    ]}]
  }]})
  assert.equal(bank.subjects[0].id,'subject-1')
  assert.equal(bank.subjects[0].topics[0].id,'topic-1-1')
  assert.deepEqual(bank.subjects[0].topics[0].questions.map(q=>q.id),['question-1','question-2'])
  assert.deepEqual(bank.subjects[0].topics[0].questions.map(q=>q.label),['Q1','Q2'])
  assert.deepEqual(bank.subjects[0].topics[0].questions[0].options.map(o=>o.key),['A','B','C','D'])
  assert.equal(bank.subjects[0].topics[0].questions[0].answer,'B')
  assert.equal(bank.subjects[0].topics[0].questions[0].text.en,'Solve x + 2 = 5\nShow your work.')
  assert.equal(localizedText(bank.subjects[0].topics[0].questions[0].text,'Both'),'Solve x + 2 = 5\nShow your work.\nx + 2 = 5 हल करें')
  assert.equal(localizedText(bank.subjects[0].topics[0].questions[1].options[1].text,'Hindi'),'४')
  assert.equal(Object.hasOwn(bank.subjects[0].topics[0].questions[0],'explanation'),false)
  assert.equal(localizedText(null,'Both'),'')
  assert.equal(localizedText(undefined,'Both'),'')
  assert.equal(localizedText({en:null,hi:undefined},'Both'),'')
  assert.equal(localizedText('plain text','Both'),'plain text')
})

test('rejects question banks with missing answers, invalid answers, or too few options',()=>{
  const base={subjects:[{name:'Science',topics:[{name:'Physics',questions:[]}]}]}
  for (const question of [
    {question:'Missing answer',options:['A','B']},
    {question:'Bad answer',options:['A','B'],answer:'C'},
    {question:'Missing options',answer:'A'}
  ]) {
    const input=structuredClone(base)
    input.subjects[0].topics[0].questions=[question]
    assert.throws(()=>normalizeBank(input),Error)
  }
})

test('shows a readable location when bank validation fails',()=>{
  assert.throws(()=>normalizeBank({subjects:[{
    name:'Science',
    topics:[{name:'Physics',questions:[{question:'What is gravity?',options:[],answer:'A'}]}]
  }]}),/Subject 1, Topic 1, Question 1, options: add at least two options/)
})

test('orders question copies sequentially or with deterministic Fisher-Yates random order',()=>{
  const questions=[{id:'a'},{id:'b'},{id:'c'},{id:'d'}]
  assert.deepEqual(orderQuestions(questions,'Sequential'),questions)
  assert.deepEqual(orderQuestions(questions,'Random',()=>0).map(q=>q.id),['b','c','d','a'])
  assert.deepEqual(questions.map(q=>q.id),['a','b','c','d'])
  assert.throws(()=>orderQuestions(questions,'Random',()=>1),RangeError)
})

test('summarizes correct, incorrect, unattempted, and marked questions with explanations',()=>{
  const questions=[
    {id:'one',label:'Q1',answer:'A',options:[],explanation:{en:'First explanation',hi:''}},
    {id:'two',label:'Q2',answer:'B',options:[],explanation:{en:'Second explanation',hi:''}},
    {id:'three',label:'Q3',answer:'C',options:[],explanation:{en:'Third explanation',hi:''}},
    {id:'four',label:'Q4',answer:'A',options:[],explanation:{en:'Fourth explanation',hi:''}}
  ]
  const result=summarizeAttempt(questions,{1:'A',2:'A',4:'B'},{2:true,3:true})
  assert.equal(result.correct,1)
  assert.equal(result.incorrect,2)
  assert.equal(result.unattempted,1)
  assert.equal(result.markedForReview,2)
  assert.equal(result.score,1)
  assert.equal(result.total,4)
  assert.equal(result.rows[0].status,'Correct')
  assert.equal(result.rows[1].status,'Incorrect')
  assert.equal(result.rows[2].status,'Skipped')
  assert.equal(result.rows[2].question.explanation.en,'Third explanation')
})
