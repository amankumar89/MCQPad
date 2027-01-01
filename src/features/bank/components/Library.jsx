import { useEffect, useRef, useState } from "react";
import { CloudUpload, Copy, X } from "lucide-react";
import { addTopics, mergeSubjects } from "../../practiceCatalog/model.js";
import {
  normalizeBank,
  parseQuestionOnlyJson,
  serializeQuestionTopic,
} from "../model.js";
import {
  appendQuestionTopic,
  previewBank,
  userMessage,
} from "../services/banksApi.js";
import {
  loadPracticeCatalog,
  savePracticeCatalog,
} from "../../practiceCatalog/services/practiceCatalogApi.js";
import { Loader } from "../../../shared/Loader.jsx";

const ADD_TOPIC = "__add_topic__";
const QUESTION_JSON_FORMAT = `{
  "questions": [
    {
      "question": { "en": "What is 2 + 2?", "hi": "2 + 2 कितना है?" },
      "options": [
        { "en": "3", "hi": "३" },
        { "en": "4", "hi": "४" }
      ],
      "answer": "B",
      "explanation": {
        "en": "Add the two numbers.",
        "hi": "दोनों संख्याओं को जोड़ें।"
      }
    }
  ]
}`;

function topicOptions(subjects, subjectName) {
  return subjects.find((subject) => subject.name === subjectName)?.topics || [];
}

function prepareQuestionTopic(upload) {
  const topicName =
    upload.topicChoice === ADD_TOPIC
      ? upload.customTopic.trim()
      : upload.topicChoice;
  if (!upload.subjectChoice)
    throw new Error(`Choose a subject for ${upload.name}.`);
  if (!topicName) throw new Error(`Choose or add a topic for ${upload.name}.`);

  const normalized = normalizeBank({
    subjects: [
      {
        name: upload.subjectChoice,
        topics: [{ name: topicName, questions: upload.questions }],
      },
    ],
  });
  const topic = normalized.subjects[0].topics[0];
  return serializeQuestionTopic(
    upload.subjectChoice,
    topicName,
    topic.questions,
  );
}

function createUpload(name, questions) {
  return {
    name,
    questions,
    subjectChoice: "",
    topicChoice: "",
    customTopic: "",
  };
}

function parseQuestionJson(value, name) {
  return createUpload(name, parseQuestionOnlyJson(value));
}

async function parseUploadFile(file) {
  return parseQuestionJson(await file.text(), file.name);
}

function SelectField({
  id,
  label,
  value,
  options,
  onChange,
  disabled = false,
  addTopic = false,
}) {
  return (
    <div className="bank-setting">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        <option value="">Choose {label.toLowerCase()}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        {addTopic && <option value={ADD_TOPIC}>Add a new topic</option>}
      </select>
    </div>
  );
}

