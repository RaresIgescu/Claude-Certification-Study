{
'use strict';

/* ---------- utilities ---------- */
const view = document.getElementById('view');
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const range = n => Array.from({ length: n }, (_, i) => i);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (c, t) => t ? Math.round(c * 100 / t) : 0;
const fmtTime = sec => { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const fmtDate = t => { try { return new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const LET = 'ABCDEFGH';
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } }
};
const K = { p: 'ccdvf.progress.v1', s: 'ccdvf.settings.v1', sess: 'ccdvf.session.v1', last: 'ccdvf.last.v1' };
const KIND = { practice: 'Practice', test: 'Timed test', exam: 'Exam simulation' };
const KIND_C = { practice: 'var(--accent)', test: 'var(--t0)', exam: 'var(--t3)' };

const B = window.QUIZ_BANK;
if (!B || !B.questions || !B.quizzes) {
  view.innerHTML = '<div class="panel empty"><h2>No questions found</h2><p>The file data/questions.js is missing. Run update-questions.ps1 next to the questions-DEV folder to build it, then reload this page.</p></div>';
} else {

/* ---------- question bank ---------- */
const Q = B.questions;
const ALL = Object.keys(Q);
const QUIZZES = B.quizzes;
const QZ = {}; QUIZZES.forEach(z => { QZ[z.id] = z; });
const SRC = {};
QUIZZES.forEach(z => z.ids.forEach((id, i) => (SRC[id] = SRC[id] || []).push([z.id, i + 1])));
QUIZZES.forEach((z, k) => {
  const set = new Set(z.ids);
  for (const y of QUIZZES.slice(0, k)) {
    const n = y.ids.filter(id => set.has(id)).length;
    if (!n) continue;
    if (n === z.ids.length && n === y.ids.length) { z.same = y.id; z.overlap = null; break; }
    (z.overlap = z.overlap || []).push([y.id, n]);
  }
});

/* Topics are assigned from keywords in the question stem: first rule that matches wins. */
const TOPICS = [
  ['Claude Code', /claude code|claude\.md|slash command|\bhooks?\b|subagent|headless|permission mode|settings\.json|\bcli\b|\bskills?\b|monorepo/i],
  ['MCP & integrations', /\bmcp\b|model context protocol|plugin|connector|managed integration|reusable access|narrowly scoped access/i],
  ['Security & privacy', /injection|untrusted|\bpii\b|privacy|secret|credential|authenticat|tax id|payment detail|sensitive|least[- ]privilege|security|malicious|confidential|personal data/i],
  ['Structured output', /json|validat|schema|structured|malformed|pars(e|ing)|format|typed record|identifier/i],
  ['Tool use', /\btools?\b|tool_use|tool_result|function call/i],
  ['Agents & workflows', /agent|orchestrat|workflow|multi-step|pipeline|autonom|handoff|planner|fixed sequence|state machine/i],
  ['Retrieval & documents', /retriev|\brag\b|embedding|vector|chunk|citation|cites|knowledge base|search|document|pdf|source page/i],
  ['Prompt engineering', /prompt|few-shot|examples?\b|xml|instruction|chain[- ]of[- ]thought|prefill|persona|\brole\b|writing process/i],
  ['Context & conversations', /context|token|cach|session|memory|compact|summar|conversation|turns?\b/i],
  ['Evaluation & testing', /\beval|test|metric|grader|benchmark|regression|accuracy|verif|quality|confident|semantic policy|evidence|refactor/i],
  ['Delivery & lifecycle', /requirement|design|architect|release|deploy|version|migrat|retire|life ?cycle|capacity|estimat|forecast|legacy|module|acceptance|rollout|monitor|production|stakeholder|project|change request|business process|maintenan|dependency|broad objective|unreadable/i],
  ['Models & platform', /haiku|sonnet|opus|\bmodels?\b|latency|\bapi\b|stream|batch|rate limit|thinking|reasoning|effort|cloud|bedrock|vertex|websocket|idempot|retr(y|ies)|spend|cost|sampling|temperature|service|endpoint|http|429|\bsdk\b|time(s|d)? out|timeout|request|concurren|callback|incremental|empty result|missing|progress/i],
  ['General', null]
];
const TOP = {};
const TCOUNT = TOPICS.map(() => 0);
ALL.forEach(id => {
  let k = TOPICS.findIndex(([, re]) => re && re.test(Q[id].q));
  if (k < 0) k = TOPICS.length - 1;
  TOP[id] = k; TCOUNT[k]++;
});
const tc = k => 'var(--t' + k + ')';
const tname = k => TOPICS[k][0];
const topicChip = id => '<span class="chip tp" style="--c:' + tc(TOP[id]) + '">' + esc(tname(TOP[id])) + '</span>';

/* ---------- saved state ---------- */
const DEF = { shuffleOpts: true, shuffleQs: false, confirm: false, examN: Math.min(70, ALL.length), examMin: 120, pass: 72, examPool: 'all' };
const LIMITS = { examN: [5, ALL.length], examMin: [1, 600], pass: [1, 100] };
let S = Object.assign({}, DEF, store.get(K.s, {}));
let P = store.get(K.p, null);
if (!P || typeof P.q !== 'object') P = { q: {}, flags: [], hist: [] };
P.flags = Array.isArray(P.flags) ? P.flags : [];
P.hist = Array.isArray(P.hist) ? P.hist : [];
let SESS = store.get(K.sess, null);
if (SESS && !(Array.isArray(SESS.ids) && SESS.ids.length && SESS.ids.every(id => Q[id]))) SESS = null;
let LAST = store.get(K.last, null);
if (LAST && !(Array.isArray(LAST.items) && LAST.items.every(it => Q[it.id]))) LAST = null;
const UI = { bq: '', bquiz: 'all', btopic: 'all', bstatus: 'all', bshown: 40, rf: 'all' };

const saveP = () => store.set(K.p, P);
const saveS = () => store.set(K.s, S);
const saveSess = () => { if (SESS) store.set(K.sess, SESS); else store.del(K.sess); };

/* ---------- progress ---------- */
const status = id => !P.q[id] ? 'new' : P.q[id].l ? 'ok' : 'no';
const isFlag = id => P.flags.includes(id);
function record(id, ok) {
  const r = P.q[id] || (P.q[id] = { n: 0, r: 0, l: 0, t: 0 });
  r.n++; if (ok) r.r++; r.l = ok ? 1 : 0; r.t = Date.now();
}
function setStats(ids) {
  let seen = 0, ok = 0;
  ids.forEach(id => { const r = P.q[id]; if (r) { seen++; if (r.l) ok++; } });
  return { n: ids.length, seen, ok, no: seen - ok };
}
function attempts() {
  let n = 0, r = 0;
  Object.values(P.q).forEach(x => { n += x.n; r += x.r; });
  return { n, r };
}
const topicIds = k => ALL.filter(id => TOP[id] === k);
const weight = id => { const s = status(id); return s === 'no' ? 0 : s === 'new' ? 1 : 2 + (P.q[id].t / 1e13); };
/* Random order, or with prefer: missed first, then unseen, then the longest-ago correct ones. */
const orderIds = (ids, prefer) => { const s = shuffle(ids); return prefer ? s.sort((a, b) => weight(a) - weight(b)) : s; };
function weakestTopic() {
  let best = -1, val = 2;
  TOPICS.forEach((_, k) => {
    const st = setStats(topicIds(k));
    if (!st.n) return;
    const v = st.seen >= 3 ? st.ok / st.seen : 1 + st.seen / st.n;
    if (v < val) { val = v; best = k; }
  });
  return best;
}
function bestScore(quiz, kind) {
  const hs = P.hist.filter(h => h.quiz === quiz && h.kind === kind);
  return hs.length ? Math.max(...hs.map(h => h.score)) : null;
}
function srcLabel(id, quiz) {
  const s = SRC[id] || [];
  const here = s.find(([z]) => z === quiz) || s[0];
  if (!here) return '';
  return 'Quiz ' + here[0] + ' · Q' + here[1] + (s.length > 1 ? ' · in ' + s.length + ' quizzes' : '');
}

/* ---------- sessions ---------- */
function makeSession(kind, label, ids, o = {}) {
  const order = (o.shuffle ?? (kind === 'exam' || S.shuffleQs)) ? shuffle(ids) : ids.slice();
  return {
    kind, label, quiz: o.quiz ?? null, ids: order,
    ord: order.map(id => S.shuffleOpts ? shuffle(range(Q[id].o.length)) : range(Q[id].o.length)),
    ans: order.map(() => null), done: order.map(() => false), mk: [],
    idx: 0, secs: 0, limit: o.limit || 0, at: Date.now()
  };
}
function begin(sess) {
  if (!sess.ids.length) { toast('No questions match that choice yet.'); return; }
  const start = () => { SESS = sess; saveSess(); go('session'); };
  const open = SESS ? SESS.ans.filter(a => a !== null).length : 0;
  if (SESS && open) {
    const lost = SESS.kind === 'practice' ? 'Answers you already checked stay in your statistics.' : 'Its answers have not been submitted and will be lost.';
    confirmBox('Replace the open session?', '“' + esc(SESS.label) + '” is open with ' + plural(open, 'answer') + '. ' + lost, 'Start new session', start, true);
  } else start();
}
const practice = (label, ids, prefer) => begin(makeSession('practice', label, prefer === undefined ? ids : orderIds(ids, prefer), { shuffle: false }));
function startQuiz(id, mode) {
  const z = QZ[id]; if (!z) return;
  if (mode === 'test') begin(makeSession('test', 'Quiz ' + id + ' · timed test', z.ids, { quiz: id, limit: Math.max(60, Math.round(z.ids.length * S.examMin * 60 / S.examN)) }));
  else if (mode === 'missed') practice('Quiz ' + id + ' · missed questions', z.ids.filter(q => status(q) === 'no'), false);
  else begin(makeSession('practice', 'Quiz ' + id + ' · practice', z.ids, { quiz: id }));
}
/* Every unique question once, in quiz order (Quiz 1 first), shuffled, or missed and unseen first. */
const BANK_ORDER = [...new Set(QUIZZES.flatMap(z => z.ids))];
const ALL_ORDERS = { quiz: '', shuffled: ' · shuffled', weak: ' · missed and unseen first' };
function startAll(order) {
  const ids = order === 'shuffled' ? shuffle(BANK_ORDER) : order === 'weak' ? orderIds(BANK_ORDER, true) : BANK_ORDER;
  const s = makeSession('practice', 'All ' + ids.length + ' questions' + (ALL_ORDERS[order] || ''), ids, { shuffle: false });
  s.all = true;
  begin(s);
}
/* An exam takes questions from every topic in proportion to its share of the bank. */
function startExam() {
  const n = Math.min(S.examN, ALL.length), prefer = S.examPool === 'weak';
  const groups = TOPICS.map((_, k) => topicIds(k));
  const raw = groups.map(g => g.length * n / ALL.length);
  const take = raw.map(Math.floor);
  const rest = n - take.reduce((a, b) => a + b, 0);
  raw.map((r, k) => [r - take[k], k]).sort((a, b) => b[0] - a[0]).slice(0, rest).forEach(([, k]) => take[k]++);
  const ids = groups.flatMap((g, k) => orderIds(g, prefer).slice(0, take[k]));
  begin(makeSession('exam', 'Exam simulation · ' + n + ' questions', ids, { limit: S.examMin * 60, shuffle: true }));
}
function pool(key, arg) {
  const k = key === 'weak' ? weakestTopic() : +arg;
  switch (key) {
    case 'missed': return practice('Missed questions', ALL.filter(id => status(id) === 'no'), false);
    case 'flagged': return practice('Flagged questions', P.flags.filter(id => Q[id]), false);
    case 'new': return practice('20 new questions', shuffle(ALL.filter(id => status(id) === 'new')).slice(0, 20));
    case 'smart': return practice('Smart review · 20 questions', orderIds(ALL, true).slice(0, 20));
    case 'quick': return practice('Quick 10', shuffle(ALL).slice(0, 10));
    case 'weak': case 'topic':
      if (k < 0) return toast('Answer a few questions first.');
      return practice(tname(k) + ' · 20 questions', orderIds(topicIds(k), true).slice(0, 20));
    case 'browse': return practice('Browse selection', browseIds(), false);
    case 'retry': return LAST && practice('Retry: ' + LAST.label, LAST.items.filter(it => it.sel !== Q[it.id].a).map(it => it.id), false);
    case 'retake': return LAST && begin(makeSession(LAST.kind, LAST.label, LAST.items.map(it => it.id), { quiz: LAST.quiz, limit: LAST.limit, shuffle: LAST.kind === 'exam' }));
  }
}
const right = (s, i) => s.ans[i] === Q[s.ids[i]].a;
function choose(o) {
  const s = SESS, i = s.idx;
  if (s.kind === 'practice' && s.done[i]) return;
  s.ans[i] = o;
  if (s.kind === 'practice' && !S.confirm) grade(i);
  saveSess(); render(true);
}
function grade(i) {
  const s = SESS;
  if (s.ans[i] === null || s.done[i]) return;
  s.done[i] = true; record(s.ids[i], right(s, i)); saveP();
}
function move(d) {
  const s = SESS, n = s.ids.length;
  if (s.idx + d >= n) return askFinish();
  s.idx = Math.max(0, Math.min(n - 1, s.idx + d));
  saveSess(); render();
}
function askFinish() {
  const s = SESS; if (!s) return;
  if (s.kind === 'practice') {
    const d = s.done.filter(Boolean).length;
    return confirmBox('End this practice session?', d ? 'You checked ' + plural(d, 'answer') + '. You will see your score and can retry the ones you missed.' : 'Nothing has been checked yet, so the session will simply close.', 'End session', () => finish(false));
  }
  const open = s.ans.filter(a => a === null).length;
  confirmBox('Submit ' + (s.kind === 'exam' ? 'the exam' : 'this test') + '?', open ? plural(open, 'question') + ' still unanswered. They count as wrong.' : 'Every question is answered. You will not be able to change answers after submitting.', 'Submit', () => finish(false), open > 0);
}
function finish(timeUp) {
  const s = SESS; if (!s) return;
  const prac = s.kind === 'practice';
  let items = s.ids.map((id, i) => ({ id, ord: s.ord[i], sel: s.ans[i], mk: s.mk.includes(i), ok: s.done[i] }));
  if (prac) items = items.filter(it => it.ok);
  else items.forEach(it => { if (it.sel !== null) record(it.id, it.sel === Q[it.id].a); });
  SESS = null; saveSess();
  if (!items.length) { toast('Session closed. Nothing was answered.'); go('home'); return; }
  const answered = items.filter(it => it.sel !== null).length;
  const correct = items.filter(it => it.sel === Q[it.id].a).length;
  const total = items.length, score = pct(correct, total);
  const pass = prac ? null : score >= S.pass;
  LAST = { kind: s.kind, label: s.label, quiz: s.quiz, items, answered, correct, total, score, secs: s.secs, limit: s.limit, at: Date.now(), pass, passMark: S.pass, timeUp: !!timeUp };
  P.hist.push({ kind: s.kind, label: s.label, quiz: s.quiz, total, correct, score, secs: s.secs, at: LAST.at, pass });
  P.hist = P.hist.slice(-300);
  saveP(); store.set(K.last, LAST);
  go('results');
}

/* ---------- shared pieces ---------- */
function optsHtml(id, ord, sel, reveal, live) {
  const q = Q[id];
  return '<ul class="opts" role="radiogroup">' + ord.map((o, k) => {
    let cls = '', tag = '';
    if (reveal) {
      if (o === q.a) { cls = sel === o || sel === undefined ? 'right' : 'missed'; tag = '✓'; }
      else if (o === sel) { cls = 'wrong'; tag = '✗'; }
      else cls = 'dim';
    } else if (o === sel) cls = 'sel';
    const inner = '<span class="opt-key">' + LET[k] + '</span><span>' + esc(q.o[o]) + '</span><span class="opt-tag" aria-hidden="true">' + tag + '</span>';
    return live && !reveal
      ? '<li><button type="button" class="opt ' + cls + '" role="radio" aria-checked="' + (o === sel) + '" data-act="pick" data-o="' + o + '">' + inner + '</button></li>'
      : '<li><div class="opt ' + cls + '" aria-disabled="true">' + inner + '</div></li>';
  }).join('') + '</ul>';
}
const flagBtn = id => '<button type="button" class="btn small" data-act="flag" data-id="' + id + '" aria-pressed="' + isFlag(id) + '">' + (isFlag(id) ? 'Flagged' : 'Flag for review') + '</button>';
const stChip = id => { const s = status(id); return '<span class="st ' + s + '">' + { new: 'Not seen', ok: 'Correct', no: 'Missed' }[s] + '</span>'; };
function empty(title, text, links) {
  return '<div class="panel empty"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p><div class="row" style="justify-content:center">' +
    links.map(([h, l, p]) => '<a class="btn ' + (p ? 'primary' : '') + '" href="' + h + '">' + esc(l) + '</a>').join('') + '</div></div>';
}
function ring(v, c) {
  const r = 62, C = 2 * Math.PI * r;
  return '<svg class="ring" viewBox="0 0 150 150" role="img" aria-label="Score ' + v + '%"><circle cx="75" cy="75" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="14"/>' +
    (v ? '<circle cx="75" cy="75" r="' + r + '" fill="none" stroke="' + c + '" stroke-width="14" stroke-linecap="round" stroke-dasharray="' + (C * v / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 75 75)"/>' : '') +
    '<text x="75" y="85" text-anchor="middle" font-size="32" fill="var(--ink)">' + v + '%</text></svg>';
}
const bar = (v, c) => '<div class="bar"' + (c ? ' style="--c:' + c + '"' : '') + '><i style="width:' + v + '%"></i></div>';
function topicTable(rows, okLabel) {
  return '<div class="scroll"><table class="dtable"><thead><tr><th>Topic</th><th>' + okLabel + '</th><th class="barcell">Score</th></tr></thead><tbody>' +
    rows.map(r => '<tr><td><span class="dn" style="--c:' + tc(r.k) + '">' + esc(tname(r.k)) + '</span></td><td class="n">' + r.ok + ' / ' + r.n + '</td><td class="barcell">' + bar(pct(r.ok, r.n), tc(r.k)) + '</td></tr>').join('') +
    '</tbody></table></div>';
}
function rvItem(num, id, inner, chips) {
  return '<details class="rv"><summary><span class="num">' + esc(num) + '</span><span class="txt">' + esc(Q[id].q) + '<div>' + chips + '</div></span><span aria-hidden="true" class="muted">▾</span></summary><div class="qcard">' + inner + '</div></details>';
}

/* ---------- views ---------- */
function viewHome() {
  const st = setStats(ALL), at = attempts();
  const next = QUIZZES.find(z => setStats(z.ids).seen < z.ids.length) || QUIZZES.slice().sort((a, b) => setStats(a.ids).ok / a.ids.length - setStats(b.ids).ok / b.ids.length)[0];
  const ns = setStats(next.ids);
  const missed = st.no;
  let h = '';
  if (SESS) h += '<div class="resume"><div><b>' + esc(SESS.label) + '</b> <span class="muted">is open at question ' + (SESS.idx + 1) + ' of ' + SESS.ids.length + '.</span></div><span class="spacer"></span><a class="btn primary small" href="#session">Resume</a></div>';
  h += '<section class="hero"><div><h1>Practice for the Claude Certified Developer – Foundations exam</h1><p>' + ALL.length + ' unique questions from your ' + QUIZZES.length + ' quizzes. Drill with instant feedback, take a quiz against the clock or sit a full exam simulation, then go back over what you missed.</p></div>' +
    '<div class="hero-stats"><div><b>' + st.seen + '<small class="muted" style="font-size:16px"> / ' + ALL.length + '</small></b><span>questions seen</span></div><div><b>' + st.ok + '</b><span>correct on latest try</span></div><div><b>' + (at.n ? pct(at.r, at.n) + '%' : '–') + '</b><span>accuracy, all attempts</span></div></div></section>';
  h += '<section class="panel"><div class="row" style="align-items:baseline;margin-bottom:12px"><h2 style="margin:0">Where you stand by topic</h2><span class="muted" style="font-size:14px">Share of each topic you last answered correctly. Select one to practise 20 of its questions.</span></div><div class="topics">' +
    TOPICS.map((t, k) => {
      if (!TCOUNT[k]) return '';
      const s = setStats(topicIds(k));
      return '<button type="button" class="seg" style="--c:' + tc(k) + '" data-act="pool" data-k="topic" data-arg="' + k + '"><span class="seg-pct">' + pct(s.ok, s.n) + '%</span><span class="seg-name">' + esc(t[0]) + '</span><span class="seg-foot">' + s.seen + ' of ' + s.n + ' seen<span class="seg-meter"><i style="width:' + pct(s.seen, s.n) + '%"></i></span></span></button>';
    }).join('') + '</div></section>';
  h += '<section class="modes">' +
    '<button type="button" class="mode lead" data-act="quiz" data-q="' + next.id + '" data-mode="practice"><h3>' + (ns.seen ? 'Continue' : 'Start') + ' with Quiz ' + next.id + '</h3><p class="muted">' + ns.seen + ' of ' + next.ids.length + ' seen · instant feedback after every answer</p></button>' +
    '<a class="mode" href="#exam"><h3>Exam simulation</h3><p class="muted">' + S.examN + ' questions across every topic, ' + S.examMin + ' minutes, graded at the end.</p></a>' +
    '<button type="button" class="mode" data-act="pool" data-k="missed"' + (missed ? '' : ' disabled') + '><h3>Review mistakes</h3><p class="muted">' + (missed ? plural(missed, 'question') + ' you got wrong last time.' : 'Nothing missed yet.') + '</p></button>' +
    (SESS && SESS.all
      ? '<a class="mode" href="#session"><h3>Resume all ' + SESS.ids.length + ' questions</h3><p class="muted">At question ' + (SESS.idx + 1) + ', ' + SESS.done.filter(Boolean).length + ' answered so far.</p></a>'
      : '<button type="button" class="mode" data-act="all" data-order="quiz"><h3>All ' + BANK_ORDER.length + ' questions</h3><p class="muted">Every question once, with instant feedback. Stop and resume any time.</p></button>') +
    '<button type="button" class="mode" data-act="pool" data-k="quick"><h3>Quick 10</h3><p class="muted">Ten random questions from the whole bank.</p></button></section>';
  return h;
}

function viewQuizzes() {
  const same = QUIZZES.filter(z => z.same).map(z => 'Quiz ' + z.id + ' repeats Quiz ' + z.same);
  let h = '<div class="page-head"><div><h1>Quizzes</h1><p>' + QUIZZES.length + ' quizzes, ' + ALL.length + ' unique questions. Practice shows the answer after each question; a timed test is graded when you submit.' + (same.length ? ' ' + esc(same.join(', ')) + ' in a different order, so progress carries over.' : '') + '</p></div></div>';
  const as = setStats(BANK_ORDER), open = SESS && SESS.all;
  h += '<article class="panel tcard" style="margin-bottom:16px"><div class="row"><h2>All questions</h2><span class="spacer"></span><span class="chip">' + BANK_ORDER.length + ' questions</span></div>' +
    '<p class="src muted">Every unique question from all ' + QUIZZES.length + ' quizzes, each once, with instant feedback. Your place is saved, so you can stop and resume any time.</p>' + mixBar(BANK_ORDER) +
    '<div class="tiles t3"><div class="tile"><b>' + as.seen + '/' + as.n + '</b><span>seen</span></div><div class="tile"><b>' + as.ok + '</b><span>correct</span></div><div class="tile"><b>' + as.no + '</b><span>missed</span></div></div>' +
    '<div class="foot">' + (open ? '<a class="btn primary small" href="#session">Resume at question ' + (SESS.idx + 1) + '</a>' : '') +
    '<button type="button" class="btn small' + (open ? '' : ' primary') + '" data-act="all" data-order="quiz">' + (open ? 'Restart in quiz order' : 'Start in quiz order') + '</button>' +
    '<button type="button" class="btn small" data-act="all" data-order="shuffled">Shuffled</button>' +
    '<button type="button" class="btn small" data-act="all" data-order="weak">Missed and unseen first</button></div></article><div class="tcards">';
  h += QUIZZES.map(z => {
    const st = setStats(z.ids), best = bestScore(z.id, 'test'), n = z.ids.length;
    const mins = Math.max(1, Math.round(n * S.examMin / S.examN));
    const note = z.same ? 'Same questions as Quiz ' + z.same + ', reordered' : z.overlap ? z.overlap.map(([y, c]) => c + ' shared with Quiz ' + y).join(' · ') : 'All questions unique to this quiz';
    return '<article class="panel tcard' + (st.ok === n ? ' done' : '') + '"><div class="row"><h2>Quiz ' + z.id + '</h2><span class="spacer"></span><span class="chip">' + n + ' questions</span></div><p class="src muted">' + esc(note) + '</p>' + mixBar(z.ids) +
      '<div class="tiles t3"><div class="tile"><b>' + st.seen + '/' + n + '</b><span>seen</span></div><div class="tile"><b>' + st.ok + '</b><span>correct</span></div><div class="tile"><b>' + (best == null ? '–' : best + '%') + '</b><span>best test</span></div></div>' +
      '<div class="foot"><button type="button" class="btn primary small" data-act="quiz" data-q="' + z.id + '" data-mode="practice">Practice</button><button type="button" class="btn small" data-act="quiz" data-q="' + z.id + '" data-mode="test">Timed test · ' + mins + ' min</button>' +
      (st.no ? '<button type="button" class="btn small ghost" data-act="quiz" data-q="' + z.id + '" data-mode="missed">Missed (' + st.no + ')</button>' : '') + '</div></article>';
  }).join('');
  return h + '</div>';
}
function mixBar(ids) {
  const mix = TOPICS.map((_, k) => [k, ids.filter(id => TOP[id] === k).length]).filter(x => x[1]);
  return '<div class="mix" title="Topic mix">' + mix.map(([k, c]) => '<i style="--c:' + tc(k) + ';width:' + (c * 100 / ids.length) + '%" title="' + esc(tname(k)) + ': ' + c + '"></i>').join('') + '</div>';
}

function timerClass(s) {
  if (!s.limit) return 'timer';
  const left = s.limit - s.secs;
  return 'timer' + (left <= 60 ? ' crit' : left <= Math.max(300, s.limit * 0.1) ? ' warn' : '');
}
const timerText = s => s.limit ? fmtTime(s.limit - s.secs) : fmtTime(s.secs);

function viewSession() {
  const s = SESS;
  if (!s) return empty('No session open', 'Pick a quiz, start an exam simulation or review your mistakes.', [['#quizzes', 'Choose a quiz', true], ['#exam', 'Exam simulation'], ['#review', 'Review']]);
  const i = s.idx, id = s.ids[i], n = s.ids.length, prac = s.kind === 'practice';
  const graded = prac && s.done[i], sel = s.ans[i];
  const answered = s.ans.filter(a => a !== null).length;
  const checked = s.done.filter(Boolean).length;
  const correct = s.ids.filter((_, j) => s.done[j] && right(s, j)).length;
  const last = i === n - 1;
  let fb = '';
  if (graded) {
    const ok = sel === Q[id].a, key = LET[s.ord[i].indexOf(Q[id].a)], r = P.q[id];
    fb = '<div class="fb ' + (ok ? 'ok' : 'bad') + '" role="status"><div class="fb-head">' + (ok ? '✓ Correct' : '✗ Not quite. The answer is ' + key) + '</div><div class="fb-body">' +
      (ok ? '' : '<p><b>' + key + '.</b> ' + esc(Q[id].o[Q[id].a]) + '</p>') + (r ? '<p class="muted">You have answered this question correctly ' + r.r + ' of ' + plural(r.n, 'time') + '.</p>' : '') + '</div></div>';
  }
  let h = '<div class="q-top"><span class="q-count">Question ' + (i + 1) + ' of ' + n + '<small>' + esc(s.label) + '</small></span><span class="spacer"></span>' +
    '<span id="timer" class="' + timerClass(s) + '" title="' + (s.limit ? 'Time left' : 'Time spent') + '">' + timerText(s) + '</span>' +
    '<div class="progress" aria-hidden="true"><i style="width:' + pct(prac ? checked : answered, n) + '%"></i></div></div>';
  h += '<div class="q-layout"><section class="qcard"><div class="q-meta">' + topicChip(id) + '<span class="q-src">' + esc(srcLabel(id, s.quiz)) + '</span></div>' +
    '<p class="q-text">' + esc(Q[id].q) + '</p>' + optsHtml(id, s.ord[i], sel, graded, true) + fb +
    '<div class="q-nav"><button type="button" class="btn" data-act="prev"' + (i ? '' : ' disabled') + '>← Previous</button>' +
    (prac && S.confirm && !graded ? '<button type="button" class="btn primary" data-act="check"' + (sel === null ? ' disabled' : '') + '>Check answer</button>' : '') +
    '<button type="button" class="btn ' + (prac && S.confirm && !graded ? '' : 'primary') + '" data-act="next">' + (last ? (prac ? 'Finish' : 'Review & submit') : 'Next →') + '</button><span class="spacer"></span>' +
    (prac ? '' : '<button type="button" class="btn small" data-act="mark" aria-pressed="' + s.mk.includes(i) + '">' + (s.mk.includes(i) ? 'Marked' : 'Mark for review') + '</button>') + flagBtn(id) + '</div>' +
    '<p class="hint keys">Keys: <span class="kbd">1</span>–<span class="kbd">4</span> or <span class="kbd">A</span>–<span class="kbd">D</span> choose · <span class="kbd">Enter</span> ' + (prac && S.confirm ? 'check / next' : 'next') + ' · <span class="kbd">←</span> <span class="kbd">→</span> move · <span class="kbd">F</span> flag' + (prac ? '' : ' · <span class="kbd">M</span> mark') + '</p></section>';
  h += '<aside class="side panel"><h3>' + (prac ? 'Score so far: ' + correct + ' / ' + checked + (checked ? ' (' + pct(correct, checked) + '%)' : '') : answered + ' of ' + n + ' answered') + '</h3><div class="navgrid">' +
    s.ids.map((_, j) => {
      const c = [j === i ? 'cur' : '', prac ? (s.done[j] ? (right(s, j) ? 'ok' : 'no') : '') : (s.ans[j] !== null ? 'ans' : ''), s.mk.includes(j) ? 'mk' : ''].join(' ');
      return '<button type="button" class="' + c + '" data-act="jump" data-i="' + j + '" aria-label="Question ' + (j + 1) + '">' + (j + 1) + '</button>';
    }).join('') + '</div><div class="legend">' +
    (prac ? '<span><i style="background:var(--ok-soft);border-color:var(--ok)"></i>Correct</span><span><i style="background:var(--bad-soft);border-color:var(--bad)"></i>Missed</span>'
      : '<span><i style="background:var(--accent-soft)"></i>Answered</span><span><i style="background:var(--warn)"></i>Marked</span>') +
    '</div><div class="row gap"><button type="button" class="btn primary" style="flex:1" data-act="finish">' + (prac ? 'End session' : 'Submit') + '</button><button type="button" class="btn ghost danger small" data-act="discard">Discard</button></div></aside></div>';
  return h;
}

function viewResults() {
  const r = LAST;
  if (!r) return empty('No results yet', 'Finish a practice session, a timed test or an exam simulation to see your results here.', [['#quizzes', 'Choose a quiz', true], ['#exam', 'Exam simulation']]);
  const prac = r.kind === 'practice';
  const wrong = r.items.filter(it => it.sel !== null && it.sel !== Q[it.id].a).length;
  const open = r.total - r.answered;
  const color = prac ? 'var(--accent)' : r.pass ? 'var(--ok)' : 'var(--bad)';
  const byT = TOPICS.map((_, k) => { const its = r.items.filter(it => TOP[it.id] === k); return { k, n: its.length, ok: its.filter(it => it.sel === Q[it.id].a).length }; }).filter(x => x.n).sort((a, b) => a.ok / a.n - b.ok / b.n);
  let h = '<div class="page-head"><div><h1>Results</h1><p>' + esc(r.label) + ' · ' + esc(fmtDate(r.at)) + (r.timeUp ? ' · submitted automatically when time ran out' : '') + '</p></div></div>';
  h += '<section class="panel"><div class="score">' + ring(r.score, color) + '<div style="flex:1;min-width:220px">' +
    (prac ? '<div class="verdict">' + r.correct + ' of ' + r.total + ' correct</div>' : '<div class="verdict ' + (r.pass ? 'pass' : 'fail') + '">' + (r.pass ? 'Pass' : 'Below the pass mark') + '</div>') +
    '<p class="muted">' + (prac ? 'Practice session of ' + plural(r.total, 'checked answer') + '.' : r.correct + ' of ' + r.total + ' correct. Pass mark ' + r.passMark + '%.') + '</p>' +
    '<div class="row"><button type="button" class="btn primary" data-act="pool" data-k="retry"' + (wrong + open ? '' : ' disabled') + '>Practise the ' + (wrong + open) + (wrong + open === 1 ? ' miss' : ' misses') + '</button><button type="button" class="btn" data-act="pool" data-k="retake">Retake</button><a class="btn ghost" href="#quizzes">All quizzes</a></div></div></div>' +
    '<div class="tiles gap"><div class="tile"><b>' + r.correct + '</b><span>correct</span></div><div class="tile"><b>' + wrong + '</b><span>wrong</span></div>' +
    (prac ? '' : '<div class="tile"><b>' + open + '</b><span>unanswered</span></div>') + '<div class="tile"><b>' + fmtTime(r.secs) + '</b><span>' + (r.limit ? 'of ' + fmtTime(r.limit) + ' used' : 'time spent') + '</span></div></div></section>';
  h += '<section class="panel gap"><h2>By topic, weakest first</h2>' + topicTable(byT, 'Correct') + '</section>';
  const tabs = [['all', 'All', r.items.length], ['wrong', 'Wrong', wrong]].concat(prac ? [] : [['open', 'Unanswered', open], ['marked', 'Marked', r.items.filter(it => it.mk).length]]);
  const f = tabs.some(t => t[0] === UI.rf) ? UI.rf : 'all';
  const show = r.items.map((it, i) => [it, i]).filter(([it]) => f === 'all' || (f === 'wrong' && it.sel !== null && it.sel !== Q[it.id].a) || (f === 'open' && it.sel === null) || (f === 'marked' && it.mk));
  h += '<section class="panel gap"><div class="row" style="margin-bottom:12px"><h2 style="margin:0">Answers</h2><span class="spacer"></span><div class="tabs">' +
    tabs.map(([k, l, c]) => '<button type="button" data-act="rf" data-f="' + k + '" aria-pressed="' + (k === f) + '">' + l + ' (' + c + ')</button>').join('') + '</div></div>' +
    (show.length ? show.map(([it, i]) => {
      const ok = it.sel === Q[it.id].a;
      const chip = it.sel === null ? '<span class="st new">Unanswered</span>' : ok ? '<span class="st ok">Correct</span>' : '<span class="st no">Wrong</span>';
      return rvItem('Q' + (i + 1), it.id, '<div class="q-meta">' + topicChip(it.id) + '<span class="q-src">' + esc(srcLabel(it.id, r.quiz)) + '</span><span class="spacer"></span>' + flagBtn(it.id) + '</div>' + optsHtml(it.id, it.ord, it.sel, true, false), chip + (it.mk ? '<span class="st fl">Marked</span>' : ''));
    }).join('') : '<p class="muted">Nothing in this group.</p>') + '</section>';
  return h;
}

function viewExam() {
  const exams = P.hist.filter(x => x.kind === 'exam').slice(-10).reverse();
  let h = '<div class="page-head"><div><h1>Exam simulation</h1><p>Questions are drawn from all ' + ALL.length + ' unique questions, in proportion to each topic’s share of the bank. No feedback until you submit; you can move back and forth and mark questions to revisit.</p></div></div>';
  if (SESS && SESS.kind === 'exam') h += '<div class="resume"><div><b>An exam is in progress</b> <span class="muted">' + fmtTime(SESS.limit - SESS.secs) + ' left.</span></div><span class="spacer"></span><a class="btn primary small" href="#session">Resume exam</a></div>';
  h += '<div class="grid g2"><section class="panel"><h2>Set up</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px">' +
    '<label class="field" for="s-n">Questions<input id="s-n" type="number" inputmode="numeric" min="5" max="' + ALL.length + '" value="' + S.examN + '" data-set="examN"></label>' +
    '<label class="field" for="s-min">Minutes<input id="s-min" type="number" inputmode="numeric" min="1" max="600" value="' + S.examMin + '" data-set="examMin"></label>' +
    '<label class="field" for="s-pass">Pass mark %<input id="s-pass" type="number" inputmode="numeric" min="1" max="100" value="' + S.pass + '" data-set="pass"></label></div>' +
    '<label class="field gap" for="s-pool">Which questions<select id="s-pool" data-set="examPool"><option value="all"' + (S.examPool === 'all' ? ' selected' : '') + '>Random from the whole bank</option><option value="weak"' + (S.examPool === 'weak' ? ' selected' : '') + '>Missed and unseen first</option></select></label>' +
    '<div class="row gap"><button type="button" class="btn primary" data-act="exam">Start exam · ' + S.examN + ' questions, ' + S.examMin + ' min</button></div></section>' +
    '<section class="panel"><h2>About the real exam</h2><p>Reports from December 2026 describe 70 questions, of which 60 are scored, in 120 minutes, with a scaled passing score of 720 on a 100–1,000 scale. The defaults here copy that format; the 72% pass mark is only a rough equivalent, since the scaled score has no published conversion.</p><p class="muted" style="font-size:14px">Check Anthropic’s official exam guide before you rely on these figures.</p></section></div>';
  h += '<section class="panel gap"><h2>Past exams</h2>' + (exams.length ? '<div class="scroll"><table class="dtable"><thead><tr><th>Date</th><th>Score</th><th>Result</th><th>Time</th></tr></thead><tbody>' +
    exams.map(x => '<tr><td>' + esc(fmtDate(x.at)) + '</td><td class="n">' + x.correct + ' / ' + x.total + ' (' + x.score + '%)</td><td><span class="st ' + (x.pass ? 'ok' : 'no') + '">' + (x.pass ? 'Pass' : 'Fail') + '</span></td><td class="n">' + fmtTime(x.secs) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted">No exams taken yet.</p>') + '</section>';
  return h;
}

function browseIds() {
  const terms = UI.bq.toLowerCase().split(/\s+/).filter(Boolean);
  const ids = UI.bquiz === 'all' ? ALL : (QZ[UI.bquiz] ? QZ[UI.bquiz].ids : []);
  return ids.filter(id => {
    if (UI.btopic !== 'all' && TOP[id] !== +UI.btopic) return false;
    if (UI.bstatus === 'flag' ? !isFlag(id) : UI.bstatus !== 'all' && status(id) !== UI.bstatus) return false;
    if (!terms.length) return true;
    const t = (Q[id].q + ' ' + Q[id].o.join(' ')).toLowerCase();
    return terms.every(w => t.includes(w));
  });
}
function hl(text) {
  const terms = UI.bq.trim().split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms.length) return esc(text);
  return String(text).split(new RegExp('(' + terms.join('|') + ')', 'gi')).map((p, i) => i % 2 ? '<mark>' + esc(p) + '</mark>' : esc(p)).join('');
}
function browseResults() {
  const ids = browseIds(), shown = ids.slice(0, UI.bshown);
  return '<div class="row" style="margin:14px 0"><b>' + plural(ids.length, 'question') + '</b><span class="spacer"></span><button type="button" class="btn small primary" data-act="pool" data-k="browse"' + (ids.length ? '' : ' disabled') + '>Practise these</button></div>' +
    shown.map(id => {
      const r = P.q[id], src = (SRC[id] || []).map(([z, n]) => 'Quiz ' + z + ' · Q' + n).join(', ');
      return '<details class="rv"><summary><span class="num">' + (SRC[id] ? 'Quiz ' + SRC[id][0][0] : '') + '</span><span class="txt">' + hl(Q[id].q) + '<div>' + topicChip(id) + stChip(id) + (isFlag(id) ? '<span class="st fl">Flagged</span>' : '') + '</div></span><span aria-hidden="true" class="muted">▾</span></summary>' +
        '<div class="qcard"><div class="q-meta"><span class="q-src">In ' + esc(src) + '</span><span class="spacer"></span>' + flagBtn(id) + '</div>' + optsHtml(id, range(Q[id].o.length), undefined, true, false) +
        '<p class="hint">' + (r ? 'Answered ' + plural(r.n, 'time') + ', correct ' + r.r + '. Last try ' + (r.l ? 'correct' : 'wrong') + '.' : 'Not answered yet.') + '</p></div></details>';
    }).join('') +
    (ids.length > shown.length ? '<div class="row gap" style="justify-content:center"><button type="button" class="btn" data-act="more">Show ' + Math.min(40, ids.length - shown.length) + ' more</button></div>' : '');
}
function viewBrowse() {
  const sel = (id, key, opts) => '<select id="' + id + '" data-bf="' + key + '">' + opts.map(([v, l]) => '<option value="' + v + '"' + (String(UI[key]) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
  return '<div class="page-head"><div><h1>Browse questions</h1><p>Search every question with its answer. Questions that appear in more than one quiz are listed once.</p></div></div>' +
    '<section class="panel"><div class="filters"><label class="field" for="bq">Search<input id="bq" type="search" placeholder="e.g. prompt caching" value="' + esc(UI.bq) + '" autocomplete="off"></label>' +
    '<label class="field" for="bquiz">Quiz' + sel('bquiz', 'bquiz', [['all', 'All quizzes']].concat(QUIZZES.map(z => [z.id, 'Quiz ' + z.id]))) + '</label>' +
    '<label class="field" for="btopic">Topic' + sel('btopic', 'btopic', [['all', 'All topics']].concat(TOPICS.map((t, k) => [k, t[0]]))) + '</label>' +
    '<label class="field" for="bstatus">Status' + sel('bstatus', 'bstatus', [['all', 'Any'], ['new', 'Not seen'], ['ok', 'Correct last time'], ['no', 'Missed last time'], ['flag', 'Flagged']]) + '</label></div>' +
    '<div id="bres">' + browseResults() + '</div></section>';
}

function viewReview() {
  const st = setStats(ALL), fl = P.flags.filter(id => Q[id]).length, wk = weakestTopic();
  const card = (title, text, k, n, lead) => '<button type="button" class="mode' + (lead ? ' lead' : '') + '" data-act="pool" data-k="' + k + '"' + (n ? '' : ' disabled') + '><h3>' + title + '</h3><p class="muted">' + text + '</p></button>';
  const missed = ALL.filter(id => status(id) === 'no');
  return '<div class="page-head"><div><h1>Review</h1><p>Go back over what you got wrong, what you flagged and what you have not seen yet.</p></div></div>' +
    '<section class="modes" style="margin-top:0">' +
    card('Smart review', '20 questions: missed first, then unseen, then the ones you got right longest ago.', 'smart', 1, true) +
    card('Missed last time', st.no ? plural(st.no, 'question') + ' to put right.' : 'Nothing missed yet.', 'missed', st.no) +
    card('Flagged', fl ? plural(fl, 'question') + ' you flagged.' : 'Flag questions during a session to collect them here.', 'flagged', fl) +
    card('Weakest topic', wk >= 0 ? esc(tname(wk)) + ': 20 questions, missed and unseen first.' : 'Answer a few questions first.', 'weak', wk >= 0 ? 1 : 0) +
    '</section><div class="row gap"><button type="button" class="btn" data-act="pool" data-k="new"' + (st.n - st.seen ? '' : ' disabled') + '>20 unseen questions (' + (st.n - st.seen) + ' left)</button></div>' +
    '<section class="panel gap"><h2>Questions you missed last time</h2>' + (missed.length ? missed.map(id => rvItem((SRC[id] || [[0]])[0][0] ? 'Quiz ' + SRC[id][0][0] : '', id, '<div class="q-meta">' + topicChip(id) + '<span class="q-src">' + esc(srcLabel(id)) + '</span><span class="spacer"></span>' + flagBtn(id) + '</div>' + optsHtml(id, range(Q[id].o.length), undefined, true, false), topicChip(id) + '<span class="st no">Missed ' + (P.q[id].n - P.q[id].r) + '×</span>')).join('') : '<p class="muted">No missed questions. Nice.</p>') + '</section>';
}

function viewStats() {
  const st = setStats(ALL), at = attempts(), time = P.hist.reduce((a, x) => a + (x.secs || 0), 0);
  const tRows = TOPICS.map((_, k) => { const s = setStats(topicIds(k)); return { k, n: s.n, ok: s.ok, seen: s.seen }; }).filter(x => x.n);
  const most = ALL.filter(id => P.q[id] && P.q[id].n > P.q[id].r).sort((a, b) => (P.q[b].n - P.q[b].r) - (P.q[a].n - P.q[a].r)).slice(0, 10);
  const hist = P.hist.slice(-12).reverse();
  let h = '<div class="page-head"><div><h1>Statistics</h1><p>Counts use your latest answer to each question unless they say otherwise.</p></div></div>';
  h += '<div class="tiles"><div class="tile"><b>' + st.seen + ' / ' + st.n + '</b><span>questions seen</span></div><div class="tile"><b>' + st.ok + '</b><span>correct on latest try</span></div><div class="tile"><b>' + st.no + '</b><span>missed on latest try</span></div>' +
    '<div class="tile"><b>' + (at.n ? pct(at.r, at.n) + '%' : '–') + '</b><span>accuracy over ' + plural(at.n, 'attempt') + '</span></div><div class="tile"><b>' + P.hist.length + '</b><span>sessions finished</span></div><div class="tile"><b>' + fmtTime(time) + '</b><span>time in sessions</span></div></div>';
  h += '<section class="panel gap chart"><div class="row" style="margin-bottom:8px"><h2 style="margin:0">Score per session</h2><span class="spacer"></span><span class="legend" style="margin:0">' +
    Object.keys(KIND).map(k => '<span><i style="background:' + KIND_C[k] + ';border-color:' + KIND_C[k] + '"></i>' + KIND[k] + '</span>').join('') + '<span>– – pass mark ' + S.pass + '%</span></span></div><svg id="trend" role="img" aria-label="Score of your last 30 sessions"></svg></section>';
  h += '<div class="grid g2 gap"><section class="panel"><h2>By topic</h2>' + topicTable(tRows, 'Correct') + '<p class="hint">Topics are assigned automatically from keywords in each question.</p></section>' +
    '<section class="panel"><h2>By quiz</h2><div class="scroll"><table class="dtable"><thead><tr><th>Quiz</th><th>Seen</th><th>Correct</th><th>Best test</th></tr></thead><tbody>' +
    QUIZZES.map(z => { const s = setStats(z.ids), b = bestScore(z.id, 'test'); return '<tr><td><a href="#quizzes">Quiz ' + z.id + '</a></td><td class="n">' + s.seen + ' / ' + s.n + '</td><td class="n">' + pct(s.ok, s.n) + '%</td><td class="n">' + (b == null ? '–' : b + '%') + '</td></tr>'; }).join('') + '</tbody></table></div></section></div>';
  h += '<div class="grid g2 gap"><section class="panel"><h2>Missed most often</h2>' + (most.length ? most.map(id => rvItem('', id, optsHtml(id, range(Q[id].o.length), undefined, true, false), topicChip(id) + '<span class="st no">Missed ' + (P.q[id].n - P.q[id].r) + ' of ' + P.q[id].n + '</span>')).join('') : '<p class="muted">Nothing missed yet.</p>') + '</section>' +
    '<section class="panel"><h2>Recent sessions</h2>' + (hist.length ? '<div class="scroll"><table class="dtable"><thead><tr><th>Session</th><th>Score</th><th>When</th></tr></thead><tbody>' +
      hist.map(x => '<tr><td>' + esc(x.label) + '</td><td class="n">' + x.correct + '/' + x.total + ' (' + x.score + '%)</td><td class="n">' + esc(fmtDate(x.at)) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted">No sessions finished yet.</p>') + '</section></div>';
  return h;
}

function viewOptions() {
  const sw = (k, label, hint) => '<label class="switch" for="o-' + k + '"><input id="o-' + k + '" type="checkbox" data-set="' + k + '"' + (S[k] ? ' checked' : '') + '><span>' + label + (hint ? '<br><span class="hint">' + hint + '</span>' : '') + '</span></label>';
  return '<div class="page-head"><div><h1>Options</h1><p>Settings and progress are saved in this browser.</p></div></div><div class="grid g2">' +
    '<section class="panel"><h2>Practice</h2>' + sw('shuffleOpts', 'Shuffle answer options', 'Stops you learning answers by their letter.') + sw('shuffleQs', 'Shuffle question order in quizzes') + sw('confirm', 'Check answers with a button', 'Off: an answer is graded as soon as you pick it.') +
    '<h2 class="gap">Exam and timed tests</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px">' +
    '<label class="field" for="o-n">Exam questions<input id="o-n" type="number" min="5" max="' + ALL.length + '" value="' + S.examN + '" data-set="examN"></label>' +
    '<label class="field" for="o-min">Exam minutes<input id="o-min" type="number" min="1" max="600" value="' + S.examMin + '" data-set="examMin"></label>' +
    '<label class="field" for="o-pass">Pass mark %<input id="o-pass" type="number" min="1" max="100" value="' + S.pass + '" data-set="pass"></label></div>' +
    '<p class="hint">A timed quiz gets the same time per question as the exam.</p></section>' +
    '<section class="panel"><h2>Your progress</h2><p class="muted" style="margin-top:0">Copy your progress to move it to another browser or device, then paste it there and select Import.</p>' +
    '<textarea id="io" aria-label="Progress data" placeholder="Progress data appears here, or paste it here to import"></textarea>' +
    '<div class="row gap"><button type="button" class="btn" data-act="export">Copy progress</button><button type="button" class="btn" data-act="import">Import</button><span class="spacer"></span><button type="button" class="btn danger" data-act="reset">Reset all progress</button></div>' +
    '<h2 class="gap">Question bank</h2><p class="muted" style="margin:0">' + QUIZZES.length + ' quizzes, ' + ALL.length + ' unique questions, built ' + esc(B.generated || '') + '. To add or change questions, edit the files in questions-DEV and run update-questions.ps1 again.</p></section></div>';
}

const VIEWS = { home: viewHome, quizzes: viewQuizzes, session: viewSession, results: viewResults, exam: viewExam, browse: viewBrowse, review: viewReview, stats: viewStats, options: viewOptions };

/* ---------- chart ---------- */
let chartRO = null;
function drawChart() {
  const svg = $('#trend'); if (!svg) return;
  const data = P.hist.slice(-30);
  const w = svg.clientWidth || 600, h = 220, l = 36, r = 12, t = 12, b = 24;
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  if (!data.length) { svg.innerHTML = '<text x="' + w / 2 + '" y="' + h / 2 + '" text-anchor="middle" style="font-size:14px">Finish a session to see your scores here</text>'; return; }
  const x = i => data.length === 1 ? (l + w - r) / 2 : l + i * (w - l - r) / (data.length - 1);
  const y = v => t + (100 - v) * (h - t - b) / 100;
  let g = [0, 50, 100].map(v => '<line x1="' + l + '" x2="' + (w - r) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(--line)"/><text x="' + (l - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '%</text>').join('');
  g += '<line x1="' + l + '" x2="' + (w - r) + '" y1="' + y(S.pass) + '" y2="' + y(S.pass) + '" stroke="var(--warn)" stroke-dasharray="5 4"/>';
  g += '<polyline fill="none" stroke="var(--muted)" stroke-width="1.5" points="' + data.map((d, i) => x(i) + ',' + y(d.score)).join(' ') + '"/>';
  g += data.map((d, i) => '<circle cx="' + x(i) + '" cy="' + y(d.score) + '" r="5" fill="' + KIND_C[d.kind] + '"><title>' + esc(d.label) + ': ' + d.score + '%</title></circle>').join('');
  g += '<text x="' + l + '" y="' + (h - 6) + '">' + esc(fmtDate(data[0].at)) + '</text>' + (data.length > 1 ? '<text x="' + (w - r) + '" y="' + (h - 6) + '" text-anchor="end">' + esc(fmtDate(data[data.length - 1].at)) + '</text>' : '');
  svg.innerHTML = g;
}

/* ---------- rendering ---------- */
const route = () => { const h = location.hash.slice(1); return VIEWS[h] ? h : 'home'; };
function go(r) { if (route() === r) render(); else location.hash = r; }
function render(keep) {
  const r = route(), y = window.scrollY;
  document.querySelectorAll('.nav a').forEach(a => {
    if (a.dataset.r === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    if (a.dataset.r === 'session') a.innerHTML = 'Session' + (SESS ? '<span class="live" aria-label="(open)"></span>' : '');
  });
  if (chartRO) { chartRO.disconnect(); chartRO = null; }
  view.innerHTML = VIEWS[r]();
  if (r === 'stats') { drawChart(); chartRO = new ResizeObserver(drawChart); chartRO.observe($('#trend')); }
  window.scrollTo(0, keep ? y : 0);
  /* Long sessions: scroll the question grid (not the page) so the current number is visible. */
  const grid = $('.navgrid'), cur = $('.navgrid .cur');
  if (grid && cur) grid.scrollTop += cur.getBoundingClientRect().top - grid.getBoundingClientRect().top - grid.clientHeight / 2 + cur.clientHeight / 2;
}

/* ---------- dialog + toast ---------- */
let dlgOk = null;
function confirmBox(title, bodyHtml, okLabel, onOk, danger) {
  const d = $('#dlg');
  d.innerHTML = '<div class="dlg"><h2>' + esc(title) + '</h2><p>' + bodyHtml + '</p><div class="row"><button type="button" class="btn" data-act="dlg" data-v="">Cancel</button><button type="button" class="btn ' + (danger ? 'danger' : 'primary') + '" data-act="dlg" data-v="ok">' + esc(okLabel) + '</button></div></div>';
  dlgOk = onOk;
  if (d.showModal) d.showModal(); else if (onOk) onOk();
}
let toastTimer = 0;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ---------- events ---------- */
const ACT = {
  pick: el => choose(+el.dataset.o),
  check: () => { grade(SESS.idx); saveSess(); render(true); },
  next: () => { if (SESS.kind === 'practice' && S.confirm && !SESS.done[SESS.idx] && SESS.ans[SESS.idx] !== null) { grade(SESS.idx); saveSess(); render(true); } else move(1); },
  prev: () => move(-1),
  jump: el => { SESS.idx = +el.dataset.i; saveSess(); render(); },
  mark: () => { const s = SESS, i = s.mk.indexOf(s.idx); if (i >= 0) s.mk.splice(i, 1); else s.mk.push(s.idx); saveSess(); render(true); },
  flag: el => {
    const id = el.dataset.id, i = P.flags.indexOf(id);
    if (i >= 0) P.flags.splice(i, 1); else P.flags.push(id);
    saveP();
    document.querySelectorAll('[data-act="flag"][data-id="' + id + '"]').forEach(b => { b.setAttribute('aria-pressed', isFlag(id)); b.textContent = isFlag(id) ? 'Flagged' : 'Flag for review'; });
  },
  finish: () => askFinish(),
  discard: () => confirmBox('Discard this session?', SESS.kind === 'practice' ? 'Answers you already checked stay in your statistics.' : 'Your answers will not be graded or saved.', 'Discard', () => { SESS = null; saveSess(); go('home'); }, true),
  quiz: el => startQuiz(+el.dataset.q, el.dataset.mode),
  all: el => startAll(el.dataset.order),
  exam: () => startExam(),
  pool: el => pool(el.dataset.k, el.dataset.arg),
  rf: el => { UI.rf = el.dataset.f; render(true); },
  more: () => { UI.bshown += 40; $('#bres').innerHTML = browseResults(); },
  dlg: el => { const d = $('#dlg'), ok = el.dataset.v === 'ok', fn = dlgOk; dlgOk = null; d.close(); if (ok && fn) fn(); },
  export: () => {
    const ta = $('#io'); ta.value = JSON.stringify({ app: 'ccdvf', v: 1, progress: P, settings: S });
    ta.select();
    const ok = () => toast('Progress copied. Paste it into Import on the other device.');
    try { navigator.clipboard.writeText(ta.value).then(ok, () => toast('Copy the selected text with Ctrl+C.')); } catch (e) { toast('Copy the selected text with Ctrl+C.'); }
  },
  import: () => {
    let d;
    try { d = JSON.parse($('#io').value); } catch (e) { return toast('That text is not valid progress data.'); }
    if (!d || !d.progress || typeof d.progress.q !== 'object') return toast('That text is not valid progress data.');
    confirmBox('Replace your progress?', 'The imported data replaces the progress saved in this browser.', 'Import', () => {
      P = { q: d.progress.q, flags: d.progress.flags || [], hist: d.progress.hist || [] };
      if (d.settings) S = Object.assign({}, DEF, d.settings);
      saveP(); saveS(); render(); toast('Progress imported.');
    }, true);
  },
  reset: () => confirmBox('Reset all progress?', 'This deletes your answers, flags and session history from this browser. It cannot be undone.', 'Reset everything', () => {
    P = { q: {}, flags: [], hist: [] }; SESS = null; LAST = null;
    saveP(); saveSess(); store.del(K.last); render(); toast('Progress reset.');
  }, true)
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.bf) { UI[el.dataset.bf] = el.value; UI.bshown = 40; $('#bres').innerHTML = browseResults(); return; }
  const k = el.dataset.set; if (!k) return;
  if (el.type === 'checkbox') S[k] = el.checked;
  else if (el.tagName === 'SELECT') S[k] = el.value;
  else { const [lo, hi] = LIMITS[k]; S[k] = Math.min(hi, Math.max(lo, Math.round(+el.value) || DEF[k])); el.value = S[k]; }
  saveS();
  if (route() === 'exam') render(true); else toast('Saved');
});
document.addEventListener('input', e => {
  if (e.target.id !== 'bq') return;
  UI.bq = e.target.value; UI.bshown = 40;
  $('#bres').innerHTML = browseResults();
});
document.addEventListener('keydown', e => {
  const s = SESS;
  if (route() !== 'session' || !s || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest('input,textarea,select') || $('#dlg').open) return;
  const k = e.key.toLowerCase(), i = s.idx, n = s.ord[i].length;
  let p = '12345678'.indexOf(k); if (p < 0) p = 'abcdefgh'.indexOf(k);
  if (k.length === 1 && p >= 0 && p < n) { e.preventDefault(); choose(s.ord[i][p]); }
  else if (k === 'enter' && !e.target.closest('button,a')) { e.preventDefault(); ACT.next(); }
  else if (k === 'arrowright') { e.preventDefault(); move(1); }
  else if (k === 'arrowleft') { e.preventDefault(); move(-1); }
  else if (k === 'f') { const b = $('[data-act="flag"]'); if (b) ACT.flag(b); }
  else if (k === 'm' && s.kind !== 'practice') ACT.mark();
});
window.addEventListener('hashchange', () => render());
window.addEventListener('pagehide', saveSess);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveSess(); });

/* The clock runs while the session page is open. */
let tick = 0;
setInterval(() => {
  const s = SESS;
  if (!s || route() !== 'session') return;
  s.secs++;
  if (++tick % 5 === 0) saveSess();
  const el = $('#timer');
  if (el) { el.textContent = timerText(s); el.className = timerClass(s); }
  if (s.limit && s.secs >= s.limit) { toast('Time is up. Your answers were submitted.'); finish(true); }
}, 1000);

render();
}
}
