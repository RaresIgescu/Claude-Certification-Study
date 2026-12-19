# Claude Foundations practice

A static practice site for two exams:

- **Claude Certified Developer – Foundations**, from the 17 quiz files in `questions-DEV/` (614 unique questions)
- **Claude Certified Architect – Foundations**, from the 24 quiz files in `questions-ARCH/` (1,402 unique questions)

You choose the exam on the landing page. Each exam has its own quizzes, exam simulation, statistics, settings and saved progress.

This is an unofficial study tool. It is not affiliated with or endorsed by Anthropic.

## Features

- **Quizzes:** every quiz has two modes:
  - **Practice:** shows the correct answer straight after each question.
  - **Timed test:** graded only when you submit.
- **All questions:** go through every unique question of an exam once, in quiz order, shuffled, or with missed and unseen questions first. Your place is saved so you can stop and resume.
- **Exam simulation:** a countdown, questions you can mark to revisit, and no feedback until you submit.
  - **Developer:** 70 questions in 120 minutes, drawn from each topic in proportion to its share of the question bank.
  - **Architect:** 60 questions in 120 minutes, set in four of the six exam scenarios and matched to the weights of the five exam domains. You can also draw from the whole bank.
- **Questions with several answers:** some Architect questions ask for two or three answers. They count as right only when every answer is right.
- **Results:** your score, pass or fail, a breakdown by topic and a review of every answer. One click starts a practice session on the questions you missed.
- **Review:** sessions built from your missed questions, your flagged questions, your weakest topic, unseen questions, or a 20-question smart mix.
- **Browse:** search every question with its answer, filtered by quiz, topic, scenario or status.
- **Statistics:** a score chart, accuracy by topic and by quiz, the questions you miss most often, and recent sessions.
- **Keyboard shortcuts:** `A`–`E` or `1`–`5` to answer, `Enter` to check or go to the next question, `←` `→` to move, `F` to flag, `M` to mark (tests and exams).
- **Light and dark themes:** the site follows your system setting until you switch with the **Dark mode** / **Light mode** button. Your choice is remembered for both exams.

## Quick start

Open `website/index.html` in a browser. You don't need a server, a build step or any dependencies.

## Project structure

```
questions-DEV/            Developer quiz files (quiz1_questions.json … quiz17_questions.json)
questions-ARCH/           Architect quiz files (quiz1_questions.json … quiz24_questions.json)
update-questions.py       Bundles the quiz files into website/data/
website/
  index.html              Page shell
  exams.js                What differs between the exams: names, formats, topics, default settings
  app.js                  The app: routing, sessions, grading, statistics
  app.css                 Styles
  data/dev.js, arch.js    Generated question banks (do not edit by hand)
```

## Question file format

Each quiz file is a JSON array of questions:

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
- For a question with several answers, both are lists: `"correct_option": [2, 4]`.
- The quiz number comes from the file name. `quiz12_questions.json` becomes Quiz 12.

## Updating the questions

After you add, edit or remove a quiz file, rebuild the question banks from the repo root:

```sh
python3 update-questions.py
```

The script needs Python 3.8 or newer and no extra packages. It:

- writes `website/data/dev.js` and `website/data/arch.js`;
- reports how many quizzes and unique questions it found;
- warns about inconsistent answers.

It also tidies the Architect questions without changing the quiz files:

- **Scenarios:** many questions repeat the text of one of the six exam scenarios. The script stores each scenario once, and the site shows it separately from the question.
- **Stray options:** in six questions, the explanation of a wrong answer was listed as an extra option. The script leaves those out. They are listed under `STRAY_OPTIONS` in the script.

The same question can appear in several quizzes but is stored only once. A question is identified by its text and its correct answer, so your progress follows a question from one quiz to another. If you edit either, the site treats it as a new question.

## Deploying with GitHub Pages

1. Push the repository to GitHub. Free Pages hosting requires a public repository.
2. In the repository, go to **Settings → Pages**.
3. Set **Source** to **Deploy from a branch**, the branch to `main` and the folder to `/ (root)`, then click **Save**.
4. After a minute or two the site is live at:
   `https://<your-username>.github.io/<repository-name>/website/`

Each push to `main` redeploys the site. Remember to run `update-questions.py` and commit the regenerated files in `website/data/` whenever the quiz files change.

## Good to know

- **Progress is stored in your browser** (`localStorage`), separately for each exam and for each address the site runs from. Opening `index.html` locally and visiting the GitHub Pages site give you two separate sets of progress. To move progress between them, use **Settings → Copy progress** on one and **Import** on the other, once per exam.
- **Topics are assigned automatically** from keywords in each question, so some questions will be in the wrong topic or exam domain.
- **Some Developer quizzes repeat others.** Quizzes 7–11 contain the same questions as quizzes 1–5 in a different order, and quiz 12 includes all of quiz 6.
- **Exam formats come from third-party sources, not an official Anthropic guide.** They describe 70 questions (60 of them scored) for Developer and 60 questions for Architect, both in 120 minutes with a scaled pass mark of 720 on a 100–1,000 scale. The default 72% pass mark is only a rough equivalent. You can change all three in **Settings**, and you should check the official exam guides before relying on them.
- **The quiz files have no explanations**, so feedback shows the correct answer but not why it is correct.