export function Library() {
  const [uploads, setUploads] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [bulkSelection, setBulkSelection] = useState({
    subjectChoice: "",
    topicChoice: "",
    customTopic: "",
  });
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [hasPastedJson, setHasPastedJson] = useState(false);
  const [uploadPreview, setUploadPreview] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [saving, setSaving] = useState(false);
  const [readingFiles, setReadingFiles] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState("upload");
  const [copyStatus, setCopyStatus] = useState("");
  const fileReadId = useRef(0);
  const pastedUploadCount = useRef(0);
  const pastedJsonRef = useRef(null);
  const uploadDialogRef = useRef(null);

  useEffect(() => {
    let active = true;
    loadPracticeCatalog()
      .then(({ subjects: savedSubjects, presets = [], bankSubjects = [] }) => {
        if (active) {
          setSubjects(
            mergeSubjects(
              savedSubjects,
              presets.map((name) => ({ name, topics: [] })),
              bankSubjects,
            ),
          );
        }
      })
      .catch((reason) => {
        if (active)
          setUploadError(
            userMessage(reason, "We couldn't load subjects and topics."),
          );
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const dialog = uploadDialogRef.current;
    if (!dialog) return;
    if (uploadOpen && !dialog.open) dialog.showModal();
    else if (!uploadOpen && dialog.open) dialog.close();
  }, [uploadOpen]);

  useEffect(() => {
    let cancelled = false;
    setUploadPreview([]);
    setPreviewError("");
    if (
      !uploads.length ||
      uploads.some(
        (upload) =>
          !upload.subjectChoice ||
          !upload.topicChoice ||
          (upload.topicChoice === ADD_TOPIC && !upload.customTopic.trim()),
      )
    ) {
      setPreviewLoading(false);
      return () => {
        cancelled = true;
      };
    }

    let banks;
    try {
      banks = uploads.map(prepareQuestionTopic);
    } catch {
      setPreviewLoading(false);
      return () => {
        cancelled = true;
      };
    }
    setPreviewLoading(true);
    Promise.all(banks.map((bank) => previewBank(bank).then(({ path }) => path)))
      .then((paths) => {
        if (!cancelled) setUploadPreview([...new Set(paths)]);
      })
      .catch((reason) => {
        if (!cancelled)
          setPreviewError(
            userMessage(reason, "We couldn't preview the saved locations."),
          );
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uploads]);

  async function readFiles(files) {
    if (!files.length) return;
    const currentReadId = ++fileReadId.current;
    setUploadError("");
    setUploadSuccess("");
    setReadingFiles(true);
    try {
      const parsedUploads = [];
      for (const file of files) {
        try {
          parsedUploads.push(await parseUploadFile(file));
        } catch (reason) {
          const message =
            reason instanceof SyntaxError
              ? "This file isn't valid JSON. Please check it and try again."
              : userMessage(
                  reason,
                  "Provide a JSON object with a questions array.",
                );
          throw new Error(`${file.name}: ${message}`);
        }
      }
      if (currentReadId === fileReadId.current)
        setUploads((current) => [...current, ...parsedUploads]);
    } catch (reason) {
      if (currentReadId === fileReadId.current)
        setUploadError(
          userMessage(reason, "We couldn't open the selected JSON files."),
        );
    } finally {
      if (currentReadId === fileReadId.current) setReadingFiles(false);
    }
  }

  function addPastedJson() {
    setUploadError("");
    setUploadSuccess("");
    try {
      const pastedJson = pastedJsonRef.current?.value || "";
      if (!pastedJson.trim())
        throw new Error("Paste a JSON object with a questions array.");
      const uploadNumber = pastedUploadCount.current + 1;
      const upload = parseQuestionJson(
        pastedJson,
        `Pasted JSON ${uploadNumber}`,
      );
      pastedUploadCount.current = uploadNumber;
      setUploads((current) => [...current, upload]);
      pastedJsonRef.current.value = "";
      setHasPastedJson(false);
    } catch (reason) {
      setUploadError(
        reason instanceof SyntaxError
          ? "This isn't valid JSON. Check the pasted text and try again."
          : userMessage(
              reason,
              "Provide a JSON object with a questions array.",
            ),
      );
    }
  }

  function updateUpload(index, updates) {
    setUploads((current) =>
      current.map((upload, uploadIndex) =>
        uploadIndex === index ? { ...upload, ...updates } : upload,
      ),
    );
  }

  function applySubjectToAllUploads() {
    setUploads((current) =>
      current.map((upload) => ({
        ...upload,
        subjectChoice: bulkSelection.subjectChoice,
        topicChoice:
          upload.subjectChoice === bulkSelection.subjectChoice
            ? upload.topicChoice
            : "",
        customTopic:
          upload.subjectChoice === bulkSelection.subjectChoice
            ? upload.customTopic
            : "",
      })),
    );
  }

  function applyTopicToAllUploads() {
    setUploads((current) =>
      current.map((upload) => ({
        ...upload,
        topicChoice: bulkSelection.topicChoice,
        customTopic:
          bulkSelection.topicChoice === ADD_TOPIC
            ? bulkSelection.customTopic
            : "",
      })),
    );
  }

  async function saveUpload(event) {
    event.preventDefault();
    if (!uploads.length || readingFiles) return;
    setSaving(true);
    setUploadError("");
    setUploadSuccess("");
    let savedCount = 0;
    try {
      const banks = uploads.map(prepareQuestionTopic);
      const newTopicsBySubject = new Map();
      for (const upload of uploads) {
        if (upload.topicChoice !== ADD_TOPIC) continue;
        const names = newTopicsBySubject.get(upload.subjectChoice) || [];
        names.push(upload.customTopic.trim());
        newTopicsBySubject.set(upload.subjectChoice, names);
      }
      if (newTopicsBySubject.size) {
        const catalog = await loadPracticeCatalog();
        let nextSubjects = mergeSubjects(
          catalog.subjects,
          (catalog.presets || []).map((name) => ({ name, topics: [] })),
          catalog.bankSubjects || [],
        );
        for (const [subjectName, topicNames] of newTopicsBySubject)
          nextSubjects = addTopics(nextSubjects, subjectName, topicNames);
        const { subjects: savedSubjects } =
          await savePracticeCatalog(nextSubjects);
        setSubjects(mergeSubjects(nextSubjects, savedSubjects));
      }

      for (const bank of banks) {
        await appendQuestionTopic(bank);
        savedCount++;
      }
      setUploadSuccess(
        `Added questions from ${savedCount} question bank${savedCount === 1 ? "" : "s"}.`,
      );
      fileReadId.current++;
      setReadingFiles(false);
      setUploads([]);
      setBulkSelection({ subjectChoice: "", topicChoice: "", customTopic: "" });
      if (pastedJsonRef.current) pastedJsonRef.current.value = "";
      setHasPastedJson(false);
    } catch (reason) {
      setUploadError(
        savedCount
          ? `Added questions from ${savedCount} bank${savedCount === 1 ? "" : "s"} before the error. ${userMessage(reason, "We couldn't save these questions.")}`
          : userMessage(reason, "We couldn't save these questions."),
      );
    } finally {
      setSaving(false);
    }
  }

  async function copyJsonFormat() {
    try {
      await navigator.clipboard.writeText(QUESTION_JSON_FORMAT);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
  }

  const bulkTopics = topicOptions(subjects, bulkSelection.subjectChoice);
  const allUploadsUseBulkSubject = uploads.every(
    (upload) => upload.subjectChoice === bulkSelection.subjectChoice,
  );
  const canApplyTopicToAll =
    !!bulkSelection.subjectChoice &&
    !!bulkSelection.topicChoice &&
    allUploadsUseBulkSubject &&
    (bulkSelection.topicChoice !== ADD_TOPIC ||
      !!bulkSelection.customTopic.trim());

  function openUploadMode(mode) {
    setUploadMode(mode);
    setUploadOpen(true);
  }

  return (
    <section className="glass bank-card">
      <div className="bank-heading">
        <CloudUpload aria-hidden="true" />
        <div>
          <h2>Upload</h2>
          <p>
            Add question banks by file, paste, or JSON format.
          </p>
        </div>
        <button
          className="primary bank-upload-open"
          type="button"
          onClick={() => openUploadMode("upload")}
        >
          <CloudUpload size={18} />
          Upload
        </button>
      </div>
      <dialog
        ref={uploadDialogRef}
        className="bank-upload-dialog"
        aria-labelledby="bank-upload-title"
        onClose={() => setUploadOpen(false)}
        onCancel={() => setUploadOpen(false)}
      >
        <div className="bank-upload-dialog-content">
          <div className="bank-upload-dialog-heading">
            <h2 id="bank-upload-title">Upload question JSON</h2>
            <button
              className="icon"
              type="button"
              aria-label="Close upload dialog"
              onClick={() => setUploadOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          <div className="bank-upload-mode-tabs" role="tablist" aria-label="Upload mode">
            <button
              type="button"
              role="tab"
              aria-selected={uploadMode === "upload"}
              className={uploadMode === "upload" ? "active" : ""}
              onClick={() => setUploadMode("upload")}
            >
              Upload JSON
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={uploadMode === "paste"}
              className={uploadMode === "paste" ? "active" : ""}
              onClick={() => setUploadMode("paste")}
            >
              Paste JSON
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={uploadMode === "format"}
              className={uploadMode === "format" ? "active" : ""}
              onClick={() => setUploadMode("format")}
            >
              JSON Format
            </button>
          </div>
          {uploadMode === "format" && (
          <details className="bank-upload-instructions" open>
            <summary>JSON format</summary>
            <div className="bank-upload-instructions-body">
              <p>
                Each UTF-8 <code>.json</code> file contains a single{" "}
                <code>questions</code> array and is assigned to one subject and
                one topic. Use separate files for questions from different
                topics.
              </p>
              <div className="bank-upload-format-actions">
                <button
                  className="secondary bank-copy-format text-xs"
                  type="button"
                  onClick={copyJsonFormat}
                >
                  <Copy size={14} />
                  {copyStatus === "copied" ? "Copied" : "Copy"}
                </button>
              </div>
              {copyStatus === "copied" && (
                <p className="green" role="status">
                  JSON format copied.
                </p>
              )}
              {copyStatus === "error" && (
                <p className="error" role="alert">
                  Couldn't copy the JSON format. Select and copy the example
                  instead.
                </p>
              )}
              <pre>
                <code>{QUESTION_JSON_FORMAT}</code>
              </pre>
              <p>
                Each question needs 2–4 options and one correct option letter (
                <code>A</code>–<code>D</code>). Plain English strings are also
                accepted.
              </p>
            </div>
          </details>
          )}
          <form
            id="upload-banks-panel"
            className="bank-upload"
            onSubmit={saveUpload}
          >
            {uploadMode === "upload" && (
              <>
                <label htmlFor="bank-file">JSON files</label>
                <input
                  id="bank-file"
                  type="file"
                  accept=".json,application/json"
                  multiple
                  disabled={saving}
                  onChange={(event) => {
                    const files = Array.from(event.currentTarget.files || []);
                    event.currentTarget.value = "";
                    void readFiles(files);
                  }}
                />
              </>
            )}
            {uploadMode === "paste" && (
              <>
                <label htmlFor="bank-paste-json">Paste JSON</label>
                <textarea
                  id="bank-paste-json"
                  className="bank-paste-json"
                  ref={pastedJsonRef}
                  onChange={(event) =>
                    setHasPastedJson(!!event.target.value.trim())
                  }
                  placeholder={'{\n  "questions": []\n}'}
                  spellCheck={false}
                  disabled={saving}
                />
                <p className="bank-hint">
                  Add pasted banks one at a time; each appears in the batch below.
                </p>
                <button
                  className="secondary bank-full"
                  type="button"
                  disabled={!hasPastedJson || saving}
                  onClick={addPastedJson}
                >
                  Add pasted JSON
                </button>
              </>
            )}
            {uploadMode !== "format" && (
              <>
            {catalogLoading && (
              <div className="bank-hint">
                <Loader label="Loading subjects…" />
              </div>
            )}
            {readingFiles && (
              <div className="bank-hint">
                <Loader label="Reading selected files…" />
              </div>
            )}
            {!!uploads.length && (
              <>
                <div className="bank-hint" role="status">
                  <p>
                    {uploads.length} question bank
                    {uploads.length === 1 ? "" : "s"} ready:
                  </p>
                  <ul>
                    {uploads.map((upload, index) => (
                      <li key={`${upload.name}-${index}`}>{upload.name}</li>
                    ))}
                  </ul>
                </div>
                <button
                  className="link"
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    fileReadId.current++;
                    setReadingFiles(false);
                    setUploads([]);
                    setBulkSelection({
                      subjectChoice: "",
                      topicChoice: "",
                      customTopic: "",
                    });
                    if (pastedJsonRef.current) pastedJsonRef.current.value = "";
                    setHasPastedJson(false);
                    setUploadError("");
                    setUploadSuccess("");
                  }}
                >
                  Clear batch
                </button>
                <section
                  className="bank-upload-bulk"
                  aria-label="Apply selections to all question banks"
                >
                  <h4>Apply Subject and Topic to all question banks</h4>
                  <div className="bank-upload-bulk-fields">
                    <div className="bank-upload-bulk-field">
                      <SelectField
                        id="upload-bulk-subject"
                        label="Subject"
                        value={bulkSelection.subjectChoice}
                        options={subjects.map((subject) => subject.name)}
                        onChange={(value) =>
                          setBulkSelection({
                            subjectChoice: value,
                            topicChoice: "",
                            customTopic: "",
                          })
                        }
                        disabled={saving || catalogLoading}
                      />
                      <button
                        className="secondary"
                        type="button"
                        disabled={saving || !bulkSelection.subjectChoice}
                        onClick={applySubjectToAllUploads}
                      >
                        Apply subject to all
                      </button>
                    </div>
                    <div className="bank-upload-bulk-field">
                      <SelectField
                        id="upload-bulk-topic"
                        label="Topic"
                        value={bulkSelection.topicChoice}
                        options={bulkTopics}
                        onChange={(value) =>
                          setBulkSelection((current) => ({
                            ...current,
                            topicChoice: value,
                            customTopic: "",
                          }))
                        }
                        disabled={saving || !bulkSelection.subjectChoice}
                        addTopic
                      />
                      {bulkSelection.topicChoice === ADD_TOPIC && (
                        <div className="bank-setting">
                          <label htmlFor="upload-bulk-new-topic">
                            New topic
                          </label>
                          <input
                            id="upload-bulk-new-topic"
                            value={bulkSelection.customTopic}
                            maxLength={100}
                            disabled={saving}
                            onChange={(event) =>
                              setBulkSelection((current) => ({
                                ...current,
                                customTopic: event.target.value,
                              }))
                            }
                          />
                        </div>
                      )}
                      <button
                        className="secondary"
                        type="button"
                        disabled={saving || !canApplyTopicToAll}
                        onClick={applyTopicToAllUploads}
                      >
                        Apply topic to all
                      </button>
                    </div>
                  </div>
                  {!allUploadsUseBulkSubject && bulkSelection.subjectChoice && (
                    <p className="bank-hint" role="status">
                      Apply the selected subject to all banks before applying
                      one topic to all.
                    </p>
                  )}
                </section>
                {uploads.map((upload, index) => {
                  const availableTopics = topicOptions(
                    subjects,
                    upload.subjectChoice,
                  );
                  return (
                    <section
                      className="bank-upload-file"
                      key={`${upload.name}-${index}`}
                    >
                      <h3>{upload.name}</h3>
                      <div className="bank-upload-file-fields">
                        <SelectField
                          id={`upload-${index}-subject`}
                          label="Subject"
                          value={upload.subjectChoice}
                          options={subjects.map((subject) => subject.name)}
                          onChange={(value) =>
                            updateUpload(index, {
                              subjectChoice: value,
                              topicChoice: "",
                              customTopic: "",
                            })
                          }
                          disabled={saving || catalogLoading}
                        />
                        <SelectField
                          id={`upload-${index}-topic`}
                          label="Topic"
                          value={upload.topicChoice}
                          options={availableTopics}
                          onChange={(value) =>
                            updateUpload(index, {
                              topicChoice: value,
                              customTopic: "",
                            })
                          }
                          disabled={saving || !upload.subjectChoice}
                          addTopic
                        />
                        {upload.topicChoice === ADD_TOPIC && (
                          <div className="bank-setting">
                            <label htmlFor={`upload-${index}-new-topic`}>
                              New topic
                            </label>
                            <input
                              id={`upload-${index}-new-topic`}
                              value={upload.customTopic}
                              maxLength={100}
                              disabled={saving}
                              onChange={(event) =>
                                updateUpload(index, {
                                  customTopic: event.target.value,
                                })
                              }
                            />
                          </div>
                        )}
                        <p className="bank-hint">
                          {upload.questions.length} question
                          {upload.questions.length === 1 ? "" : "s"}
                        </p>
                      </div>
                    </section>
                  );
                })}
              </>
            )}
            {uploadPreview.length > 0 && (
              <div className="bank-hint" role="status">
                <p>Saved subject files</p>
                <ul>
                  {uploadPreview.map((path) => (
                    <li key={path}>
                      <code>{path}</code>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {previewLoading && (
              <div className="bank-hint">
                <Loader label="Preparing save locations…" />
              </div>
            )}
            {previewError && (
              <p className="error" role="alert">
                {previewError}
              </p>
            )}
            {uploadError && (
              <p className="error" role="alert">
                {uploadError}
              </p>
            )}
            {uploadSuccess && (
              <p className="bank-success" role="status">
                {uploadSuccess}
              </p>
            )}
            <button
              className="primary bank-save-upload"
              type="submit"
              disabled={
                saving || readingFiles || catalogLoading || !uploads.length
              }
            >
              {saving ? (
                <Loader size="small" color="var(--btn-ink)" label="Saving…" />
              ) : (
                "Add questions"
              )}
            </button>
              </>
            )}
          </form>
        </div>
      </dialog>
    </section>
  );
}
