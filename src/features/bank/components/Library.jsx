import {useEffect, useRef, useState} from "react";
import {CloudUpload, X} from "lucide-react";
import {
  EXAM_PRESETS,
  EXAM_STAGE_PRESETS,
  SUBJECT_PRESETS,
  localizedText,
  normalizeBank,
  omitWithdrawnQuestions,
  serializeSubjectBank,
} from "../model.js";
import {previewBank, saveBank, userMessage} from "../services/banksApi.js";
import {applyUploadChoice, CREATE_NEW_SUBJECT} from "../uploadSelection.js";

const CREATE_NEW = CREATE_NEW_SUBJECT;

function orderedUnique(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))];
}

function CategoryField({id, label, value, onChange, options, newLabel, customValue, onCustomChange, disabled}) {
  return (
    <div className="bank-setting">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event)=>onChange(event.target.value)} disabled={disabled}>
        <option value="">Choose {label.toLowerCase()}</option>
        {options.map((option)=><option key={option} value={option}>{option}</option>)}
        {newLabel && <option value={CREATE_NEW}>{newLabel}</option>}
      </select>
      {newLabel && value === CREATE_NEW && (
        <input className="bank-custom-value" type="text" value={customValue}
          onChange={(event)=>onCustomChange(event.target.value)}
          placeholder={newLabel.replace(/^Add /, "Enter ")} maxLength={80}/>
      )}
    </div>
  );
}

function prepareUploadBanks(upload) {
  let normalized;
  let exam = upload.examChoice;
  let stage = upload.stageChoice;
  const selectedSubject = upload.subjectChoice === CREATE_NEW
    ? upload.customSubject.trim()
    : upload.subjectChoice;

  if (upload.layout === "topic" || upload.layout === "subject") {
    normalized = normalizeBank(upload.content);
    if (!selectedSubject)
      throw new Error("Choose a subject for each selected bank file.");
    normalized.subjects = normalized.subjects.map((subject) =>
      localizedText(subject.name, "English") === selectedSubject
        ? subject
        : {...subject, name: {en:selectedSubject, hi:""}},
    );
  } else {
    if (!exam || !stage)
      throw new Error(`Choose an exam and test for ${upload.name}.`);
    const category = {exam, stage};
    if (upload.layout === "questions" || upload.layout === "topics") {
      if (!selectedSubject)
        throw new Error(`Choose a subject for ${upload.name}.`);
      category.subject = selectedSubject;
    }
    normalized = normalizeBank(upload.content, category);
  }
  if (!exam || !stage)
    throw new Error(`Choose an exam and test for ${upload.name}.`);
  return normalized.subjects.map((subject)=>({
    content: serializeSubjectBank(exam, stage, subject),
    yearChoice: upload.yearChoice,
  }));
}

async function parseUploadFile(file) {
  const parsed = JSON.parse(await file.text());
  const omittedQuestions = omitWithdrawnQuestions(parsed);
  let layout;
  if (parsed && typeof parsed.exam === "string" && typeof parsed.stage === "string" &&
      parsed.subject && Array.isArray(parsed.topics)) layout = "subject";
  else if (parsed && typeof parsed.exam === "string" && typeof parsed.stage === "string" &&
      parsed.subject && parsed.topic && Array.isArray(parsed.questions)) layout = "topic";
  else if (Array.isArray(parsed?.questions)) layout = "questions";
  else if (Array.isArray(parsed?.topics)) layout = "topics";
  else layout = "subjects";

  let normalized;
  if (layout === "topic" || layout === "subject" || layout === "subjects")
    normalized = normalizeBank(parsed);
  if (layout === "questions" && parsed.questions.length === 0)
    throw new Error("Add at least one question to this file.");
  if (layout === "topics" && parsed.topics.length === 0)
    throw new Error("Add at least one topic to this file.");

  const category = normalized?.category || parsed?.category || {};
  const embeddedSubject = layout === "topic" || layout === "subject"
    ? normalized?.category?.subject
    : typeof category.subject === "string" ? category.subject : category.subject?.en || "";

  return {
    content: parsed,
    layout,
    omittedQuestions,
    name: file.name,
    examChoice: category.exam || "",
    stageChoice: category.stage || "",
    subjectChoice: layout === "subjects" ? "" : embeddedSubject,
    customSubject: "",
    yearChoice: Number.isInteger(parsed?.year) ? String(parsed.year) : "",
    subjectNames: layout === "subjects"
      ? normalized.subjects.map((subject)=>localizedText(subject.name, "English"))
      : [],
  };
}

