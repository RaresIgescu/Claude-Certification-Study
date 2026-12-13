# Claude Developer Foundations practice

A static practice site for the **Claude Certified Developer – Foundations (CCDV-F)** exam. It turns the 17 quiz files in `questions-DEV/` into a quiz app with practice sessions, timed tests, a full exam simulation and progress tracking.

This is an unofficial study tool. It is not affiliated with or endorsed by Anthropic.

## Features

- **Quizzes:** every quiz has two modes:
  - **Practice:** shows the correct answer straight after each question.
  - **Timed test:** graded only when you submit.
- **All questions:** go through all 614 unique questions once, in quiz order, shuffled, or with missed and unseen questions first. You get instant feedback, and your place is saved so you can stop and resume.
- **Exam simulation:** 70 questions drawn from the whole bank in proportion to each topic, with a 120-minute countdown. You can mark questions to revisit, and you get no feedback until you submit.
- **Results:** your score, pass or fail, a breakdown by topic and a review of every answer. One click starts a practice session on the questions you missed.
- **Review:** sessions built from your missed questions, your flagged questions, your weakest topic, unseen questions, or a 20-question smart mix.
- **Browse:** search every question with its answer, filtered by quiz, topic or status.
- **Statistics:** a score trend chart, accuracy by topic and by quiz, the questions you miss most often, and recent sessions.
- **Keyboard shortcuts:** `1`–`4` or `A`–`D` to answer, `Enter` for the next question, `←` `→` to move, `F` to flag, `M` to mark (tests and exams).
- **Light and dark themes:** the site follows your system setting.

## Quick start

Open `website/index.html` in a browser. You don't need a server, a build step or any dependencies.

## Project structure

```
questions-DEV/            Source quiz files (quiz1_questions.json … quiz17_questions.json)
update-questions.ps1      Bundles the quiz files into website/data/questions.js
website/
  index.html              Page shell and navigation
  app.js                  The whole app: routing, sessions, grading, stats
  app.css                 Styles
  data/questions.js       Generated question bank (do not edit by hand)
```

## Question file format

Each file in `questions-DEV/` is a JSON array of questions:

```json
[
  {
    "number": 1,
    "question": "Which revision should the team make?",
    "options": ["First option", "Second option", "Third option", "Fourth option"],
    "correct_option": 1,
    "correct_answer": "First option"
  }
]
```

- `correct_option` is **1-based**: `1` means the first option.
- `correct_answer` must match the text of that option. If the two disagree, the script uses `correct_option` and prints a warning.
- The quiz number comes from the file name. `quiz12_questions.json` becomes Quiz 12.

## Updating the questions

After you add, edit or remove a quiz file, rebuild the bundle from the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File .\update-questions.ps1
```

The script:

- writes `website/data/questions.js`;
- reports how many quizzes and unique questions it found;
- warns about inconsistent answers.

The same question can appear in several quizzes but is stored only once. A question is identified by its text and its correct answer, so your progress follows a question from one quiz to another.

## Deploying with GitHub Pages

1. Push the repository to GitHub. Free Pages hosting requires a public repository.
2. In the repository, go to **Settings → Pages**.
3. Set **Source** to **Deploy from a branch**, the branch to `main` and the folder to `/ (root)`, then click **Save**.
4. After a minute or two the site is live at:
   `https://<your-username>.github.io/<repository-name>/website/`

Each push to `main` redeploys the site. Remember to run `update-questions.ps1` and commit the regenerated `website/data/questions.js` whenever the quiz files change.

## Good to know

- **Progress is stored in your browser** (`localStorage`), separately for each address the site runs from. Opening `index.html` locally and visiting the GitHub Pages site give you two separate sets of progress. To move progress between them, use **Options → Copy progress** on one and **Import** on the other.
- **Topics are assigned automatically** from keywords in each question, so a few questions will be in the wrong topic.
- **Some quizzes repeat others.** Quizzes 7–11 contain the same questions as quizzes 1–5 in a different order, and quiz 12 includes all of quiz 6. Across all 17 files there are 614 unique questions.
- **Exam settings come from third-party sources, not an official Anthropic guide.** Those sources describe 70 questions (60 of them scored), 120 minutes and a scaled pass mark of 720 on a 100–1,000 scale. The default 72% pass mark is only a rough equivalent. You can change all three in **Options**, and you should check the official exam guide before relying on them.
- **The quiz files have no explanations**, so feedback shows the correct answer but not why it is correct.
