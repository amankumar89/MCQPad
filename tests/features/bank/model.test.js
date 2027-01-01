import {test} from 'node:test'
import assert from 'node:assert/strict'
import {combineTopicBanks, filterAttemptRows, findMatchingBankSummaries, normalizeBank, orderQuestions, selectQuestions, parseQuestionOnlyJson, summarizeAttempt, localizedText, SUBJECT_PRESETS, MIXED_TOPIC, serializeQuestionTopic, serializeTopicBank, serializeSubjectBank, topicBankPath, omitWithdrawnQuestions} from '../../../src/features/bank/model.js'
import {EXAM_PRESETS, EXAM_STAGE_PRESETS} from '../../../shared/questionBankConstants.js'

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

test('parses pasted question-only JSON and rejects empty or wrong-shaped banks',()=>{
  const questions=[{question:'What is 2 + 2?',options:['3','4'],answer:'B'}]
  assert.deepEqual(parseQuestionOnlyJson(JSON.stringify({questions})),questions)
  assert.throws(()=>parseQuestionOnlyJson(JSON.stringify({questions:[]})),/non-empty questions array/)
  assert.throws(()=>parseQuestionOnlyJson(JSON.stringify({topics:[]})),/non-empty questions array/)
  assert.throws(()=>parseQuestionOnlyJson('not json'),SyntaxError)
})

test('omits only unanswered questions explicitly marked as dropped by RRB',()=>{
  const bank={topics:[{questions:[
    {question:'Withdrawn',answer:null,explanation:{en:'Dropped by RRB.'}},
    {question:'Missing answer',explanation:{en:'No answer supplied.'}},
    {question:'Answered',answer:'A',explanation:{en:'Dropped by RRB.'}}
  ]}]}

  assert.equal(omitWithdrawnQuestions(bank),1)
  assert.deepEqual(
    bank.topics[0].questions.map(question=>question.question),
    ['Missing answer','Answered']
  )
})

test('assigns question-list uploads to an exam, stage, subject, and topic or mixed bank',()=>{
  const questions=[{question:'What is 2 + 2?',options:['3','4'],answer:'B'}]
  assert.deepEqual(SUBJECT_PRESETS,[
    'Mathematics','Reasoning','Physics','Chemistry','Biology','Computer',
    'Environment','Static GK','Current Affairs','Electronics'
  ])
  const topicBank=normalizeBank({questions},{exam:'RRB-JE',stage:'CBT-1',subject:'Mathematics',topic:'Algebra'})
  assert.deepEqual(topicBank.category,{exam:'RRB-JE',stage:'CBT-1',subject:'Mathematics',topic:'Algebra'})
  assert.equal(topicBank.subjects[0].topics[0].name.en,'Algebra')
  const mixedBank=normalizeBank({questions},{exam:'RRB NTPC (Graduate)',stage:'CBT-2',subject:'Reasoning'})
  assert.deepEqual(mixedBank.category,{exam:'RRB NTPC (Graduate)',stage:'CBT-2',subject:'Reasoning'})
  assert.equal(mixedBank.subjects[0].topics[0].name.en,MIXED_TOPIC)
  assert.ok(EXAM_PRESETS.includes('RRB Section Controller'))
  assert.deepEqual(EXAM_STAGE_PRESETS['RRB JE'],['CBT 1','CBT 2'])
  assert.deepEqual(EXAM_STAGE_PRESETS['RRB ALP'],[
    'CBT 1','CBT 2 – Part A','CBT 2 – Part B','CBAT'
  ])
  assert.ok(SUBJECT_PRESETS.includes('Current Affairs'))
  assert.throws(()=>normalizeBank({questions}),/Choose an exam, test, and subject/)
})

test('assigns topic-list uploads to the selected subject and preserves multiple questions',()=>{
  const topics=[
    {
      id:'algebra',
      name:'Algebra',
      questions:[
        {question:'Solve x + 2 = 5.',options:['2','3'],answer:'B'},
        {question:'Solve x - 1 = 4.',options:['4','5'],answer:'B'}
      ]
    },
    {
      id:'geometry',
      name:'Geometry',
      questions:[{question:'How many sides has a triangle?',options:['2','3'],answer:'B'}]
    }
  ]
  const bank=normalizeBank({topics},{
    exam:'RRB-JE',
    stage:'CBT-1',
    subject:'Mathematics'
  })

  assert.equal(bank.subjects.length,1)
  assert.equal(bank.subjects[0].name.en,'Mathematics')
  assert.deepEqual(bank.subjects[0].topics.map(topic=>topic.name.en),['Algebra','Geometry'])
  assert.deepEqual(bank.subjects[0].topics.map(topic=>topic.questions.length),[2,1])
  assert.throws(()=>normalizeBank({topics}),/Choose an exam, test, and subject/)
  assert.throws(()=>normalizeBank({topics:[],questions:[{}]}),/not both/)
})