export function Library() {
  const [uploads, setUploads] = useState([]);
  const [bulkSelection, setBulkSelection] = useState({
    examChoice:"", stageChoice:"", subjectChoice:"", customSubject:"", yearChoice:"",
  });
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [uploadPreview, setUploadPreview] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const fileReadId = useRef(0);
  const uploadDialogRef = useRef(null);

  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from(
    {length: currentYear - 1999 + 1},
    (_, index)=>String(currentYear + 1 - index),
  );
  const bulkExamOptions = orderedUnique([...EXAM_PRESETS, bulkSelection.examChoice]);
  const bulkStageOptions = orderedUnique([
    ...Object.values(EXAM_STAGE_PRESETS).flat(),
    ...uploads.map((upload)=>upload.stageChoice),
    bulkSelection.stageChoice,
  ]);
  const bulkSubjectOptions = orderedUnique([
    ...SUBJECT_PRESETS,
    ...uploads.map((upload)=>upload.subjectChoice === CREATE_NEW ? "" : upload.subjectChoice),
    bulkSelection.subjectChoice === CREATE_NEW ? "" : bulkSelection.subjectChoice,
  ]);

  useEffect(()=>{
    const dialog = uploadDialogRef.current;
    if (!dialog) return;
    if (uploadOpen && !dialog.open) dialog.showModal();
    else if (!uploadOpen && dialog.open) dialog.close();
  }, [uploadOpen]);

  useEffect(()=>{
    let cancelled = false;
    setUploadPreview([]);
    setPreviewError("");
    if (!uploads.length) {
      setPreviewLoading(false);
      return ()=>{cancelled=true};
    }
    let subjectBanks;
    try {
      subjectBanks = uploads.flatMap((upload)=>prepareUploadBanks(upload));
    } catch {
      setPreviewLoading(false);
      return ()=>{cancelled=true};
    }
    setPreviewLoading(true);
    Promise.all(subjectBanks.map(({content})=>previewBank(content).then(({path})=>path)))
      .then((paths)=>{if (!cancelled) setUploadPreview(paths)})
      .catch((reason)=>{if (!cancelled) setPreviewError(userMessage(reason, "We couldn't preview the saved filenames."));})
      .finally(()=>{if (!cancelled) setPreviewLoading(false)});
    return ()=>{cancelled=true};
  }, [uploads]);

  async function readFiles(files) {
    const currentReadId = ++fileReadId.current;
    setUploads([]);
    setBulkSelection({examChoice:"", stageChoice:"", subjectChoice:"", customSubject:"", yearChoice:""});
    setUploadError("");
    setUploadSuccess("");
    if (!files.length) return;
    try {
      const parsedUploads = [];
      for (const file of files) {
        try {
          parsedUploads.push(await parseUploadFile(file));
        } catch (reason) {
          const message = reason instanceof SyntaxError
            ? "This file isn't valid JSON. Please check it and try again."
            : userMessage(reason, "We couldn't open this file. Please choose a UTF-8 JSON file.");
          throw new Error(`${file.name}: ${message}`);
        }
      }
      if (currentReadId !== fileReadId.current) return;
      setUploads(parsedUploads);
      setBulkSelection({
        examChoice: parsedUploads[0]?.examChoice || "",
        stageChoice: parsedUploads[0]?.stageChoice || "",
        subjectChoice: parsedUploads[0]?.subjectChoice || "",
        customSubject: "",
        yearChoice: parsedUploads[0]?.yearChoice || "",
      });
    } catch (reason) {
      if (currentReadId === fileReadId.current)
        setUploadError(userMessage(reason, "We couldn't open the selected JSON files."));
    }
  }

  function updateUpload(index, updates) {
    setUploads((current)=>current.map((upload, uploadIndex)=>
      uploadIndex === index ? {...upload, ...updates} : upload,
    ));
  }

  function applyToAllUploads(field) {
    setUploads((current)=>applyUploadChoice(
      current, field, bulkSelection[field], bulkSelection.customSubject,
    ));
  }

  async function saveUpload(event) {
    event.preventDefault();
    if (!uploads.length) return;
    setSaving(true);
    setUploadError("");
    setUploadSuccess("");
    let savedCount = 0;
    try {
      const subjectBanks = uploads.flatMap((upload)=>prepareUploadBanks(upload));
      if (!subjectBanks.length)
        throw new Error("Add at least one topic before saving these files.");
      for (const bank of subjectBanks) {
        const content = bank.yearChoice
          ? {...bank.content, year:Number(bank.yearChoice)}
          : bank.content;
        await saveBank(content);
        savedCount++;
      }
      setUploadSuccess(
        `${savedCount} bank file${savedCount === 1 ? "" : "s"} saved successfully.`,
      );
    } catch (reason) {
      setUploadError(savedCount
        ? `Saved ${savedCount} bank file${savedCount === 1 ? "" : "s"} before the error. ${userMessage(reason, "We couldn't save these question banks.")}`
        : userMessage(reason, "We couldn't save these question banks."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="glass bank-card">
      <div className="bank-heading">
        <CloudUpload aria-hidden="true"/>
        <div>
          <h2>Upload Question</h2>
          <p>Upload bilingual JSON question banks.</p>
        </div>
        <button className="primary bank-upload-open" type="button" onClick={()=>setUploadOpen(true)}>
          <CloudUpload size={18}/>Upload JSON
        </button>
      </div>
      <dialog ref={uploadDialogRef} className="bank-upload-dialog" aria-labelledby="bank-upload-title"
        onClose={()=>setUploadOpen(false)} onCancel={()=>setUploadOpen(false)}>
        <div className="bank-upload-dialog-content">
          <div className="bank-upload-dialog-heading">
            <h2 id="bank-upload-title">Upload question bank JSON</h2>
            <button className="icon" type="button" aria-label="Close upload dialog" onClick={()=>setUploadOpen(false)}>
              <X size={20}/>
            </button>
          </div>
          <details className="bank-upload-instructions" open>
            <summary>JSON upload instructions and examples</summary>
            <div className="bank-upload-instructions-body">
              <p>Upload one or more UTF-8 <code>.json</code> files containing topics or subjects with questions.</p>
              <ol>
                <li>Choose an exam and test/stage for each file.</li>
                <li>Choose the subject for topics-only or questions-only files.</li>
                <li>Each question needs 2–4 options and one correct option letter (<code>A</code>–<code>D</code>).</li>
              </ol>
            </div>
          </details>
          <form id="upload-banks-panel" className="bank-upload" onSubmit={saveUpload}>
            <label htmlFor="bank-file">JSON file</label>
            <input id="bank-file" type="file" accept=".json,application/json" multiple
              onChange={(event)=>readFiles(Array.from(event.target.files || []))}/>
            {!!uploads.length && (
              <div className="bank-hint" role="status">
                <p>{uploads.length} JSON file{uploads.length === 1 ? "" : "s"} selected:</p>
                <ul>{uploads.map((upload,index)=><li key={`${upload.name}-${index}`}>{upload.name}</li>)}</ul>
              </div>
            )}
            {uploads.length > 1 && (
              <section className="bank-upload-bulk" aria-label="Shared upload settings">
                <h4>Apply a setting to multiple files</h4>
                <div className="bank-upload-bulk-fields">
                  <div className="bank-upload-bulk-field">
                    <CategoryField id="upload-bulk-exam" label="Exam" value={bulkSelection.examChoice}
                      onChange={(value)=>setBulkSelection((current)=>({...current, examChoice:value, stageChoice:"", subjectChoice:"", customSubject:""}))}
                      options={bulkExamOptions}/>
                    <button className="secondary" type="button" disabled={saving || !bulkSelection.examChoice}
                      onClick={()=>applyToAllUploads("examChoice")}>Apply exam to all</button>
                  </div>
                  <div className="bank-upload-bulk-field">
                    <CategoryField id="upload-bulk-stage" label="Test / stage" value={bulkSelection.stageChoice}
                      onChange={(value)=>setBulkSelection((current)=>({...current, stageChoice:value, subjectChoice:"", customSubject:""}))}
                      options={bulkStageOptions} disabled={!bulkSelection.examChoice}/>
                    <button className="secondary" type="button" disabled={saving || !bulkSelection.stageChoice}
                      onClick={()=>applyToAllUploads("stageChoice")}>Apply stage to all</button>
                  </div>
                  <div className="bank-upload-bulk-field">
                    <CategoryField id="upload-bulk-subject" label="Subject" value={bulkSelection.subjectChoice}
                      onChange={(value)=>setBulkSelection((current)=>({...current, subjectChoice:value, ...(value===CREATE_NEW?{}:{customSubject:""})}))}
                      options={bulkSubjectOptions} newLabel="Add a new subject"
                      customValue={bulkSelection.customSubject}
                      onCustomChange={(value)=>setBulkSelection((current)=>({...current, customSubject:value}))}/>
                    <button className="secondary" type="button" disabled={saving || !bulkSelection.subjectChoice}
                      onClick={()=>applyToAllUploads("subjectChoice")}>Apply subject to all</button>
                  </div>
                  <div className="bank-upload-bulk-field">
                    <div className="bank-setting">
                      <label htmlFor="upload-bulk-year">Year</label>
                      <select id="upload-bulk-year" value={bulkSelection.yearChoice}
                        onChange={(event)=>setBulkSelection((current)=>({...current, yearChoice:event.target.value}))}>
                        <option value="">No year</option>
                        {yearOptions.map((year)=><option key={year} value={year}>{year}</option>)}
                      </select>
                    </div>
                    <button className="secondary" type="button" disabled={saving}
                      onClick={()=>applyToAllUploads("yearChoice")}>Apply year to all</button>
                  </div>
                </div>
              </section>
            )}
            {uploads.map((upload,index)=>(
              <section className="bank-upload-file" key={`${upload.name}-${index}`}>
                <h3>{upload.name}</h3>
                {upload.layout === "subjects" && (
                  <p className="bank-hint">Subjects in this file: {upload.subjectNames.join(", ")}</p>
                )}
                <div className="bank-upload-file-fields">
                  {upload.layout !== "subject" && upload.layout !== "topic" && (
                    <CategoryField id={`upload-${index}-exam`} label="Exam" value={upload.examChoice}
                      onChange={(value)=>updateUpload(index,{examChoice:value,stageChoice:"",subjectChoice:"",customSubject:""})}
                      options={EXAM_PRESETS}/>
                  )}
                  {upload.layout !== "subject" && upload.layout !== "topic" && (
                    <CategoryField id={`upload-${index}-stage`} label="Test / stage" value={upload.stageChoice}
                      onChange={(value)=>updateUpload(index,{stageChoice:value})}
                      options={Object.values(EXAM_STAGE_PRESETS).flat()} disabled={!upload.examChoice}/>
                  )}
                  {(upload.layout === "questions" || upload.layout === "topics") && (
                    <CategoryField id={`upload-${index}-subject`} label="Subject" value={upload.subjectChoice}
                      onChange={(value)=>updateUpload(index,{subjectChoice:value,customSubject:""})}
                      options={SUBJECT_PRESETS} newLabel="Add a new subject"
                      customValue={upload.customSubject}
                      onCustomChange={(value)=>updateUpload(index,{customSubject:value})}/>
                  )}
                  <div className="bank-setting">
                    <label htmlFor={`upload-${index}-year`}>Year</label>
                    <select id={`upload-${index}-year`} value={upload.yearChoice}
                      onChange={(event)=>updateUpload(index,{yearChoice:event.target.value})}>
                      <option value="">No year</option>
                      {yearOptions.map((year)=><option key={year} value={year}>{year}</option>)}
                    </select>
                  </div>
                </div>
              </section>
            ))}
            {uploadPreview.length > 0 && (
              <div className="bank-hint" role="status">
                <p>Save locations</p>
                <ul>{uploadPreview.map((path)=><li key={path}><code>{path}</code></li>)}</ul>
              </div>
            )}
            {previewLoading && <p className="bank-hint" role="status">Preparing save locations…</p>}
            {previewError && <p className="error" role="alert">{previewError}</p>}
            {uploadError && <p className="error" role="alert">{uploadError}</p>}
            {uploadSuccess && <p className="bank-success" role="status">{uploadSuccess}</p>}
            <button className="primary bank-save-upload" type="submit" disabled={saving || !uploads.length}>
              {saving ? "Saving…" : "Save question bank"}
            </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}
