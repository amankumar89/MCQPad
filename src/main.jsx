import React, {useEffect, useState, useRef} from 'react'
import { createRoot } from 'react-dom/client'
import {
  Sun, Moon, Keyboard, X, ShieldCheck, TriangleAlert,
  ListOrdered, Target, Play, CircleCheck, CircleX, ChevronDown, PencilLine, Check, BookOpen,
} from 'lucide-react'
import {INITIAL, PRESETS, createSession, restoreSession, isValidConfig, markValue, SESSION} from './model'
import {Practice} from './Practice'
import {AnswerKey, Results} from './Grading'
import {BankMode} from './BankMode'
import './styles.css'

function read(item) {
  try { return localStorage.getItem(item) } catch { return null }
}

function Header({theme, switchTheme, show, mode, switchMode}) {
  const dark = theme === 'dark'
  return <header className="mast">
    <div className="mast-inner flex items-center justify-between">
      <div className="brand flex items-center">
        <img src="./chakra.svg" alt="" width="39" height="39"/>
        <span>MCQ<span>Pad</span></span>
      </div>
      <nav aria-label="Tools" className="flex items-center">
        <button className="link flex items-center gap-2" onClick={()=>show('shortcuts')} aria-label="Keyboard shortcuts">
          <Keyboard size={20}/><span>Shortcuts</span>
        </button>
        <div className="divider"/>
        <button className="link flex items-center gap-2" onClick={switchMode}
          aria-label={mode==='bank'?'Back to practice':'Open question bank'}>
          <BookOpen size={19}/><span>{mode==='bank'?'Practice':'Question Bank'}</span>
        </button>
        <div className="divider"/>
        <div className="themes flex items-center" role="group" aria-label="Colour theme">
          <button onClick={()=>switchTheme('light')} aria-label="Light mode" title="Light mode" aria-pressed={!dark}><Sun size={18}/></button>
          <button onClick={()=>switchTheme('dark')} aria-label="Dark mode" title="Dark mode" aria-pressed={dark}><Moon size={17}/></button>
        </div>
      </nav>
    </div>
  </header>
}

const bindings = [
  ['Select an answer', 'A B C D', '1 2 3 4'], ['Previous or next question', '← →'],
  ['Skip to next question', 'S'], ['Mark or unmark for review', 'R'], ['Clear answer', 'Backspace'],
  ['Open shortcuts', '?']
]

