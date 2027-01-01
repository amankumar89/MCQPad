import {useCallback, useEffect, useRef, useState} from 'react'
import {Sun, Moon, X, ShieldCheck, TriangleAlert, History} from 'lucide-react'
import {Navigate, Route, Routes, useLocation, useNavigate} from 'react-router-dom'
import {INITIAL, SESSION, createSession, restoreSession} from '../features/practice/model.js'
import {attemptError, clearAttempts, createAttempt, deleteAttempt, listAttempts, loadAttempt, updateAttempt} from '../features/practice/services/attemptsApi.js'
import {Practice} from '../features/practice/components/Practice.jsx'
import {AnswerKey, Results} from '../features/practice/components/Grading.jsx'
import {PracticeSetup} from '../features/practice/components/Setup.jsx'
import {AttemptHistory} from '../features/practice/components/AttemptHistory.jsx'
import {Home} from '../features/home/Home.jsx'
import {BankMode} from '../features/bank/BankMode.jsx'
import {Syllabus} from '../features/syllabus/Syllabus.jsx'
import {Subjects} from '../features/subjects/Subjects.jsx'
import {ExamStages} from '../features/stages/ExamStages.jsx'
import {PracticeCatalog} from '../features/practiceCatalog/PracticeCatalog.jsx'
import {Notes} from '../features/notes/Notes.jsx'
import { TailwindElement } from '../shared/styles/tailwindComponents.js'
import { Loader } from "../shared/Loader.jsx";

const modePaths = {
  home: '/',
  practice: '/practice',
  'practice-catalog': '/practice/catalog',
  notes: '/notes',
  history: '/history',
  bank: '/bank',
  subjects: '/subjects',
  stages: '/stages',
  syllabus: '/syllabus',
}

const pathModes = Object.fromEntries(
  Object.entries(modePaths).map(([mode, path]) => [path, mode]),
)

function Header({theme, switchTheme, openHistory, onHome}) {
  const dark = theme === 'dark'
  return <header className="mast">
    <TailwindElement as="div" $variant="flexCenterBetween" className="mast-inner">
      <TailwindElement as="button" type="button" $variant="flexCenter" className="brand" onClick={onHome}>
        <img src="/chakra.svg" alt="" width="39" height="39"/>
        <span>MCQ<span>Pad</span></span>
      </TailwindElement>
      <TailwindElement as="nav" $variant="flexCenter" aria-label="Tools">
        <TailwindElement as="button" $variant="flexCenterGap2" className="link" onClick={openHistory} aria-label="Open attempt history">
          <History size={19}/><span>Attempt History</span>
        </TailwindElement>
        <div className="divider"/>
        <TailwindElement as="div" $variant="flexCenter" className="themes" role="group" aria-label="Colour theme">
          <button onClick={()=>switchTheme('light')} aria-label="Light mode" title="Light mode" aria-pressed={!dark}><Sun size={18}/></button>
          <button onClick={()=>switchTheme('dark')} aria-label="Dark mode" title="Dark mode" aria-pressed={dark}><Moon size={17}/></button>
        </TailwindElement>
      </TailwindElement>
    </TailwindElement>
  </header>
}

function readCurrentSession() {
  try {
    return {sheet:restoreSession(localStorage.getItem(SESSION)), available:true}
  } catch {
    return {sheet:null, available:false}
  }
}

