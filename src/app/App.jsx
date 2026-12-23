import {useEffect, useState, useRef} from 'react'
import {
  Sun, Moon, Keyboard, X, ShieldCheck, TriangleAlert,
  BookOpen,
} from 'lucide-react'
import {INITIAL, createSession, restoreSession, SESSION} from '../features/practice/model.js'
import {Practice} from '../features/practice/components/Practice.jsx'
import {AnswerKey, Results} from '../features/practice/components/Grading.jsx'
import {PracticeSetup} from '../features/practice/components/Setup.jsx'
import {BankMode} from '../features/bank/BankMode.jsx'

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
      {page==='setup' && <PracticeSetup config={config} update={setConfig} start={()=>setSheet(createSession(config))}/>}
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

export default App
