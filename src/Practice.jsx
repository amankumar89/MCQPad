import React, { useEffect, useState } from 'react'
import {
  Flag, RotateCcw, Check, CheckCheck, Eraser, Grid2X2, Keyboard,
  ChevronLeft, ChevronRight, ClipboardList, CircleCheck, CircleDashed
} from 'lucide-react'
import {OPTIONS, practiceAction} from './model'

export function Stats({sheet}) {
  const count = +sheet.config.count
  const answered = Object.keys(sheet.answers).length
  const pct = answered / count * 100
  const progress = pct > 0 && pct < .1 ? '<0.1'
    : pct > 99.9 && pct < 100 ? '>99.9' : Number(pct.toFixed(1))
  return <section className="glass progress-card" aria-label="Progress">
    <div className="stats grid grid-cols-4">
      {[[ClipboardList,'Total',count,'blue'], [CircleCheck,'Answered',answered,'green'],
        [CircleDashed,'Remaining',count-answered,'muted'],[Flag,'For review',Object.keys(sheet.flags).length,'amber']].map(([Icon,label,value,color])=>
        <div key={label} className="stat">
          <Icon className={color} size={21}/>
          <div><span>{label}</span><strong>{value}</strong></div>
        </div>)}
    </div>
    <div className="bar-wrap flex items-center gap-3">
      <div className="bar grow" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={count} aria-valuenow={answered}>
        <div style={{width:answered/count*100+'%'}}/>
      </div><span>{progress}%</span>
    </div>
  </section>
}

function Navigator({sheet, go}) {
  const {position, answers, flags} = sheet
  const count = Number(sheet.config.count)
  const size = 40
  const [start,setStart] = useState(()=>Math.floor((position-1)/size)*size+1)
  const [jump,setJump] = useState('')
  useEffect(()=>setStart(Math.floor((position-1)/size)*size+1),[position])
  const end = Math.min(start+size-1,count)
  const marked = Object.keys(flags).map(Number)
  const nextFlag = marked.find(q=>q>position) || marked[0]
  const navigate = q => {
    go(q)
    setStart(Math.floor((q-1)/size)*size+1)
    setJump('')
    if(window.matchMedia('(max-width: 850px)').matches)
      document.getElementById('question').scrollIntoView({block:'start'})
  }
  return <section className="glass navigator">
    <h2 className="section-title"><Grid2X2/>Question navigator</h2>
    {count>size && <div className="range flex items-center justify-between">
      <button className="icon" onClick={()=>setStart(start-size)} disabled={start===1} aria-label="Previous question group"><ChevronLeft size={19}/></button>
      <span>{start}–{end} of {count}</span>
      <button className="icon" onClick={()=>setStart(start+size)} disabled={end===count} aria-label="Next question group"><ChevronRight size={19}/></button>
    </div>}
    <div className={'numbers grid '+(count>9999?'big':'')}>
      {Array.from({length:end-start+1}, (_,i)=>i+start).map(q=>{
        const desc = 'Question '+q+', '+(answers[q]?'answered '+answers[q]:'pending')+(flags[q]?', marked for review':'')
        return <button aria-current={position===q?'step':undefined} aria-label={desc} title={desc}
          key={q} className={'number'+(answers[q]?' done':'')+(flags[q]?' flagged':'')}
          onClick={()=>navigate(q)}>{q}{flags[q] && <span className="corner"/>}</button>
      })}
    </div>
    <div className="legend flex flex-wrap">
      <span><i className="done"/>Answered</span><span><i/>Pending</span>
      <span><i className="flagged"/>Review</span><span><i className="now"/>Current</span>
    </div>
     {nextFlag && nextFlag !== position && <button className="link flag-jump" onClick={()=>navigate(nextFlag)}>
      <Flag size={15}/>Next flagged question ({nextFlag})
    </button>}
    {count>size && <form onSubmit={e=>{
        e.preventDefault()
        if(!/^[1-9]\d*$/.test(jump)||+jump>count) return
        e.currentTarget.querySelector('input').blur()
        navigate(+jump)
      }} className="jump flex gap-2 items-center">
      <label htmlFor="jump">Jump to</label>
      <input id="jump" value={jump} onChange={e=>setJump(e.target.value)} type="text" placeholder={'1–'+count} inputMode="numeric"/>
      <button className="secondary" disabled={!/^[1-9]\d*$/.test(jump)||+jump>count}>Go</button>
    </form>}
  </section>
}

export function Practice({sheet,setSheet,reset,paused}) {
  const {position:q,answers,flags,config} = sheet
  const last = q===Number(config.count)
  const answer = answers[q]
  const action = value=>setSheet(s=>practiceAction(s,value))
  useEffect(()=>{
    if(paused) return
    const handle = e => {
      if(e.ctrlKey || e.altKey || e.metaKey || e.isComposing ||
        e.target.closest('input,textarea,select,dialog,[contenteditable]')) return
      const k = e.key.toUpperCase()
      const key = OPTIONS.includes(k) ? k : ({
        '1':'A', '2':'B', '3':'C', '4':'D', R:'flag', S:'next',
        ARROWLEFT:'previous', ARROWRIGHT:'next', BACKSPACE:'clear'
      })[k]
      if(!key) return
      e.preventDefault()
      if(e.repeat && !['ARROWLEFT','ARROWRIGHT'].includes(k)) return
      setSheet(s=>practiceAction(s,key))
    }
    window.addEventListener('keydown',handle)
    return ()=>window.removeEventListener('keydown',handle)
  },[paused,setSheet])
  return <main className="workspace wrap">
    <div className="screen-heading flex items-center justify-between gap-2">
      <h1>Answer sheet</h1>
      <button className="link" onClick={reset}><RotateCcw size={16}/>New practice</button>
    </div>
    <Stats sheet={sheet}/>
    <div className="practice-grid grid">
      <section className="glass question" id="question">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 aria-live="polite" aria-atomic="true">Question {q}<span> / {config.count}</span></h2>
          <button className="review-btn" onClick={()=>action('flag')} aria-pressed={!!flags[q]}>
            <Flag size={16} fill={flags[q]?'currentColor':'none'}/>{flags[q]?'Marked for review':'Mark for review'}
          </button>
        </div>
        <div className="answer-top flex items-center justify-between">
          <p>Select your answer</p>
          <button disabled={!answer} className="link" onClick={()=>action('clear')}><Eraser size={16}/>Clear</button>
        </div>
        <div className="options grid grid-cols-4" role="group" aria-label={'Answer question '+q}>
          {OPTIONS.map(a=><button key={a} aria-pressed={answer===a} className="option" onClick={()=>action(a)}>
            {a}{answer===a && <Check size={17} className="opt-check"/>}
          </button>)}
        </div>
        <div className="help flex items-center gap-2">
          <Keyboard size={18}/><span>{last?'Last question. You can still change any answer.':'Press A–D or 1–4 to answer and advance.'}</span>
        </div>
        <div className="action-row flex items-center justify-between">
          <button className="secondary" disabled={q===1} onClick={()=>action('previous')}><ChevronLeft size={17}/>Previous</button>
          <button className="link" disabled={last} onClick={()=>action('next')}>Skip</button>
          <button className="secondary next" disabled={last} onClick={()=>action('next')}>Next<ChevronRight size={17}/></button>
        </div>
        <button className="primary finish w-full" onClick={()=>setSheet({...sheet,page:'key'})}><CheckCheck size={20}/>Finish practice</button>
      </section>
      <Navigator sheet={sheet} go={action}/>
    </div>
  </main>
}
