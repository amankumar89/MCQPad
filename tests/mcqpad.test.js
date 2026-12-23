import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PRESETS, INITIAL, parseKey, createSession, practiceAction, restoreSession, isValidConfig, scoreSession, format} from '../src/model.js'
import {normalizeBank, orderQuestions, summarizeAttempt, localizedText, EXAM_PRESETS, SUBJECT_PRESETS, MIXED_TOPIC} from '../src/bankModel.js'
import banksHandler from '../netlify/functions/banks.js'

function githubResponse(payload, status = 200) {
  return new Response(payload === null ? null : JSON.stringify(payload), {
    status,
    headers: {'content-type': 'application/json'},
  })
}

function configureBankFunction(t, fetchMock) {
  const originalFetch = globalThis.fetch
  const originalEnv = Object.fromEntries(
    ['GITHUB_TOKEN', 'GITHUB_OWNER', 'GITHUB_REPO', 'GITHUB_BRANCH']
      .map((key) => [key, process.env[key]]),
  )
  Object.assign(process.env, {
    GITHUB_TOKEN: 'test-token',
    GITHUB_OWNER: 'test-owner',
    GITHUB_REPO: 'test-repo',
    GITHUB_BRANCH: 'main',
  })
  globalThis.fetch = fetchMock
  t.after(() => {
    globalThis.fetch = originalFetch
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
}

function requestBankFunction(query, method = 'GET') {
  return banksHandler(new Request(`https://mcqpad.test/.netlify/functions/banks${query}`, {method}))
}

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

test('assigns question-list uploads to an exam, stage, subject, and topic or mixed bank',()=>{
  const questions=[{question:'What is 2 + 2?',options:['3','4'],answer:'B'}]
  const topicBank=normalizeBank({questions},{exam:'RRB-JE',stage:'CBT-1',subject:'Mathematics',topic:'Algebra'})
  assert.deepEqual(topicBank.category,{exam:'RRB-JE',stage:'CBT-1',subject:'Mathematics',topic:'Algebra'})
  assert.equal(topicBank.subjects[0].topics[0].name.en,'Algebra')
  const mixedBank=normalizeBank({questions},{exam:'RRB-NTPC',stage:'CBT-2',subject:'Reasoning'})
  assert.deepEqual(mixedBank.category,{exam:'RRB-NTPC',stage:'CBT-2',subject:'Reasoning'})
  assert.equal(mixedBank.subjects[0].topics[0].name.en,MIXED_TOPIC)
  assert.ok(EXAM_PRESETS.includes('RRB-Section-Controller'))
  assert.ok(SUBJECT_PRESETS.includes('Current Affairs'))
  assert.throws(()=>normalizeBank({questions}),/Choose an exam, test, and subject/)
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

test('lists the six default exams and excludes the reserved catalog file from banks',async(t)=>{
  configureBankFunction(t,async(url)=>{
    const path=new URL(url).pathname
    if(path.endsWith('/contents/data')) return githubResponse([
      {name:'exams.json',type:'file'},
      {name:'legacy.json',type:'file'}
    ])
    if(path.endsWith('/contents/data/exams.json')) return githubResponse(null,404)
    if(path.endsWith('/contents/data/legacy.json')) return githubResponse({
      content:Buffer.from(JSON.stringify({subjects:[]})).toString('base64')
    })
    assert.fail(`Unexpected GitHub request: ${url}`)
  })
  const response=await requestBankFunction('?action=list')
  const data=await response.json()
  assert.equal(response.status,200)
  assert.deepEqual(EXAM_PRESETS,[
    'RRB-JE','RRB-NTPC','RRB-ALP','RRB-Technician','RRB-Section-Controller','RRB Group D'
  ])
  assert.deepEqual(data.exams,EXAM_PRESETS)
  assert.deepEqual(data.banks.map((bank)=>bank.name),['legacy'])
})

test('refuses to remove an exam while a saved bank uses it',async(t)=>{
  const storedExams=Buffer.from(JSON.stringify(EXAM_PRESETS)).toString('base64')
  configureBankFunction(t,async(url)=>{
    const path=new URL(url).pathname
    if(path.endsWith('/contents/data/exams.json'))
      return githubResponse({content:storedExams,sha:'exam-sha'})
    if(path.endsWith('/contents/data'))
      return githubResponse([{name:'used.json',type:'file'}])
    if(path.endsWith('/contents/data/used.json'))
      return githubResponse({content:Buffer.from(JSON.stringify({
        category:{exam:'RRB-JE'},subjects:[]
      })).toString('base64')})
    assert.fail(`Unexpected GitHub request: ${url}`)
  })
  const response=await requestBankFunction('?action=exam&name=RRB-JE','DELETE')
  assert.equal(response.status,409)
  assert.match((await response.json()).error,/saved question banks/)
})

test('removes an unused exam from the shared GitHub catalog using its current SHA',async(t)=>{
  const storedExams=Buffer.from(JSON.stringify(EXAM_PRESETS)).toString('base64')
  let update
  configureBankFunction(t,async(url,options={})=>{
    const path=new URL(url).pathname
    if(path.endsWith('/contents/data/exams.json') && options.method==='PUT') {
      update=JSON.parse(options.body)
      return githubResponse({content:update.content,sha:'new-sha'})
    }
    if(path.endsWith('/contents/data/exams.json'))
      return githubResponse({content:storedExams,sha:'exam-sha'})
    if(path.endsWith('/contents/data')) return githubResponse([])
    assert.fail(`Unexpected GitHub request: ${url}`)
  })
  const response=await requestBankFunction('?action=exam&name=RRB-JE','DELETE')
  const data=await response.json()
  const updatedExams=JSON.parse(Buffer.from(update.content,'base64').toString('utf8'))
  assert.equal(response.status,200)
  assert.equal(update.sha,'exam-sha')
  assert.deepEqual(updatedExams,EXAM_PRESETS.filter((exam)=>exam!=='RRB-JE'))
  assert.deepEqual(data.exams,updatedExams)
})

test('restores the default shared exam list when the catalog file does not exist',async(t)=>{
  let update
  configureBankFunction(t,async(url,options={})=>{
    const path=new URL(url).pathname
    if(path.endsWith('/contents/data/exams.json') && options.method==='PUT') {
      update=JSON.parse(options.body)
      return githubResponse({content:update.content,sha:'new-sha'})
    }
    if(path.endsWith('/contents/data/exams.json')) return githubResponse(null,404)
    assert.fail(`Unexpected GitHub request: ${url}`)
  })
  const response=await requestBankFunction('?action=restore-exams','POST')
  const data=await response.json()
  assert.equal(response.status,200)
  assert.equal(update.sha,undefined)
  assert.deepEqual(JSON.parse(Buffer.from(update.content,'base64').toString('utf8')),EXAM_PRESETS)
  assert.deepEqual(data.exams,EXAM_PRESETS)
})

test('rejects uploads that use an exam removed from the shared list',async(t)=>{
  const storedExams=Buffer.from(JSON.stringify(EXAM_PRESETS.filter((exam)=>exam!=='RRB-JE'))).toString('base64')
  configureBankFunction(t,async(url)=>{
    const path=new URL(url).pathname
    if(path.endsWith('/contents/data/exams.json'))
      return githubResponse({content:storedExams,sha:'exam-sha'})
    assert.fail(`Unexpected GitHub request: ${url}`)
  })
  const response=await banksHandler(new Request('https://mcqpad.test/.netlify/functions/banks',{
    method:'POST',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({
      name:'retired exam bank',
      content:{category:{exam:'RRB-JE'},subjects:[]}
    })
  }))
  assert.equal(response.status,409)
  assert.match((await response.json()).error,/no longer available/)
})
