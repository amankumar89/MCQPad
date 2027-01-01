import { useState } from "react";
import {
  ListOrdered, Target, Play, CircleCheck, CircleX, ChevronDown, PencilLine, Check,
} from "lucide-react";
import { INITIAL, PRESETS, isValidConfig, markValue } from "../model.js";
import { isValidTimerMinutes } from "../../../shared/attemptTimer.js";
import { TimerSelector } from "../../../shared/AttemptTimer.jsx";
import { TailwindElement } from '../../../shared/styles/tailwindComponents.js'

function Banner() {
  return <TailwindElement as="div" $variant="flexCenterRelativeIsolate" className="banner">
    <div className="intro">
      <h1>OMR Sheet</h1>
      <p>Choose options A, B, C or D for each question. Paste the answer key at the end to get your score.</p>
    </div>
    <svg className="ribbons" viewBox="0 0 520 214" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="saffron"><stop stopColor="#ffc681" stopOpacity="0"/><stop offset=".56" stopColor="#ffc279"/><stop offset="1" stopColor="#ffb25c"/></linearGradient>
        <linearGradient id="mint"><stop stopColor="#9de8cb" stopOpacity="0"/><stop offset=".58" stopColor="#8ce2ba"/><stop offset="1" stopColor="#52cd9a"/></linearGradient>
      </defs>
      <path d="M0 208C150 85 238 212 402 110Q480 60 520 27V67C333 204 230 130 0 220Z" fill="url(#saffron)"/>
      <path d="M0 220C164 115 266 220 420 129L520 67V115C365 226 226 151 0 240Z" fill="var(--wave)"/>
      <path d="M0 227C220 111 330 255 520 107V237H0Z" fill="url(#mint)"/>
      <path d="M40 238C229 126 313 266 526 148" stroke="url(#mint)" fill="none" strokeWidth="2"/>
      <path d="M56 180C276 94 351 200 530 0" stroke="url(#saffron)" fill="none" strokeWidth="1.3"/>
    </svg>
    <img src="./answers.webp" alt="" className="board"/>
  </TailwindElement>
}

const rewards = ['1', '2', '3', '4', '5']
const penalties = ['0', '1/4', '1/3', '1/2', '2/3', '1', '2']
const display = {'1/4':'0.25', '1/3':'1/3', '1/2':'0.5'}
function MarkField({reward, value, onChange}) {
  const opts = reward ? rewards : penalties
  const [custom,setCustom] = useState(!opts.includes(value))
  const label = reward ? 'Correct answer' : 'Incorrect answer'
  const id = reward ? 'reward' : 'penalty'
  return <div className="mark-field">
    <TailwindElement as="label" $variant="flexCenterGap2" htmlFor={id}>
      {reward ? <CircleCheck className="green" size={18}/> : <CircleX className="red" size={18}/>}{label}
    </TailwindElement>
    <TailwindElement as="div" $variant="relative">
      <select id={id} value={custom?'custom':value} onChange={e=>{
        setCustom(e.target.value==='custom')
        onChange(e.target.value==='custom' ? '' : e.target.value)
      }}>
        {opts.map(x=><option key={x} value={x}>{x==='0'?'0 (No penalty)':(reward?'+':'−')+(display[x]||x)+(markValue(x)<=1?' mark':' marks')}</option>)}
        <option value="custom">Custom</option>
      </select>
      <ChevronDown size={18} className="down"/>
    </TailwindElement>
    {custom && <label className="custom-mark">{reward?'Marks earned':'Marks deducted'}
      <input type="text" autoFocus inputMode="text" placeholder={reward?'e.g. 1.5':'e.g. 1/3'} value={value}
        maxLength={12} onChange={e=>onChange(e.target.value.trim())}/>
    </label>}
  </div>
}

export function PracticeSetup({config, update, start, onHome}) {
  const [custom,setCustom] = useState(!PRESETS.includes(Number(config.count)))
  const [tried,setTried] = useState(false)
  const change = patch => update({...config,...patch})
  const timerValid = isValidTimerMinutes(config.timerMinutes ?? 0)
  return <main className="setup wrap">
    <TailwindElement as="div" $variant="flexEnd" className="screen-heading">
      <button className="link" onClick={onHome}>Home</button>
    </TailwindElement>
    <div className="glass">
      <Banner/>
      <form className="setup-form" onSubmit={e=>{
        e.preventDefault()
        if(isValidConfig(config) && timerValid) start()
        else setTried(true)
      }}>
        <section aria-labelledby="count-label">
          <h2 id="count-label" className="section-title"><ListOrdered/>Number of questions</h2>
          <TailwindElement as="div" $variant="gridCols5" className="counts">
            {PRESETS.map(n=>{
              const active = !custom && +config.count===n
              return <button className="count" type="button" key={n} aria-pressed={active} onClick={()=>{
                setCustom(false)
                change({count:String(n)})
              }}>{active && <span className="selected-dot"><Check size={12} strokeWidth={3.5}/></span>}{n}</button>
            })}
            <button className="count custom" type="button" aria-pressed={custom}
              onClick={()=>{if(!custom) change({count:''});setCustom(true)}}><PencilLine size={17}/>Custom</button>
          </TailwindElement>
          {custom && <label className="custom-count">Question count
            <input autoFocus type="text" inputMode="numeric" value={config.count} placeholder="Enter a whole number from 1 to 100,000"
              onChange={e=>change({count:e.target.value.trim()})}/>
          </label>}
        </section>
        <section className="marking" aria-labelledby="mark-label">
          <TailwindElement as="div" $variant="flexCenterBetweenWrapGap2">
            <h2 className="section-title" id="mark-label"><Target/>Marking scheme</h2>
            <span className="hint">Skipped questions get 0 marks</span>
          </TailwindElement>
          <TailwindElement as="div" $variant="gridCols2" className="fields">
            <MarkField reward value={config.reward} onChange={reward=>change({reward})}/>
            <MarkField value={config.penalty} onChange={penalty=>change({penalty})}/>
          </TailwindElement>
        </section>
        <TimerSelector
          value={config.timerMinutes ?? 0}
          onChange={timerMinutes=>change({timerMinutes})}
          showError={tried && !timerValid}
          id="omr-attempt-timer"
        />
        {tried && !isValidConfig(config) && <p className="error" role="alert">
          {!isValidConfig({...INITIAL,count:config.count})?'Enter a question count from 1 to 100,000.':'Use positive marks and a zero or positive penalty, up to 10,000. Decimals and fractions like 1/3 work.'}
        </p>}
        <TailwindElement as="button" $variant="fullWidth" type="submit" className="primary start"><Play size={18} fill="currentColor" strokeWidth={1.5}/>Start practice</TailwindElement>
      </form>
    </div>
  </main>
}

