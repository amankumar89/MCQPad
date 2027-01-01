import React, {useMemo, useState} from 'react'
import {
  ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, RotateCcw,
  CircleMinus, CircleX, Flag, PencilLine, Calculator, ClipboardCheck, ListFilter,
} from 'lucide-react'
import {parseKey, scoreSession, format} from '../model.js'
import {Stats} from './ProgressStats.jsx'
import { TailwindElement } from '../../../shared/styles/tailwindComponents.js'
import { Loader } from "../../../shared/Loader.jsx";

const samples = [
  ['Numbered', '1. A   2. B   3. C   4. A   5. D'],
  ['Numbered pairs', '1-A, 2-B, 3-C, 4-A, 5-D'],
  ['Commas', 'A, B, C, A, D'],
  ['Spaces', 'A B C A D'],
  ['Continuous', 'ABCAD']
]
function MarkSummary({config}) {
  return <TailwindElement as="div" $variant="flexWrap" className="mark-summary">
    <span>Marks per question</span>
    <span className="green">Correct +{config.reward}</span>
    <span className="red">Incorrect {Number(config.penalty)===0?'0':'−'+config.penalty}</span>
    <span>Skipped 0</span>
  </TailwindElement>
}

export function AnswerKey({sheet,setSheet,onComplete,onHome,onBackToPractice}) {
  const count = +sheet.config.count
  const parsed = useMemo(()=>parseKey(sheet.key,count), [sheet.key,count])
  const [tried,setTried] = useState(false)
  const [saving,setSaving] = useState(false)
  const [saveError,setSaveError] = useState('')
  return <main className="grade-page wrap">
    <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
      <h1>Answer key</h1>
      <TailwindElement as="div" $variant="flexCenterGap2">
        <button className="link" onClick={onHome}>Home</button>
        <button className="link" onClick={onBackToPractice || (() => setSheet({...sheet,page:'practice'}))}>
          <ChevronLeft size={17}/>Back to practice
        </button>
      </TailwindElement>
    </TailwindElement>
    <Stats sheet={sheet}/>
    <form className="glass grading" onSubmit={async e=>{
      e.preventDefault()
      if(parsed.error && sheet.key.trim()) setTried(true)
      else {
        setSaving(true)
        setSaveError('')
        try {
          const completedSheet = {
            ...sheet,
            key: sheet.key.trim() ? sheet.key : "",
            page: 'results',
          }
          if(onComplete) await onComplete(completedSheet)
          else setSheet(completedSheet)
        } catch(reason) {
          setSaveError(reason instanceof Error ? reason.message : "The saved attempt couldn't be updated.")
        } finally {
          setSaving(false)
        }
      }
    }}>
      <h2 className="section-title"><ClipboardCheck/><label htmlFor="key">Paste the correct answers</label></h2>
      <p>Include all {count} {count===1?'answer':'answers'}, even for questions you skipped. Use A, B, C or D.</p>
      <textarea id="key" value={sheet.key} aria-describedby="key-status" spellCheck={false}
        placeholder="1. A&#10;2. B&#10;3. C&#10;4. A&#10;5. D" autoCapitalize="characters"
        onChange={e=>{setSaveError('');setSheet({...sheet,key:e.target.value})}}/>
      <TailwindElement as="div" $variant="flexStartGap2" id="key-status" className="status" aria-live="polite">
        {(!sheet.key.trim() && !tried) ?
          <span>Answer key is optional. Continue without it to view an unscored summary.</span> : parsed.error ?
          <TailwindElement as="span" $variant="flexStartGap2" className="red"><CircleAlert size={17}/>{parsed.error}</TailwindElement> :
          <TailwindElement as="span" $variant="flexCenterGap2" className="green"><CircleCheck size={17}/>{count} of {count} answers validated</TailwindElement>}
      </TailwindElement>
      <details>
        <TailwindElement as="summary" $variant="flexCenterBetween">Accepted answer key formats<ChevronDown size={18}/></TailwindElement>
        <p>Uppercase and lowercase both work. You can use line breaks between answers.</p>
        {samples.map(([label,value])=><TailwindElement as="div" $variant="flexWrapGap2" className="example" key={label}><span>{label}</span><code>{value}</code></TailwindElement>)}
      </details>
      <MarkSummary config={sheet.config}/>
      {saveError && <p className="error" role="alert">{saveError}</p>}
      <TailwindElement as="button" $variant="fullWidth" className="primary" type="submit" disabled={saving || (!!parsed.error && !!sheet.key.trim())}>
        {saving ? <Loader size="small" color="var(--btn-ink)" label="Saving attempt…" /> :
          <><Calculator size={19}/>{sheet.key.trim() ? "Calculate result" : "Continue without answer key"}</>}
      </TailwindElement>
      {saveError && <button className="link" type="button" onClick={()=>{
        const {githubAttemptId,...unsaved}=sheet
        setSheet({...unsaved,page:'results'})
      }}>Continue without updating GitHub</button>}
    </form>
  </main>
}