function Modal({name, close, reset, leave, practicePage, savingAttempt, finishError, saveAttempt, continueWithoutSaving, returnToPractice}) {
  const ref = useRef()
  useEffect(()=>{
    const dialog = ref.current
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  const fresh = name === 'reset'
  const leaving = name === 'leave'
  const leavingBankActivity = name === 'leave-bank-activity'
  const finishing = name === 'finish'
  const returningToPractice = name === 'back-to-practice'
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={e=>{
    if(savingAttempt) e.preventDefault()
    else close()
  }} onClick={e=>{if(e.target === ref.current && !savingAttempt) close()}}>
    <div className="modal-inner">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2">
        <h2 id="dialog-title">{fresh ? 'Start a new practice?' : leaving || leavingBankActivity ? 'Leave this activity?' : finishing ? 'Save this attempt?' : 'Return to practice?'}</h2>
        <button className="icon" disabled={savingAttempt} onClick={close} aria-label="Close"><X size={20}/></button>
      </TailwindElement>
      {fresh ? <>
        <p>This will clear the current answers, flags and answer key. Your theme and marking settings will stay the same.</p>
        <TailwindElement as="div" $variant="flexEndGap3">
          <button className="secondary" onClick={close}>Cancel</button>
          <button className="primary" onClick={reset}>Clear and start over</button>
        </TailwindElement>
      </> : leaving ? <>
        <p>Leaving this practice will save your progress in this browser. Finished attempts can be saved to Attempt History.</p>
        <TailwindElement as="div" $variant="flexEndGap3">
          <button className="secondary" onClick={close}>Stay here</button>
          <button className="primary" onClick={leave}>Leave practice</button>
        </TailwindElement>
      </> : leavingBankActivity ? <>
        <p>Your current quiz answers or exploration position will be lost.</p>
        <TailwindElement as="div" $variant="flexEndGap3">
          <button className="secondary" onClick={close}>Stay here</button>
          <button className="primary" onClick={leave}>Leave activity</button>
        </TailwindElement>
      </> : finishing ? <>
        <p>Save this attempt to Attempt History? The saved attempt will be shared with people who can access the configured repository.</p>
        {finishError && <p className="error" role="alert">{finishError}</p>}
        <div className="finish-actions">
          <button className="secondary finish-keep" disabled={savingAttempt} onClick={close}>Keep practicing</button>
          <button className="secondary finish-discard" disabled={savingAttempt} onClick={continueWithoutSaving}>Continue without saving</button>
          <TailwindElement as="button" $variant="fullWidth" className="primary finish-save" disabled={savingAttempt} aria-busy={savingAttempt} onClick={saveAttempt}>
            {savingAttempt ? <Loader size="small" color="var(--btn-ink)" label="Saving…" /> : 'Save History'}
          </TailwindElement>
        </div>
      </> : returningToPractice ? <>
        <p>Your answer key will be kept. You can return here later to calculate your result.</p>
        <TailwindElement as="div" $variant="flexEndGap3">
          <button className="secondary" onClick={close}>Stay here</button>
          <button className="primary" onClick={returnToPractice}>Back to practice</button>
        </TailwindElement>
      </> : null}
    </div>
  </dialog>
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/'
  const mode = pathModes[normalizedPath] || 'home'
  const [initialSession] = useState(readCurrentSession)
  const [sheet,setSheet] = useState(initialSession.sheet)
  const [config,setConfig] = useState(()=>sheet?.config || INITIAL)
  const [theme,setTheme] = useState(document.documentElement.dataset.theme)
  const [savedBankAttempt,setSavedBankAttempt] = useState(null)
  const [historyReturnMode,setHistoryReturnMode] = useState('practice')
  const [modal,setModal] = useState(null)
  const [pendingMode,setPendingMode] = useState(null)
  const [attempts,setAttempts] = useState([])
  const [historyLoading,setHistoryLoading] = useState(false)
  const [historyError,setHistoryError] = useState('')
  const [openingAttempt,setOpeningAttempt] = useState(null)
  const [deletingAttempt,setDeletingAttempt] = useState(null)
  const [clearingAttempts,setClearingAttempts] = useState(false)
  const [savingAttempt,setSavingAttempt] = useState(false)
  const [finishError,setFinishError] = useState('')
  const [bankAttemptActive,setBankAttemptActive] = useState(false)
  const [saved,setSaved] = useState(initialSession.available)
  const page = sheet?.page || 'setup'

  const navigateMode = destination => navigate(modePaths[destination] || '/')
  const switchMode = destination => {
    if (bankAttemptActive && destination !== 'practice-catalog') {
      setPendingMode(destination)
      setModal('leave-bank-activity')
      return
    }
    if (destination !== 'practice' && mode === 'practice') {
      setPendingMode(destination)
      setModal('leave')
      return
    }
    navigateMode(destination)
  }
  const goHome = () => switchMode('home')
  const changeTheme = t => {
    setTheme(t)
    try { localStorage.setItem('mcqpad.theme',t) } catch { setSaved(false) }
  }

  useEffect(()=>{
    try {
      if (sheet && sheet.page !== 'results') localStorage.setItem(SESSION,JSON.stringify(sheet))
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
  useEffect(()=>{
    window.scrollTo(0,0)
    document.title = ({
      home:'Home', practice:page==='setup'?'OMR Sheet':'OMR Sheet',
      history:'Attempt History', bank:'Upload',
      'practice-catalog':'Practice',
      notes:'Notes',
      subjects:'Subjects', stages:'Exam Stages', syllabus:'Syllabus',
    }[mode])+' · MCQPad'
  },[page,mode])
  async function refreshAttempts() {
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const data = await listAttempts()
      if (!Array.isArray(data.attempts)) throw new Error("We couldn't read saved attempts.")
      setAttempts(data.attempts)
    } catch (reason) {
      setHistoryError(attemptError(reason, "We couldn't load Attempt History."))
    } finally {
      setHistoryLoading(false)
    }
  }
  useEffect(()=>{if(mode === 'history') refreshAttempts()},[mode])

  async function openSavedAttempt(id) {
    setOpeningAttempt(id)
    setHistoryError('')
    try {
      const data = await loadAttempt(id)
      if (data.bankAttempt) {
        setSavedBankAttempt(data.bankAttempt)
        navigateMode('practice-catalog')
        return
      }
      if (!data.sheet) throw new Error('This saved item is not an OMR Sheet attempt.')
      setSheet({...data.sheet,githubAttemptId:data.id})
      navigateMode('practice')
    } catch (reason) {
      setHistoryError(attemptError(reason, "We couldn't open that saved attempt."))
    } finally {
      setOpeningAttempt(null)
    }
  }
  async function deleteSavedAttempt(id) {
    setDeletingAttempt(id)
    setHistoryError('')
    try {
      await deleteAttempt(id)
      setAttempts(current => current.filter(attempt => attempt.id !== id))
    } catch (reason) {
      setHistoryError(attemptError(reason, "We couldn't delete that saved attempt."))
    } finally {
      setDeletingAttempt(null)
    }
  }
  async function clearSavedAttempts() {
    setClearingAttempts(true)
    setHistoryError('')
    try {
      await clearAttempts()
      setAttempts([])
    } catch (reason) {
      const deleteError = attemptError(reason, "We couldn't clear Attempt History.")
      try {
        const data = await listAttempts()
        if (!Array.isArray(data.attempts)) throw new Error("We couldn't read saved attempts.")
        setAttempts(data.attempts)
        setHistoryError(deleteError)
      } catch (refreshReason) {
        setHistoryError(`${deleteError} ${attemptError(refreshReason, "We couldn't refresh Attempt History.")}`)
      }
    } finally {
      setClearingAttempts(false)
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
      setFinishError(attemptError(reason, "We couldn't save this attempt."))
    } finally {
      setSavingAttempt(false)
    }
  }
  async function completePractice(completedSheet) {
    if (completedSheet.githubAttemptId) await updateAttempt(completedSheet.githubAttemptId,completedSheet)
    setSheet(completedSheet)
  }
  const openHistory = () => {
    setHistoryReturnMode(mode)
    switchMode('history')
  }
  const reportBankActivity = useCallback((active) => {
    setBankAttemptActive(active)
  }, [])
  const returnToPractice = () => {
    setSheet(current => current ? {...current,page:'practice'} : current)
    setModal(null)
  }
  const attempting = mode === 'practice' && page === 'practice'
  const controls = {sheet,setSheet,reset:()=>setModal('reset')}

  return <>
    {!attempting && <Header theme={theme} switchTheme={changeTheme} openHistory={openHistory} onHome={goHome}/>}
    {!saved && mode!=='practice' && <TailwindElement as="div" $variant="flexCenterCenterGap2" role="alert" className="warning">
      <TriangleAlert size={18}/>Browser settings or practice progress could not be saved.
    </TailwindElement>}
    <Routes>
      <Route path="/" element={<Home
        onOmrSheet={()=>navigateMode('practice')}
        onPracticeCatalog={()=>{setSavedBankAttempt(null);navigateMode('practice-catalog')}}
        onNotes={()=>navigateMode('notes')}
        onUploadQuestion={()=>navigateMode('bank')}
        onHistory={()=>{setHistoryReturnMode('home');navigateMode('history')}}
        onSubjects={()=>navigateMode('subjects')}
        onStages={()=>navigateMode('stages')}
        onSyllabus={()=>navigateMode('syllabus')}/>} />
      <Route path="/practice/catalog" element={<PracticeCatalog onHome={goHome}
        initialSavedAttempt={savedBankAttempt}
        onCloseSavedAttempt={()=>setSavedBankAttempt(null)}
        onAttemptActiveChange={reportBankActivity}/>} />
      <Route path="/notes" element={<Notes onHome={goHome}/>} />
      <Route path="/subjects" element={<Subjects onHome={goHome}/>} />
      <Route path="/bank" element={<BankMode onBack={goHome}/>} />
      <Route path="/bank/practice" element={<Navigate to="/practice/catalog" replace/>} />
      <Route path="/stages" element={<ExamStages onHome={goHome}/>} />
      <Route path="/syllabus" element={<Syllabus onHome={goHome}/>} />
      <Route path="/history" element={<AttemptHistory attempts={attempts} loading={historyLoading} error={historyError}
        opening={openingAttempt} deleting={deletingAttempt} clearing={clearingAttempts}
        onBack={()=>navigateMode(historyReturnMode)} onOpen={openSavedAttempt}
        onDelete={deleteSavedAttempt} onClearAll={clearSavedAttempts}
        onRefresh={refreshAttempts}/>} />
      <Route path="/practice" element={<>
        {page==='setup' && <PracticeSetup config={config} update={setConfig}
          start={()=>{setSheet(createSession(config));navigateMode('practice')}}
          onHome={goHome}/>}
        {page==='practice' && <Practice {...controls} onHome={goHome}
          onFinish={()=>{setFinishError('');setModal('finish')}} paused={!!modal}/>}
        {page==='key' && <AnswerKey {...controls} onHome={goHome} onComplete={completePractice}
          onBackToPractice={()=>setModal('back-to-practice')}/>}
        {page==='results' && <Results {...controls} onHome={goHome}/>}
      </>} />
      <Route path="*" element={<Navigate to="/" replace/>} />
    </Routes>
    <footer>
      {mode==='home' ? null : mode==='history'
        ? <TailwindElement as="div" $variant="flexCenterCenterGap2"><ShieldCheck size={17}/>Saved attempts are stored in the configured GitHub repository.</TailwindElement>
        : saved && <TailwindElement as="div" $variant="flexCenterCenterGap2"><ShieldCheck size={17}/>
          {mode==='practice'
            ? (page==='setup'?'Choose options for an OMR Sheet.':'This practice stays open until you leave or refresh.')
            : mode==='bank' ? 'Upload and store JSON question banks.' : null}
        </TailwindElement>}
    </footer>
    {modal && <Modal name={modal} close={()=>setModal(null)} savingAttempt={savingAttempt} practicePage={page}
      finishError={finishError} saveAttempt={finishAndSave} continueWithoutSaving={continueWithoutSaving}
      reset={()=>{setSheet(null);setModal(null)}} leave={()=>{navigateMode(pendingMode);setPendingMode(null);setModal(null)}}
      returnToPractice={returnToPractice}/>}
  </>
}

export default App
