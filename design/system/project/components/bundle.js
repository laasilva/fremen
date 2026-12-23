/* @ds-bundle: {"format":4,"namespace":"Fremen","components":[{"name":"Screen"},{"name":"Panels"},{"name":"AgentPanel"},{"name":"Run"},{"name":"Stopped"},{"name":"Meter"},{"name":"Acts"},{"name":"ActKey"},{"name":"Sheet"},{"name":"Phone"},{"name":"Node"},{"name":"Lamp"},{"name":"DayStrip"},{"name":"Trace"},{"name":"ForYou"},{"name":"StatusWords"},{"name":"Key"},{"name":"PanelRow"},{"name":"SubList"},{"name":"Facts"},{"name":"SectionHeading"},{"name":"Readout"}]} */
/* The parts of the Esper look, as functions that return markup for the classes in bundle.css.
   They draw the design; the hub's own page is React and writes the same markup itself.
   Every agent, repository and pull request in here is invented. */
(function () {
  'use strict';
  var ICONS = {
    bad: '<path d="M8 2.2 14.3 13.5H1.7Z"/><path d="M8 6.5v3.4M8 11.6v.2"/>',
    you: '<path d="M8 1 15 8 8 15 1 8Z"/>',
    ok: '<circle cx="8" cy="8" r="6.2"/><path d="m5.2 8.2 2 2 3.6-4"/>',
    pend: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.3 1.5"/>',
    out: '<path d="M6 3h7v7M13 3 4 12"/>',
    caret: '<path d="M6 3.5 10.5 8 6 12.5"/>'
  };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function Icon(name) { return '<svg class="fr-ic" viewBox="0 0 16 16" aria-hidden="true">' + ICONS[name] + '</svg>'; }

  /** state: work | quiet | idle | closed | live */
  function Lamp(state) { return '<i class="fr-lamp ' + state + '" aria-hidden="true"></i>'; }

  /** on: [[from, to], …] in half hours since midnight; now: the half hour it is; hours: show the scale under it. */
  function DayStrip(p) {
    var cells = '';
    for (var i = 0; i < 48; i++) {
      var lit = p.on.some(function (r) { return i >= r[0] && i < r[1]; });
      cells += '<i class="' + (i === p.now ? 'now' : i > p.now ? 'later' : lit ? 'on' : '') + '"></i>';
    }
    var label = 'Today by half hours: lit when something happened, a tall mark at now.';
    return '<div class="fr-strip" role="img" aria-label="' + label + '">' + cells + '</div>' +
      (p.hours ? '<div class="fr-hours" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>' : '');
  }

  function ForYou(text) { return '<span class="fr-you">' + Icon('you') + esc(text) + '</span>'; }

  /** parts: [[kind, text], …] with kind bad | you | pend | ok | plain | none, most pressing first. */
  function StatusWords(parts) {
    return '<div class="fr-words">' + parts.map(function (part) {
      var kind = part[0], text = esc(part[1]);
      if (kind === 'you') return ForYou(part[1]);
      if (kind === 'plain') return '<span>' + text + '</span>';
      if (kind === 'none') return '<span class="fr-dim">' + text + '</span>';
      return '<span class="fr-w-' + kind + '">' + Icon(kind) + ' ' + text + '</span>';
    }).join('<span class="fr-sep" aria-hidden="true">·</span>') + '</div>';
  }

  function place(n) { return n.x == null ? '' : ' style="left:' + n.x + 'px;top:' + n.y + 'px"'; }

  /**
   * An agent's node, or a group's with group: true.
   * status: bad | pend | ok | none. closed, selected, compact: booleans. x, y: where it stands; without them it is static.
   */
  function Node(n) {
    var cls = 'fr-node' + (n.group ? ' fr-group' : '') + (n.status && n.status !== 'none' ? ' ' + n.status : '') +
      (n.closed ? ' closed' : '') + (n.selected ? ' selected' : '') + (n.x == null ? ' static' : '');
    var top = '<div class="fr-node-top"><b class="fr-name">' + esc(n.name) + '</b>' +
      (n.role ? '<span class="fr-role">' + esc(n.role) + '</span>' : '') +
      '<span class="fr-state">' + (n.lamp ? Lamp(n.lamp) : '') + esc(n.state || '') + '</span></div>';
    var full = !n.compact;
    var doing = full && n.tool ? '<div class="fr-doing"><span>' + esc(n.before) + '</span><span class="fr-tool">' + esc(n.tool) +
      '</span><span>' + esc(n.after) + '</span>' + (n.sessions ? '<span class="fr-dim">' + esc(n.sessions) + '</span>' : '') + '</div>' : '';
    var strip = full && n.on && !n.closed ? DayStrip({ on: n.on, now: 35 }) : '';
    var spent = full && n.spent ? '<div class="fr-spent"><span>TODAY</span><span>' + esc(n.spent) + '</span></div>' : '';
    return '<div class="' + cls + '"' + place(n) + '>' + top + doing + strip + (n.words ? StatusWords(n.words) : '') + spent + '</div>';
  }

  function Fold(text, x, y) {
    return '<div class="fr-fold' + (x == null ? ' static' : '') + '"' + place({ x: x, y: y }) + '>' + Lamp('closed') + esc(text) + '</div>';
  }

  /** opts: pressed (true | false, for a switch), square (a one-letter key) */
  function Key(text, opts) {
    opts = opts || {};
    return '<button type="button" class="fr-key' + (opts.square ? ' square' : '') + '"' +
      (opts.pressed == null ? '' : ' aria-pressed="' + opts.pressed + '"') + '>' + esc(text) + '</button>';
  }

  function SectionHeading(title, count) {
    return '<div class="fr-section">' + esc(title) + (count ? '<b>' + esc(count) + '</b>' : '') + '</div>';
  }

  /**
   * kind: you | bad | ''. For a list whose order matters: ord, the row's place; depth, 1 or 2, a row that
   * comes after the one above it; state, one sentence on whether it can be done now. chip: false leaves
   * the "for you" block out, in a list where every row is the owner's.
   */
  function PanelRow(r) {
    return '<div class="fr-row ' + (r.kind || '') + (r.depth ? ' after-' + r.depth : '') + '">' + (r.ord ? '<span class="fr-ord">' + esc(r.ord) + '</span>' : '') +
      '<div><span class="fr-row-title">' + (r.kind === 'you' && r.chip !== false ? ForYou('for you') + ' ' : '') + esc(r.title) + '</span>' +
      '<span class="fr-row-facts">' + esc(r.facts) + '</span>' + (r.state ? '<span class="fr-row-state' + (r.wait ? ' wait' : '') + '">' + esc(r.state) + '</span>' : '') +
      (r.note ? '<span class="fr-row-note">' + esc(r.note) + '</span>' : '') + (r.trouble ? '<span class="fr-row-trouble">' + Icon('bad') + ' ' + esc(r.trouble) + '</span>' : '') +
      '</div>' + (r.out === false ? '' : '<span class="fr-row-out" title="Open on GitHub">' + Icon('out') + '</span>') + '</div>';
  }

  /**
   * A state inside a kind, with its count. closed: true or false makes it a key that opens the list in place;
   * left out, it is a plain heading. quiet: a milestone inside an opened list.
   */
  function SubList(title, count, opts) {
    opts = opts || {};
    var inner = '<span>' + esc(title) + '</span><b>' + esc(count) + '</b>';
    if (opts.closed == null) return '<div class="fr-sub' + (opts.quiet ? ' quiet' : '') + '">' + inner + '</div>';
    return '<button type="button" class="fr-sub" aria-expanded="' + !opts.closed + '">' + Icon('caret') + inner + '</button>';
  }

  /** pairs: [[label, value, where it comes from], …] */
  function Facts(pairs) {
    return '<dl class="fr-facts">' + pairs.map(function (f) {
      return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + (f[2] ? '<small>' + esc(f[2]) + '</small>' : '') + '</dd>'; }).join('') + '</dl>';
  }

  /** paths: [d, …]; flow: [d, …], the stretches whose agent is in a turn. */
  function Trace(p) {
    return '<svg class="fr-traces" viewBox="0 0 ' + p.width + ' ' + p.height + '" aria-hidden="true"><path d="' + p.paths.join('') + '"/>' +
      (p.flow || []).map(function (d) { return '<path class="fr-flow" d="' + d + '"/>'; }).join('') +
      (p.pads || []).map(function (xy) { return '<rect class="fr-pad" x="' + (xy[0] - 3) + '" y="' + (xy[1] - 3) + '" width="6" height="6"/>'; }).join('') + '</svg>';
  }

  /** The bar's readouts: [[label, value], …]; live: the sentence on how fresh the sources are. */
  function Readout(p) {
    return '<span class="fr-readout">' + p.items.map(function (i) { return '<span>' + esc(i[0]) + ' <b>' + esc(i[1]) + '</b>' + (i[2] ? ' · ' + esc(i[2]) : '') + '</span>'; }).join('') +
      (p.live ? '<span>' + Lamp('live') + '&nbsp; ' + esc(p.live) + '</span>' : '') + '</span>';
  }

  // ── Invented data for the drawings ──────────────────────────────────────────────────────────
  var NONE = [['none', 'No pull requests open or merged today']];
  var AGENTS = {
    mara: { name: 'Mara', role: 'Planner', lamp: 'idle', state: 'Idle · 4 min', before: 'Last tool: ', tool: 'SendMessage', after: ', 50 min ago', on: [[18, 22], [26, 31], [33, 34]], words: NONE, spent: 'est. $0.86 · 1.1M tokens' },
    odile: { name: 'Odile', role: 'Designer', lamp: 'idle', state: 'Idle · 8 min', before: 'Last tool: ', tool: 'Read', after: ', 8 min ago', on: [[20, 24], [28, 35]], words: NONE, spent: 'est. $0.86 · 1.1M tokens' },
    tomas: { name: 'Tomas', role: 'Coder', status: 'bad', lamp: 'work', state: 'Working · 22 min', before: 'Running ', tool: 'Bash', after: ' for 2 min', sessions: '2 sessions', on: [[18, 25], [26, 31], [32, 36]],
      words: [['bad', '1 in trouble'], ['you', '1 for you'], ['plain', '1 more open'], ['plain', '1 merged today']], spent: 'est. $3.44 · 4.3M tokens' },
    ines: { name: 'Ines', role: 'Coder', status: 'ok', lamp: 'quiet', state: 'Quiet · 14 min', before: 'Last tool: ', tool: 'Edit', after: ', 15 min ago', on: [[19, 24], [27, 34]], words: [['ok', '2 merged today']], spent: 'est. $1.72 · 2.1M tokens' },
    bram: { name: 'Bram', role: 'Coder', status: 'pend', lamp: 'idle', state: 'Idle · 4 min', before: 'Last tool: ', tool: 'read_console_messages', after: ', 4 min ago', on: [[22, 26], [30, 35]], words: [['pend', '3 open']], spent: 'est. $1.72 · 2.1M tokens' },
    kei: { name: 'Kei', role: 'Coder', status: 'pend', closed: true, lamp: 'closed', state: 'Closed · 2 days', words: [['you', '1 for you']] }
  };
  var GROUPS = [
    { group: true, name: 'Across every project', state: '2 agents', spent: 'est. $0.86 · 1.1M tokens', agents: ['odile'], fold: 'Noor · Designer · closed 3 days' },
    { group: true, name: 'Orchard', state: '2 agents', words: [['you', '2 decisions for you'], ['you', '1 thing only you can do']], spent: 'est. $5.16 · 6.4M tokens', agents: ['tomas', 'ines'] },
    { group: true, name: 'Lantern', state: '2 agents', spent: 'est. $1.72 · 2.1M tokens', agents: ['bram', 'kei'] }
  ];
  function at(n, x, y, more) { var o = {}; for (var k in n) o[k] = n[k]; o.x = x; o.y = y; for (var m in more || {}) o[m] = more[m]; return o; }

  // Rows used by more than one drawing. Invented, like everything here.
  var PR = {
    you: PanelRow({ kind: 'you', title: 'Recipes scale to a number of servings', facts: 'orchard-app#41 · Out of draft · read by Ines at 3f2a91c' }),
    bad: PanelRow({ kind: 'bad', title: 'Convert units on a recipe', facts: 'orchard-app#43 · Draft · no read yet', trouble: 'Checks failed 4 h ago' }),
    plain: PanelRow({ title: 'Share a recipe by link', facts: 'orchard-app#44 · Draft · no read yet' })
  };
  var ISSUE = {
    blocked: PanelRow({ title: 'Share links expire', facts: 'orchard-app#61 · In progress · 9 days ago', note: 'Blocked by orchard-app#60' }),
    progress: PanelRow({ title: 'A print view for a recipe', facts: 'orchard-app#57 · In progress · 12 days ago' })
  };
  function head(title, sub, lamp, key) {
    return '<div class="fr-between"><h2 class="fr-title">' + esc(title) + '</h2>' + Key(key || 'Esc · close') + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center">' + (lamp ? Lamp(lamp) : '') + sub + '</div>';
  }
  function still(text) { return '<div class="fr-dim" style="font-size:12px;line-height:17px">' + esc(text) + '</div>'; }

  /** Four panels side by side, for the drawing of what is pending by kind (issue #40). */
  function Panels() {
    var agent = '<aside class="fr-panel static" aria-label="Tomas">' +
      head('Tomas', '<span>Working · 22 min</span><span class="fr-dim">· Coder · Orchard · 2 sessions</span>', 'work') +
      SectionHeading('Pull requests', '13 open') +
      StatusWords([['bad', '2 in trouble'], ['you', '2 for you'], ['plain', '9 more open']]) +
      SubList('For you', 2) + '<div class="fr-rows">' + PR.you +
        PanelRow({ kind: 'you', title: 'Print a recipe', facts: 'orchard-app#42 · Out of draft · read by Ines at 3f2a91c' }) + '</div>' +
      SubList('In trouble', 2) + '<div class="fr-rows">' + PR.bad +
        PanelRow({ kind: 'bad', title: 'Share a recipe by link', facts: 'orchard-app#44 · Out of draft · no Read line', trouble: 'Conflicts' }) + '</div>' +
      SubList('Other open', 9, { closed: true }) +
      SectionHeading('Issues', '4 open') +
      StatusWords([['you', '1 for you'], ['plain', '1 blocked'], ['plain', '2 in progress']]) +
      '<div class="fr-rows">' +
        PanelRow({ kind: 'you', title: 'Which unit names does a recipe show?', facts: 'orchard-app#65 · A decision · 2 days ago', note: 'Recommendation: the short ones, "g" and "ml".' }) +
        ISSUE.blocked + ISSUE.progress +
        PanelRow({ title: 'Units convert between metric and cups', facts: 'orchard-app#58 · In progress · 12 days ago' }) + '</div>' +
      SectionHeading('Merged today', '1') +
      '<div class="fr-rows">' + PanelRow({ title: 'Pictures load as you scroll', facts: 'orchard-app#40 · 1 h ago' }) + '</div>' +
      still('Activity, messages, spending and sessions follow, as they are today.') + '</aside>';

    var prs = SectionHeading('Pull requests', '5 open') +
      StatusWords([['bad', '1 in trouble'], ['you', '1 for you'], ['plain', '3 more open']]) +
      '<div class="fr-rows">' +
        PanelRow({ kind: 'you', title: 'Recipes scale to a number of servings', facts: 'Tomas · orchard-app#41 · Out of draft · read by Ines at 3f2a91c' }) +
        PanelRow({ kind: 'bad', title: 'Convert units on a recipe', facts: 'Tomas · orchard-app#43 · Draft · no read yet', trouble: 'Checks failed 4 h ago' }) +
        PanelRow({ title: 'Share a recipe by link', facts: 'Tomas · orchard-app#44 · Draft · no read yet' }) +
        PanelRow({ title: 'Search by ingredient', facts: 'Ines · orchard-app#45 · Draft · no read yet' }) +
        PanelRow({ title: 'A list that sorts by date', facts: 'No author named · orchard-app#54 · Out of draft · read by Ines at c1d22f0 · changed since' }) + '</div>';
    var issuesTop = SectionHeading('Issues', '63 open') +
      StatusWords([['you', '3 for you'], ['plain', '2 blocked'], ['plain', '4 in progress'], ['plain', '54 not started']]) +
      SubList('For you', 3) + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', title: 'How long is a shared recipe link valid?', facts: 'orchard-app#60 · A decision · 6 days ago', note: 'Holds up orchard-app#61 · Recommendation: 30 days.' }) +
        PanelRow({ kind: 'you', title: 'Type the key for the mail provider', facts: 'orchard-app#62 · Only you can do · 6 days ago' }) +
        PanelRow({ kind: 'you', title: 'Which colours for the labels?', facts: 'orchard-app#63 · A decision · 6 days ago' }) + '</div>' +
      SubList('Blocked', 2) + '<div class="fr-rows">' +
        PanelRow({ title: 'Share links expire', facts: 'orchard-app#61 · Tomas · 9 days ago', note: 'Blocked by orchard-app#60' }) +
        PanelRow({ title: 'Mail a shopping list', facts: 'orchard-app#64 · Not started · 8 days ago', note: 'Blocked by orchard-app#62' }) + '</div>' +
      SubList('In progress', 4) + '<div class="fr-rows">' +
        PanelRow({ title: 'A print view for a recipe', facts: 'orchard-app#57 · Tomas · 12 days ago' }) +
        PanelRow({ title: 'Units convert between metric and cups', facts: 'orchard-app#58 · Tomas · 12 days ago' }) +
        PanelRow({ title: 'Search finds an ingredient', facts: 'orchard-app#59 · Ines · 10 days ago' }) +
        PanelRow({ title: 'Recipes keep their photo when edited', facts: 'orchard-app#66 · No agent named · 3 days ago' }) + '</div>';
    var project = '<aside class="fr-panel static" aria-label="Orchard">' +
      head('Orchard', '<span>2 agents</span><span class="fr-dim">· 1 repository</span>') + prs + issuesTop +
      SubList('Not started', 54, { closed: true }) +
      SectionHeading('Merged today', '3') + still('Three rows, then spending today by agent, as they are today.') + '</aside>';

    var opened = '<aside class="fr-panel static" aria-label="Orchard, with the issues nobody has started opened">' +
      head('Orchard', '<span>2 agents</span><span class="fr-dim">· 1 repository</span>') +
      still('The same panel further down, with "Not started" opened. "For you", "Blocked" and "In progress" stand above it, open, as in the panel beside.') +
      SectionHeading('Issues', '63 open') +
      SubList('Not started', 54, { closed: false }) +
      SubList('First release', 21, { closed: false }) + '<div class="fr-rows">' +
        PanelRow({ title: 'A recipe has a cooking time', facts: 'orchard-app#12 · 40 days ago' }) +
        PanelRow({ title: 'Steps can be reordered', facts: 'orchard-app#14 · 38 days ago' }) +
        PanelRow({ title: 'A shopping list from a recipe', facts: 'orchard-app#19 · 33 days ago' }) +
        PanelRow({ title: 'Ingredients group under headings', facts: 'orchard-app#21 · 30 days ago' }) + '</div>' +
      still('(Seventeen more rows, not drawn. The oldest comes first.)') +
      SubList('Later', 26, { closed: true }) +
      SubList('No milestone', 7, { closed: true }) + '</aside>';

    var facts = '<aside class="fr-panel static" aria-label="Share links expire">' +
      '<div>' + Key('‹ Orchard') + '</div>' +
      '<h3 class="fr-item-title">Share links expire</h3>' +
      '<div class="fr-mono fr-dim">orchard-app#61 · an issue</div>' +
      Facts([
        ['State', 'In progress, and blocked', 'It names an agent. One open issue blocks it.'],
        ['Held by', 'Tomas', 'Its description starts with "Agent: Tomas".'],
        ['Assigned', 'Yes', 'On GitHub.'],
        ['Blocked by', 'orchard-app#60, open', 'How long is a shared recipe link valid? · Waits for you'],
        ['Holds up', 'Nothing'],
        ['Milestone', 'First release'],
        ['Labels', 'links'],
        ['Opened', '9 days ago']
      ]) +
      '<div>' + Key('Open on GitHub') + '</div>' +
      '<div style="color:var(--ink-2)">It is not for you. What blocks it is: orchard-app#60 waits for you.</div>' +
      SectionHeading('An issue that names no agent') +
      Facts([
        ['Held by', 'No agent named', 'Its description doesn\'t start with an "Agent:" line. It shows under its project.'],
        ['Assigned', 'Yes', 'On GitHub. That says somebody took it, not who.']
      ]) +
      SectionHeading('An issue that waits for the owner') +
      Facts([['State', 'Waits for you: a decision', 'It has your label.'], ['Held by', 'No agent named', 'Its description doesn\'t start with an "Agent:" line.'], ['Assigned', 'No', 'On GitHub.'], ['It says', 'Recommendation: 30 days.']]) + '</aside>';

    return '<div class="fr" style="display:flex;gap:28px;align-items:flex-start;padding:28px;background:var(--glass);width:1608px;box-sizing:border-box">' + agent + project + opened + facts + '</div>';
  }

  /** kind: '' | 'bad'. Why a message is under "Worth knowing". */
  function Tag(text, kind) { return '<span class="fr-tag' + (kind ? ' ' + kind : '') + '">' + esc(text) + '</span>'; }
  /** The agent's own words, one line, under a label that says what they are. */
  function Own(label, words) { return '<div class="fr-own"><span class="fr-label">' + esc(label) + '</span><q>' + esc(words) + '</q></div>'; }
  /** One tool call: its name, when, and, when it is allowed, the agent's own description of it. */
  function Call(name, when, described) {
    return '<div class="fr-call"><span class="fr-mono">' + esc(name) + '</span><span class="fr-mono fr-dim">' + esc(when) + '</span>' + (described ? '<q>' + esc(described) + '</q>' : '') + '</div>';
  }
  /** One conversation that a rule picked: its tags, who and when, the newest picked message's first line, and how many more. */
  function known(tags, who, words, more) {
    return '<div class="fr-row"><div><span class="fr-row-title" style="display:flex;flex-wrap:wrap;gap:4px 6px;align-items:center">' +
      tags.map(function (t) { return Tag(t, t === 'Could not be delivered' ? 'bad' : ''); }).join('') + '<span>' + esc(who.split(' · ')[0]) + '</span><span class="fr-mono fr-dim">· ' + esc(who.split(' · ').slice(1).join(' · ')) + '</span></span>' +
      '<span style="display:block;color:var(--ink-2)">' + esc(words) + '</span>' +
      (more ? '<span class="fr-row-facts">' + esc(more) + '</span>' : '') + '</div></div>';
  }
  var RULE = 'Conversations from the last two days where a message could not be delivered, got nothing back in four hours, or says in its first sentence that a decision or something else waits for you. Picked by these rules, not by reading them.';

  /**
   * More about an agent (issue #45): who and where, what it is doing now, what was said that is worth knowing.
   * Two panels: a working agent and an idle one. The owner allowed the agent's own words, one line each.
   */
  function AgentPanel() {
    function tomas(words) {
      return '<aside class="fr-panel static" aria-label="Tomas">' +
        head('Tomas', '<span>Working · 22 min</span><span class="fr-dim">· Coder · Orchard</span>', 'work') +
        Facts([['Working in', 'orchard-app, on branch 61-share-links', 'Share links expire · orchard-app#61'], ['Model', 'claude-opus-5-5, effort high'], ['Sessions', '2 open, the first since 09:10']]) +
        SectionHeading('Now') +
        (words ? Own('Its last reply, first line', 'The expiry is stored with the link. Next: the page that says a link has run out.') : '') +
        '<div>Running <span class="fr-mono">Bash</span> for 2 min.' + (words ? ' <q style="color:var(--ink-2)">Run the tests for share links</q>' : '') + '</div>' +
        '<div class="fr-mono fr-dim">This turn · since 19:02 · 31 tool calls · mostly Bash and Edit</div>' +
        SectionHeading('Worth knowing', '2') + still(RULE) +
        '<div class="fr-rows">' +
          known(['Says it waits for you'], 'With Ines · 20 min ago', 'The print view waits for the owner\'s yes. Both can leave draft.', 'and 3 more in this conversation') +
          known(['Nothing back for 5 h'], 'With Mara · 14:10', 'Scaling is up for a read.') + '</div>' +
        SectionHeading('Pull requests', '3 open') + still('Pull requests, Issues and Merged today follow, as in the panels by kind.') +
        SectionHeading('Activity', '42 tool calls in the last hour') +
        '<div>' + DayStrip({ on: AGENTS.tomas.on, now: 35, hours: true }) + '</div>' +
        '<div class="fr-dim" style="font-size:12px;line-height:17px">Active today from 09:10 until now, with 2 breaks of 15 minutes or more</div>' +
        SubList('This turn', 31) + '<div class="fr-rows" style="padding-left:12px">' +
          Call('Bash', 'running 2 min', words && 'Run the tests for share links') +
          Call('Edit', '4 min ago') + Call('Read', '6 min ago') +
          Call('Bash', '7 min ago', words && 'Format the changed files') + '</div>' +
        SubList('Earlier in this turn', 27, { closed: true }) +
        SubList('The turn before', 58, { closed: true }) +
        '<div class="fr-mono fr-dim" style="padding-left:12px">Ended 18:02 · ran 41 min</div>' +
        SectionHeading('Messages', '2 agents') + still('Every message, as today. Then Spending.') +
        SectionHeading('Sessions', '2') +
        '<div class="fr-rows">' +
          PanelRow({ title: 'Working · since 19:02', facts: 'Started 09:10 · claude-opus-5-5 · effort high', note: 'orchard-app · 61-share-links', out: false }) +
          PanelRow({ title: 'Idle · 1 h', facts: 'Started 11:40 · claude-opus-5-5 · effort medium', note: 'orchard-app · main', out: false }) + '</div></aside>';
    }
    var odile = '<aside class="fr-panel static" aria-label="Odile">' +
      head('Odile', '<span>Idle · 8 min</span><span class="fr-dim">· Designer</span>', 'idle') +
      Facts([['Working in', 'orchard-design, on branch main'], ['Model', 'claude-opus-5-5, effort high'], ['Sessions', '1 open, since 13:05']]) +
      SectionHeading('Now') +
      Own('Its last reply, first line', 'Both drawings are up. I wait for Mara\'s word on the print view.') +
      '<div>Last wrote to Mara at 19:38. Nothing back since.</div>' +
      '<div class="fr-mono fr-dim">The last turn · ended 19:38 · ran 12 min · 14 tool calls</div>' +
      SectionHeading('Worth knowing', '3') + still(RULE) +
      '<div class="fr-rows">' +
        known(['Could not be delivered'], 'With Kei · 18:20', 'Can you look at the colours on a phone?') +
        known(['Says a decision waits'], 'With Tomas · 17:50', 'The label colours wait on a decision, orchard-app#63.', 'and 2 more in this conversation') +
        known(['Says it waits for you', 'Nothing back for 5 h'], 'With Mara · 14:02', 'Ask the owner which print view comes first.') + '</div>' +
      SectionHeading('Activity', '6 tool calls in the last hour') + still('The strip of the day and the turns, as in the first panel. Then Messages, Spending and Sessions.') +
      '</aside>';
    return '<div class="fr" style="display:flex;gap:28px;align-items:flex-start;padding:28px;background:var(--glass);width:832px;box-sizing:border-box">' + tomas(true) + odile + '</div>';
  }

  /**
   * What waits for the owner, in the order to do it (issue #61). Four panels: the list "Needs you" opens,
   * one pull request of the run, a project with something merged and not released, and the notice.
   */
  function Run() {
    var list = '<aside class="fr-panel static" aria-label="For you">' +
      head('For you', '<span>10 things</span><span class="fr-dim">· GitHub read 40 s ago</span>') +
      SectionHeading('To merge', '5 · 2 can go now') +
      SubList('orchard-app', 3) + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, ord: '1', title: 'Recipes scale to a number of servings', facts: 'Tomas · #41 · +212 −38 in 9 files · out of draft 3 days', state: 'Can be merged · cuts a minor release' }) +
        PanelRow({ kind: 'you', chip: false, ord: '2', depth: 1, title: 'Print a recipe', facts: 'Tomas · #42 · +96 −12 in 4 files · out of draft 2 days', state: 'After #41 · cuts a patch release', wait: true }) +
        PanelRow({ kind: 'you', chip: false, ord: '3', depth: 2, title: 'A print view keeps its photo', facts: 'Ines · #46 · +31 −4 in 2 files · out of draft 5 h', state: 'After #42 · cuts a patch release', wait: true }) + '</div>' +
      SubList('lantern-site', 2) + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, ord: '4', title: 'A list that sorts by date', facts: 'Bram · #18 · +40 −6 in 2 files · out of draft 6 days', state: 'Can be merged' }) +
        PanelRow({ kind: 'you', chip: false, ord: '5', title: 'An archive page', facts: 'Bram · #21 · +388 −120 in 14 files · out of draft 24 h', state: 'Not yet: waits for #20, a draft', wait: true }) + '</div>' +
      SectionHeading('To decide', '3') + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, title: 'How long is a shared recipe link valid?', facts: 'orchard-app#60 · waiting 6 days', state: 'Holds up 3 issues', note: 'Recommendation: 30 days.' }) +
        PanelRow({ kind: 'you', chip: false, title: 'Which unit names does a recipe show?', facts: 'orchard-app#65 · waiting 2 days', state: 'Holds up 1 issue', note: 'Recommendation: the short ones, "g" and "ml".' }) +
        PanelRow({ kind: 'you', chip: false, title: 'Which colours for the labels?', facts: 'orchard-app#63 · waiting 6 days', state: 'Holds up nothing', wait: true }) + '</div>' +
      SectionHeading('Only you can do', '2') + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, out: false, title: 'Open Kei\'s session', facts: 'Reads Bram\'s work · closed 2 days', state: '2 drafts wait for a read: lantern-site#20, #22' }) +
        PanelRow({ kind: 'you', chip: false, title: 'Type the key for the mail provider', facts: 'orchard-app#62 · waiting 6 days', state: 'Holds up 1 issue' }) + '</div>' +
      still('A press anywhere on a row opens its facts. "‹" and "›" there go through this list in this order, and "‹ For you" comes back to the row just left.') + '</aside>';

    var one = '<aside class="fr-panel static" aria-label="Print a recipe">' +
      '<div class="fr-between">' + Key('‹ For you') + '<span style="display:flex;gap:6px;align-items:center"><span class="fr-mono fr-dim">2 of 10</span>' + Key('‹', { square: true }) + Key('›', { square: true }) + '</span></div>' +
      '<h3 class="fr-item-title">Print a recipe</h3>' +
      '<div class="fr-mono fr-dim">orchard-app#42 · a pull request · Tomas</div>' +
      Facts([
        ['Can merge', 'After #41', 'Its base is #41\'s branch, and #41 is open.'],
        ['Size', '+96 −12 in 4 files'],
        ['Out of draft', '2 days ago'],
        ['Checks', 'Passed 2 days ago', 'At its last commit.'],
        ['Read', 'By Ines at 3f2a91c', 'Its last commit.'],
        ['Release', 'A patch release', 'Its title starts with "fix".']
      ]) +
      '<div>' + Key('Open on GitHub') + '</div>' +
      SectionHeading('How a row says where it stands') +
      Facts([
        ['Can be merged', 'Out of draft, checks passed, no conflict, and nothing it needs is open.'],
        ['After #41', 'It needs #41, which is yours and comes first in the list.'],
        ['Not yet', 'It needs one that is not yours to merge: a draft, or in trouble. It says which.'],
        ['Needs first', 'From its base branch, or a line "Needs first: #41." in its description.']
      ]) +
      SectionHeading('The order') +
      still('Repositories by their oldest pull request for you. Inside one, a stack from the bottom up, then the oldest out of draft first. Decisions by how many open issues each holds up, then the oldest.') + '</aside>';

    var orchard = { group: true, name: 'Orchard', state: '2 agents', words: [['you', '3 decisions for you'], ['you', '1 thing only you can do'], ['plain', '5 merged, not released']], spent: 'est. $5.16 · 6.4M tokens' };
    // No status: a node's colour comes only from the agent's own pull requests, and Kei has none here.
    var kei = { name: 'Kei', role: 'Coder', closed: true, lamp: 'closed', state: 'Closed · 2 days', words: [['you', '2 drafts wait for a read here']] };
    var project = '<div style="display:flex;flex-direction:column;gap:20px;width:var(--panel-width)">' +
      '<div style="display:flex;flex-direction:column;gap:14px;width:244px">' + Node(orchard) + Node(kei) + '</div>' +
      '<aside class="fr-panel static" aria-label="Orchard">' +
      head('Orchard', '<span>2 agents</span><span class="fr-dim">· 1 repository</span>') +
      still('Pull requests, Issues and Merged today stand above, as they are.') +
      SectionHeading('Not released', '5 merged') +
      SubList('orchard-app · since v1.4.2', 5, { closed: false }) + '<div class="fr-rows">' +
        PanelRow({ title: 'Pictures load as you scroll', facts: 'Tomas · #40 · merged 1 h ago' }) +
        PanelRow({ title: 'Search finds an ingredient', facts: 'Ines · #39 · merged yesterday' }) +
        PanelRow({ title: 'A recipe keeps its place when edited', facts: 'Ines · #37 · merged 3 days ago' }) + '</div>' +
      still('(Two more rows, not drawn.) v1.4.2 was released 4 days ago. Nothing here waits: it says what a release would carry.') +
      SectionHeading('A repository where a merge is the release') +
      still('It has no "Not released", and its project\'s node doesn\'t say so.') + '</aside></div>';

    var notice = '<aside class="fr-panel static" aria-label="The notice">' +
      head('The notice', '<span class="fr-dim">What the browser shows, in its own frame. Words only.</span>', null, 'Drawing') +
      SectionHeading('One new thing') +
      Facts([
        ['Title', 'Fremen: 1 new for you'],
        ['To merge', 'Print a recipe · orchard-app#42'],
        ['To decide', 'Which unit names does a recipe show? · orchard-app#65'],
        ['Only you', 'Open Kei\'s session: 2 drafts wait for a read']
      ]) +
      SectionHeading('Several in one reading') +
      Facts([['Title', 'Fremen: 3 new for you'], ['Says', '2 to merge · 1 to decide']]) +
      SectionHeading('It never fires') +
      still('When the count goes down. For "Worth knowing". For what was already there when the page opened. Twice for one thing. A press on it brings the page forward and opens "For you".') +
      SectionHeading('Under "View"') +
      still('The four options of the view, then:') +
      '<div>' + Key('Reset view') + '</div>' +
      '<div style="border-top:1px solid var(--edge)"></div>' +
      '<div class="fr-between"><span>Notices</span><span class="fr-switch">' + Key('Off', { pressed: true }) + Key('On', { pressed: false }) + '</span></div>' +
      still('Off until turned on. The browser asks its question then, once, and not when the page opens. "Reset view" leaves it as it is.') +
      Facts([
        ['Refused', 'Your browser doesn\'t let this page show notices. Its settings for this page change that.'],
        ['No answer', 'The browser has given no answer. "On" asks it.'],
        ['Can\'t', 'This browser can\'t show notices for this page.']
      ]) +
      SectionHeading('The tab') +
      '<div class="fr-mono">(10) Fremen</div>' +
      still('The count of "Needs you", whether notices are on or off. "Fremen" alone at none.') + '</aside>';

    return '<div class="fr" style="display:flex;gap:28px;align-items:flex-start;padding:28px;background:var(--glass);width:1608px;box-sizing:border-box">' + list + one + project + notice + '</div>';
  }

  /** How much of a limit is used: ten cells, the figure, and when it starts again. reached: true at the limit. */
  function Meter(label, pct, again, reached) {
    var lit = Math.round(pct / 10), cells = '';
    for (var i = 0; i < 10; i++) cells += '<i' + (i < lit ? ' class="on"' : '') + '></i>';
    return '<span class="fr-meter' + (reached ? ' bad' : '') + '">' + (reached ? Icon('bad') : '') + '<span>' + esc(label) + '</span><span class="fr-cells" aria-hidden="true">' + cells + '</span><b>' + pct + '%</b>' +
      (again ? '<span>· again ' + esc(again) + '</span>' : '') + '</span>';
  }
  function bar(needs, limits) {
    return '<header class="fr-bar static"><span class="fr-wordmark">Fremen</span><button type="button" class="fr-needs">' + Icon('you') + 'Needs you ' + needs + '</button>' +
      Key('View') + '<span class="fr-readout">' + limits + '<span>Today <b>est. $8.62</b></span><span>' + Lamp('live') + '&nbsp; Sessions live</span></span></header>';
  }

  /**
   * A session stopped on the owner, and the plan's limits (issue #62). The bar at four levels, two stopped
   * nodes, the list "Needs you" opens, an agent's panel, and what each thing reads.
   */
  function Stopped() {
    var bars = '<div style="display:flex;flex-direction:column;gap:10px">' +
      bar(8, Meter('5 h', 22, '14:10') + Meter('Week', 31)) + still('Far from a limit. Plain figures.') +
      bar(8, Meter('5 h', 92, '14:10') + Meter('Week', 64)) + still('Near one. Still plain: the figure says it, and nothing is wrong yet.') +
      bar(8, Meter('5 h', 100, '14:10', true) + Meter('Week', 71)) + still('At a limit. The triangle and the trouble colour: every agent is stopped until 14:10.') +
      bar(8, '<span>Plan limits <b>not read</b></span>') + still('Without the status line, or before any open session has had its first answer. The hub can\'t know the size of the plan, so it shows no figure and guesses none.') + '</div>';

    var tomas = { name: 'Tomas', role: 'Coder', status: 'bad', lamp: 'work', state: 'Working · 22 min', before: 'Wants to run ', tool: 'Bash', after: '', on: [[18, 25], [26, 31], [32, 36]],
      words: [['you', 'Stopped on you · 4 min'], ['bad', '1 in trouble'], ['plain', '2 more open']], spent: 'est. $3.44 · 4.3M tokens' };
    var odile = { name: 'Odile', role: 'Designer', lamp: 'work', state: 'Working · 31 min', before: 'Asked with ', tool: 'AskUserQuestion', after: '', on: [[20, 24], [28, 35]],
      words: [['you', 'Stopped on you · 12 min']], spent: 'est. $0.86 · 1.1M tokens' };
    var nodes = '<div style="display:flex;gap:30px;align-items:flex-start">' +
      '<figure style="margin:0;width:244px;display:flex;flex-direction:column;gap:12px">' + Node(tomas) + '<figcaption class="fr-mono fr-dim">A permission. Known only through the hook. The node keeps its pull requests\' colour.</figcaption></figure>' +
      '<figure style="margin:0;width:244px;display:flex;flex-direction:column;gap:12px">' + Node(odile) + '<figcaption class="fr-mono fr-dim">A question. Known from the session\'s record: the tool that asks has no answer yet. No hook.</figcaption></figure></div>';

    var list = '<aside class="fr-panel static" aria-label="For you">' +
      head('For you', '<span>12 things</span><span class="fr-dim">· GitHub read 40 s ago</span>') +
      SectionHeading('Stopped on you', '2') + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, out: false, title: 'Tomas wants to run Bash', facts: 'Orchard · a permission · 4 min', state: 'Answer in Tomas\'s session' }) +
        PanelRow({ kind: 'you', chip: false, out: false, title: 'Odile asked a question', facts: 'Across every project · a question · 12 min', state: 'Answer in Odile\'s session' }) + '</div>' +
      SectionHeading('To merge', '5 · 2 can go now') + still('The merge run, as it is.') +
      SectionHeading('To decide', '3') + SectionHeading('Only you can do', '2') +
      still('"Stopped on you" comes first: an agent is doing nothing until she answers. The longest wait first.') + '</aside>';

    var panel = '<aside class="fr-panel static" aria-label="Tomas">' +
      head('Tomas', '<span>Working · 22 min</span><span class="fr-dim">· Coder · Orchard</span>', 'work') +
      SectionHeading('Now') +
      '<div>' + ForYou('Stopped on you') + ' <span class="fr-mono fr-dim">a permission · 4 min</span></div>' +
      '<div class="fr-between"><span>Wants to run <span class="fr-mono">Bash</span></span><span class="fr-mono fr-dim">asked 10:42</span></div>' +
      Own('Tomas says of the command', 'Run the unit tests for the converter') +
      still('Answer it in Tomas\'s session. The hub shows the tool\'s name and the agent\'s own line about it, and never the command.') +
      SectionHeading('What the hub keeps from the hook') +
      Facts([['Kept', 'That it is a permission, which session, and when.'], ['Never', 'The notice\'s sentence, the command, or what the tool was given.'], ['Clears', 'When the session\'s record moves again: an answer, yes or no, or a new message.'], ['Dropped', 'A notice from a session outside the hub\'s folders.']]) +
      SectionHeading('Finished and idle is not "stopped"') +
      still('An agent that ended its turn and waits is "Idle", as today. Most idle agents wait for another agent, not for her, so the hub doesn\'t turn them amber.') + '</aside>';

    var limits = '<aside class="fr-panel static" aria-label="Plan limits">' +
      head('Plan limits', '<span class="fr-dim">Opened from the figures in the bar</span>', null, 'Esc · close') +
      Facts([
        ['5 hours', '92% used', 'Starts again at 14:10, in 1 h 20 min.'],
        ['Week', '64% used', 'Starts again on Monday at 09:00.'],
        ['Read', '40 s ago', 'From the status line of Tomas\'s session.'],
        ['Whose', 'One account', 'Every agent here draws on the same limits.']
      ]) +
      SectionHeading('When the figures are old') +
      '<div>' + Meter('5 h', 62, '14:10') + ' <span class="fr-mono fr-dim">· read 25 min ago</span></div>' +
      still('An idle session shows the last figures it was given. Past ten minutes the bar says how old they are, counted from the last time they came with an answer.') +
      SectionHeading('At a limit') +
      '<div style="color:var(--bad-text)">' + Icon('bad') + ' The 5-hour limit is reached. Every agent is stopped until 14:10.</div>' +
      SectionHeading('The notice') +
      Facts([['Stopped', 'Fremen: Tomas is stopped on you'], ['Says', 'A permission, to run Bash'], ['A limit', 'Fremen: the 5-hour limit is reached'], ['Says', 'Every agent is stopped until 14:10']]) +
      still('A stopped session raises its notice at once, not at the next reading of GitHub. Each fires once.') + '</aside>';

    return '<div class="fr" style="display:flex;gap:28px;align-items:flex-start;padding:28px;background:var(--glass);width:2180px;box-sizing:border-box">' +
      '<div style="display:flex;flex-direction:column;gap:26px;width:1000px">' + bars + nodes + '</div>' + list + panel + limits + '</div>';
  }

  /** A key that changes something outside the page. Told from a key that only shows by its double frame and its mark, not by colour. */
  function ActKey(text) { return '<button type="button" class="fr-key act"><i aria-hidden="true"></i>' + esc(text) + '</button>'; }
  /** What an act will do, said before it is done. The way out comes first and has the keyboard. */
  function Sheet(sentence, act, note, field) {
    return '<div class="fr-sheet" role="dialog" aria-label="' + esc(act) + '"><div>' + esc(sentence) + '</div>' + (field || '') + (note ? '<div class="fr-dim" style="font-size:12px;line-height:17px">' + esc(note) + '</div>' : '') +
      '<div style="display:flex;gap:8px;justify-content:flex-end">' + '<button type="button" class="fr-key focus">Not now</button>' + ActKey(act) + '</div></div>';
  }
  function Field(label, value, hint) { return '<label class="fr-field"><span class="fr-label">' + esc(label) + '</span><span class="fr-input' + (value ? '' : ' empty') + '">' + esc(value || hint || 'One message') + '</span></label>'; }
  function said(text, kind) { return '<div class="fr-said' + (kind ? ' ' + kind : '') + '">' + (kind === 'bad' ? Icon('bad') + ' ' : '') + esc(text) + '</div>'; }

  /**
   * The hub acts (issue #63): a merge key, a reply, pause and go on, and starting an agent. Four panels.
   * The owner decided what each act does and when its key is there (L57, L84); the sheet and the words are design.
   */
  function Acts() {
    var merge = '<aside class="fr-panel static" aria-label="Recipes scale to a number of servings">' +
      '<div class="fr-between">' + Key('‹ For you') + '<span style="display:flex;gap:6px;align-items:center"><span class="fr-mono fr-dim">1 of 10</span>' + Key('‹', { square: true }) + Key('›', { square: true }) + '</span></div>' +
      '<h3 class="fr-item-title">Recipes scale to a number of servings</h3>' +
      '<div class="fr-mono fr-dim">orchard-app#41 · a pull request · Tomas</div>' +
      Facts([['Can merge', 'Yes', 'Out of draft, checks passed, no conflict, read at its last commit, and nothing it needs is open.'], ['Release', 'A minor release', 'Its title starts with "update".']]) +
      '<div style="display:flex;gap:8px">' + ActKey('Squash and merge') + Key('Open on GitHub') + '</div>' +
      SectionHeading('After the press, before anything happens') +
      Sheet('Squash and merge #41 into main. Its title cuts a minor release.', 'Merge', 'It is public and can\'t be taken back.') +
      SectionHeading('Then') +
      said('Merging #41…') + said('Merged #41 into main at 10:44. It is under "Merged today".', 'ok') +
      '<div class="fr-said bad">' + Icon('bad') + ' Failed to merge<div class="fr-dim" style="font-size:12px;line-height:17px">GitHub says: "Pull Request is not mergeable"</div></div>' +
      still('Each stays until the next thing she does. After a refusal the row stays where it was. GitHub\'s own sentence stands under it, and when GitHub sends none, nothing does.') +
      SectionHeading('No key, and why') +
      Facts([['A draft', 'Can\'t be merged from here: it is a draft.'], ['Checks', 'Can\'t be merged from here: its checks failed 4 h ago.'], ['Conflict', 'Can\'t be merged from here: it has a conflict.'], ['Read', 'Can\'t be merged from here: it changed since Ines read it.'], ['Needs', 'Can\'t be merged yet: it needs #41 first.']]) +
      still('The hub has no way around these. GitHub\'s own page still has.') + '</aside>';

    var run = '<aside class="fr-panel static" aria-label="For you">' +
      head('For you', '<span>10 things</span><span class="fr-dim">· GitHub read 40 s ago</span>') +
      SectionHeading('To merge', '5 · 2 can go now') +
      SubList('orchard-app', 3) + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, ord: '1', title: 'Recipes scale to a number of servings', facts: 'Tomas · #41 · +212 −38 in 9 files · out of draft 3 days', state: 'Can be merged · cuts a minor release' }) +
        '<div style="margin-left:36px">' + ActKey('Squash and merge') + '</div>' +
        PanelRow({ kind: 'you', chip: false, ord: '2', depth: 1, title: 'Print a recipe', facts: 'Tomas · #42 · +96 −12 in 4 files · out of draft 2 days', state: 'After #41 · cuts a patch release', wait: true }) + '</div>' +
      SubList('lantern-site', 2) + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, ord: '4', title: 'A list that sorts by date', facts: 'Bram · #18 · +40 −6 in 2 files · out of draft 6 days', state: 'Can be merged' }) +
        '<div style="margin-left:36px">' + ActKey('Merge') + '</div></div>' +
      still('A key only on a row that can be merged now. When #41 has merged, #42 says "Can be merged" and gets its key. There is no key for all of them: one press, one merge.') +
      SectionHeading('What every act has in common') +
      Facts([['Told first', 'One sentence says what will happen, before it does.'], ['Once', 'One press does one thing. Nothing acts by itself or on a timer.'], ['Said after', 'The page says what happened, in words that stay.'], ['Way out', 'The sheet opens with the keyboard on "Not now". Escape and a press outside leave it.']]) + '</aside>';

    var talk = '<aside class="fr-panel static" aria-label="Tomas">' +
      head('Tomas', '<span>Working · 22 min</span><span class="fr-dim">· Coder · Orchard</span>', 'work') +
      still('The panel as it is, down to Sessions. Then, at its foot:') +
      SectionHeading('Send to Tomas') +
      Field('A message', '') + '<div class="fr-between">' + still('Arrives as a message from the hub, not as you typing in the session.') + ActKey('Send') + '</div>' +
      SectionHeading('After sending') +
      said('Sent to Tomas at 10:42. The words are in Tomas\'s session; the hub keeps no copy.', 'ok') +
      said('Could not be delivered: Tomas\'s session didn\'t take it. Nothing was sent.', 'bad') +
      SectionHeading('Pause, and go on') +
      '<div style="display:flex;gap:8px">' + ActKey('Pause') + '</div>' +
      said('Asked to pause at 10:42.') + said('Idle since 10:43.') +
      '<div style="display:flex;gap:8px">' + ActKey('Go on') + '</div>' +
      still('The hub asks; it doesn\'t hold. So the page never says "Paused": it says when it asked and what the session did after.') +
      SectionHeading('What the hub sends') +
      Own('Pause', 'The owner paused you: finish the step you are on, start nothing new, and wait.') +
      Own('Go on', 'The owner says: go on.') +
      still('Fixed words, shown here because they are the hub\'s, not hers.') +
      SectionHeading('A closed agent') +
      still('Kei is closed. Nothing can be sent, and there is nothing to pause.') +
      '<div style="display:flex;gap:8px">' + ActKey('Start Kei') + '</div>' +
      Sheet('Start Kei in lantern-site, in the background, with this first message.', 'Start', 'Only an agent of the roster that is closed, in its own folder.', Field('First message', '')) + '</aside>';

    var all = '<div style="display:flex;flex-direction:column;gap:12px;width:850px">' +
      '<header class="fr-bar static"><span class="fr-wordmark">Fremen</span><button type="button" class="fr-needs">' + Icon('you') + 'Needs you 10</button>' + Key('View') + '<span style="margin-left:auto"></span>' + ActKey('Pause all') + '</header>' +
      still('One key in the bar for every open agent. It asks first: "Ask 6 agents to pause? Each finishes the step it is on."') +
      '<header class="fr-bar static"><span class="fr-wordmark">Fremen</span><button type="button" class="fr-needs">' + Icon('you') + 'Needs you 10</button>' + Key('View') + '<span class="fr-readout" style="margin-left:auto"><span>Asked 6 to pause <b>10:42</b> · 4 idle · 2 still working</span></span>' + ActKey('Go on, all') + '</header>' +
      still('After it: when it asked, and what the sessions did since. An agent paused by itself keeps its own "Go on".') +
      '<div style="display:flex;gap:30px;align-items:flex-start;margin-top:8px">' +
        '<figure style="margin:0;width:244px;display:flex;flex-direction:column;gap:12px">' + Node({ name: 'Bram', role: 'Coder', status: 'pend', lamp: 'idle', state: 'Idle · 3 min', before: 'Last tool: ', tool: 'Edit', after: ', 3 min ago', on: [[22, 26], [30, 35]], words: [['plain', 'Asked to pause at 10:42'], ['pend', '3 open']], spent: 'est. $1.72 · 2.1M tokens' }) +
          '<figcaption class="fr-mono fr-dim">On the node: plain words, no colour. Its state stays what Claude Code reports.</figcaption></figure>' +
        '<figure style="margin:0;width:244px;display:flex;flex-direction:column;gap:12px"><div style="display:flex;gap:8px;flex-wrap:wrap">' + Key('View') + ActKey('Merge') + '<button type="button" class="fr-key focus">Not now</button></div>' +
          '<figcaption class="fr-mono fr-dim">A key that shows, a key that acts, and a key with the keyboard. The acting key has a double frame and a mark; no colour tells them apart.</figcaption></figure></div></div>';

    return '<div class="fr" style="display:flex;gap:28px;align-items:flex-start;padding:28px;background:var(--glass);width:2130px;box-sizing:border-box">' + merge + run + talk + all + '</div>';
  }

  /** Room for a step that isn't settled: dashed and empty, as a place for what the hub can't do yet. */
  function room(n) {
    return '<div class="fr-dim" style="padding:8px 10px;border:1px dashed var(--edge);font-size:12px;line-height:17px">' + (n ? '<b>' + esc(n) + '</b> &nbsp;' : '') +
      'Room for one step the phone may need once, to trust this hub. Not settled: it depends on how the connection is encrypted.</div>';
  }
  /** One phone's screen: the bar in two rows, then the body. tree: true presses "Tree". bare: no bar, before pairing. */
  function PhoneFrame(caption, body, opts) {
    opts = opts || {};
    var barTop = opts.bare ? '<div><span class="fr-wordmark">Fremen</span></div>' :
      opts.back ? '<div><span class="fr-wordmark">Fremen</span><button type="button" class="fr-needs">' + Icon('you') + 'Needs you</button>' + Key('Tree') + '</div>' +
      '<div class="fr-readout"><span>' + Lamp('closed') + '&nbsp; From 10:17 · reading again</span></div>' :
      opts.lost ? '<div><span class="fr-wordmark">Fremen</span></div><div class="fr-readout"><span>' + Lamp('closed') + '&nbsp; Hub last heard 10:42 · trying again</span></div>' :
      '<div><span class="fr-wordmark">Fremen</span><button type="button" class="fr-needs">' + Icon('you') + 'Needs you 10</button>' + Key('Tree', { pressed: !!opts.tree }) + '</div>' +
      '<div class="fr-readout"><span>Today <b>est. $8.62</b></span><span>' + Lamp('live') + '&nbsp; Hub heard 4 s ago</span></div>';
    return '<div style="display:flex;flex-direction:column;gap:10px"><div class="fr-label">' + esc(caption) + '</div>' +
      '<div class="fr-phone"><header class="fr-phone-bar">' + barTop + '</header>' + (opts.canvas ? body : '<div class="fr-phone-body">' + body + '</div>') + '</div></div>';
  }

  /**
   * The hub on a phone (issue #64): what it opens on, a pull request's facts, an agent's panel, the tree,
   * pairing on the phone, coming back to the page, the hub out of reach, and on the computer the panel
   * "Phones", off and on. The phone reaches the hub over the home network, by the owner's decision (L85).
   * How the connection is encrypted isn't settled: its one possible step is a dashed, empty place.
   */
  function Phone() {
    var home = PhoneFrame('1 · What it opens on',
      '<div class="fr-between"><h2 class="fr-title">For you</h2><span class="fr-mono fr-dim">10 things</span></div>' +
      still('GitHub read 40 s ago') +
      SectionHeading('To merge', '5 · 2 can go now') +
      SubList('orchard-app', 3) + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, out: false, ord: '1', title: 'Recipes scale to a number of servings', facts: 'Tomas · #41 · +212 −38 in 9 files · out of draft 3 days', state: 'Can be merged · cuts a minor release' }) +
        PanelRow({ kind: 'you', chip: false, out: false, ord: '2', depth: 1, title: 'Print a recipe', facts: 'Tomas · #42 · +96 −12 in 4 files · out of draft 2 days', state: 'After #41 · cuts a patch release', wait: true }) + '</div>' +
      SectionHeading('To decide', '3') + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, out: false, title: 'How long is a shared recipe link valid?', facts: 'orchard-app#60 · waiting 6 days', state: 'Holds up 3 issues', note: 'Recommendation: 30 days.' }) + '</div>' +
      SectionHeading('Only you can do', '2') + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, out: false, title: 'Open Kei\'s session', facts: 'Reads Bram\'s work · closed 2 days', state: '2 drafts wait for a read: lantern-site#20, #22' }) + '</div>' +
      still('The same list, in the same order, as on the computer. A row is one thing to press: it opens its facts as the whole screen. (Six rows are not drawn.)'));

    var facts = PhoneFrame('2 · A pull request\'s facts',
      '<div class="fr-between">' + Key('‹ For you') + '<span style="display:flex;gap:8px;align-items:center"><span class="fr-mono fr-dim">1 of 10</span>' + Key('‹', { square: true }) + Key('›', { square: true }) + '</span></div>' +
      '<h3 class="fr-item-title">Recipes scale to a number of servings</h3>' +
      '<div class="fr-mono fr-dim">orchard-app#41 · a pull request · Tomas</div>' +
      Facts([
        ['Can merge', 'Yes', 'Out of draft, checks passed, no conflict, read at its last commit, and nothing it needs is open.'],
        ['Size', '+212 −38 in 9 files'],
        ['Release', 'A minor release', 'Its title starts with "update".']
      ]) +
      ActKey('Squash and merge') + Key('Open on GitHub') +
      SectionHeading('After the press') +
      Sheet('Squash and merge #41 into main. Its title cuts a minor release.', 'Merge', 'It is public and can\'t be taken back.') +
      still('The sheet stands at the foot of the screen, over the page. Until the page on the computer acts, this screen ends at "Open on GitHub".'));

    var agent = PhoneFrame('3 · An agent\'s panel',
      '<div class="fr-between">' + Key('‹ Tree') + '</div>' +
      '<h2 class="fr-title">Tomas</h2>' +
      '<div style="display:flex;gap:8px;align-items:center">' + Lamp('work') + '<span>Working · 22 min</span><span class="fr-dim">· Coder · Orchard</span></div>' +
      Facts([['Working in', 'orchard-app, on branch 61-share-links'], ['Sessions', '2 open, the first since 07:34']]) +
      SectionHeading('Now') +
      Own('Its last reply, first line', 'The expiry is stored with the link. Next: the page that says a link has run out.') +
      SectionHeading('Worth knowing', '3') +
      SectionHeading('Pull requests', '13 open') + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', out: false, title: 'Recipes scale to a number of servings', facts: 'orchard-app#41 · Out of draft · read by Ines at 3f2a91c' }) + '</div>' +
      still('The same panel, in the same order, as one column that scrolls. Nothing is left out for the phone, and nothing is added.') +
      SectionHeading('Send to Tomas') +
      Field('A message', '') + ActKey('Send') + ActKey('Pause'));

    var W = 244, gx = 62, gy = 44, ah = 88, ay = gy + 106, pitch = ah + 26, tx = gx + 10, paths = [], flow = [], nodes = '';
    paths.push('M' + (gx + W / 2) + ' 0V' + (gy - 18) + 'M-10 ' + (gy - 18) + 'H400M' + (gx + W / 2) + ' ' + (gy - 18) + 'v18');
    nodes += Node(at(GROUPS[0], gx - 294, gy, { compact: true })) + Node(at(GROUPS[1], gx, gy, { compact: true })) + Node(at(GROUPS[2], gx + 294, gy, { compact: true }));
    ['tomas', 'ines'].forEach(function (key, j) {
      var y = ay + j * pitch, d = 'M' + tx + ' ' + (gy + 40) + 'V' + (y + ah / 2 - 8) + 'l8 8h4';
      paths.push(d); if (AGENTS[key].lamp === 'work') flow.push(d);
      nodes += Node(at(AGENTS[key], gx + 22, y, { compact: true }));
    });
    nodes += Node(at(AGENTS.odile, gx - 294 + 22, ay, { compact: true })) + Node(at(AGENTS.bram, gx + 294 + 22, ay, { compact: true }));
    var tree = PhoneFrame('4 · The tree',
      '<div class="fr-phone-canvas"><div class="fr-grid"></div>' + Trace({ width: 388, height: 520, paths: paths, flow: flow }) + nodes +
        '<div class="fr-coord">' + Key('+', { square: true }) + Key('−', { square: true }) + Key('Fit') + '<span class="fr-label">ZM 100 · 3 of 12 on screen</span></div></div>' +
      '<div class="fr-phone-body" style="flex:none">' + still('It opens at full size on the first agent that needs her, in compact nodes. One finger moves it, two zoom, a press on a node opens its panel as the whole screen. "Fit" shows all twelve, too small to read, to choose where to go.') + '</div>',
      { tree: true, canvas: true });

    var pair = PhoneFrame('5 · Pairing, on the phone',
      '<h2 class="fr-title">Pair this phone</h2>' +
      '<div>Press "Show a code" on the computer, under "View", then "Phones". Type it here.</div>' +
      Field('Code', '', 'Six figures') + ActKey('Pair') +
      still('Any device on the home network can open this page, and this is all it sees: no name, no count, no figure.') +
      room() +
      SectionHeading('A wrong code') +
      said('That isn\'t the code on the computer. 4 tries left before this code stops working.', 'bad') +
      SectionHeading('A code that ran out') +
      said('That code ran out. The computer shows a new one, under "View", then "Phones".', 'bad') +
      SectionHeading('Paired') +
      said('Paired for 30 days, until 2 January. The computer lists this phone and can forget it.', 'ok'),
      { bare: true });

    var back = PhoneFrame('6 · Coming back to the page',
      '<div style="display:flex;flex-direction:column;gap:13px;opacity:.5" aria-disabled="true"><div class="fr-between"><h2 class="fr-title">For you</h2></div>' +
      SectionHeading('To merge') + '<div class="fr-sub"><span>orchard-app</span></div>' + '<div class="fr-rows">' +
        PanelRow({ kind: 'you', chip: false, out: false, ord: '1', title: 'Recipes scale to a number of servings', facts: 'Tomas · #41 · +212 −38 in 9 files · out of draft 3 days', state: 'Can be merged · cuts a minor release' }) +
        PanelRow({ kind: 'you', chip: false, out: false, ord: '2', depth: 1, title: 'Print a recipe', facts: 'Tomas · #42 · +96 −12 in 4 files · out of draft 2 days', state: 'After #41 · cuts a patch release', wait: true }) + '</div></div>' +
      still('While it is open the page follows the hub, as on the computer. A phone\'s browser is expected to stop a page behind another app, so the page reads again the moment it is back in front.') +
      still('Until the answer comes, the list it had stays, dimmed, with no counts, and nothing in it can be pressed. The bar says from when it is. With no answer after 5 seconds, the next screen.'),
      { back: true });

    var lost = PhoneFrame('7 · The hub out of reach',
      '<h2 class="fr-title">Can\'t reach the hub</h2>' +
      '<div>The computer may be off or asleep, phones may be turned off on it, or this phone isn\'t on the home network. Last heard at 10:42.</div>' +
      Key('Try again') +
      still('The list is taken away, not left as it was: a count the phone can\'t check isn\'t shown as if it were live, in the list or in the bar. The page tries again by itself while it is open, and the bar says so.') +
      SectionHeading('A phone the computer forgot') +
      '<div>This phone is no longer paired. Pair it again with a code from the computer.</div>' +
      Key('Pair this phone') +
      SectionHeading('What the phone keeps') +
      still('That it is paired, and until when. No list, no title and no conversation stays on the phone after the page closes.'),
      { lost: true });

    function phones(caption, body) {
      return '<div style="display:flex;flex-direction:column;gap:10px"><div class="fr-label">' + esc(caption) + '</div>' +
        '<aside class="fr-panel static" aria-label="Phones">' + head('Phones', '<span class="fr-dim">Under "View"</span>') + body + '</aside></div>';
    }
    /** A phone the hub knows, with its own "Forget" beside it. */
    function phone(title, facts, state) {
      return '<div style="display:flex;gap:8px;align-items:center"><div style="flex:1;min-width:0">' + PanelRow({ out: false, title: title, facts: facts, state: state }) + '</div>' + ActKey('Forget') + '</div>';
    }
    function turned(on) {
      return '<div class="fr-between"><span>Phones on the home network</span><span class="fr-switch" role="group" aria-label="Phones on the home network">' +
        Key('Off', { pressed: !on }) + Key('On', { pressed: on }) + '</span></div>';
    }
    var off = phones('8 · On the computer, off',
      turned(false) + still('Off each time the hub starts, until she turns it on. Nothing outside this computer can reach the hub.') +
      SectionHeading('After a press on "On"') +
      Sheet('Let phones on the home network reach this hub?', 'Turn on', 'Any device on that network can then open the pairing page. It sees nothing else without a code from this screen.') +
      SectionHeading('If it can\'t') +
      said('Couldn\'t turn it on: this computer isn\'t on a network. It is still off.', 'bad') +
      SectionHeading('Turned off again') +
      said('Off since 10:42. No phone can reach the hub.') +
      still('"Off" asks nothing and works at once, for every phone. The hub still knows its phones, and they work again when it is on. "Forget" is what ends one.') +
      SectionHeading('In the bar, while it is on') +
      '<div class="fr-readout" style="margin-left:0"><span>Phones <b>on</b></span><span>' + Lamp('live') + '&nbsp; Sessions live</span></div>' +
      still('So that it is never on without her seeing it. While it is off the bar says nothing of it.'));

    var on = phones('9 · On the computer, on',
      turned(true) + still('Phones on the home network can reach this hub, each with a code.') +
      SectionHeading('Pair a phone') +
      '<div><b>1</b> &nbsp;Open this address on the phone</div>' +
      '<div class="fr-mono" style="padding:8px 10px;border:1px solid var(--edge);background:var(--glass);color:var(--ink);font-size:14px;line-height:20px">https://192.0.2.24:4270</div>' +
      still('An example: the address\'s form isn\'t settled.') +
      room('2') +
      '<div class="fr-between"><span><b>3</b> &nbsp;Type a code on it</span>' + ActKey('Show a code') + '</div>' +
      '<div class="fr-code">472 916</div>' +
      still('Shown on this screen only, once, for 5 minutes. Five wrong tries end it.') +
      said('Paired "A phone, in Safari" at 10:42.', 'ok') +
      said('Five wrong tries ended that code. If they weren\'t yours, another device on the network made them.', 'bad') +
      SectionHeading('Phones the hub knows', '2') + '<div class="fr-rows">' +
        phone('A phone, in Safari', 'Paired 3 December · last here 3 min ago', 'Until 2 January') +
        phone('A tablet, in Chrome', 'Paired 20 November · last here 6 days ago', 'Until 20 December') + '</div>' +
      Sheet('Forget "A phone, in Safari"? It has to be paired again with a new code.', 'Forget') +
      still('The hub names a phone by what its browser says it is, and by the day it was paired. It can\'t know more.') +
      SectionHeading('What a paired phone may do') +
      Facts([
        ['Read', 'Everything this page shows, a conversation between agents included.'],
        ['Act', 'What this page does, each act told first. Until the page here acts, the phone only reads.'],
        ['Never', 'Answer a permission prompt, or show the text of a prompt.']
      ]));

    function row(parts) { return '<div style="display:flex;gap:28px;align-items:flex-start">' + parts.join('') + '</div>'; }
    return '<div class="fr" style="display:flex;flex-direction:column;gap:36px;padding:28px;background:var(--glass);width:2052px;box-sizing:border-box">' +
      row([home, facts, agent, tree]) + row([pair, back, lost, off, on]) + '</div>';
  }

  function Panel() {
    var week = [['M', 52], ['T', 70], ['W', 44], ['T', 86], ['F', 63], ['S', 20], ['S', 100]];
    return '<aside class="fr-panel" aria-label="Tomas">' +
      '<div class="fr-between"><h2 class="fr-title">Tomas</h2>' + Key('Esc · close') + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center">' + Lamp('work') + '<span>Working · 22 min</span><span class="fr-dim">· Coder · Orchard · 2 sessions</span></div>' +
      SectionHeading('Pull requests', '3 open') + StatusWords(AGENTS.tomas.words) +
      '<div class="fr-rows">' + PR.you + PR.bad + PR.plain + '</div>' +
      SectionHeading('Issues', '2 open') +
      '<div class="fr-rows">' + ISSUE.blocked + ISSUE.progress + '</div>' +
      SectionHeading('Activity', '42 tool calls in the last hour') + '<div>' + DayStrip({ on: AGENTS.tomas.on, now: 35, hours: true }) + '</div>' +
      '<div class="fr-rows">' + [['Bash', 'running 2 min'], ['Edit', '4 min ago'], ['read_console_messages', '6 min ago']].map(function (c) {
        return '<div class="fr-between"><span class="fr-mono">' + c[0] + '</span><span class="fr-mono fr-dim">' + c[1] + '</span></div>'; }).join('') + '</div>' +
      SectionHeading('Messages', '2 agents') +
      '<div class="fr-row"><div><span class="fr-row-title">From Ines <span class="fr-mono fr-dim">· 20 min ago · 2 in all</span></span><span style="display:block;color:var(--ink-2)">Both can leave draft.</span></div></div>' +
      SectionHeading('Spending') +
      '<div class="fr-between" style="align-items:flex-end;gap:16px"><div><div class="fr-big">est. $3.44</div><div class="fr-mono fr-dim" style="margin-top:5px">today · 4.3M tokens</div></div>' +
      '<div class="fr-week" style="flex:1" role="img" aria-label="Tokens on each of the last seven days, today last">' + week.map(function (d, i) {
        return '<div' + (i === 6 ? ' class="today"' : '') + '><i style="height:' + Math.round(d[1] * 0.26) + 'px"></i><span>' + d[0] + '</span></div>'; }).join('') + '</div></div>' +
      '<div class="fr-dim" style="font-size:12px;line-height:17px">est. $25.15 in seven days. An estimate at list prices; a plan with a flat fee is not billed this way.</div></aside>';
  }

  /**
   * The whole screen, for a drawing. direction: down | right. density: full | compact. panel: true | false.
   * Returns markup of a fixed size: 1240 wide, and as high as `height` says.
   */
  function Screen(opts) {
    opts = opts || {};
    var right = opts.direction === 'right', compact = opts.density === 'compact', panel = opts.panel !== false && !right;
    var W = 244, more = { compact: compact }, nodes = '', paths = [], flow = [], pads = [];
    var agentH = compact ? 88 : 140, sel = panel ? 'tomas' : null;
    function agent(key, x, y) { nodes += Node(at(AGENTS[key], x, y, { compact: compact, selected: key === sel })); }
    var height;
    if (!right) {
      var gx = [10, 304, 598], gy = compact ? 108 : 176, ay = gy + (compact ? 106 : 128), pitch = agentH + 26;
      nodes += Node(at(AGENTS.mara, 304, 14, more));
      var bus = gy - 18;
      paths.push('M426 ' + (bus - 10) + 'V' + bus + 'M140 ' + bus + 'H712M132 ' + gy + 'v-10l8-8M720 ' + gy + 'v-10l-8-8M426 ' + bus + 'v18');
      pads.push([426, bus]);
      GROUPS.forEach(function (g, i) {
        nodes += Node(at(g, gx[i], gy, more));
        var tx = gx[i] + 10, from = gy + 40;
        g.agents.forEach(function (key, j) {
          var y = ay + j * pitch, mid = y + Math.round(agentH / 2), d = 'M' + tx + ' ' + from + 'V' + (mid - 8) + 'l8 8h4';
          paths.push(d);
          if (AGENTS[key].lamp === 'work') flow.push(d);
          agent(key, gx[i] + 22, y);
        });
        if (g.fold) { var fy = ay + g.agents.length * pitch; paths.push('M' + tx + ' ' + from + 'V' + (fy + 7) + 'l8 8h4'); nodes += Fold(g.fold, gx[i] + 22, fy); }
      });
      height = opts.height || (compact ? 520 : panel ? 960 : 820);
    } else {
      var rows = compact ? [24, 150, 276] : [30, 214, 398], py = rows[1] - (compact ? 6 : 24), gxr = 290, ax = [560, 824];
      nodes += Node(at(AGENTS.mara, 14, py, more));
      var mid0 = rows[0] + 30, mid1 = rows[1] + 30, mid2 = rows[2] + 30;
      paths.push('M258 ' + mid1 + 'H290M274 ' + (mid0 + 8) + 'V' + (mid2 - 8) + 'M290 ' + mid0 + 'h-8l-8 8M290 ' + mid2 + 'h-8l-8-8');
      pads.push([274, mid1]);
      GROUPS.forEach(function (g, i) {
        var r = rows[i];
        nodes += Node(at(g, gxr, r, more));
        g.agents.forEach(function (key, j) {
          var cx = ax[j] + W / 2, d = 'M534 ' + (r + 10) + 'H' + (cx - 8) + 'l8 8v4';
          paths.push(d);
          if (AGENTS[key].lamp === 'work') flow.push(d);
          agent(key, ax[j], r + 22);
        });
        if (g.fold) { var fx = ax[g.agents.length]; paths.push('M534 ' + (r + 10) + 'H' + (fx + W / 2 - 8) + 'l8 8v4'); nodes += Fold(g.fold, fx, r + 22); }
      });
      height = opts.height || (compact ? 470 : 640);
    }
    var canvasW = panel ? 880 : 1240, canvasH = height - 52;
    return '<div class="fr fr-screen" style="width:1240px;height:' + height + 'px">' +
      '<header class="fr-bar"><span class="fr-wordmark">Fremen</span><button type="button" class="fr-needs">' + Icon('you') + 'Needs you 6</button>' +
        Key('Only what needs you') + Key('Merged today 3') + Key('View') +
        Readout({ items: [['Today', 'est. $8.62', '10.7M tokens']], live: 'Sessions live · activity 4 s · GitHub 40 s' }) + '</header>' +
      '<div class="fr-canvas' + (panel ? '' : ' fr-wide') + '"><div class="fr-grid"></div>' +
        Trace({ width: canvasW, height: canvasH, paths: paths, flow: flow, pads: pads }) + nodes +
        '<div class="fr-coord">' + Key('+', { square: true }) + Key('−', { square: true }) + Key('Fit') + '<span class="fr-label">ZM 100 · NS +0000 · EW +0000 · 9 on screen</span></div>' +
        '<div class="fr-map" aria-hidden="true"><i class="root"></i><i></i><i></i><i></i><i></i><i class="bad"></i><i class="pend"></i><i></i><i class="ok"></i><i class="pend"></i></div>' +
      '</div>' + (panel ? Panel() : '') + '</div>';
  }

  window.Fremen = { Screen: Screen, Panels: Panels, Run: Run, Stopped: Stopped, Meter: Meter, Acts: Acts, ActKey: ActKey, Sheet: Sheet, Phone: Phone, AgentPanel: AgentPanel, SubList: SubList, Facts: Facts, Node: Node, Lamp: Lamp, DayStrip: DayStrip, Trace: Trace, ForYou: ForYou, StatusWords: StatusWords, Key: Key,
    PanelRow: PanelRow, SectionHeading: SectionHeading, Readout: Readout, Fold: Fold, Icon: Icon, demo: { agents: AGENTS, groups: GROUPS } };
})();
