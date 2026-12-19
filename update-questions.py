#!/usr/bin/env python3
"""Rebuild the website's question banks from the quiz files.

    questions-DEV/*.json   ->  website/data/dev.js
    questions-ARCH/*.json  ->  website/data/arch.js

Run it from anywhere after you add, edit or remove a quiz file:

    python3 update-questions.py

It needs Python 3.8 or newer and no extra packages.
"""
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'website' / 'data'
EXAMS = {'dev': 'questions-DEV', 'arch': 'questions-ARCH'}

# The Architect exam is built around six scenarios. Many quiz questions repeat the
# scenario text in front of the question, with small differences in wording. It is
# stored once here and shown separately from the question.
# Each entry: name, pattern near the start, pattern that ends the text, text to show.
SCENARIOS = {
    'arch': [
        ('Customer support resolution agent',
         r'customer support resolution agent',
         r'knowing when to escalate\.(?:e\.)?|what the agent should handle\.',
         'You are building a customer support resolution agent using the Claude Agent SDK. The agent handles high-ambiguity requests like returns, billing disputes, and account issues. It has access to your backend systems through custom Model Context Protocol (MCP) tools (get_customer, lookup_order, process_refund, escalate_to_human). Your target is 80%+ first-contact resolution while knowing when to escalate.'),
        ('Code generation with Claude Code',
         r'using Claude Code to accelerate',
         r'plan mode (?:vs\.?|rather than) direct execution\.',
         'You are using Claude Code to accelerate software development. Your team uses it for code generation, refactoring, debugging, and documentation. You need to integrate it into your development workflow with custom slash commands and CLAUDE.md configurations, and understand when to use plan mode vs direct execution.'),
        ('Multi-agent research system',
         r'building a multi-agent research system using',
         r'comprehensive, cited reports\.|one generates reports\.(?=\n)',
         'You are building a multi-agent research system using the Claude Agent SDK. A coordinator agent delegates to specialized subagents: one searches the web, one analyzes documents, one synthesizes findings, and one generates reports. The system researches topics and produces comprehensive, cited reports.'),
        ('Developer productivity with Claude',
         r'building developer productivity tools',
         r'\(MCP\) servers\.',
         'You are building developer productivity tools using the Claude Agent SDK. The agent helps engineers explore unfamiliar codebases, understand legacy systems, generate boilerplate code, and automate repetitive tasks. It uses the built-in tools (Read, Write, Bash, Grep, Glob) and integrates with Model Context Protocol (MCP) servers.'),
        ('Claude Code for continuous integration',
         r'integrating Claude Code into your',
         r'minimize false positives\.',
         'You are integrating Claude Code into your Continuous Integration/Continuous Deployment (CI/CD) pipeline. The system runs automated code reviews, generates test cases, and provides feedback on pull requests. You need to design prompts that provide actionable feedback and minimize false positives.'),
        ('Structured data extraction',
         r'building a structured data extraction system',
         r'downstream systems\.',
         'You are building a structured data extraction system using Claude. The system extracts information from unstructured documents, validates the output using JavaScript Object Notation (JSON) schemas, and maintains high accuracy. It must handle edge cases gracefully and integrate with downstream systems.'),
    ],
}

# A few quiz files list the explanation of a wrong answer as if it were an answer of its
# own, which gives the question away. Those entries are left out of the website. The quiz
# files are not changed, and a rule stops applying once its entry is gone from the file.
# Each entry: exam, quiz, question number, how the stray entry starts.
STRAY_OPTIONS = [
    ('arch', 11, 45, 'Prompt instructions and tool descriptions produce probabilistic'),
    ('arch', 12, 58, 'Skills are designed for on-demand, task-specific procedures'),
    ('arch', 13, 33, 'Capping retries limits wasted effort but gives'),
    ('arch', 17, 1, 'PreToolUse hooks execute before the rest of the permission flow'),
    ('arch', 17, 18, 'Incorrect. Skipping to another tool'),
    ('arch', 18, 5, 'Optional fields are frequently skipped.'),
]


def quiz_number(path):
    return int(re.search(r'\d+', path.stem).group())


