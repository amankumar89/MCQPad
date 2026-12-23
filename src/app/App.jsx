import {useEffect, useState, useRef} from 'react'
import {
  Sun, Moon, Keyboard, X, ShieldCheck, TriangleAlert,
  BookOpen, History,
} from 'lucide-react'
import {
  INITIAL, createSession,
} from '../features/practice/model.js'
import {
  attemptError, createAttempt, listAttempts, loadAttempt, updateAttempt,
} from '../features/practice/services/attemptsApi.js'
import {Practice} from '../features/practice/components/Practice.jsx'
import {AnswerKey, Results} from '../features/practice/components/Grading.jsx'
import {PracticeSetup} from '../features/practice/components/Setup.jsx'
import {AttemptHistory} from '../features/practice/components/AttemptHistory.jsx'
import {BankMode} from '../features/bank/BankMode.jsx'

function Header({theme, switchTheme, show, mode, switchMode, openHistory}) {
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
        <button className="link flex items-center gap-2" onClick={()=>switchMode(mode==='bank'?'practice':'bank')}
          aria-label={mode==='bank'?'Back to OMR sheet':'Open question bank'}>
          <BookOpen size={19}/><span>{mode==='bank'?'OMR Sheet':'Question Bank'}</span>
        </button>
        <div className="divider"/>
        <button className="link flex items-center gap-2" onClick={openHistory}
          aria-label="Open attempt history">
          <History size={19}/><span>Attempt History</span>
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

function Modal({
  name, close, reset, leave, saved, saveAttempt, continueWithoutSaving,
  savingAttempt, finishError,
}) {
  const ref = useRef()
  useEffect(()=>{
    const dialog = ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  const fresh = name === 'reset'
  const leaving = name === 'leave'
  const finishing = name === 'finish'
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e=>{
    if(savingAttempt) e.preventDefault()
    else close()
  }}
    onClick={e=>{if(e.target === ref.current && !savingAttempt) close()}}>
    <div className="modal-inner">
      <div className="flex items-center justify-between gap-2">
        <h2 id="dialog-title">{fresh ? 'Start a new practice?' : leaving ? 'Leave this practice?' :
          finishing ? 'Save this attempt?' : 'Keyboard shortcuts'}</h2>
        <button className="icon" disabled={savingAttempt} onClick={close} aria-label="Close"><X size={20}/></button>
      </div>
      {fresh ? <>
        <p>This will clear the current answers, flags and answer key. Your theme and marking settings will stay the same.</p>
        <div className="flex justify-end gap-3">
          <button className="secondary" onClick={close}>Cancel</button>
          <button className="primary" onClick={reset}>Clear and start over</button>
        </div>
      </> : leaving ? <>
        <p>Leaving this practice will discard the current answers and setup. Save it to Attempt History only after you finish.</p>
        <div className="flex justify-end gap-3">
          <button className="secondary" onClick={close}>Stay here</button>
          <button className="primary" onClick={leave}>Leave practice</button>
        </div>
      </> : finishing ? <>
        <p>Save this attempt to the GitHub repository configured for Question Bank? The saved attempt will be shared with people who can access that repository.</p>
        {finishError && <p className="error" role="alert">{finishError}</p>}
        <div className="finish-actions">
          <button className="secondary finish-keep" disabled={savingAttempt} onClick={close}>Keep practicing</button>
          <button className="secondary finish-discard" disabled={savingAttempt} onClick={continueWithoutSaving}>Continue without saving</button>
          <button className="primary finish-save w-full" disabled={savingAttempt} onClick={saveAttempt}>
            {savingAttempt ? "Saving…" : "Save History"}
          </button>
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
  const [sheet,setSheet] = useState(null)
  const [config,setConfig] = useState(()=>sheet?.config || INITIAL)
  const [theme,setTheme] = useState(document.documentElement.dataset.theme)
  const [mode,setMode] = useState('practice')
  const [modal,setModal] = useState(null)
  const [pendingMode,setPendingMode] = useState(null)
  const [attempts,setAttempts] = useState([])
  const [historyLoading,setHistoryLoading] = useState(false)
  const [historyError,setHistoryError] = useState('')
  const [openingAttempt,setOpeningAttempt] = useState(null)
  const [savingAttempt,setSavingAttempt] = useState(false)
  const [finishError,setFinishError] = useState('')
  const [saved,setSaved] = useState(true)
  const page = sheet?.page || 'setup'
  const switchMode = destination => {
    if (destination !== 'practice' && mode === 'practice' && sheet && sheet.page !== 'results') {
      setPendingMode(destination)
      setModal('leave')
      return
    }
    setMode(destination)
  }
  const changeTheme = t => {
    setTheme(t)
    try { localStorage.setItem('mcqpad.theme',t) } catch { setSaved(false) }
  }
  useEffect(()=>{
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]').content = theme==='dark'?'#10221d':'#f4faf7'
  },[theme])
  async function refreshAttempts() {
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const data = await listAttempts()
      if (!Array.isArray(data.attempts))
        throw new Error("We couldn't read saved attempts. Please refresh and try again.")
      setAttempts(data.attempts)
    } catch (reason) {
      setHistoryError(attemptError(reason, "We couldn't load Attempt History."))
    } finally {
      setHistoryLoading(false)
    }
  }
  useEffect(()=>{
    if(mode === 'history') refreshAttempts()
  },[mode])
  async function openSavedAttempt(id) {
    setOpeningAttempt(id)
    setHistoryError('')
    try {
      const data = await loadAttempt(id)
      setSheet({...data.sheet,githubAttemptId:data.id})
      setMode('practice')
    } catch (reason) {
      setHistoryError(attemptError(reason, "We couldn't open that saved attempt."))
    } finally {
      setOpeningAttempt(null)
    }
  }
  function continueWithoutSaving() {
    if (!sheet) return
    const {githubAttemptId,...unsaved}=sheet
    setSheet({...unsaved,page:'key'})
    setModal(null)
  }
  async function finishAndSave() {
    if (!sheet) return
    setSavingAttempt(true)
    setFinishError('')
    const next={...sheet,page:'key'}
    try {
      let id=sheet.githubAttemptId
      if (id) await updateAttempt(id,next)
      else ({id}=await createAttempt(next))
      setSheet({...next,githubAttemptId:id})
      setModal(null)
    } catch (reason) {
      setFinishError(attemptError(reason, "We couldn't save this attempt to GitHub."))
    } finally {
      setSavingAttempt(false)
    }
  }
  async function completePractice(completedSheet) {
    if (completedSheet.githubAttemptId)
      await updateAttempt(completedSheet.githubAttemptId,completedSheet)
    setSheet(completedSheet)
  }
  useEffect(()=>{
    window.scrollTo(0,0)
    document.title = (mode==='bank'?'Question Bank':mode==='history'?'Attempt History':
      ({setup:'OMR Sheet',practice:'OMR Sheet',key:'Answer key',results:'Results'})[page])+' · MCQPad'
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
      switchMode={switchMode} openHistory={()=>switchMode('history')}/>
    {!saved && mode!=='bank' && <div role="alert" className="warning flex items-center justify-center gap-2">
      <TriangleAlert size={18}/>Browser settings could not be saved.
    </div>}
    {mode==='bank' ? <BankMode onBack={()=>switchMode('practice')}/> : mode==='history' ?
      <AttemptHistory attempts={attempts} loading={historyLoading} error={historyError}
        opening={openingAttempt} onBack={()=>setMode('practice')} onOpen={openSavedAttempt}
        onRefresh={refreshAttempts}/> : <>
      {page==='setup' && <PracticeSetup config={config} update={setConfig} start={()=>setSheet(createSession(config))}/>}
      {page==='practice' && <Practice {...controls} onFinish={()=>{setFinishError('');setModal('finish')}} paused={!!modal}/>}
      {page==='key' && <AnswerKey {...controls} onComplete={completePractice}/>}
      {page==='results' && <Results {...controls}/>}
    </>}
    <footer>
      {mode==='bank'
        ? <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>Saved banks are stored in the configured GitHub repository.</div>
        : mode==='history'
          ? <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>Saved attempts are stored in the configured GitHub repository.</div>
        : saved && <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>
          {page==='setup'?'Choose options for an OMR Sheet or open the Question Bank.':'This practice stays open until you leave or refresh.'}
        </div>}
    </footer>
    {modal && <Modal name={modal} close={()=>setModal(null)} saved={saved} savingAttempt={savingAttempt}
      finishError={finishError} saveAttempt={finishAndSave} continueWithoutSaving={continueWithoutSaving}
      reset={()=>{setSheet(null);setModal(null)}} leave={()=>{setMode(pendingMode);setPendingMode(null);setModal(null)}}/>}
  </>
}

export default App
