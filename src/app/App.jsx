import {useCallback, useEffect, useState, useRef} from 'react'
import {
  Sun, Moon, Keyboard, X, ShieldCheck, TriangleAlert,
  History,
} from 'lucide-react'
import {
  INITIAL, SESSION, createSession, restoreSession,
} from '../features/practice/model.js'
import {
  attemptError, createAttempt, listAttempts, loadAttempt, updateAttempt,
} from '../features/practice/services/attemptsApi.js'
import {Practice} from '../features/practice/components/Practice.jsx'
import {AnswerKey, Results} from '../features/practice/components/Grading.jsx'
import {PracticeSetup} from '../features/practice/components/Setup.jsx'
import {AttemptHistory} from '../features/practice/components/AttemptHistory.jsx'
import {BankMode} from '../features/bank/BankMode.jsx'
import { bankResumeInfo, readBankAttempt } from '../features/bank/session.js'
import {Home} from '../features/home/Home.jsx'
import {Syllabus} from '../features/syllabus/Syllabus.jsx'

function Header({theme, switchTheme, show, mode, openHistory}) {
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

function readCurrentSession() {
  try {
    return {sheet:restoreSession(localStorage.getItem(SESSION)), available:true}
  } catch {
    return {sheet:null, available:false}
  }
}

const bindings = [
  ['Select an answer', 'A B C D', '1 2 3 4'], ['Previous or next question', '← →'],
  ['Skip to next question', 'S'], ['Mark or unmark for review', 'R'], ['Clear answer', 'Backspace'],
  ['Open shortcuts', '?']
]

function Modal({
  name, close, reset, leave, practicePage, saved, saveAttempt, continueWithoutSaving,
  savingAttempt, finishError, returnToPractice,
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
  const returningToPractice = name === 'back-to-practice'
  const leaveTitle = practicePage === 'setup' ? 'Leave OMR setup?' :
    practicePage === 'results' ? 'Leave results?' : 'Leave this practice?'
  const leavePrompt = practicePage === 'setup'
    ? 'Leaving setup returns you to Home. Your selected options remain in place until you refresh.'
    : practicePage === 'results'
      ? 'Leaving these results returns you to Home. You can reopen them from OMR Sheet until you refresh.'
      : 'Leaving this practice will save your progress in this browser. You can resume it from Home; finished attempts can be saved to Attempt History.'
  const leaveLabel = practicePage === 'setup' ? 'Leave setup' :
    practicePage === 'results' ? 'Leave results' : 'Leave practice'
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e=>{
    if(savingAttempt) e.preventDefault()
    else close()
  }}
    onClick={e=>{if(e.target === ref.current && !savingAttempt) close()}}>
    <div className="modal-inner">
      <div className="flex items-center justify-between gap-2">
        <h2 id="dialog-title">{fresh ? 'Start a new practice?' : leaving ? leaveTitle :
          finishing ? 'Save this attempt?' : returningToPractice ? 'Return to practice?' : 'Keyboard shortcuts'}</h2>
        <button className="icon" disabled={savingAttempt} onClick={close} aria-label="Close"><X size={20}/></button>
      </div>
      {fresh ? <>
        <p>This will clear the current answers, flags and answer key. Your theme and marking settings will stay the same.</p>
        <div className="flex justify-end gap-3">
          <button className="secondary" onClick={close}>Cancel</button>
          <button className="primary" onClick={reset}>Clear and start over</button>
        </div>
      </> : leaving ? <>
        <p>{leavePrompt}</p>
        <div className="flex justify-end gap-3">
          <button className="secondary" onClick={close}>Stay here</button>
          <button className="primary" onClick={leave}>{leaveLabel}</button>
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
      </> : returningToPractice ? <>
        <p>Your answer key will be kept. You can return here later to calculate your result.</p>
        <div className="flex justify-end gap-3">
          <button className="secondary" onClick={close}>Stay here</button>
          <button className="primary" onClick={returnToPractice}>Back to practice</button>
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
  const [initialSession] = useState(readCurrentSession)
  const [sheet,setSheet] = useState(initialSession.sheet)
  const [config,setConfig] = useState(()=>sheet?.config || INITIAL)
  const [theme,setTheme] = useState(document.documentElement.dataset.theme)
  const [mode,setMode] = useState('home')
  const [bankTarget,setBankTarget] = useState(null)
  const [modal,setModal] = useState(null)
  const [pendingMode,setPendingMode] = useState(null)
  const [historyReturnMode,setHistoryReturnMode] = useState('practice')
  const [bankResume,setBankResume] = useState(()=>bankResumeInfo(readBankAttempt()))
  const [resumeBankAttempt,setResumeBankAttempt] = useState(false)
  const [bankQuizActive,setBankQuizActive] = useState(false)
  const [savedBankAttempt,setSavedBankAttempt] = useState(null)
  const [resumeMode,setResumeMode] = useState(
    initialSession.sheet && initialSession.sheet.page !== 'results' ? 'practice' : null
  )
  const [attempts,setAttempts] = useState([])
  const [historyLoading,setHistoryLoading] = useState(false)
  const [historyError,setHistoryError] = useState('')
  const [openingAttempt,setOpeningAttempt] = useState(null)
  const [savingAttempt,setSavingAttempt] = useState(false)
  const [finishError,setFinishError] = useState('')
  const [saved,setSaved] = useState(initialSession.available)
  const page = sheet?.page || 'setup'
  const switchMode = destination => {
    if (destination !== 'practice' && mode === 'practice') {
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
  const onBankResumeChange = useCallback(info => {
    setBankResume(info)
    setBankQuizActive(!!info)
    if (info) setResumeMode('bank')
  },[])
  useEffect(()=>{
    try {
      if (sheet && sheet.page !== 'results')
        localStorage.setItem(SESSION,JSON.stringify(sheet))
      else localStorage.removeItem(SESSION)
      setSaved(true)
    } catch {
      setSaved(false)
    }
  },[sheet])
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
      if (data.bankAttempt) {
        setResumeBankAttempt(false)
        setBankQuizActive(false)
        setSavedBankAttempt(data.bankAttempt)
        setResumeMode(null)
        setMode('bank')
        return
      }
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
    setSheet({...unsaved,page:'key',timer:null})
    setModal(null)
  }
  async function finishAndSave() {
    if (!sheet) return
    setSavingAttempt(true)
    setFinishError('')
    const next={...sheet,page:'key',timer:null}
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
    document.title = (mode==='home'?'Home':mode==='bank'?'Question Bank':mode==='history'?'Attempt History':
      mode==='syllabus'?'Syllabus':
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
  const omrResume = sheet && sheet.page !== 'results' ? {
    mode:'practice',
    title:'OMR Sheet',
    progress:`Question ${sheet.position} / ${sheet.config.count}`,
    detail:`${Object.keys(sheet.answers).length} answered`,
  } : null
  const resume = resumeMode === 'bank' ? bankResume || omrResume :
    resumeMode === 'practice' ? omrResume || bankResume : bankResume || omrResume
  const goHome = () => {
    setBankTarget(null)
    setSavedBankAttempt(null)
    switchMode('home')
  }
  const openHistory = () => {
    setHistoryReturnMode(mode)
    switchMode('history')
  }
  const returnToPractice = () => {
    setSheet(current => current ? {...current,page:'practice'} : current)
    setModal(null)
  }
  const attempting = (mode === 'practice' && page === 'practice') ||
    (mode === 'bank' && bankQuizActive)
  return <>
    {!attempting && <Header theme={theme} switchTheme={changeTheme} show={setModal} mode={mode}
      openHistory={openHistory}/>}
    {!saved && mode!=='bank' && <div role="alert" className="warning flex items-center justify-center gap-2">
      <TriangleAlert size={18}/>Browser settings or practice progress could not be saved.
    </div>}
    {mode==='home' && <Home resume={resume} onResume={()=>{
      if (!resume) return
      setBankTarget(null)
      setResumeBankAttempt(resume.mode === 'bank')
      setBankQuizActive(resume.mode === 'bank')
      setResumeMode(resume.mode)
      setMode(resume.mode)
    }} onQuestionBank={()=>{setBankTarget(null);setResumeBankAttempt(false);setBankQuizActive(false);setMode('bank')}}
      onOmrSheet={()=>{setResumeBankAttempt(false);setBankQuizActive(false);setResumeMode('practice');setMode('practice')}}
      onSyllabus={()=>setMode('syllabus')}/>}
    {mode==='syllabus' && <Syllabus onHome={goHome} onPractice={target=>{
      setResumeBankAttempt(false)
      setBankQuizActive(false)
      setBankTarget(target)
      setMode('bank')
    }}/>}
    {mode==='bank' && <div>
      <BankMode onBack={goHome} onResumeChange={onBankResumeChange} initialTarget={bankTarget}
        initialSavedAttempt={savedBankAttempt} resumeAttempt={resumeBankAttempt}/>
    </div>}
    {mode==='history' ?
      <AttemptHistory attempts={attempts} loading={historyLoading} error={historyError}
        opening={openingAttempt} onBack={()=>setMode(historyReturnMode)} onOpen={openSavedAttempt}
        onRefresh={refreshAttempts}/> : <>
      {mode==='practice' && <>
      {page==='setup' && <PracticeSetup config={config} update={setConfig}
        start={()=>{setSheet(createSession(config));setResumeMode('practice');setMode('practice')}}
        onHome={goHome}/>}
      {page==='practice' && <Practice {...controls} onHome={goHome}
        onFinish={()=>{setFinishError('');setModal('finish')}} paused={!!modal}/>}
      {page==='key' && <AnswerKey {...controls} onHome={goHome} onComplete={completePractice}
        onBackToPractice={()=>setModal('back-to-practice')}/>}
      {page==='results' && <Results {...controls} onHome={goHome}/>}
      </>}
    </>}
    <footer>
      {mode==='home' ? null : mode==='bank'
        ? <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>Saved banks are stored in the configured GitHub repository.</div>
        : mode==='history'
          ? <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>Saved attempts are stored in the configured GitHub repository.</div>
        : saved && <div className="flex items-center justify-center gap-2"><ShieldCheck size={17}/>
          {page==='setup'?'Choose options for an OMR Sheet or open the Question Bank.':'This practice stays open until you leave or refresh.'}
        </div>}
    </footer>
    {modal && <Modal name={modal} close={()=>setModal(null)} saved={saved} savingAttempt={savingAttempt}
      practicePage={page}
      finishError={finishError} saveAttempt={finishAndSave} continueWithoutSaving={continueWithoutSaving}
      reset={()=>{setSheet(null);setModal(null)}} leave={()=>{setMode(pendingMode);setPendingMode(null);setModal(null)}}
      returnToPractice={returnToPractice}/>}
  </>
}

export default App
