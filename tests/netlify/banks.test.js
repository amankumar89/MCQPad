import {test} from 'node:test'
import assert from 'node:assert/strict'
import banksHandler from '../../netlify/functions/banks.js'
import {EXAM_PRESETS} from '../../shared/questionBankConstants.js'
import {decodeContent, encodeContent} from '../../netlify/functions/lib/githubClient.js'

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

test('GitHub content encoding preserves Hindi UTF-8 text',()=>{
  const content=JSON.stringify({question:{en:'Solve x + 2 = 5.',hi:'x + 2 = 5 हल करें।'}})
  assert.equal(decodeContent(encodeContent(content)),content)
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
