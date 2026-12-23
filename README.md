# MCQPad

MCQPad is a browser-based answer sheet for MCQs from a book, PDF, website or mock test. The questions stay in your original source.

## Netlify

For a manual deployment, extract the ZIP and open the MCQPad folder. Drag only the **dist** folder onto [Netlify Drop](https://app.netlify.com/drop). It contains the finished website, including index.html, JavaScript, CSS, fonts and the artwork. The original answer-sheet mode works without environment variables or a backend. Question Bank and Attempt History need the Netlify Functions from a Git-based deployment and configured GitHub environment variables; they are not available from a static-only drag-and-drop deployment. Use a browser over HTTP or HTTPS, since opening the build directly from disk can block JavaScript modules.

For a Git-based deployment, put the extracted MCQPad project files at the repository root, including package.json, package-lock.json and netlify.toml. Connect the repository to Netlify. The included configuration uses Node 22, runs `npm run build`, publishes `dist` and deploys functions from `netlify/functions`. Configure these Netlify environment variables for bank storage:

| Variable | Value |
| --- | --- |
| `GITHUB_TOKEN` | A GitHub token with Contents read/write access to the bank and attempt-history repository |
| `GITHUB_OWNER` | The GitHub account or organization that owns the repository |
| `GITHUB_REPO` | The repository name |
| `GITHUB_BRANCH` | The branch where banks should be saved |

Keep the token only in Netlify's environment settings; it is never included in client code. Banks are saved as `data/<name>.json`. A name already in use is rejected rather than overwritten. The shared exam list is stored in `data/exams.json`; it starts with the six RRB exams below. An exam can be removed only when no saved bank uses it, and the default list can be restored from the Question Bank screen. Attempts are saved as individual files in `data/attempt-history/` only after the user confirms; there is no application-level attempt-count limit.

## Question Bank JSON

Organize banks as **Exam → Test/stage → Subject → Topic**. The six available exams are RRB-JE, RRB-NTPC, RRB-ALP, RRB-Technician, RRB-Section-Controller and RRB Group D. CBT-1, CBT-2 and a combined CBT-1/CBT-2 bank are available; add a custom test or stage when needed. Subject choices include Mathematics, Reasoning, Science, Physics, Chemistry, Biology, Static GK, Current Affairs, Computer and Environment. You can add custom subjects and topics while uploading. Choose **Mixed Questions** when a bank should not be assigned to a specific topic. Saved banks can be browsed by these sections.

For a single subject/topic bank, upload a UTF-8 JSON file with a `questions` array; the selected sections are saved with it:

```json
{
  "questions": [
    {
      "question": { "en": "Solve x + 2 = 5.", "hi": "x + 2 = 5 हल करें।" },
      "options": ["1", "2", "3", "4"],
      "answer": "C",
      "explanation": { "en": "Subtract 2 from both sides.", "hi": "दोनों तरफ़ से 2 घटाएँ।" }
    }
  ]
}
```

You can also upload a full `subjects` array, where each subject contains topics and each topic contains questions; those sections are read from the file. Text fields accept a string or `{ "en": "...", "hi": "..." }`. Option arrays receive A–D keys automatically, or options can be provided as an object keyed by A–D. Missing IDs and question labels are generated. Every question needs at least two options and a correct answer matching an option key.

```json
{
  "subjects": [
    {
      "name": { "en": "Mathematics", "hi": "गणित" },
      "topics": [
        {
          "name": "Algebra",
          "questions": [
            {
              "question": { "en": "Solve x + 2 = 5.", "hi": "x + 2 = 5 हल करें।" },
              "options": ["1", "2", "3", "4"],
              "answer": "C",
              "explanation": { "en": "Subtract 2 from both sides.", "hi": "दोनों तरफ़ से 2 घटाएँ।" }
            }
          ]
        }
      ]
    }
  ]
}
```

Choose a saved bank by exam, test/stage, subject and topic. Then choose one or more topics, set English, Hindi or both languages, and select sequential or random question order. Bank quizzes award one mark for a correct answer and zero for an incorrect or unattempted question. Results can be filtered by all, correct, incorrect, marked for review or unattempted questions, with explanations shown where provided. Text is rendered with line breaks preserved.

## Practice

1. Choose 10, 20, 30, 50, 100, 150, 200, 250, 300 or a custom count from 1 to 100,000. The initial choice is 100 questions with one mark for a correct answer and no penalty.
2. Set the marks for a correct answer and the deduction for an incorrect answer. A custom deduction takes a positive amount such as 0.25 or 1/3. Choose zero to turn off negative marking. A skipped question earns zero.
3. Start practice. Each answer moves to the next question. At the last question the app waits so you can review your work. Click a question number to revisit it. For longer sets you can jump to any question or move between groups of 40. When you flag questions, you can jump to the next flag.
4. Choose Finish practice and decide whether to save the attempt to the configured GitHub repository. Then paste **all** correct answers, including ones you skipped, and select Calculate result. Use Back to practice if you want to change answers first.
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

```sh
npm ci
npm test
npm run dev
```

Run `npm run build` to regenerate dist after edits. Run `npm run preview` to check the generated build locally. Use the local URL printed by Vite.

Practice parsing, session actions, and storage validation are in `src/features/practice/model.js`; shared scoring and formatting are in `src/shared/scoring.js`. Question-bank domain logic is in `src/features/bank/model.js`, with the browser API client in `src/features/bank/services/`. The Netlify handler delegates GitHub storage operations to `netlify/functions/lib/`. The test suite uses the built-in Node test runner and mirrors the practice, bank, and function modules. Third-party licensing notices are included in public and copied into dist during the build.

[Netlify deployment documentation](https://docs.netlify.com/deploy/create-deploys/#drag-and-drop)
