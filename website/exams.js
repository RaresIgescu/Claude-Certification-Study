'use strict';
/* Everything that differs between the two exams. app.js reads the rest from data/<id>.js. */

/* First topic whose pattern matches the question wins. */
function firstMatch(topics, q) {
  const k = topics.findIndex(t => t.match && t.match.test(q.q));
  return k < 0 ? topics.length - 1 : k;
}

/* Each domain collects points for the terms it owns, in the question and (for a little less)
   in the correct answer. The scenario only breaks near-ties; without any match the last domain wins. */
function bestScore(topics, q) {
  const answer = q.a.map(i => q.o[i]).join(' ');
  let best = topics.length - 1, top = 0;
  topics.forEach((t, k) => {
    let n = t.scenarios.includes(q.s) ? 0.5 : 0;
    t.terms.forEach(([points, re]) => { n += (re.test(q.q) ? points : 0) + (re.test(answer) ? points * 0.7 : 0); });
    if (n > top) { top = n; best = k; }
  });
  return best;
}

window.EXAMS = {
  dev: {
    id: 'dev',
    key: 'ccdvf',           /* prefix for saved progress: changing it hides existing progress */
    name: 'Developer',
    full: 'Claude Certified Developer – Foundations',
    blurb: 'For people who build applications on Claude: the API, tool use and MCP, structured output, prompts, testing and release.',
    format: { questions: 70, minutes: 120, pass: '720 of 1,000' },
    about: [
      'The exam guide in effect since 7 December 2026 is reported to have 70 questions, of which 60 are scored, in 120 minutes. You pass with a scaled score of 720 on a scale from 100 to 1,000.',
      'The defaults here copy that format. Questions are drawn from each topic in proportion to its share of this question bank.'
    ],
    topicWord: 'topic',
    topicNote: 'Topics are assigned automatically from keywords in each question, so a few will be in the wrong place.',
    settings: { examN: 70, examMin: 120, pass: 72, examPool: 'all' },
    classify: firstMatch,
    topics: [
      { name: 'Claude Code', match: /claude code|claude\.md|slash command|\bhooks?\b|subagent|headless|permission mode|settings\.json|\bcli\b|\bskills?\b|monorepo/i },
      { name: 'MCP & integrations', match: /\bmcp\b|model context protocol|plugin|connector|managed integration|reusable access|narrowly scoped access/i },
      { name: 'Security & privacy', match: /injection|untrusted|\bpii\b|privacy|secret|credential|authenticat|tax id|payment detail|sensitive|least[- ]privilege|security|malicious|confidential|personal data/i },
      { name: 'Structured output', match: /json|validat|schema|structured|malformed|pars(e|ing)|format|typed record|identifier/i },
      { name: 'Tool use', match: /\btools?\b|tool_use|tool_result|function call/i },
      { name: 'Agents & workflows', match: /agent|orchestrat|workflow|multi-step|pipeline|autonom|handoff|planner|fixed sequence|state machine/i },
      { name: 'Retrieval & documents', match: /retriev|\brag\b|embedding|vector|chunk|citation|cites|knowledge base|search|document|pdf|source page/i },
      { name: 'Prompt engineering', match: /prompt|few-shot|examples?\b|xml|instruction|chain[- ]of[- ]thought|prefill|persona|\brole\b|writing process/i },
      { name: 'Context & conversations', match: /context|token|cach|session|memory|compact|summar|conversation|turns?\b/i },
      { name: 'Evaluation & testing', match: /\beval|test|metric|grader|benchmark|regression|accuracy|verif|quality|confident|semantic policy|evidence|refactor/i },
      { name: 'Delivery & lifecycle', match: /requirement|design|architect|release|deploy|version|migrat|retire|life ?cycle|capacity|estimat|forecast|legacy|module|acceptance|rollout|monitor|production|stakeholder|project|change request|business process|maintenan|dependency|broad objective|unreadable/i },
      { name: 'Models & platform', match: /haiku|sonnet|opus|\bmodels?\b|latency|\bapi\b|stream|batch|rate limit|thinking|reasoning|effort|cloud|bedrock|vertex|websocket|idempot|retr(y|ies)|spend|cost|sampling|temperature|service|endpoint|http|429|\bsdk\b|time(s|d)? out|timeout|request|concurren|callback|incremental|empty result|missing|progress/i },
      { name: 'General', match: null }
    ]
  },

  arch: {
    id: 'arch',
    key: 'ccaf',
    name: 'Architect',
    full: 'Claude Certified Architect – Foundations',
    blurb: 'For people who design systems around Claude: agents and subagents, tools and MCP, Claude Code in a team, and keeping long work reliable.',
    format: { questions: 60, minutes: 120, pass: '720 of 1,000' },
    about: [
      'The real exam is reported to have 60 questions in 120 minutes, set in four scenarios drawn at random from a pool of six. You pass with a scaled score of 720 on a scale from 100 to 1,000.',
      'The defaults here copy that format: four of the six scenarios, with questions drawn to match the published weight of each domain.'
    ],
    topicWord: 'domain',
    topicNote: 'Questions are sorted into the five exam domains automatically from their wording, so some will be in the wrong place.',
    settings: { examN: 60, examMin: 120, pass: 72, examPool: 'scenarios' },
    classify: bestScore,
    topics: [
      { name: 'Agentic architecture & orchestration', weight: 27, scenarios: [2], terms: [
        [2, /agentic loop|stop_reason|end_turn|loop (terminat|implement|control)|iteration cap/i],
        [2, /coordinator|orchestrat|hub-and-spoke/i],
        [1.5, /sub-?agents?\b/i],
        [2, /\bTask (tool|call)|AgentDefinition|allowedTools|spawn|delegat/i],
        [3, /PreToolUse|PostToolUse|\bhooks?\b|interception/i],
        [2.5, /prerequisite|programmatic(ally)? (enforce|gate|block|prevent)|must (always )?(occur|happen|complete|run) before|deterministic|required ordering/i],
        [2, /decompos|prompt chaining|fixed (sequential|pipeline)|adaptive/i],
        [2, /--resume|fork_session|resum(e|ing)|stale session|named session|forking/i],
        [1, /parallel|multi-agent|handoff|hand-off|workflow/i]
      ] },
      { name: 'Tool design & MCP integration', weight: 18, scenarios: [3], terms: [
        [2.5, /\bMCP\b|\.mcp\.json|model context protocol/],
        [2.5, /tool descriptions?|description of (the|each) tool|tool('s)? (interface|definition|name|schema|design)|misrout|tool selection|wrong tool|which tool/i],
        [2.5, /isError|is_error|errorCategory|isRetryable|retryable|structured error|error (metadata|response|categor)/i],
        [2, /tool_choice|forced tool/i],
        [2.5, /\b(Grep|Glob)\b|built-in tool|Read and Write|\bEdit tool/],
        [1.5, /too many tools|\d+ tools|tool (set|access|distribution)|scoped tool|split (it|the tool)/i],
        [1, /\btools?\b/i]
      ] },
      { name: 'Claude Code configuration & workflows', weight: 20, scenarios: [1, 4], terms: [
        [3, /CLAUDE\.md|\.claude\/|CLAUDE\.local|REVIEW\.md/i],
        [2.5, /slash command|SKILL\.md|\bskills?\b|frontmatter/i],
        [2.5, /plan mode|direct execution/i],
        [2.5, /path-(scoped|specific)|glob pattern|@ ?import|settings\.json|\/(memory|compact|clear|init|review)\b/i],
        [2, /\bCI\b|CI\/CD|--print|-p flag|--output-format|--json-schema|non-interactive|headless|GitHub Action|pull request|pipeline (job|run|step)/],
        [1.5, /interview|iterative refinement|test-driven|failing test/i],
        [1.5, /claude code/i]
      ] },
      { name: 'Prompt engineering & structured output', weight: 20, scenarios: [5], terms: [
        [3, /few-shot|few shot|worked examples?|examples? (showing|that show|of)/i],
        [2, /JSON schema|strict schema|\bschema\b|structured output|output_config|json_schema/i],
        [2, /nullable|enum\b|optional field|required field|fabricat|malformed|\bnull\b/i],
        [2.5, /validation[- ]retry|retry.{0,40}validation|validation error|semantic (error|validation)|detected_pattern|self-correct/i],
        [3, /batch(es)? api|message batches|custom_id|batch process|24-hour/i],
        [2.5, /false positive|explicit criteria|severity|be conservative|review criteria/i],
        [2, /multi-pass|per-file|independent (review|instance)|self-review|second instance/i],
        [1.5, /extract(ion|s|ed|ing)?\b/i],
        [1, /\bprompts?\b|instruction/i]
      ] },
      { name: 'Context management & reliability', weight: 15, scenarios: [0], terms: [
        [2.5, /context (window|limit|budget|usage|degrad|bloat|management|pressure)|token (usage|budget|limit)|lost in the middle|context grows|fills? (up )?(the )?context/i],
        [2, /summari[sz]|scratchpad|case facts|persist|trim|prune|prompt cach/i],
        [3, /escalat|human agent|explicitly (asks?|requests?).{0,30}human|policy (gap|exception)/i],
        [3, /provenance|attribution|claim-source|conflicting (source|value|statistic|data)|contested|publication date|citations?\b/i],
        [2.5, /confidence (score|threshold|calibrat)|calibrat|human review|stratified|reviewer (capacity|time)|field-level/i],
        [2.5, /error propagat|partial (result|failure)|local recovery|coverage gap|access failure|empty result|unavailable|times? out|timeout/i],
        [1.5, /\bcach(e|es|ed|ing)\b|\btokens?\b|rate limit|latency/i],
        [1.5, /long (session|conversation)|multi-turn|conversation history|earlier (in|findings)|ambigu|clarif|reliab/i]
      ] }
    ]
  }
};