test('serializes and normalizes a subject bank containing multiple topics',()=>{
  const normalized=normalizeBank({
    subjects:[{
      name:{en:'Computer Awareness',hi:'कंप्यूटर जागरूकता'},
      topics:[
        {
          name:{en:'Hardware',hi:'हार्डवेयर'},
          questions:[{
            question:{en:'What does CPU stand for?',hi:'CPU का पूरा नाम क्या है?'},
            options:[
              {en:'Central Processing Unit',hi:'सेंट्रल प्रोसेसिंग यूनिट'},
              {en:'Computer Personal Unit',hi:'कंप्यूटर पर्सनल यूनिट'}
            ],
            answer:'A'
          }]
        },
        {
          name:{en:'Software',hi:'सॉफ्टवेयर'},
          questions:[{
            question:{en:'Which is an operating system?',hi:'ऑपरेटिंग सिस्टम कौन-सा है?'},
            options:['Linux','Keyboard'],
            answer:'A'
          }]
        }
      ]
    }]
  },{exam:'RRB-JE',stage:'CBT-2'})
  const serialized=serializeSubjectBank(
    'RRB-JE','CBT-2',normalized.subjects[0]
  )
  const restored=normalizeBank(serialized)

  assert.equal(serialized.subject.id,'computer-awareness')
  assert.deepEqual(serialized.topics.map(topic=>topic.id),['hardware','software'])
  assert.deepEqual(restored.subjects[0].topics.map(topic=>topic.name.en),['Hardware','Software'])
  assert.equal(restored.subjects[0].topics[0].questions[0].options[0].text.hi,'सेंट्रल प्रोसेसिंग यूनिट')
  assert.equal(restored.subjects[0].topics[1].questions[0].answer,'A')
})

test('normalizes and serializes a standalone bilingual topic bank at its folder path',()=>{
  const source={
    exam:'rrb-je',
    stage:'cbt-1',
    subject:{id:'mathematics',en:'Mathematics',hi:'गणित'},
    topic:{id:'number-system',en:'Number System',hi:'संख्या पद्धति'},
    questions:[{
      id:'je-cbt1-math-ns-001',
      label:'Q1',
      title:{en:'What is 2 + 2?',hi:'2 + 2 कितना है?'},
      options:[
        {key:'A',en:'2',hi:'२'},
        {key:'B',en:'3',hi:'३'},
        {key:'C',en:'4',hi:'४'},
        {key:'D',en:'5',hi:'५'}
      ],
      answers:['C'],
      explanation:{en:'Add both values.',hi:'दोनों संख्याओं को जोड़ें।'}
    }]
  }
  const normalized=normalizeBank(source)
  const serialized=serializeTopicBank(
    'RRB-JE','CBT-1',normalized.subjects[0],normalized.subjects[0].topics[0]
  )
  assert.equal(normalized.subjects[0].topics[0].questions[0].answer,'C')
  assert.equal(normalized.subjects[0].topics[0].questions[0].options[2].text.hi,'४')
  assert.equal(topicBankPath(serialized),'rrb-je/cbt-1/mathematics/number-system.json')
  assert.deepEqual(serialized,source)
  assert.throws(()=>normalizeBank({...source,questions:[{...source.questions[0],answers:['A','B']}]}),/exactly one correct option/)
})

