(() => {
'use strict';

/* ---------- utilities ---------- */
const app = document.getElementById('app');
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const range = n => Array.from({ length: n }, (_, i) => i);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (c, t) => t ? Math.round(c * 100 / t) : 0;
const num = n => Number(n).toLocaleString('en-US');
const plural = (n, w) => num(n) + ' ' + w + (n === 1 ? '' : 's');
const fmtTime = sec => { sec = Math.max(0, Math.floor(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const fmtDate = t => { try { return new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
const listAnd = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const LET = 'ABCDEFGH';
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } }
};
const keysOf = e => ({ p: e.key + '.progress.v1', s: e.key + '.settings.v1', sess: e.key + '.session.v1', last: e.key + '.last.v1' });
const KIND = { practice: 'Practice', test: 'Timed test', exam: 'Exam simulation' };

const BANKS = window.QUIZ_BANKS || {};
const EXAMS = Object.values(window.EXAMS).filter(e => BANKS[e.id]);
if (!EXAMS.length) {
  app.innerHTML = '<main class="page"><h1>No questions found</h1><p>The files in website/data are missing. Run <code>python3 update-questions.py</code> in the project folder, then reload this page.</p></main>';
  return;
}
/* a question's answer is always a list here; a few Architect questions have two or three */
EXAMS.forEach(e => Object.values(BANKS[e.id].questions).forEach(q => { q.a = [].concat(q.a); }));

/* ---------- the open exam ---------- */
let X = null;                            /* entry from exams.js */
let Q, ALL, QUIZZES, QZ, SRC, SCEN;      /* question bank */
let TOPICS, TOP, SHARE;                  /* topics, topic of each question, share of an exam */
let K, S, P, SESS, LAST, UI;             /* storage keys, settings, progress, open session, last result, view state */
let LIMITS;

const readProgress = key => {
  const p = store.get(key, null);
  if (!p || typeof p.q !== 'object' || !p.q) return { q: {}, flags: [], hist: [] };
  return { q: p.q, flags: Array.isArray(p.flags) ? p.flags : [], hist: Array.isArray(p.hist) ? p.hist : [] };
};
/* Sessions saved by earlier versions hold one number per answer instead of a list. */
const asList = v => v == null || (Array.isArray(v) && !v.length) ? null : [].concat(v);
const readSession = (key, qs) => {
  const s = store.get(key, null);
  if (!s || !Array.isArray(s.ids) || !s.ids.length || !s.ids.every((id, i) => qs[id] && s.ord && s.ord[i] && s.ord[i].length === qs[id].o.length)) return null;
  s.ans = s.ans.map(asList);
  return s;
};

function openExam(id) {
  if (X && X.id === id) return;
  X = window.EXAMS[id];
  const bank = BANKS[id];
  Q = bank.questions; QUIZZES = bank.quizzes; SCEN = bank.scenarios || [];
  ALL = [...new Set(QUIZZES.flatMap(z => z.ids))];
  QZ = {}; SRC = {};
  QUIZZES.forEach((z, k) => {
    QZ[z.id] = z;
    z.ids.forEach((q, i) => (SRC[q] = SRC[q] || []).push([z.id, i + 1]));
    const set = new Set(z.ids);
    z.same = null; z.overlap = [];
    for (const y of QUIZZES.slice(0, k)) {
      const n = y.ids.filter(q => set.has(q)).length;
      if (n === z.ids.length && n === y.ids.length) { z.same = y.id; break; }
      if (n) z.overlap.push([y.id, n]);
    }
  });
  TOPICS = X.topics; TOP = {};
  const count = TOPICS.map(() => 0);
  ALL.forEach(q => { TOP[q] = X.classify(TOPICS, Q[q]); count[TOP[q]]++; });
  SHARE = TOPICS.map((t, k) => t.weight ? t.weight / 100 : count[k] / ALL.length);
  LIMITS = { examN: [5, ALL.length], examMin: [1, 600], pass: [1, 100] };

  K = keysOf(X);
  S = Object.assign({ shuffleOpts: true, shuffleQs: false, confirm: false, scenario: true }, X.settings, store.get(K.s, {}));
  P = readProgress(K.p);
  SESS = readSession(K.sess, Q);
  LAST = store.get(K.last, null);
  if (LAST && !(Array.isArray(LAST.items) && LAST.items.every(it => Q[it.id]))) LAST = null;
  if (LAST) LAST.items.forEach(it => { it.sel = asList(it.sel); });
  UI = { bq: '', bquiz: 'all', btopic: 'all', bscen: 'all', bstatus: 'all', bshown: 40, rf: 'all', page: null };
}
const saveP = () => store.set(K.p, P);
const saveS = () => store.set(K.s, S);
const saveSess = () => { if (!X) return; if (SESS) store.set(K.sess, SESS); else store.del(K.sess); };

/* ---------- answers and progress ---------- */
const need = id => Q[id].a.length;
const isRight = (id, sel) => !!sel && sel.length === need(id) && sel.every(o => Q[id].a.includes(o));
const isFull = (id, sel) => !!sel && sel.length === need(id);
const statusIn = (p, id) => !p.q[id] ? 'new' : p.q[id].l ? 'ok' : 'no';
const status = id => statusIn(P, id);
const isFlag = id => P.flags.includes(id);
function record(id, ok) {
  const r = P.q[id] || (P.q[id] = { n: 0, r: 0, l: 0, t: 0 });
  r.n++; if (ok) r.r++; r.l = ok ? 1 : 0; r.t = Date.now();
}
function tally(ids, p = P) {
  let seen = 0, ok = 0;
  ids.forEach(id => { const r = p.q[id]; if (r) { seen++; if (r.l) ok++; } });
  return { n: ids.length, seen, ok, no: seen - ok };
}
function attempts() {
  let n = 0, r = 0;
  Object.values(P.q).forEach(x => { n += x.n; r += x.r; });
  return { n, r };
}
const topicIds = k => ALL.filter(id => TOP[id] === k);
const weight = id => { const s = status(id); return s === 'no' ? 0 : s === 'new' ? 1 : 2 + P.q[id].t / 1e13; };
/* Random order, or with prefer: missed first, then unseen, then the longest-ago correct ones. */
const orderIds = (ids, prefer) => { const s = shuffle(ids); return prefer ? s.sort((a, b) => weight(a) - weight(b)) : s; };
function weakestTopic() {
  let best = -1, val = 2;
  TOPICS.forEach((_, k) => {
    const st = tally(topicIds(k));
    if (!st.seen) return;
    const v = st.ok / st.seen + (st.seen < 3 ? 1 : 0);
    if (v < val) { val = v; best = k; }
  });
  return best;
}
function bestTest(quiz) {
  const hs = P.hist.filter(h => h.quiz === quiz && h.kind === 'test');
  return hs.length ? Math.max(...hs.map(h => h.score)) : null;
}
function srcLabel(id, quiz) {
  const s = SRC[id] || [];
  const here = s.find(([z]) => z === quiz) || s[0];
  return here ? 'Quiz ' + here[0] + ', question ' + here[1] + (s.length > 1 ? ' (in ' + s.length + ' quizzes)' : '') : '';
}

/* ---------- sessions ---------- */
function makeSession(kind, label, ids, o = {}) {
  const order = o.shuffle ?? S.shuffleQs ? shuffle(ids) : ids.slice();
  return {
    kind, label, quiz: o.quiz ?? null, ids: order,
    ord: order.map(id => S.shuffleOpts ? shuffle(range(Q[id].o.length)) : range(Q[id].o.length)),
    ans: order.map(() => null), done: order.map(() => false), mk: [],
    idx: 0, secs: 0, limit: o.limit || 0, at: Date.now()
  };
}
function begin(sess) {
  if (!sess.ids.length) { toast('No questions match that choice yet.'); return; }
  const start = () => { SESS = sess; UI.page = null; saveSess(); go('session'); };
  const open = SESS ? SESS.ans.filter(Boolean).length : 0;
  if (!open) return start();
  const lost = SESS.kind === 'practice' ? 'Answers you already checked stay in your statistics.' : 'Its answers have not been submitted and will be lost.';
  confirmBox('Replace the open session?', '“' + esc(SESS.label) + '” is open with ' + plural(open, 'answer') + '. ' + lost, 'Start new session', start, true);
}
const practice = (label, ids) => begin(makeSession('practice', label, ids, { shuffle: false }));
function startQuiz(id, mode) {
  const z = QZ[id]; if (!z) return;
  if (mode === 'test') begin(makeSession('test', 'Quiz ' + id + ', timed test', z.ids, { quiz: id, limit: Math.max(60, Math.round(z.ids.length * S.examMin * 60 / S.examN)) }));
  else if (mode === 'missed') practice('Quiz ' + id + ', missed questions', z.ids.filter(q => status(q) === 'no'));
  else begin(makeSession('practice', 'Quiz ' + id, z.ids, { quiz: id }));
}
/* Every unique question once, in quiz order (Quiz 1 first), shuffled, or missed and unseen first. */
const ALL_ORDERS = { quiz: '', shuffled: ', shuffled', weak: ', missed and unseen first' };
function startAll(order) {
  const ids = order === 'shuffled' ? shuffle(ALL) : order === 'weak' ? orderIds(ALL, true) : ALL;
  const s = makeSession('practice', 'All ' + num(ids.length) + ' questions' + (ALL_ORDERS[order] || ''), ids, { shuffle: false });
  s.all = true;
  begin(s);
}
/* Draw n questions so that each topic ends up as close as possible to its share of the exam.
   `taken` counts what earlier draws for the same exam already used per topic. */
function draw(ids, n, total, taken, prefer) {
  const left = TOPICS.map((_, k) => orderIds(ids.filter(id => TOP[id] === k), prefer)), out = [];
  while (out.length < n) {
    let best = -1, gap = -Infinity;
    left.forEach((g, k) => { const d = SHARE[k] * total - taken[k]; if (g.length && d > gap) { gap = d; best = k; } });
    if (best < 0) break;
    out.push(left[best].shift()); taken[best]++;
  }
  return out;
}
function startExam() {
  const n = Math.min(S.examN, ALL.length), taken = TOPICS.map(() => 0), opt = { limit: S.examMin * 60, shuffle: false };
  let ids = [];
  if (S.examPool === 'scenarios' && SCEN.length) {
    /* four scenarios, one after the other, with an equal number of questions each */
    const four = shuffle(range(SCEN.length)).slice(0, 4);
    four.forEach((sc, i) => {
      const part = Math.floor(n / four.length) + (i < n % four.length ? 1 : 0);
      ids.push(...shuffle(draw(ALL.filter(id => Q[id].s === sc), part, n, taken, false)));
    });
  } else ids = shuffle(draw(ALL, n, n, taken, S.examPool === 'weak'));
  begin(makeSession('exam', 'Exam simulation, ' + plural(ids.length, 'question'), ids, opt));
}
function pool(key, arg) {
  const k = key === 'weak' ? weakestTopic() : +arg;
  switch (key) {
    case 'missed': return practice('Missed questions', ALL.filter(id => status(id) === 'no'));
    case 'flagged': return practice('Flagged questions', P.flags.filter(id => Q[id]));
    case 'new': return practice('20 new questions', shuffle(ALL.filter(id => status(id) === 'new')).slice(0, 20));
    case 'smart': return practice('Smart review', orderIds(ALL, true).slice(0, 20));
    case 'quick': return practice('Quick 10', shuffle(ALL).slice(0, 10));
    case 'weak': case 'topic':
      if (k < 0) return toast('Answer a few questions first.');
      return practice(TOPICS[k].name, orderIds(topicIds(k), true).slice(0, 20));
    case 'browse': return practice('Selection from Browse', browseIds());
    case 'retry': return LAST && practice('Retry: ' + LAST.label.replace(/^Retry: /, ''), LAST.items.filter(it => !isRight(it.id, it.sel)).map(it => it.id));
    case 'retake': return LAST && begin(makeSession(LAST.kind, LAST.label, LAST.items.map(it => it.id), { quiz: LAST.quiz, limit: LAST.limit, shuffle: LAST.kind === 'exam' && S.examPool !== 'scenarios' }));
  }
}
const needsCheck = i => SESS.kind === 'practice' && !SESS.done[i] && (S.confirm || need(SESS.ids[i]) > 1);
let justPicked = -1;
function choose(o) {
  const s = SESS, i = s.idx, n = need(s.ids[i]);
  if (s.kind === 'practice' && s.done[i]) return;
  const sel = s.ans[i] || [];
  if (n === 1) s.ans[i] = [o];
  else if (sel.includes(o)) s.ans[i] = asList(sel.filter(x => x !== o));
  else if (sel.length < n) s.ans[i] = [...sel, o];
  else return toast('You can choose ' + n + ' answers. Clear one to change your choice.');
  justPicked = s.ans[i] && s.ans[i].includes(o) ? o : -1;
  if (s.kind === 'practice' && !needsCheck(i)) grade(i);
  saveSess(); render(true); showVerdict();
  justPicked = -1;
}
/* On a long question the verdict can end up below the window. */
function showVerdict() {
  const v = $('.verdict');
  if (v) v.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function grade(i) {
  const s = SESS, id = s.ids[i];
  if (s.done[i] || !isFull(id, s.ans[i])) return;
  s.done[i] = true; record(id, isRight(id, s.ans[i])); saveP();
}
function move(d) {
  const s = SESS, n = s.ids.length;
  if (s.idx + d >= n) return askFinish();
  jump(Math.max(0, s.idx + d));
}
function jump(i) { SESS.idx = i; UI.page = null; saveSess(); render(); }
function askFinish() {
  const s = SESS; if (!s) return;
  if (s.kind === 'practice') {
    const d = s.done.filter(Boolean).length;
    return confirmBox('End this practice session?', d ? 'You checked ' + plural(d, 'answer') + '. You will see your score and can retry the ones you missed.' : 'Nothing has been checked yet, so the session will simply close.', 'End session', () => finish(false));
  }
  const open = s.ids.filter((id, i) => !isFull(id, s.ans[i])).length;
  confirmBox('Submit ' + (s.kind === 'exam' ? 'the exam' : 'this test') + '?', open ? plural(open, 'question') + ' without a complete answer. They count as wrong.' : 'Every question is answered. You cannot change answers after submitting.', 'Submit', () => finish(false), open > 0);
}
function finish(timeUp) {
  const s = SESS; if (!s) return;
  const prac = s.kind === 'practice';
  let items = s.ids.map((id, i) => ({ id, ord: s.ord[i], sel: s.ans[i], mk: s.mk.includes(i), ok: s.done[i] }));
  if (prac) items = items.filter(it => it.ok);
  else items.forEach(it => { if (it.sel) record(it.id, isRight(it.id, it.sel)); });
  SESS = null; saveSess();
  if (!items.length) { toast('Session closed. Nothing was answered.'); go('home'); return; }
  const answered = items.filter(it => it.sel).length;
  const correct = items.filter(it => isRight(it.id, it.sel)).length;
  const total = items.length, score = pct(correct, total);
  const pass = prac ? null : correct * 100 >= S.pass * total;
  LAST = { kind: s.kind, label: s.label, quiz: s.quiz, items, answered, correct, total, score, secs: s.secs, limit: s.limit, at: Date.now(), pass, passMark: S.pass, timeUp: !!timeUp };
  P.hist.push({ kind: s.kind, label: s.label, quiz: s.quiz, total, correct, score, secs: s.secs, at: LAST.at, pass });
  P.hist = P.hist.slice(-300);
  saveP(); store.set(K.last, LAST);
  UI.rf = 'all';
  go('results');
}

/* ---------- shared pieces ---------- */
/* One bubble per question: outlined when new, pencilled in when right, red when missed. */
function bubbles(states, cols, label) {
  const rows = Math.ceil(states.length / cols), at = { new: '', ok: '', no: '' };
  states.forEach((s, i) => { at[s] += 'M' + (i % cols * 10 + 5) + ' ' + (Math.floor(i / cols) * 10 + 5) + 'h0'; });
  const line = (cls, d, w) => d ? '<path class="' + cls + '" d="' + d + '" stroke-width="' + w + '"/>' : '';
  return '<svg class="bubbles" viewBox="0 0 ' + cols * 10 + ' ' + rows * 10 + '" role="img" aria-label="' + esc(label) + '">' +
    line('b-ring', at.new, 7.2) + line('b-hole', at.new, 5) + line('b-ok', at.ok, 7.6) + line('b-no', at.no, 7.6) + '</svg>';
}
const tallyText = t => t.seen ? num(t.ok) + ' of ' + num(t.n) + ' right' : plural(t.n, 'question');
const bubbleMap = (ids, cols) => { const t = tally(ids); return bubbles(ids.map(status), cols, t.ok + ' right, ' + t.no + ' missed, ' + (t.n - t.seen) + ' not seen'); };
const bubbleKey = '<ul class="key"><li><i class="k-ok"></i>Right last time</li><li><i class="k-no"></i>Missed last time</li><li><i class="k-new"></i>Not seen</li></ul>';

/* Set `quoted` code, file names, flags and snake_case names in a code face. */
const CODE = /`([^`]+)`|(?<![\w&#;/.-])(--[a-z][\w-]*|[~@]?(?:\.claude\/(?:[\w*.\/-]*[\w*\/])?|[\w*.\/-]*\.(?:md|json|ya?ml|tsx?|py|env)\b)|[a-z]+(?:_[a-z0-9]+)+)/g;
const fmt = s => esc(s).replace(CODE, (m, quoted, plain) => '<code>' + (quoted || plain) + '</code>');
/* Long questions end with the sentence that asks something. Set it apart from the situation before it. */
function stem(text) {
  const paras = text.split('\n'), last = paras.pop();
  const cuts = [...last.matchAll(/[.?!:]["”’')]*\s+(?=["“‘'(]?[A-Z0-9])/g)].map(m => m.index + m[0].length)
    .filter(i => !/(e\.g|i\.e|vs|etc)\.\s+$/i.test(last.slice(0, i)) && !/^\(?(select|choose)\b/i.test(last.slice(i)));
  const cut = cuts.length ? cuts[cuts.length - 1] : 0, ask = last.slice(cut);
  if (cut && ask.includes('?')) paras.push(last.slice(0, cut).trim(), ask);
  else paras.push(last);
  return '<div class="stem">' + paras.map((p, i) => '<p' + (i === paras.length - 1 ? ' class="ask"' : '') + '>' + fmt(p) + '</p>').join('') + '</div>';
}
function scenario(id, open) {
  const sc = SCEN[Q[id].s];
  return sc ? '<details class="scenario"' + (open ? ' open' : '') + '><summary>Scenario: ' + esc(sc.name) + '</summary><p>' + esc(sc.text) + '</p></details>' : '';
}
/* Options with bubbles. sel undefined: show the answer only. */
function options(id, ord, sel, reveal, live) {
  const q = Q[id], many = need(id) > 1;
  return '<ul class="opts"' + (live && !reveal ? ' role="' + (many ? 'group' : 'radiogroup') + '" aria-label="Answers"' : '') + '>' + ord.map((o, k) => {
    const on = !!sel && sel.includes(o), correct = q.a.includes(o);
    let cls = on ? 'on' : '', note = '';
    if (reveal) {
      cls = correct ? (on || !sel ? 'right' : 'right unpicked') : on ? 'wrong' : 'off';
      note = correct ? (on ? 'Your answer, correct' : sel ? 'Correct answer' : 'Correct') : on ? 'Your answer' : '';
    }
    if (o === justPicked) cls += ' just';
    const inner = '<span class="bub" aria-hidden="true">' + LET[k] + '</span><span class="opt-t">' + fmt(q.o[o]) + (note ? '<small>' + note + '</small>' : '') + '</span>';
    return live && !reveal
      ? '<li role="none"><button type="button" class="opt ' + cls + '" role="' + (many ? 'checkbox' : 'radio') + '" aria-checked="' + on + '" data-act="pick" data-o="' + o + '">' + inner + '</button></li>'
      : '<li><div class="opt ' + cls + '">' + inner + '</div></li>';
  }).join('') + '</ul>';
}
const flagBtn = id => '<button type="button" class="btn small toggle" data-act="flag" data-id="' + id + '" title="Flagged questions are collected under Review" aria-pressed="' + isFlag(id) + '">' + (isFlag(id) ? 'Flagged' : 'Flag') + '</button>';
const ST = { new: 'Not seen', ok: 'Right', no: 'Missed' };
const tag = (cls, text) => '<span class="tag ' + cls + '">' + esc(text) + '</span>';
/* A question in a list, which opens to show its options. */
function item(lead, id, ord, sel, tags, text) {
  return '<details class="item"><summary><span class="item-n">' + esc(lead) + '</span><span class="item-q">' + (text || esc(Q[id].q.replace(/\n/g, ' '))) + '</span><span class="item-tags">' + tags + '</span></summary>' +
    '<div class="item-body">' + scenario(id) + options(id, ord || range(Q[id].o.length), sel, true, false) +
    '<div class="row item-foot"><span class="quiet">' + esc(TOPICS[TOP[id]].name) + '. ' + esc(srcLabel(id)) + '.</span>' + flagBtn(id) + '</div></div></details>';
}
const head = (title, text) => '<header class="head"><h1>' + esc(title) + '</h1>' + (text ? '<p>' + text + '</p>' : '') + '</header>';
const empty = (title, text, links) => head(title, esc(text)) + '<div class="row">' + links.map(([r, l, p]) => '<a class="btn ' + (p ? 'primary' : '') + '" href="' + href(r) + '">' + esc(l) + '</a>').join('') + '</div>';
const meter = v => '<span class="meter"><i style="width:' + v + '%"></i></span>';
const fact = (v, l) => '<div><dt>' + l + '</dt><dd>' + v + '</dd></div>';
const table = (heads, rows) => '<div class="scroll"><table><thead><tr>' + heads.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
const topicTable = rows => table([X.topicWord[0].toUpperCase() + X.topicWord.slice(1), 'Right', 'Score'], rows.map(r => [esc(TOPICS[r.k].name), '<span class="n">' + r.ok + ' of ' + r.n + '</span>', '<span class="n">' + meter(pct(r.ok, r.n)) + pct(r.ok, r.n) + '%</span>']));

/* ---------- theme ---------- */
/* The site follows the system until you choose. Choosing what the system already uses goes back to following it. */
const THEME_KEY = 'foundations.theme', systemDark = matchMedia('(prefers-color-scheme: dark)'), root = document.documentElement;
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches;
const THEME_ICON = {
  dark: '<path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7Z" fill="currentColor"/>',
  light: '<circle cx="10" cy="10" r="3.8" fill="currentColor"/><path d="M10 1.5v2.2M10 16.3v2.2M1.5 10h2.2M16.3 10h2.2M4 4l1.5 1.5M14.5 14.5 16 16M4 16l1.5-1.5M14.5 5.5 16 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
};
/* The button names the theme it switches to. */
function themeInner() {
  const to = isDark() ? 'light' : 'dark';
  return '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true">' + THEME_ICON[to] + '</svg><span>' + (to === 'dark' ? 'Dark' : 'Light') + ' mode</span>';
}
const themeBtn = () => '<button type="button" class="theme" data-act="theme">' + themeInner() + '</button>';
const syncTheme = () => document.querySelectorAll('.theme').forEach(b => { b.innerHTML = themeInner(); });
function toggleTheme() {
  const to = isDark() ? 'light' : 'dark';
  if ((to === 'dark') === systemDark.matches) { delete root.dataset.theme; try { localStorage.removeItem(THEME_KEY); } catch (e) { /* storage unavailable */ } }
  else { root.dataset.theme = to; try { localStorage.setItem(THEME_KEY, to); } catch (e) { /* storage unavailable */ } }
  syncTheme();
}
systemDark.addEventListener('change', syncTheme);

/* ---------- landing ---------- */
function viewLanding() {
  return '<div class="landing"><header class="land-top"><h1>Which exam are you practising for?</h1><div class="land-side"><span class="brand"><i aria-hidden="true"></i>Claude Foundations practice</span>' + themeBtn() + '</div></header><main class="halves" id="main" tabindex="-1">' +
    EXAMS.map(e => {
      const bank = BANKS[e.id], ids = [...new Set(bank.quizzes.flatMap(z => z.ids))], k = keysOf(e);
      const p = readProgress(k.p), t = tally(ids, p), open = readSession(k.sess, bank.questions);
      return '<section class="half" data-exam="' + e.id + '"><h2><span>Claude Certified</span> <b>' + e.name + '</b> <span>Foundations</span></h2>' +
        '<p class="half-blurb">' + esc(e.blurb) + '</p>' +
        '<dl class="facts">' + fact(e.format.questions + ' questions', 'Real exam') + fact(e.format.minutes + ' minutes', 'Time') + fact(e.format.pass, 'To pass') + '</dl>' +
        '<div class="half-act"><a class="btn primary big" href="#' + e.id + '/home">Practise for ' + e.name + '</a>' +
        (open ? '<a class="btn big" href="#' + e.id + '/session">Resume ' + esc(open.label) + '</a>' : '') + '</div>' +
        '<figure>' + bubbles(ids.map(id => statusIn(p, id)), 50, t.ok + ' of ' + t.n + ' questions answered correctly') +
        '<figcaption>' + (t.seen ? num(t.ok) + ' of ' + num(t.n) + ' questions right on your latest try, ' + num(t.no) + ' missed' : num(t.n) + ' practice questions, one bubble each') + '</figcaption></figure></section>';
    }).join('') + '</main><footer class="land-foot">Unofficial practice tool, not affiliated with Anthropic. Your progress is saved in this browser, separately for each exam.</footer></div>';
}

/* ---------- views ---------- */
const startRow = (title, text, btn, lead) => '<li class="start' + (lead ? ' lead' : '') + '"><div><h3>' + title + '</h3><p>' + text + '</p></div>' + btn + '</li>';
const actBtn = (label, attrs, cls = '') => '<button type="button" class="btn ' + cls + '" ' + attrs + '>' + label + '</button>';

function viewHome() {
  const t = tally(ALL);
  const next = QUIZZES.find(z => tally(z.ids).seen < z.ids.length) || QUIZZES.slice().sort((a, b) => tally(a.ids).ok / a.ids.length - tally(b.ids).ok / b.ids.length)[0];
  const ns = tally(next.ids), open = SESS && SESS.all;
  const list = [
    SESS
      ? startRow(esc(SESS.label), 'Open at question ' + num(SESS.idx + 1) + ' of ' + num(SESS.ids.length) + '.', '<a class="btn primary" href="' + href('session') + '">Resume</a>', true)
      : startRow('Quiz ' + next.id, ns.seen ? ns.seen + ' of ' + ns.n + ' seen. You get the answer after each question.' : plural(ns.n, 'question') + '. You get the answer after each one.', actBtn(ns.seen ? 'Continue' : 'Start', 'data-act="quiz" data-q="' + next.id + '" data-mode="practice"', 'primary'), true),
    startRow('Exam simulation', S.examN + ' questions in ' + S.examMin + ' minutes, graded at the end.', '<a class="btn" href="' + href('exam') + '">Set up</a>'),
    startRow('Review mistakes', t.no ? plural(t.no, 'question') + ' you got wrong last time.' : 'Nothing missed yet.', actBtn('Review', 'data-act="pool" data-k="missed"' + (t.no ? '' : ' disabled'))),
    startRow('Quick 10', 'Ten random questions from every quiz.', actBtn('Start', 'data-act="pool" data-k="quick"'))
  ];
  if (!open) list.push(startRow('All ' + num(ALL.length) + ' questions', 'Each one once. Stop and resume any time.', actBtn('Start', 'data-act="all" data-order="quiz"')));
  return head(X.full, t.seen ? 'You have seen ' + num(t.seen) + ' of ' + num(t.n) + ' questions and got ' + num(t.ok) + ' right on your latest try.' : num(t.n) + ' questions from ' + QUIZZES.length + ' quizzes. Start anywhere: your progress is saved as you go.') +
    '<div class="home"><section><h2>Practise</h2><ul class="starts">' + list.join('') + '</ul></section>' +
    '<section><div class="sec-head"><h2>Your answer sheet</h2>' + bubbleKey + '</div><div class="sheetmap">' +
    TOPICS.map((tp, k) => {
      const ids = topicIds(k); if (!ids.length) return '';
      return '<div class="zone"><div class="zone-head"><h3>' + esc(tp.name) + '</h3>' + (tp.weight ? '<span class="quiet">' + tp.weight + '% of the exam</span>' : '') + '</div>' + bubbleMap(ids, 50) +
        '<div class="zone-foot"><span class="quiet">' + tallyText(tally(ids)) + '</span>' + actBtn('Practise ' + Math.min(20, ids.length), 'data-act="pool" data-k="topic" data-arg="' + k + '" aria-label="Practise ' + Math.min(20, ids.length) + ' questions on ' + esc(tp.name) + '"', 'small') + '</div></div>';
    }).join('') + '</div><p class="quiet note">' + esc(X.topicNote) + '</p></section></div>';
}

function viewQuizzes() {
  const same = QUIZZES.filter(z => z.same), open = SESS && SESS.all, t = tally(ALL);
  return head('Quizzes', 'Practice shows the answer after each question. A timed test is graded when you submit.' + (same.length ? ' Some quizzes repeat others in a different order, so progress carries over.' : '')) +
    '<section class="allq"><div><h2>All ' + num(ALL.length) + ' questions</h2><p>Every question from all ' + QUIZZES.length + ' quizzes, each one once. Your place is saved. ' + (t.seen ? num(t.n - t.seen) + ' not seen yet.' : '') + '</p></div><div class="row">' +
    (open ? '<a class="btn primary" href="' + href('session') + '">Resume at ' + num(SESS.idx + 1) + '</a>' : '') +
    actBtn(open ? 'Restart in quiz order' : 'In quiz order', 'data-act="all" data-order="quiz"', open ? '' : 'primary') + actBtn('Shuffled', 'data-act="all" data-order="shuffled"') + actBtn('Missed and unseen first', 'data-act="all" data-order="weak"') + '</div></section>' +
    '<ul class="quizzes">' + QUIZZES.map(z => {
      const st = tally(z.ids), best = bestTest(z.id), n = z.ids.length, mins = Math.max(1, Math.round(n * S.examMin / S.examN));
      const note = z.same ? 'Same questions as Quiz ' + z.same : z.overlap.length ? 'Shares ' + listAnd(z.overlap.map(([y, c]) => c + ' with Quiz ' + y)) : '';
      return '<li class="quiz"><div class="quiz-name"><h2>Quiz ' + z.id + '</h2>' + (note ? '<p class="quiet">' + note + '</p>' : '') + '</div><div class="quiz-map">' + bubbleMap(z.ids, 30) + '<p class="quiet">' + tallyText(st) + (best == null ? '' : '. Best timed test ' + best + '%') + '</p></div><div class="row quiz-act">' +
        actBtn('Practise', 'data-act="quiz" data-q="' + z.id + '" data-mode="practice" aria-label="Practise Quiz ' + z.id + '"', 'primary small') + actBtn('Timed, ' + mins + ' min', 'data-act="quiz" data-q="' + z.id + '" data-mode="test" aria-label="Quiz ' + z.id + ', timed test of ' + mins + ' minutes"', 'small') +
        (st.no ? actBtn('Missed (' + st.no + ')', 'data-act="quiz" data-q="' + z.id + '" data-mode="missed" aria-label="Practise ' + st.no + ' missed questions of Quiz ' + z.id + '"', 'small') : '') + '</div></li>';
    }).join('') + '</ul>';
}

const numField = (k, label) => '<label class="field">' + label + '<input type="number" inputmode="numeric" min="' + LIMITS[k][0] + '" max="' + LIMITS[k][1] + '" value="' + S[k] + '" data-set="' + k + '"></label>';
function viewExam() {
  const exams = P.hist.filter(x => x.kind === 'exam').slice(-10).reverse();
  const pools = [['all', TOPICS[0].weight ? 'All questions, matched to the domain weights' : 'All questions, in proportion to each topic'], ['weak', 'Missed and unseen questions first']];
  if (SCEN.length) pools.unshift(['scenarios', 'Four random scenarios, like the real exam']);
  return head('Exam simulation', 'No feedback until you submit. You can move back and forth and mark questions to revisit.') +
    (SESS && SESS.kind === 'exam' ? '<div class="strip"><p><b>An exam is in progress</b> with ' + fmtTime(SESS.limit - SESS.secs) + ' left.</p><a class="btn primary" href="' + href('session') + '">Resume exam</a></div>' : '') +
    '<div class="cols"><section class="card"><h2>Set up</h2><div class="fields">' + numField('examN', 'Questions') + numField('examMin', 'Minutes') + numField('pass', 'Pass mark, %') + '</div>' +
    '<label class="field">Questions from<select data-set="examPool">' + pools.map(([v, l]) => '<option value="' + v + '"' + (S.examPool === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>' +
    actBtn('Start the exam', 'data-act="exam"', 'primary big') + '</section>' +
    '<section class="prose"><h2>The real exam</h2>' + X.about.map(p => '<p>' + esc(p) + '</p>').join('') + '<p>These figures come from third-party study sites. Check Anthropic’s official exam guide before you rely on them. The ' + X.settings.pass + '% pass mark is only a rough equivalent, because the scaled score has no published conversion.</p></section></div>' +
    '<section class="sec"><h2>Past simulations</h2>' + (exams.length ? table(['Date', 'Score', 'Result', 'Time'], exams.map(x => [esc(fmtDate(x.at)), '<span class="n">' + x.correct + ' of ' + x.total + ' (' + x.score + '%)</span>', tag(x.pass ? 'ok' : 'no', x.pass ? 'Pass' : 'Below pass mark'), '<span class="n">' + fmtTime(x.secs) + '</span>'])) : '<p class="quiet">None yet. Your results will be listed here.</p>') + '</section>';
}

function viewReview() {
  const t = tally(ALL), flags = P.flags.filter(id => Q[id]).length, wk = weakestTopic(), unseen = t.n - t.seen;
  const missed = ALL.filter(id => status(id) === 'no').sort((a, b) => P.q[b].t - P.q[a].t), shown = missed.slice(0, 40);
  const go = (k, ok, cls) => actBtn('Start', 'data-act="pool" data-k="' + k + '"' + (ok ? '' : ' disabled'), cls);
  return head('Review', 'Go back over what you got wrong, what you flagged and what you have not seen.') + '<ul class="starts wide">' +
    startRow('Smart review', '20 questions: missed first, then unseen, then the ones you got right longest ago.', go('smart', true, 'primary'), true) +
    startRow('Missed last time', t.no ? plural(t.no, 'question') + ' to put right.' : 'Nothing missed yet.', go('missed', t.no)) +
    startRow('Flagged', flags ? plural(flags, 'question') + ' you flagged.' : 'Flag a question while you practise to collect it here.', go('flagged', flags)) +
    startRow('Weakest ' + X.topicWord, wk >= 0 ? esc(TOPICS[wk].name) + ', 20 questions.' : 'Answer a few questions first.', go('weak', wk >= 0)) +
    startRow('New questions', unseen ? '20 of the ' + num(unseen) + ' you have not seen.' : 'You have seen every question.', go('new', unseen)) + '</ul>' +
    '<section class="sec"><h2>Missed last time</h2>' + (missed.length ? '<div class="items">' + shown.map(id => item('Quiz ' + SRC[id][0][0], id, null, undefined, tag('no', 'Missed ' + (P.q[id].n - P.q[id].r) + '×'))).join('') + '</div>' +
      (missed.length > shown.length ? '<p class="quiet note">These are the 40 most recent. Browse shows all ' + num(missed.length) + ' under “Missed last time”.</p>' : '') : '<p class="quiet">Questions you answer wrong will be listed here until you get them right.</p>') + '</section>';
}

function browseIds() {
  const terms = UI.bq.toLowerCase().split(/\s+/).filter(Boolean);
  return (UI.bquiz === 'all' ? ALL : QZ[UI.bquiz].ids).filter(id => {
    if (UI.btopic !== 'all' && TOP[id] !== +UI.btopic) return false;
    if (UI.bscen !== 'all' && Q[id].s !== +UI.bscen) return false;
    if (UI.bstatus === 'flag' ? !isFlag(id) : UI.bstatus !== 'all' && status(id) !== UI.bstatus) return false;
    if (!terms.length) return true;
    const t = (Q[id].q + ' ' + Q[id].o.join(' ')).toLowerCase();
    return terms.every(w => t.includes(w));
  });
}
function highlight(text) {
  const terms = UI.bq.trim().split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms.length) return esc(text);
  return text.split(new RegExp('(' + terms.join('|') + ')', 'gi')).map((p, i) => i % 2 ? '<mark>' + esc(p) + '</mark>' : esc(p)).join('');
}
function browseResults() {
  const ids = browseIds(), shown = ids.slice(0, UI.bshown);
  return '<div class="sec-head"><h2>' + plural(ids.length, 'question') + '</h2>' + actBtn('Practise these', 'data-act="pool" data-k="browse"' + (ids.length ? '' : ' disabled'), 'primary small') + '</div>' +
    (ids.length ? '<div class="items">' + shown.map(id => item('Quiz ' + SRC[id][0][0], id, null, undefined, (isFlag(id) ? tag('fl', 'Flagged') : '') + tag(status(id), ST[status(id)]), highlight(Q[id].q.replace(/\n/g, ' ')))).join('') + '</div>' : '<p class="quiet">Nothing matches. Try fewer words or another filter.</p>') +
    (ids.length > shown.length ? '<p class="note">' + actBtn('Show ' + Math.min(40, ids.length - shown.length) + ' more', 'data-act="more"') + '</p>' : '');
}
function viewBrowse() {
  const sel = (key, label, opts) => '<label class="field">' + label + '<select data-bf="' + key + '">' + opts.map(([v, l]) => '<option value="' + v + '"' + (String(UI[key]) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>';
  const word = X.topicWord[0].toUpperCase() + X.topicWord.slice(1);
  return head('Browse questions', 'Search every question with its answer. A question that appears in more than one quiz is listed once.') +
    '<div class="filters"><label class="field search">Search<input id="bq" type="search" placeholder="prompt caching" value="' + esc(UI.bq) + '" autocomplete="off"></label>' +
    sel('bquiz', 'Quiz', [['all', 'All quizzes']].concat(QUIZZES.map(z => [z.id, 'Quiz ' + z.id]))) +
    sel('btopic', word, [['all', 'All ' + X.topicWord + 's']].concat(TOPICS.map((t, k) => [k, t.name]))) +
    (SCEN.length ? sel('bscen', 'Scenario', [['all', 'Any']].concat(SCEN.map((s, k) => [k, s.name]))) : '') +
    sel('bstatus', 'Status', [['all', 'Any'], ['new', 'Not seen'], ['ok', 'Right last time'], ['no', 'Missed last time'], ['flag', 'Flagged']]) + '</div><div id="bres">' + browseResults() + '</div>';
}

const SHAPES = { practice: '<circle r="4"/>', test: '<rect x="-4" y="-4" width="8" height="8"/>', exam: '<path d="M0 -6.2L6 4.6H-6Z"/>' };
function viewStats() {
  const t = tally(ALL), at = attempts(), time = P.hist.reduce((a, x) => a + (x.secs || 0), 0);
  const rows = TOPICS.map((_, k) => { const s = tally(topicIds(k)); return { k, n: s.n, ok: s.ok }; }).filter(x => x.n);
  const most = ALL.filter(id => P.q[id] && P.q[id].n > P.q[id].r).sort((a, b) => (P.q[b].n - P.q[b].r) - (P.q[a].n - P.q[a].r)).slice(0, 10);
  return head('Statistics', 'Counts use your latest answer to each question unless they say otherwise.') +
    '<dl class="facts big">' + fact(num(t.seen) + ' <small>of ' + num(t.n) + '</small>', 'Questions seen') + fact(num(t.ok), 'Right on latest try') + fact(num(t.no), 'Missed on latest try') +
    fact(at.n ? pct(at.r, at.n) + '%' : '–', 'Right over ' + plural(at.n, 'attempt')) + fact(num(P.hist.length), 'Sessions finished') + fact(fmtTime(time), 'Time in sessions') + '</dl>' +
    '<section class="sec"><div class="sec-head"><h2>Score per session</h2>' + (P.hist.length ? '<ul class="key">' + Object.keys(KIND).map(k => '<li><svg viewBox="-7 -7 14 14" aria-hidden="true">' + SHAPES[k] + '</svg>' + KIND[k] + '</li>').join('') + '</ul>' : '') + '</div>' +
    (P.hist.length ? '<div class="chart" id="chart"><svg role="img" aria-label="Scores of your latest sessions, also listed under Recent sessions"></svg><div class="tip" hidden></div></div>' : '<p class="quiet">Finish a session to see your scores here.</p>') + '</section>' +
    '<div class="cols even"><section><h2>By ' + X.topicWord + '</h2>' + topicTable(rows) + '<p class="quiet note">' + esc(X.topicNote) + '</p>' +
    '<section class="sec"><h2>Recent sessions</h2>' + (P.hist.length ? table(['Session', 'Score', 'When'], P.hist.slice(-12).reverse().map(x => [esc(x.label), '<span class="n">' + x.correct + ' of ' + x.total + ' (' + x.score + '%)</span>', esc(fmtDate(x.at))])) : '<p class="quiet">No sessions finished yet.</p>') + '</section></section>' +
    '<section><h2>By quiz</h2>' + table(['Quiz', 'Seen', 'Right', 'Best timed test'], QUIZZES.map(z => { const s = tally(z.ids), b = bestTest(z.id); return ['Quiz ' + z.id, '<span class="n">' + s.seen + ' of ' + s.n + '</span>', '<span class="n">' + pct(s.ok, s.n) + '%</span>', '<span class="n">' + (b == null ? '–' : b + '%') + '</span>']; })) + '</section></div>' +
    '<section class="sec"><h2>Missed most often</h2>' + (most.length ? '<div class="items">' + most.map(id => item('Quiz ' + SRC[id][0][0], id, null, undefined, tag('no', 'Missed ' + (P.q[id].n - P.q[id].r) + ' of ' + P.q[id].n))).join('') + '</div>' : '<p class="quiet">Nothing missed yet.</p>') + '</section>';
}

function viewSettings() {
  const sw = (k, label, hint) => '<label class="switch"><input type="checkbox" data-set="' + k + '"' + (S[k] ? ' checked' : '') + '><span>' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span></label>';
  return head('Settings', 'These apply to the ' + X.name + ' exam only and are saved in this browser.') + '<div class="cols even"><section class="card"><h2>Practice</h2>' +
    sw('shuffleOpts', 'Shuffle answer options', 'Stops you learning answers by their letter.') + sw('shuffleQs', 'Shuffle question order in quizzes') + sw('confirm', 'Check answers with a button', 'When off, an answer is graded as soon as you pick it.') +
    (SCEN.length ? sw('scenario', 'Show the scenario text', 'When off, you see the scenario’s name and can open it.') : '') +
    '<h2>Exam and timed tests</h2><div class="fields">' + numField('examN', 'Questions') + numField('examMin', 'Minutes') + numField('pass', 'Pass mark, %') + '</div><p class="quiet">A timed quiz gives you the same time per question as the exam.</p></section>' +
    '<section class="card"><h2>Your ' + X.name + ' progress</h2><p>To move your progress to another browser, copy it here, paste it there and select Import.</p>' +
    '<label class="field">Progress data<textarea id="io" placeholder="Paste progress data here to import it"></textarea></label>' +
    '<div class="row">' + actBtn('Copy progress', 'data-act="export"') + actBtn('Import', 'data-act="import"') + actBtn('Reset progress', 'data-act="reset"', 'danger') + '</div>' +
    '<h2>Question bank</h2><p>' + QUIZZES.length + ' quizzes with ' + num(ALL.length) + ' different questions, built ' + esc(BANKS[X.id].generated) + '. After you change the quiz files, run <code>python3 update-questions.py</code>.</p></section></div>';
}

function viewResults() {
  const r = LAST;
  if (!r) return empty('No results yet', 'Finish a practice session, a timed test or an exam simulation to see your results here.', [['quizzes', 'Choose a quiz', true], ['exam', 'Exam simulation']]);
  const prac = r.kind === 'practice', good = it => isRight(it.id, it.sel);
  const open = r.items.filter(it => !it.sel).length, wrong = r.total - r.correct - open, misses = wrong + open;
  const byT = TOPICS.map((_, k) => { const its = r.items.filter(it => TOP[it.id] === k); return { k, n: its.length, ok: its.filter(good).length }; }).filter(x => x.n).sort((a, b) => a.ok / a.n - b.ok / b.n);
  const tabs = [['all', 'All', r.total, () => true], ['wrong', 'Wrong', wrong, it => it.sel && !good(it)]].concat(prac ? [] : [['open', 'Unanswered', open, it => !it.sel], ['marked', 'Marked', r.items.filter(it => it.mk).length, it => it.mk]]);
  const tab = tabs.find(t => t[0] === UI.rf) || tabs[0];
  const show = r.items.map((it, i) => [it, i]).filter(([it]) => tab[3](it));
  return '<header class="head result ' + (prac ? '' : r.pass ? 'pass' : 'fail') + '"><h1>' + (prac ? r.correct + ' of ' + r.total + ' right' : r.pass ? 'Pass, ' + r.score + '%' : r.score + '%, below the pass mark') + '</h1>' +
    '<p>' + esc(r.label) + ', ' + esc(fmtDate(r.at)) + '. ' + (prac ? '' : r.correct + ' of ' + r.total + ' right' + (open ? ', ' + open + ' unanswered' : '') + '. ') + 'It took ' + fmtTime(r.secs) + (r.limit ? ' of ' + fmtTime(r.limit) : '') + '.' + (r.timeUp ? ' Submitted automatically when time ran out.' : '') + '</p></header>' +
    '<div class="scale" role="img" aria-label="Score ' + r.score + '%' + (prac ? '' : ', pass mark ' + r.passMark + '%') + '"><i style="width:' + r.score + '%"></i>' + (prac ? '' : '<b style="left:' + r.passMark + '%"><span>Pass mark ' + r.passMark + '%</span></b>') + '</div>' +
    '<div class="row">' + actBtn(misses ? 'Practise the ' + misses + ' you missed' : 'Nothing missed', 'data-act="pool" data-k="retry"' + (misses ? '' : ' disabled'), 'primary') + actBtn('Retake', 'data-act="pool" data-k="retake"') + '<a class="btn" href="' + href('quizzes') + '">All quizzes</a></div>' +
    '<section class="sec"><h2>By ' + X.topicWord + ', weakest first</h2>' + topicTable(byT) + '</section>' +
    '<section class="sec"><div class="sec-head"><h2>Answers</h2><div class="tabs">' + tabs.map(([k, l, c]) => '<button type="button" data-act="rf" data-f="' + k + '" aria-pressed="' + (k === tab[0]) + '">' + l + ' (' + c + ')</button>').join('') + '</div></div>' +
    (show.length ? '<div class="items">' + show.map(([it, i]) => item(i + 1, it.id, it.ord, it.sel || [], (it.mk ? tag('fl', 'Marked') : '') + (!it.sel ? tag('new', 'Unanswered') : good(it) ? tag('ok', 'Right') : tag('no', 'Wrong')))).join('') + '</div>' : '<p class="quiet">Nothing in this group.</p>') + '</section>';
}

/* ---------- session ---------- */
const PER_SHEET = 25;
const timerClass = s => { if (!s.limit) return 'timer'; const left = s.limit - s.secs; return 'timer' + (left <= 60 ? ' crit' : left <= Math.max(300, s.limit * 0.1) ? ' warn' : ''); };
const timerText = s => fmtTime(s.limit ? s.limit - s.secs : s.secs);
/* The answer sheet: one row of bubbles per question, in pages. */
function answerSheet() {
  const s = SESS, n = s.ids.length, prac = s.kind === 'practice';
  const page = UI.page ?? Math.floor(s.idx / PER_SHEET), from = page * PER_SHEET, to = Math.min(n, from + PER_SHEET);
  const rows = range(to - from).map(k => {
    const i = from + k, id = s.ids[i], sel = s.ans[i], done = s.done[i], ok = isRight(id, sel);
    const state = prac ? (done ? (ok ? 'right' : 'wrong') : 'not checked') : isFull(id, sel) ? 'answered' : 'not answered';
    return '<li><button type="button" class="mark-row' + (i === s.idx ? ' cur' : '') + (s.mk.includes(i) ? ' mk' : '') + '" data-act="jump" data-i="' + i + '"' + (i === s.idx ? ' aria-current="step"' : '') + ' aria-label="Question ' + (i + 1) + ', ' + state + (s.mk.includes(i) ? ', marked' : '') + '"><span class="mark-n">' + (i + 1) + '</span>' +
      s.ord[i].map((o, j) => '<i class="' + (sel && sel.includes(o) ? (done && !Q[id].a.includes(o) ? 'no' : 'on') : done && Q[id].a.includes(o) ? 'miss' : '') + '">' + LET[j] + '</i>').join('') + '</button></li>';
  }).join('');
  const checked = s.done.filter(Boolean).length, correct = s.ids.filter((id, i) => s.done[i] && isRight(id, s.ans[i])).length, full = s.ids.filter((id, i) => isFull(id, s.ans[i])).length;
  return '<aside class="sheet" aria-label="Answer sheet"><div class="sheet-head"><h2>' + (prac ? (checked ? correct + ' of ' + checked + ' right' : 'Answer sheet') : num(full) + ' of ' + num(n) + ' answered') + '</h2>' +
    (n > PER_SHEET ? '<div class="pager"><button type="button" class="btn small" data-act="page" data-p="' + (page - 1) + '" aria-label="Previous questions"' + (page ? '' : ' disabled') + '>‹</button><span>' + num(from + 1) + '–' + num(to) + '</span><button type="button" class="btn small" data-act="page" data-p="' + (page + 1) + '" aria-label="Next questions"' + (to < n ? '' : ' disabled') + '>›</button></div>' : '') + '</div><ol>' + rows + '</ol>' +
    '<div class="row">' + actBtn(prac ? 'End session' : 'Submit', 'data-act="finish"') + actBtn('Discard', 'data-act="discard"', 'danger plain') + '</div></aside>';
}
function viewSession() {
  const s = SESS, i = s.idx, id = s.ids[i], n = s.ids.length, prac = s.kind === 'practice', many = need(id) > 1;
  const graded = prac && s.done[i], sel = s.ans[i], check = needsCheck(i), last = i === n - 1;
  let fb = '';
  if (graded) {
    const keys = s.ord[i].map((o, k) => Q[id].a.includes(o) ? LET[k] : '').filter(Boolean), r = P.q[id], ok = isRight(id, sel);
    fb = '<div class="verdict ' + (ok ? 'ok' : 'no') + '" role="status"><b>' + (ok ? 'Correct.' : 'Not quite. ' + (many ? 'The answers are ' + listAnd(keys) : 'The answer is ' + keys[0]) + '.') + '</b>' + (r && r.n > 1 ? ' You have got this question right ' + r.r + ' of ' + r.n + ' times.' : '') + '</div>';
  }
  return '<main class="desk" id="main" tabindex="-1"><section class="booklet" aria-label="Question ' + (i + 1) + ' of ' + num(n) + '"><div class="q-head"><h1>Question ' + num(i + 1) + ' <small>of ' + num(n) + '</small></h1><div class="row">' +
    (prac ? '' : '<button type="button" class="btn small toggle" data-act="mark" aria-pressed="' + s.mk.includes(i) + '">' + (s.mk.includes(i) ? 'Marked' : 'Mark to revisit') + '</button>') + flagBtn(id) + '</div></div>' +
    scenario(id, S.scenario) + stem(Q[id].q) + (many ? '<p class="many">Choose ' + need(id) + ' answers' + (graded ? '' : ', ' + (sel ? sel.length : 0) + ' chosen') + '.</p>' : '') + options(id, s.ord[i], sel, graded, true) + fb +
    '<div class="q-nav">' + actBtn('Previous', 'data-act="prev"' + (i ? '' : ' disabled')) +
    (check ? actBtn('Check answer', 'data-act="check"' + (isFull(id, sel) ? '' : ' disabled'), 'primary') + actBtn(last ? 'Finish' : 'Skip', 'data-act="skip"') : actBtn(last ? (prac ? 'Finish' : 'Review and submit') : 'Next', 'data-act="next"', 'primary')) +
    '<p class="quiet src">' + (prac ? esc(TOPICS[TOP[id]].name) + '. ' + esc(srcLabel(id, s.quiz)) + '.' : '') + '</p></div>' +
    '<p class="quiet hint">Keyboard: <kbd>A</kbd> to <kbd>' + LET[s.ord[i].length - 1] + '</kbd> answer, <kbd>Enter</kbd> ' + (check ? 'check' : 'next') + ', <kbd>←</kbd> <kbd>→</kbd> move, <kbd>F</kbd> flag' + (prac ? '' : ', <kbd>M</kbd> mark') + '</p></section>' + answerSheet() + '</main>';
}

/* ---------- chart ---------- */
let chartRO = null;
function drawChart() {
  const box = $('#chart'); if (!box) return;
  const svg = $('svg', box), tip = $('.tip', box), data = P.hist.slice(-30);
  const w = box.clientWidth || 600, h = 220, l = 50, r = 14, t = 14, b = 28;
  const x = i => data.length === 1 ? (l + w - r) / 2 : l + i * (w - l - r) / (data.length - 1), y = v => t + (100 - v) * (h - t - b) / 100;
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  svg.innerHTML = [0, 50, 100].map(v => '<line class="grid" x1="' + l + '" x2="' + (w - r) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (l - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '%</text>').join('') +
    '<line class="pass" x1="' + l + '" x2="' + (w - r) + '" y1="' + y(S.pass) + '" y2="' + y(S.pass) + '"/><text x="' + l + '" y="' + (y(S.pass) - 6) + '">Pass mark ' + S.pass + '%</text>' +
    '<polyline points="' + data.map((d, i) => x(i) + ',' + y(d.score)).join(' ') + '"/>' +
    data.map((d, i) => '<g class="pt" transform="translate(' + x(i) + ' ' + y(d.score) + ')">' + SHAPES[d.kind] + '</g>').join('') +
    '<text x="' + l + '" y="' + (h - 6) + '">' + esc(fmtDate(data[0].at)) + '</text>' + (data.length > 1 ? '<text x="' + (w - r) + '" y="' + (h - 6) + '" text-anchor="end">' + esc(fmtDate(data[data.length - 1].at)) + '</text>' : '');
  box.onpointerleave = () => { tip.hidden = true; };
  box.onpointermove = e => {
    const px = e.clientX - box.getBoundingClientRect().left;
    const i = data.reduce((m, _, k) => Math.abs(x(k) - px) < Math.abs(x(m) - px) ? k : m, 0), d = data[i];
    tip.innerHTML = '<b>' + d.score + '%</b> ' + esc(d.label) + '<br>' + esc(fmtDate(d.at));
    tip.hidden = false;
    tip.style.left = Math.min(Math.max(x(i), 90), w - 90) + 'px'; tip.style.top = y(d.score) + 'px';
    tip.classList.toggle('below', d.score > 70);
  };
}

/* ---------- pages and routing: #<exam>/<page> ---------- */
const VIEWS = {
  home: ['Overview', viewHome], quizzes: ['Quizzes', viewQuizzes], exam: ['Exam', viewExam], review: ['Review', viewReview],
  browse: ['Browse', viewBrowse], stats: ['Statistics', viewStats], settings: ['Settings', viewSettings]
};
const href = page => '#' + X.id + '/' + page;
function route() {
  const [a, b] = location.hash.slice(1).split('/');
  if (EXAMS.some(e => e.id === a)) return { exam: a, page: VIEWS[b] || b === 'session' || b === 'results' ? b : 'home' };
  /* links from before the Architect exam was added */
  if (VIEWS[a] || a === 'session' || a === 'results' || a === 'options') return { exam: 'dev', page: a === 'options' ? 'settings' : a };
  return { exam: null, page: 'landing' };
}
const go = page => { if (location.hash === href(page)) render(); else location.hash = href(page); };

function shell(page) {
  const other = EXAMS.find(e => e.id !== X.id);
  const switcher = other ? '<a class="switch-exam" href="#' + other.id + '/home">Switch to ' + other.name + '</a>' : '';
  if (page === 'session' && SESS) {
    return '<div class="app in-session" data-exam="' + X.id + '"><header class="bar"><a class="brand" href="' + href('home') + '"><i aria-hidden="true"></i>' + X.name + '</a><p class="bar-label">' + esc(SESS.label) + '</p>' +
      '<span id="timer" class="' + timerClass(SESS) + '" title="' + (SESS.limit ? 'Time left' : 'Time spent') + '">' + timerText(SESS) + '</span>' + themeBtn() + '<a class="btn small" href="' + href('home') + '">Save and leave</a></header>' + viewSession() + '</div>';
  }
  const body = page === 'session' ? empty('No session open', 'Pick a quiz, set up an exam simulation or review your mistakes.', [['quizzes', 'Choose a quiz', true], ['exam', 'Exam simulation'], ['review', 'Review']]) : page === 'results' ? viewResults() : VIEWS[page][1]();
  return '<div class="app" data-exam="' + X.id + '"><header class="rail"><a class="brand" href="#"><i aria-hidden="true"></i>Claude Foundations practice</a><p class="rail-exam">' + X.name + '</p>' + switcher +
    '<nav aria-label="' + X.name + ' exam">' + Object.keys(VIEWS).map(k => '<a href="' + href(k) + '"' + (k === page ? ' aria-current="page"' : '') + '>' + VIEWS[k][0] + '</a>').join('') + '</nav>' +
    (SESS ? '<a class="rail-open" href="' + href('session') + '">Resume ' + esc(SESS.label) + '</a>' : '') + themeBtn() + '</header><main class="page" id="main" tabindex="-1">' + body + '</main></div>';
}

let shown = null;
function render(keep) {
  const r = route(), y = window.scrollY, crossing = shown && !keep && (shown.exam !== r.exam);
  const draw = () => {
    if (r.exam) openExam(r.exam);
    const focus = keep && focusKey(document.activeElement);
    if (chartRO) { chartRO.disconnect(); chartRO = null; }
    app.innerHTML = r.exam ? shell(r.page) : viewLanding();
    document.title = r.exam ? (r.page === 'session' && SESS ? SESS.label : r.page === 'results' ? 'Results' : (VIEWS[r.page] || ['Session'])[0]) + ' – ' + X.name + ' practice' : 'Claude Foundations practice';
    const tab = $('.rail nav [aria-current]');
    if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - 20;   /* the menu scrolls sideways on phones */
    if ($('#chart')) { drawChart(); chartRO = new ResizeObserver(drawChart); chartRO.observe($('#chart')); }
    const back = focus && $(focus);
    if (back) back.focus({ preventScroll: true });
    else if (shown) $('#main').focus({ preventScroll: true });
    window.scrollTo(0, keep ? y : 0);
    shown = r;
  };
  if (crossing && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(draw);
  else draw();
}
/* Views are rebuilt as a whole, so remember which control had the focus. */
function focusKey(el) {
  if (!el || !el.dataset || !el.dataset.act) return null;
  return '[data-act="' + el.dataset.act + '"]' + ['o', 'i', 'id', 'f', 'p'].filter(k => el.dataset[k] != null).map(k => '[data-' + k + '="' + el.dataset[k] + '"]').join('');
}

/* ---------- dialog and toast ---------- */
let dlgOk = null;
function confirmBox(title, bodyHtml, okLabel, onOk, danger) {
  const d = $('#dlg');
  d.innerHTML = '<h2 id="dlg-title">' + esc(title) + '</h2><p>' + bodyHtml + '</p><div class="row">' + actBtn('Cancel', 'data-act="dlg" data-v=""') + actBtn(esc(okLabel), 'data-act="dlg" data-v="ok"', danger ? 'danger' : 'primary') + '</div>';
  d.dataset.exam = X.id;
  dlgOk = onOk;
  d.showModal();
}
let toastTimer = 0;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

/* ---------- events ---------- */
const checkNow = () => { grade(SESS.idx); saveSess(); render(true); showVerdict(); };
const ACT = {
  pick: el => choose(+el.dataset.o),
  check: checkNow,
  next: () => { if (needsCheck(SESS.idx) && isFull(SESS.ids[SESS.idx], SESS.ans[SESS.idx])) checkNow(); else move(1); },
  skip: () => move(1),
  prev: () => move(-1),
  jump: el => jump(+el.dataset.i),
  page: el => { UI.page = +el.dataset.p; render(true); },
  mark: () => { const s = SESS, i = s.mk.indexOf(s.idx); if (i >= 0) s.mk.splice(i, 1); else s.mk.push(s.idx); saveSess(); render(true); },
  flag: el => {
    const id = el.dataset.id, i = P.flags.indexOf(id);
    if (i >= 0) P.flags.splice(i, 1); else P.flags.push(id);
    saveP();
    document.querySelectorAll('[data-act="flag"][data-id="' + id + '"]').forEach(b => { b.setAttribute('aria-pressed', isFlag(id)); b.textContent = isFlag(id) ? 'Flagged' : 'Flag'; });
  },
  theme: toggleTheme,
  finish: askFinish,
  discard: () => confirmBox('Discard this session?', SESS.kind === 'practice' ? 'Answers you already checked stay in your statistics.' : 'Your answers will not be graded or saved.', 'Discard', () => { SESS = null; saveSess(); go('home'); }, true),
  quiz: el => startQuiz(+el.dataset.q, el.dataset.mode),
  all: el => startAll(el.dataset.order),
  exam: startExam,
  pool: el => pool(el.dataset.k, el.dataset.arg),
  rf: el => { UI.rf = el.dataset.f; render(true); },
  more: () => { UI.bshown += 40; $('#bres').innerHTML = browseResults(); },
  dlg: el => { const ok = el.dataset.v === 'ok', fn = dlgOk; dlgOk = null; $('#dlg').close(); if (ok && fn) fn(); },
  export: () => {
    const ta = $('#io'); ta.value = JSON.stringify({ app: X.key, v: 1, progress: P, settings: S });
    ta.select();
    const byHand = () => toast('Copy the selected text by hand.');
    try { navigator.clipboard.writeText(ta.value).then(() => toast('Progress copied. Paste it into Import on the other device.'), byHand); } catch (e) { byHand(); }
  },
  import: () => {
    let d;
    try { d = JSON.parse($('#io').value); } catch (e) { /* handled below */ }
    if (!d || !d.progress || !d.progress.q || typeof d.progress.q !== 'object') return toast('That text is not progress data. Paste everything that Copy progress gave you.');
    if (d.app !== X.key) {
      const e = EXAMS.find(e => e.key === d.app);
      return toast(e ? 'This is progress for the ' + e.name + ' exam. Switch to ' + e.name + ' to import it.' : 'This progress data is from another app.');
    }
    confirmBox('Replace your ' + X.name + ' progress?', 'The imported data replaces the progress saved in this browser.', 'Import', () => {
      store.set(K.p, d.progress); P = readProgress(K.p);
      if (d.settings) { S = Object.assign({}, S, d.settings); saveS(); }
      render(); toast('Progress imported.');
    }, true);
  },
  reset: () => confirmBox('Reset your ' + X.name + ' progress?', 'This deletes your answers, flags and session history for this exam from this browser. It cannot be undone.', 'Reset progress', () => {
    P = { q: {}, flags: [], hist: [] }; SESS = null; LAST = null;
    saveP(); saveSess(); store.del(K.last); render(); toast('Progress reset.');
  }, true)
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el); }
});
/* Keep the scenario open or closed from one question to the next. */
document.addEventListener('click', e => {
  const sum = e.target.closest('.booklet .scenario > summary');
  if (sum) { S.scenario = !sum.parentElement.open; saveS(); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.bf) { UI[el.dataset.bf] = el.value; UI.bshown = 40; $('#bres').innerHTML = browseResults(); return; }
  const k = el.dataset.set; if (!k) return;
  if (el.type === 'checkbox') S[k] = el.checked;
  else if (el.tagName === 'SELECT') S[k] = el.value;
  else { const [lo, hi] = LIMITS[k]; S[k] = Math.min(hi, Math.max(lo, Math.round(+el.value) || X.settings[k])); el.value = S[k]; }
  saveS(); toast('Saved');
});
document.addEventListener('input', e => {
  if (e.target.id !== 'bq') return;
  UI.bq = e.target.value; UI.bshown = 40;
  $('#bres').innerHTML = browseResults();
});
document.addEventListener('keydown', e => {
  const s = SESS;
  if (!s || route().page !== 'session' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.target.closest('input,textarea,select') || $('#dlg').open) return;
  const k = e.key.toLowerCase(), i = s.idx, n = s.ord[i].length;
  let p = '12345678'.indexOf(k); if (p < 0) p = 'abcdefgh'.indexOf(k);
  if (k.length === 1 && p >= 0 && p < n) { e.preventDefault(); choose(s.ord[i][p]); }
  else if (k === 'enter' && !e.target.closest('button:not(.opt.on),a,summary')) { e.preventDefault(); ACT.next(); }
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
  if (!s || route().page !== 'session') return;
  s.secs++;
  if (++tick % 5 === 0) saveSess();
  const el = $('#timer');
  if (el) { el.textContent = timerText(s); el.className = timerClass(s); }
  if (s.limit && s.secs >= s.limit) { if ($('#dlg').open) $('#dlg').close(); toast('Time is up. Your answers were submitted.'); finish(true); }
}, 1000);

render();
})();