def question_id(text):
    """Question + correct answer, so reworded variants stay separate. Saved progress
    is stored under these ids: changing this function would orphan it."""
    norm = re.sub(r'\s+', ' ', text.lower()).strip()
    return hashlib.sha1(norm.encode('utf-8')).hexdigest()[:10]


def split_scenario(text, scenarios):
    """Return (scenario index or None, question text without the scenario)."""
    text = text.replace('\u2011', '-').strip()  # non-breaking hyphens
    found = None
    for i, (_, start, end, _) in enumerate(scenarios):
        if re.search(start, text[:220], re.I):
            stop = re.search(end, text)
            if stop:
                found, text = i, text[stop.end():]
            break
    # Leftover "Scenario:" and "Question:" labels, sometimes glued to the next word.
    text = re.sub(r'^\s*scenario\s*(:|(?=[A-Z]))\s*', '', text, flags=re.I)
    text = re.sub(r'^[\s\u2013\u2014-]*(question\s*:?\s*(?=[A-Z]))?', '', text, flags=re.I)
    text = re.sub(r'\s*\b(?:Question|Ask):\s*|(?<=[.?!])Question(?=[A-Z])', '\n', text)
    return found, re.sub(r'\s*\n\s*', '\n', text).strip()


def build(exam, folder):
    scenarios = SCENARIOS.get(exam, [])
    questions, quizzes, warnings, strays = {}, [], [], 0
    for path in sorted((ROOT / folder).glob('*.json'), key=quiz_number):
        num, ids = quiz_number(path), []
        for q in json.loads(path.read_text(encoding='utf-8-sig')):
            where = f'{folder}/{path.name} Q{q.get("number")}'
            options = [str(o) for o in q['options']]
            picked = q['correct_option']
            picked = picked if isinstance(picked, list) else [picked]
            if not picked or any(not 1 <= int(p) <= len(options) for p in picked):
                warnings.append(f'{where}: correct_option is out of range, question skipped')
                continue
            correct = [options[int(p) - 1] for p in picked]
            stated = q.get('correct_answer')
            if stated and (stated if isinstance(stated, list) else [stated]) != correct:
                warnings.append(f'{where}: correct_option and correct_answer disagree (using correct_option)')
            for e, z, n, start in STRAY_OPTIONS:
                if (e, z, n) == (exam, num, q.get('number')):
                    kept = [o for o in options if not o.startswith(start) or o in correct]
                    strays += len(options) - len(kept)
                    options = kept
            if len(set(options)) < len(options):
                warnings.append(f'{where}: the same option appears twice')

            qid = question_id(q['question'] + '|' + '|'.join(correct))
            if qid not in questions:
                scenario, text = split_scenario(str(q['question']), scenarios)
                answer = sorted(options.index(c) for c in correct)
                entry = {'q': text, 'o': options, 'a': answer if len(answer) > 1 else answer[0]}
                if scenario is not None:
                    entry['s'] = scenario
                questions[qid] = entry
            if qid not in ids:
                ids.append(qid)
        quizzes.append({'id': num, 'file': path.name, 'ids': ids})

    bank = {
        'generated': datetime.now().strftime('%Y-%m-%d %H:%M'),
        'quizzes': quizzes,
        'scenarios': [{'name': s[0], 'text': s[3]} for s in scenarios],
        'questions': questions,
    }
    out = OUT / f'{exam}.js'
    out.parent.mkdir(parents=True, exist_ok=True)
    body = json.dumps(bank, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    out.write_text(f'(window.QUIZ_BANKS = window.QUIZ_BANKS || {{}}).{exam} = {body};\n', encoding='utf-8')

    multi = sum(isinstance(q['a'], list) for q in questions.values())
    print(f'{out.relative_to(ROOT)}: {len(quizzes)} quizzes, {len(questions)} unique questions'
          + (f', {multi} with more than one answer' if multi else '')
          + (f', {strays} stray options left out' if strays else ''))
    for w in warnings:
        print('  warning:', w)


if __name__ == '__main__':
    for exam, folder in EXAMS.items():
        build(exam, folder)