const icons = {Correct:CircleCheck, Incorrect:CircleX, Skipped:CircleMinus}
const colors = {Correct:'green', Incorrect:'red', Skipped:'muted'}
function AnswerReview({result}) {
  const [filter,setFilter] = useState('All')
  const [page,setPage] = useState(0)
  const perPage = 25
  const counts = {All:result.count, Correct:result.correct, Incorrect:result.incorrect, Skipped:result.skipped,
                  Flagged:result.rows.filter(r=>r.flagged).length}
  const filtered = result.rows.filter(r=>filter==='All'||filter===r.status||filter==='Flagged' && r.flagged)
  const start = page*perPage
  const end = Math.min(start+perPage,filtered.length)
  const changePage = p=>{
    setPage(p)
    document.getElementById('review').scrollIntoView({block:'start'})
  }
  return <section className="glass answer-review" id="review">
    <h2 className="section-title"><ListFilter/>Review answers</h2>
    <TailwindElement as="div" $variant="flexWrapGap2" className="filters">
      {Object.entries(counts).map(([k,num])=>
        <button key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setPage(0)}}>{k} ({num})</button>)}
    </TailwindElement>
    <div className="review-table-scroll">
      <TailwindElement as="table" $variant="fullWidth">
        <thead><tr><th>Question</th><th>Your answer</th><th>Correct answer</th><th>Result</th></tr></thead>
        <tbody>
          {filtered.slice(start,end).map(r=>{
            const Icon = icons[r.status]
            return <tr key={r.q}>
              <th scope="row">{r.q} {r.flagged && <Flag size={14} className="inline amber" aria-label="Flagged" fill="currentColor"/>}</th>
              <td>{r.answer || '—'}</td><td>{r.expected}</td>
              <td className={colors[r.status]}><TailwindElement as="span" $variant="inlineFlexCenterGap2"><Icon size={16}/>{r.status}</TailwindElement></td>
            </tr>
          })}
          {filtered.length===0 && <tr><td colSpan="4">No {filter.toLowerCase()} answers.</td></tr>}
        </tbody>
      </TailwindElement>
    </div>
    {filtered.length>perPage && <TailwindElement as="div" $variant="flexCenterBetween" className="pagination">
      <button className="icon" disabled={!page} aria-label="Previous results" onClick={()=>changePage(page-1)}><ChevronLeft size={19}/></button>
      <span>{start+1}–{end} of {filtered.length}</span>
      <button className="icon" disabled={end===filtered.length} aria-label="Next results" onClick={()=>changePage(page+1)}><ChevronRight size={19}/></button>
    </TailwindElement>}
  </section>
}

export function Results({sheet,setSheet,reset,onHome}) {
  const hasKey = !!sheet.key.trim()
  const result = useMemo(()=>hasKey
    ? scoreSession(sheet,parseKey(sheet.key,+sheet.config.count).answers)
    : null, [hasKey,sheet])
  if (!result) {
    const count = +sheet.config.count
    const attempted = Object.keys(sheet.answers).length
    return <main className="result-page wrap">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
        <h1>Practice results</h1>
        <TailwindElement as="div" $variant="flexCenterGap2">
          <button className="link" onClick={onHome}>Home</button>
          <button className="primary" onClick={reset}><RotateCcw size={16}/>New OMR Sheet</button>
        </TailwindElement>
      </TailwindElement>
      <section className="glass result-card">
        <h2>Attempt summary</h2>
        <p>No answer key was provided, so this attempt has not been scored.</p>
        <TailwindElement as="div" $variant="flexCenterBetweenWrapGap4" className="score-row">
          <div><span>Answered</span><strong>{attempted} / {count}</strong></div>
          <div><span>Skipped</span><strong>{count - attempted}</strong></div>
        </TailwindElement>
        <button className="link" onClick={()=>setSheet({...sheet,page:'key'})}>
          <PencilLine size={16}/>Add answer key
        </button>
      </section>
    </main>
  }
  const {count, total, attempted, correct, incorrect, skipped, score, percentage, accuracy} = result
  return <main className="result-page wrap">
    <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
      <h1>Practice results</h1>
      <TailwindElement as="div" $variant="flexCenterGap2">
        <button className="link" onClick={onHome}>Home</button>
        <button className="primary" onClick={reset}><RotateCcw size={16}/>New OMR Sheet</button>
      </TailwindElement>
    </TailwindElement>
    <section className="glass result-card">
      <TailwindElement as="div" $variant="flexCenterBetweenWrapGap4" className="score-row">
        <div>
          <span>Final score</span>
          <h2>{format(score)} <small>/ {format(total)}</small></h2>
        </div>
        <div><span>Percentage</span><strong>{format(percentage)}%</strong></div>
        <div><span>Accuracy</span><strong>{accuracy===null?'—':format(accuracy)+'%'}</strong></div>
        <div><span>Attempted</span><strong>{attempted} / {count}</strong></div>
      </TailwindElement>
      <TailwindElement as="div" $variant="flex" className="bar split" aria-hidden="true">
        <span style={{width:correct/count*100+'%'}}/><span style={{width:incorrect/count*100+'%'}}/>
      </TailwindElement>
      <TailwindElement as="div" $variant="flexCenterWrapGap4" className="outcomes">
        <span className="green"><CircleCheck size={17}/>{correct} correct</span>
        <span className="red"><CircleX size={17}/>{incorrect} incorrect</span>
        <span><CircleMinus size={17}/>{skipped} skipped</span>
      </TailwindElement>
      <TailwindElement as="div" $variant="flexWrapCenterBetweenGap3" className="result-actions">
        <MarkSummary config={sheet.config}/>
        <button className="link" onClick={()=>setSheet({...sheet,page:'key'})}><PencilLine size={16}/>Edit answer key</button>
      </TailwindElement>
    </section>
    <AnswerReview result={result}/>
  </main>
}
