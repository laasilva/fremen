/* @ds-bundle: {"format":4,"namespace":"Fremen","components":[{"name":"Screen"},{"name":"Node"},{"name":"Lamp"},{"name":"DayStrip"},{"name":"Trace"},{"name":"ForYou"},{"name":"StatusWords"},{"name":"Key"},{"name":"PanelRow"},{"name":"SectionHeading"},{"name":"Readout"}]} */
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
    out: '<path d="M6 3h7v7M13 3 4 12"/>'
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

  /** kind: you | bad | '' */
  function PanelRow(r) {
    return '<div class="fr-row ' + (r.kind || '') + '"><div><span class="fr-row-title">' + (r.kind === 'you' ? ForYou('for you') + ' ' : '') + esc(r.title) + '</span>' +
      '<span class="fr-row-facts">' + esc(r.facts) + '</span>' + (r.trouble ? '<span class="fr-row-trouble">' + Icon('bad') + ' ' + esc(r.trouble) + '</span>' : '') +
      '</div>' + (r.out === false ? '' : '<span class="fr-row-out" title="Open on GitHub">' + Icon('out') + '</span>') + '</div>';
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

  function Panel() {
    var week = [['M', 52], ['T', 70], ['W', 44], ['T', 86], ['F', 63], ['S', 20], ['S', 100]];
    return '<aside class="fr-panel" aria-label="Tomas">' +
      '<div class="fr-between"><h2 class="fr-title">Tomas</h2>' + Key('Esc · close') + '</div>' +
      '<div style="display:flex;gap:8px;align-items:center">' + Lamp('work') + '<span>Working · 22 min</span><span class="fr-dim">· Coder · Orchard · 2 sessions</span></div>' +
      SectionHeading('Pull requests', '3 open') + StatusWords(AGENTS.tomas.words) +
      '<div class="fr-rows">' +
        PanelRow({ kind: 'you', title: 'Recipes scale to a number of servings', facts: 'orchard-app#41 · Out of draft · read by Ines at 3f2a91c' }) +
        PanelRow({ kind: 'bad', title: 'Convert units on a recipe', facts: 'orchard-app#43 · Draft · no read yet', trouble: 'Checks failed 4 h ago' }) +
        PanelRow({ title: 'Share a recipe by link', facts: 'orchard-app#44 · Draft · no read yet' }) + '</div>' +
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
      height = opts.height || (compact ? 520 : 820);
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

  window.Fremen = { Screen: Screen, Node: Node, Lamp: Lamp, DayStrip: DayStrip, Trace: Trace, ForYou: ForYou, StatusWords: StatusWords, Key: Key,
    PanelRow: PanelRow, SectionHeading: SectionHeading, Readout: Readout, Fold: Fold, Icon: Icon, demo: { agents: AGENTS, groups: GROUPS } };
})();
