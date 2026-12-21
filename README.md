# MCQPad

MCQPad is a browser-based answer sheet for MCQs from a book, PDF, website or mock test. The questions stay in your original source.

## Netlify

For a manual deployment, extract the ZIP and open the MCQPad folder. Drag only the **dist** folder onto [Netlify Drop](https://app.netlify.com/drop). It contains the finished website, including index.html, JavaScript, CSS, fonts and the artwork. No environment variables or backend are needed. Use a browser over HTTP or HTTPS, since opening the build directly from disk can block JavaScript modules.

For a Git-based deployment, put the extracted MCQPad project files at the repository root, including package.json, package-lock.json and netlify.toml. Connect the repository to Netlify. The included configuration uses Node 22, runs `npm run build` and publishes `dist`. The source and the already built copy are bundled separately within this folder. Deploy only the build output for a manual upload.

## Practice

1. Choose 50, 100, 243, 340 or a custom count from 1 to 100,000. The initial choice is 100 questions with one mark for a correct answer and no penalty.
2. Set the marks for a correct answer and the deduction for an incorrect answer. A custom deduction takes a positive amount such as 0.25 or 1/3. Choose zero to turn off negative marking. A skipped question earns zero.
3. Start practice. Each answer moves to the next question. At the last question the app waits so you can review your work. Click a question number to revisit it. For longer sets you can jump to any question or move between groups of 40. When you flag questions, you can jump to the next flag.
4. Choose Finish practice, paste **all** correct answers, including ones you skipped, and select Calculate result. Use Back to practice if you want to change answers first.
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

The app uses localStorage on the current browser and website. It saves the current sheet, flags, marking rules, position, answer key and stage. No timer, practice history, user accounts or server-side storage are included. Clearing site data removes saved progress. Use one tab per practice. The private preview and your Netlify deployment have separate storage. On a first visit the app follows the device theme. The sun and moon controls save your choice.

## Development

Use Node 22.12 or newer in the Node 22 line, or Node 24. The project uses React, Vite, Tailwind CSS, Lucide icons and a self-hosted Inter font.

```sh
npm ci
npm test
npm run dev
```

Run `npm run build` to regenerate dist after edits. Run `npm run preview` to check the generated build locally. Use the local URL printed by Vite.

The parser, practice actions, storage validation and scoring are in src/model.js. The test suite uses the built-in Node test runner. Third-party licensing notices are included in public and copied into dist during the build.

[Netlify deployment documentation](https://docs.netlify.com/deploy/create-deploys/#drag-and-drop)
