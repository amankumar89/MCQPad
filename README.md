# MCQPad

MCQPad is a browser-based answer sheet for MCQs from a book, PDF, website or mock test. The questions stay in your original source.

## Netlify

For a manual deployment, extract the ZIP and open the MCQPad folder. Drag only the **dist** folder onto [Netlify Drop](https://app.netlify.com/drop). It contains the finished website, including index.html, JavaScript, CSS, fonts and the artwork. The original answer-sheet mode works without environment variables or a backend. Question Bank, Upload subject/topic management, and Attempt History need the Netlify Functions from a Git-based deployment and configured GitHub environment variables; they are not available from a static-only drag-and-drop deployment. Use a browser over HTTP or HTTPS, since opening the build directly from disk can block JavaScript modules.

For a Git-based deployment, put the extracted MCQPad project files at the repository root, including package.json, package-lock.json and netlify.toml. Connect the repository to Netlify. The included configuration uses Node 22, runs `npm run build`, publishes `dist` and deploys functions from `netlify/functions`. Configure these Netlify environment variables for bank storage:

| Variable | Value |
| --- | --- |
| `GITHUB_TOKEN` | A GitHub token with Contents read/write access to the bank and attempt-history repository |
| `GITHUB_OWNER` | The GitHub account or organization that owns the repository |
| `GITHUB_REPO` | The repository name |
| `GITHUB_BRANCH` | The branch where banks should be saved |

Keep the token only in Netlify's environment settings; it is never included in client code. Each subject bank is saved as `data/<exam>/<stage>/<subject>/001-<subject>.json` and contains all topics for that subject. Later uploads for the same subject are saved separately as `002-<subject>.json`, `003-<subject>.json`, and so on. Existing unnumbered files remain supported and are left unchanged. Saved-bank summaries come from `data/index.json`, which is updated whenever a bank is uploaded. Keep the index in sync when manually adding, moving, or deleting bank files; the next list request also removes index entries whose files no longer exist. If the index is missing, the first list request or upload rebuilds it from existing data folders. Available exams and stages come from `data/exam-stages.json`, and removing an exam updates that catalog after confirming it has no saved banks. Restore the default exam list from the Upload screen. Subjects and manually added topics are saved in `data/practice-topics.json`. Attempts are saved separately under `data/attempt-history/` only after the user confirms; there is no application-level attempt-count limit.

## Question Bank JSON

Organize banks as **Exam → Test/stage → Subject → Topic**. The available exams are RRB-JE, RRB-NTPC Graduate, RRB-NTPC Undergraduate, RRB-ALP, RRB-Technician, RRB-Section-Controller and RRB Group D. CBT-1 and CBT-2 are available for both NTPC categories, along with the stages used by the other exams; add a custom stage, subject or topic while uploading. Question Bank opens with the saved subjects; choose a subject to select individual topics or attempt the whole subject. The Upload JSON button opens an upload dialog with JSON formats, examples and file selection.

The subject choices are maintained in `data/subjects.json` in the requested display order. Custom subjects can still be added while uploading.

Every subject file contains one subject and its topics. `exam`, `stage`, `subject.id` and each `topic.id` are lowercase IDs; localized names and question text are used for display. Each question has one correct answer in its `answers` array:

```json
{
  "exam": "rrb-je",
  "stage": "cbt-1",
  "subject": { "id": "mathematics", "en": "Mathematics", "hi": "गणित" },
  "topics": [
    {
      "id": "number-system",
      "name": { "en": "Number System", "hi": "संख्या पद्धति" },
      "questions": [
        {
          "id": "je-cbt1-math-ns-001",
          "label": "Q1",
          "title": { "en": "What is 2 + 2?", "hi": "2 + 2 कितना है?" },
          "options": [
            { "key": "A", "en": "2", "hi": "२" },
            { "key": "B", "en": "3", "hi": "३" },
            { "key": "C", "en": "4", "hi": "४" },
            { "key": "D", "en": "5", "hi": "५" }
          ],
          "answers": ["C"],
          "explanation": { "en": "Add both values.", "hi": "दोनों संख्याओं को जोड़ें।" }
        }
      ]
    }
  ]
}
```

The uploader accepts multiple JSON files at once; choose the exam, test/stage, subject and optional year separately for each file. Values included in a file are preselected, and files containing multiple subjects retain their own subject structure. Choose which subjects and topics in each file to save; all are selected by default, and individual topics can be included or excluded. When multiple files are selected, shared selectors can apply the exam, stage, subject or year to all applicable files; each file can still be adjusted individually afterward. Each file is processed and saved independently. A `topics` array uses the selections for that file, while nested `subjects`/`topics` files can contain one or more subjects. Each topic can contain one or more questions. All selected topics for a subject are saved together in one subject file; uploads are numbered from `001-<subject>.json` and subsequent uploads continue with the next available number. Older standalone topic files and compact `questions` uploads are still accepted and converted to this subject-file format. Add an optional year tag during upload to filter saved banks by year in the library. No `syllabus.json` files are used. Choose a saved bank by exam, test/stage, year, subject and topic; set English, Hindi or both languages and select sequential or random question order. Bank quizzes award one mark for a correct answer and zero for an incorrect or unattempted question. Results can be filtered by all, correct, incorrect, marked for review or unattempted questions, with explanations shown where provided. Text is rendered with line breaks preserved.

For a topics-only upload, use this shape after choosing the exam, test/stage and subject in the uploader. Use `{ "en": "...", "hi": "..." }` for bilingual topic names, questions, options and explanations; plain strings are also accepted:

```json
{
  "topics": [
    {
      "name": { "en": "Algebra", "hi": "बीजगणित" },
      "questions": [
        {
          "question": { "en": "What is 2 + 2?", "hi": "2 + 2 कितना होता है?" },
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
    }
  ]
}
```

## Practice subjects

Practice is a read-only browser for existing subjects and their unique topics. The Notes screen lists the subjects from `data/subjects.json` for browsing notes by subject. Add subjects and topics manually from the Upload screen; upload question-bank JSON there as well. Topic entry supports a single name or multiple comma-separated names. Multiple mode requires at least two names; duplicate topic names within the selected subject are skipped. Subjects and topics without saved question banks can be deleted after confirmation. The subject/topic catalog is saved to `data/practice-topics.json` in the configured GitHub repository.

## OMR Sheet practice

1. Choose 10, 20, 30, 50, 100, 150, 200, 250, 300 or a custom count from 1 to 100,000. The initial choice is 100 questions with one mark for a correct answer and no penalty.
2. Set the marks for a correct answer and the deduction for an incorrect answer. A custom deduction takes a positive amount such as 0.25 or 1/3. Choose zero to turn off negative marking. A skipped question earns zero.
3. Start practice. Each answer moves to the next question. At the last question the app waits so you can review your work. Click a question number to revisit it. For longer sets you can jump to any question or move between groups of 40. When you flag questions, you can jump to the next flag.
4. Choose Finish practice and decide whether to save the attempt to the configured GitHub repository. Then paste **all** correct answers, including ones you skipped, and select Calculate result. The answer key is optional; continue without one to see an unscored attempt summary, and add the key later to calculate the result. Use Back to practice if you want to change answers first.
5. Review the rows by status or flag. Edit answer key lets you correct the key and rescore. New practice asks before clearing the current session.

## Answer key examples

All five samples below represent the same key. Lowercase letters and line breaks are accepted.

```text
1. A  2. B  3. C  4. A  5. D
1-A, 2-B, 3-C, 4-A, 5-D
A, B, C, A, D
A B C A D
ABCAD
```

Numbered answers can be out of order. Each number must appear once and be within the chosen range. For a plain list, the first answer belongs to question 1. A correct count cannot detect two swapped answers in a plain list, so use numbered keys when possible.

## Scoring

Net marks equal correct answers times the reward minus incorrect answers times the penalty. A 1/3 penalty deducts exactly one mark for three wrong answers. Fractional totals are calculated before display rounding. A negative result is possible.

Percentage is net marks divided by the maximum marks, times 100. Accuracy is correct answers divided by attempted questions, times 100. A dash means no answers were attempted.

## Keyboard

| Keys | Action |
| --- | --- |
| A, B, C, D or 1, 2, 3, 4 | Answer and advance |
| Left and right arrow keys | Previous and next |
| S | Move on without changing the answer |
| R | Toggle the review flag |
| Backspace | Clear the selected answer |
| ? | Show help |
| Escape | Close a dialog |

## Storage and themes

The app uses localStorage on the current browser and website for the current sheet, flags, marking rules, position, answer key, stage and theme. Attempt History is stored in the configured GitHub repository only when the user confirms at Finish practice; saved attempts remain there if browser site data is cleared. People with access to that repository can access saved attempt data. The app has no user accounts. Use one tab per practice. The private preview and your Netlify deployment have separate browser storage.

## Development

Use Node 22.12 or newer in the Node 22 line, or Node 24. The project uses React, Vite, Tailwind CSS, Lucide icons and a self-hosted Inter font.

Screen navigation uses React Router in a single-page app, so moving between screens does not reload the document. Routes can be opened or refreshed directly; the Netlify rewrite serves the app entry point for those paths.

```sh
npm ci
npm test
npm run dev
```

Vite serves the Netlify Functions locally at `/.netlify/functions/`. The handlers use GitHub storage, not the local bank files, so put `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_REPO` and `GITHUB_BRANCH` in an uncommitted `.env.local` file. Use a token with Contents access and a branch that contains `data/exam-stages.json` and the bank folders; Vite loads these settings for the local function handlers.

Run `npm run build` to regenerate dist after edits. Run `npm run preview` to check the generated build locally. Use the local URL printed by Vite.

Practice parsing, session actions, and storage validation are in `src/features/practice/model.js`; shared scoring and formatting are in `src/shared/scoring.js`. Question-bank domain logic is in `src/features/bank/model.js`, with the browser API client in `src/features/bank/services/`. The Netlify handler delegates GitHub storage operations to `netlify/functions/lib/`. The test suite uses the built-in Node test runner and mirrors the practice, bank, and function modules. Third-party licensing notices are included in public and copied into dist during the build.

[Netlify deployment documentation](https://docs.netlify.com/deploy/create-deploys/#drag-and-drop)