function Modal({name, close, reset}) {
  const ref = useRef()
  useEffect(()=>{
    const dialog = ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  const fresh = name === 'reset'
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={close}
    onClick={e=>{if(e.target === ref.current) close()}}>
    <div className="modal-inner">
      <div className="flex items-center justify-between gap-2">
        <h2 id="dialog-title">{fresh ? 'Start a new practice?' : 'Keyboard shortcuts'}</h2>
        <button className="icon" onClick={close} aria-label="Close"><X size={20}/></button>
      </div>
      {fresh ? <>
        <p>This will clear the current answers, flags and answer key from this browser. Your theme and marking settings will stay the same.</p>
        <div className="flex justify-end gap-3">
          <button className="secondary" onClick={close}>Cancel</button>
          <button className="primary" onClick={reset}>Clear and start over</button>
        </div>
      </> : <>
        <p>Use these keys while your answer sheet is open. Selecting an answer moves you to the next question.</p>
        {bindings.map(([label,keys,alt])=><div className="keyrow flex items-center justify-between gap-2" key={label}>
          <span>{label}</span>
          <div className="grid gap-1">{[keys,alt].filter(Boolean).map(keys=>
            <div key={keys} className="flex justify-end gap-1">{keys.split(' ').map(k=><kbd key={k}>{k}</kbd>)}</div>)}</div>
        </div>)}
      </>}
    </div>
  </dialog>
}

function Banner() {
  return <div className="banner flex items-center relative isolate overflow-hidden">
    <div className="intro">
      <h1>New practice</h1>
      <p>Record answers from any book, PDF or mock test. Paste the answer key at the end to get your score.</p>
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
  </div>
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
    <label className="flex items-center gap-2" htmlFor={id}>
      {reward ? <CircleCheck className="green" size={18}/> : <CircleX className="red" size={18}/>}{label}
    </label>
    <div className="relative">
      <select id={id} value={custom?'custom':value} onChange={e=>{
        setCustom(e.target.value==='custom')
        onChange(e.target.value==='custom' ? '' : e.target.value)
      }}>
        {opts.map(x=><option key={x} value={x}>{x==='0'?'0 (No penalty)':(reward?'+':'−')+(display[x]||x)+(markValue(x)<=1?' mark':' marks')}</option>)}
        <option value="custom">Custom</option>
      </select>
      <ChevronDown size={18} className="down"/>
    </div>
    {custom && <label className="custom-mark">{reward?'Marks earned':'Marks deducted'}
      <input type="text" autoFocus inputMode="text" placeholder={reward?'e.g. 1.5':'e.g. 1/3'} value={value}
        maxLength={12} onChange={e=>onChange(e.target.value.trim())}/>
    </label>}
  </div>
}

function Setup({config, update, start}) {
  const [custom,setCustom] = useState(!PRESETS.includes(Number(config.count)))
  const [tried,setTried] = useState(false)
  const change = patch => update({...config,...patch})
  return <main className="setup wrap">
    <div className="glass clipped">
      <Banner/>
      <form className="setup-form" onSubmit={e=>{
        e.preventDefault()
        if(isValidConfig(config)) start()
        else setTried(true)
      }}>
        <section aria-labelledby="count-label">
          <h2 id="count-label" className="section-title"><ListOrdered/>Number of questions</h2>
          <div className="counts grid grid-cols-5">
            {PRESETS.map(n=>{
              const active = !custom && +config.count===n
              return <button className="count" type="button" key={n} aria-pressed={active} onClick={()=>{
                setCustom(false)
                change({count:String(n)})
              }}>{active && <span className="selected-dot"><Check size={12} strokeWidth={3.5}/></span>}{n}</button>
            })}
            <button className="count custom" type="button" aria-pressed={custom}
              onClick={()=>{if(!custom) change({count:''});setCustom(true)}}><PencilLine size={17}/>Custom</button>
          </div>
          {custom && <label className="custom-count">Question count
            <input autoFocus type="text" inputMode="numeric" value={config.count} placeholder="Enter a whole number from 1 to 100,000"
              onChange={e=>change({count:e.target.value.trim()})}/>
          </label>}
        </section>
        <section className="marking" aria-labelledby="mark-label">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="section-title" id="mark-label"><Target/>Marking scheme</h2>
            <span className="hint">Skipped questions get 0 marks</span>
          </div>
          <div className="fields grid grid-cols-2">
            <MarkField reward value={config.reward} onChange={reward=>change({reward})}/>
            <MarkField value={config.penalty} onChange={penalty=>change({penalty})}/>
          </div>
        </section>
        {tried && !isValidConfig(config) && <p className="error" role="alert">
          {!isValidConfig({...INITIAL,count:config.count})?'Enter a question count from 1 to 100,000.':'Use positive marks and a zero or positive penalty, up to 10,000. Decimals and fractions like 1/3 work.'}
        </p>}
        <button type="submit" className="primary start w-full"><Play size={18} fill="currentColor" strokeWidth={1.5}/>Start practice</button>
      </form>
    </div>
  </main>
}

function App() {
  const [sheet,setSheet] = useState(()=>restoreSession(read(SESSION)))
  const [config,setConfig] = useState(()=>sheet?.config || INITIAL)
  const [theme,setTheme] = useState(document.documentElement.dataset.theme)
  const [mode,setMode] = useState('practice')
  const [modal,setModal] = useState(null)
  const [saved,setSaved] = useState(true)
  const page = sheet?.page || 'setup'
  const changeTheme = t => {
    setTheme(t)
    try { localStorage.setItem('mcqpad.theme',t) } catch { setSaved(false) }
  }
  useEffect(()=>{
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]').content = theme==='dark'?'#10221d':'#f4faf7'
  },[theme])
  useEffect(()=>{
    try {
      if(sheet) localStorage.setItem(SESSION, JSON.stringify(sheet))
      else localStorage.removeItem(SESSION)
      setSaved(true)
    } catch { setSaved(false) }
  },[sheet])
  useEffect(()=>{
    window.scrollTo(0,0)
    document.title = (mode==='bank'?'Question Bank':({setup:'New practice',practice:'Answer sheet',key:'Answer key',results:'Results'})[page])+' · MCQPad'
  },[page,mode])
  useEffect(()=>{
    function help(e) {
      if(!modal && e.key==='?' && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.target.closest('input, textarea, select, [contenteditable]')) {
        e.preventDefault()
        setModal('shortcuts')
      }
    }
    window.addEventListener('keydown',help)
    return ()=>window.removeEventListener('keydown',help)
  },[modal])
  const controls = {sheet,setSheet,reset:()=>setModal('reset')}
  return <>
    <Header theme={theme} switchTheme={changeTheme} show={setModal} mode={mode}
      switchMode={()=>setMode(current=>current==='bank'?'practice':'bank')}/>
    {mode==='bank' ? <BankMode onBack={()=>setMode('practice')}/> : <>
      {!saved && <div role="alert" className="warning flex items-center justify-center gap-2"><TriangleAlert size={18}/>Saving is unavailable. Keep this tab open to retain your work.</div>}
      {page==='setup' && <Setup config={config} update={setConfig} start={()=>setSheet(createSession(config))}/>}
      {page==='practice' && <Practice {...controls} paused={!!modal}/>}
      {page==='key' && <AnswerKey {...controls}/>}
      {page==='results' && <Results {...controls}/>}
    </>}
    <footer>
      {mode==='bank'
        ? <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>Saved banks are stored in the configured GitHub repository.</div>
        : saved && <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>
          {page==='setup'?'Your progress is saved automatically on this device.':'Current practice saved in this browser.'}
        </div>}
    </footer>
    {modal && <Modal name={modal} close={()=>setModal(null)} reset={()=>{setSheet(null);setModal(null)}}/>}
  </>
}

createRoot(document.getElementById('root')).render(<App/>)