test('normalizes subject-only question banks and serializes a selected subject/topic assignment',()=>{
  const uploaded=normalizeBank({
    subjects:[{
      name:'Mathematics',
      topics:[{
        name:'Algebra',
        questions:[{
          question:{en:'What is 2 + 2?',hi:'2 + 2 कितना है?'},
          options:[{en:'3',hi:'३'},{en:'4',hi:'४'}],
          answer:'B'
        }]
      }]
    }]
  })
  const payload=serializeQuestionTopic(
    'Mathematics',
    'Algebra',
    uploaded.subjects[0].topics[0].questions
  )
  const restored=normalizeBank({
    subject:payload.subject,
    topics:[{...payload.topic,questions:payload.questions}]
  })

  assert.equal(payload.subject.id,'mathematics')
  assert.equal(payload.topic.id,'algebra')
  assert.equal(restored.subjects[0].topics[0].name.en,'Algebra')
  assert.equal(restored.subjects[0].topics[0].questions[0].answer,'B')
  assert.equal(restored.subjects[0].topics[0].questions[0].text.hi,'2 + 2 कितना है?')
})

test('finds saved bank summaries for a practice subject and topic selection',()=>{
  const banks=[
    {path:'a.json',category:{subject:'Mathematics',topic:'Algebra'}},
    {path:'g.json',category:{subject:'Mathematics',topic:'Geometry'}},
    {path:'r.json',category:{subject:'Reasoning',topic:'Analogy'}},
  ]
  assert.deepEqual(
    findMatchingBankSummaries(banks,{subjectName:' mathematics ',topicNames:['Geometry']}).map(bank=>bank.path),
    ['g.json']
  )
  assert.deepEqual(
    findMatchingBankSummaries(banks,{subjectName:'Mathematics',topicNames:['Number System']}).map(bank=>bank.path),
    ['a.json','g.json']
  )
  assert.deepEqual(
    findMatchingBankSummaries(banks,{subjectName:'Reasoning',topicNames:[]}).map(bank=>bank.path),
    ['r.json']
  )
})

test('combines saved topic banks into all topics for one subject',()=>{
  const createBank=(id,name)=>normalizeBank({
    subjects:[{
      id:'computer-awareness',
      name:{en:'Computer Awareness',hi:'कंप्यूटर जागरूकता'},
      topics:[{
        id,
        name:{en:name,hi:name},
        questions:[{question:`Question for ${name}`,options:['One','Two'],answer:'A'}]
      }]
    }]
  },{exam:'RRB-JE',stage:'CBT-1',subject:'Computer Awareness'})
  const banks=[
    createBank('computer-fundamentals','Computer Fundamentals'),
    createBank('computer-hardware','Computer Hardware')
  ]
  const combined=combineTopicBanks(
    banks,
    {exam:'RRB-JE',stage:'CBT-1',subject:'Computer Awareness'},
    'Computer Awareness'
  )
  assert.deepEqual(combined.subjects[0].topics.map(topic=>topic.name.en),[
    'Computer Fundamentals',
    'Computer Hardware'
  ])
  assert.equal(combined.subjects[0].topics.flatMap(topic=>topic.questions).length,2)
  assert.throws(()=>combineTopicBanks([],{},'Computer Awareness'),/No saved topics/)
  assert.throws(()=>combineTopicBanks([banks[0],banks[0]],{},'Computer Awareness'),/duplicate topic IDs/)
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

test('selects all or a custom count in sequential or random order',()=>{
  const questions=[{id:'a'},{id:'b'},{id:'c'},{id:'d'}]
  assert.deepEqual(selectQuestions(questions,'all','Sequential'),questions)
  assert.deepEqual(selectQuestions(questions,'2','Sequential').map(q=>q.id),['a','b'])
  assert.deepEqual(selectQuestions(questions,'2','Random',()=>0).map(q=>q.id),['b','c'])
  assert.throws(()=>selectQuestions(questions,'0','Sequential'),/whole number/)
  assert.throws(()=>selectQuestions(questions,'5','Sequential'),/Only 4/)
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

test('filters attempt history questions by outcome and review flag',()=>{
  const rows=[
    {q:1,status:'Correct',flagged:true},
    {q:2,status:'Incorrect',flagged:false},
    {q:3,status:'Skipped',flagged:true},
    {q:4,status:'Correct',flagged:false}
  ]
  assert.deepEqual(filterAttemptRows(rows,'All'),rows)
  assert.deepEqual(filterAttemptRows(rows,'Correct').map(row=>row.q),[1,4])
  assert.deepEqual(filterAttemptRows(rows,'Incorrect').map(row=>row.q),[2])
  assert.deepEqual(filterAttemptRows(rows,'Unattempted').map(row=>row.q),[3])
  assert.deepEqual(filterAttemptRows(rows,'Marked for review').map(row=>row.q),[1,3])
})

