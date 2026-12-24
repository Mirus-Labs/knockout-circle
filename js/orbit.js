/* Knockout Circle — the circle, as a tunnel you fall through.

   Every ring of the bracket has the same real radius and sits at its own depth.
   From far away the rings nest into the familiar circle; scrolling moves the
   camera down the axis, so each round grows, passes, and gives way to the next
   until only the trophy is left.

   Nothing is magnified. The camera is maths: each frame projects every point and
   redraws the wires at device resolution, and the ties are real buttons that sit
   at scale 1 in the round being viewed. That is what keeps every step sharp. */
(() => {
  const KC = window.KC, D = window.KC_DATA, UI = window.KC_UI, FLAG = window.KC_FLAG;
  const $ = (id) => document.getElementById(id);
  const track = $('orbitTrack'), stage = $('orbitStage');
  if (!KC || !UI || !track || !stage) return;

  const { TEAMS, ROUNDS } = KC;
  const book = window.KC_BOOK || null; // present when fans can call the bracket (2027)
  const canvas = $('orbitWires'), ctx = canvas.getContext('2d');
  const trophyCanvas = $('orbitTrophy'), nodesEl = $('orbitNodes');
  const hud = $('orbitHud'), rail = $('orbitRail'), finalEl = $('orbitFinal'), nameEl = $('orbitName'), sheet = $('orbitSheet');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const DPR = () => Math.min(window.devicePixelRatio || 1, 2.5);
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10); };

  /* ---------- bracket view: what is in each slot, real or called ---------- */
  const view = book || {
    slot: (key, idx, s) => {
      const ri = KC.roundIdx(key);
      return { code: KC.resolveSlot(key, idx, s) || null, called: false, label: ri ? `Winner ${ROUNDS[ri - 1].short} ${idx * 2 + s + 1}` : 'To be decided' };
    },
    winner: (key, idx) => ({ code: KC.winnerOf(key, idx), called: false }),
  };
  const nameOf = (code) => (TEAMS[code] ? TEAMS[code].n : 'To be decided');
  // "1A" is how the bracket says it; "Winner A" is how people do
  const seatName = (label) => (/^[12][A-Z]$/.test(label) ? `${label[0] === '1' ? 'Winner' : 'Runner-up'} ${label[1]}` : label);
  const flagOf = (code) => FLAG.team(TEAMS[code], TEAMS);
  const champion = () => view.winner('final', 0);

  /* ---------- the model: rings, nodes, wires ---------- */
  const K = ROUNDS.length;                       // ring K is the final, on the axis
  const STEPS = K + 2;                           // overview · one per round · champion
  const grouped = !!(D.SEATS && D.GROUPS);       // outer ring laid out as groups
  const OVERVIEW_R = grouped ? [.452, .3, .19, .1] : [.455, .355, .262, .172, .088];
  const depth = OVERVIEW_R.map((r) => 1 / r);    // equal radii at these depths nest exactly like that
  depth.push(depth[K - 1] + 4);
  const tieAngle = (ri, k) => ((k + .5) * 360) / ROUNDS[ri].count;

  // groups are ordered so that each one sits on the tie its winner plays in
  const ringGroups = grouped
    ? D.SEATS.filter((s) => s[0] === '1').map((s) => D.GROUPS.find((g) => g.letter === s[1]))
    : null;
  const outer = []; // { code, angle, group }
  if (grouped) {
    ringGroups.forEach((g, gi) => g.rows.forEach((r, i) => {
      outer.push({ code: r.code, group: g.letter, angle: (gi + .5) * 45 + (i - (g.rows.length - 1) / 2) * 10 });
    }));
  } else {
    KC.ORDER.forEach((code, i) => outer.push({ code, angle: ((i + .5) * 360) / KC.ORDER.length }));
  }

  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  const nodes = []; // { el, ring, w, angle, ... }
  outer.forEach((o) => {
    const b = el('button', 'o-team', `<span class="o-coin">${flagOf(o.code)}</span><span class="o-code">${TEAMS[o.code].tbd ? 'TBD' : o.code}</span>`);
    b.type = 'button';
    b.dataset.cursor = '';
    b.style.setProperty('--ax', Math.sin(o.angle * RAD).toFixed(4));
    b.style.setProperty('--ay', (-Math.cos(o.angle * RAD)).toFixed(4));
    b.setAttribute('aria-label', `${nameOf(o.code)}${o.group ? `, Group ${o.group}` : ''}: show their road`);
    b.addEventListener('click', () => (book && !book.groupDecided(o.group) ? openGroup(o.group, b) : openTeamSheet(o.code, b)));
    if (fine) {
      b.addEventListener('mouseenter', () => { hover = o.code; });
      b.addEventListener('mouseleave', () => { hover = null; });
    }
    nodesEl.appendChild(b);
    nodes.push({ kind: 'team', el: b, ring: 0, w: depth[0], angle: o.angle, code: o.code });
  });
  if (grouped) {
    ringGroups.forEach((g, gi) => {
      const b = el('button', 'o-group', g.letter);
      b.type = 'button';
      b.dataset.cursor = '';
      b.setAttribute('aria-label', `Group ${g.letter}`);
      b.addEventListener('click', () => openGroup(g.letter, b));
      nodesEl.appendChild(b);
      nodes.push({ kind: 'group', el: b, ring: 0, w: 1 / .378, angle: (gi + .5) * 45, letter: g.letter });
    });
  }
  ROUNDS.slice(0, -1).forEach((r, ri) => {
    for (let k = 0; k < r.count; k++) {
      const b = el('button', 'o-tie', '<span class="o-chip"></span><span class="o-card"></span>');
      b.type = 'button';
      b.dataset.cursor = '';
      b.addEventListener('click', () => openTie(r.key, k, b));
      nodesEl.appendChild(b);
      nodes.push({ kind: 'tie', el: b, ring: ri + 1, w: depth[ri + 1], angle: tieAngle(ri, k), key: r.key, idx: k });
    }
  });
  const tieNode = (key, idx) => nodes.find((n) => n.kind === 'tie' && n.key === key && n.idx === idx);

  function paintTie(n) {
    const a = view.slot(n.key, n.idx, 0), b = view.slot(n.key, n.idx, 1);
    const st = KC.statusOf(n.key, n.idx), sc = KC.scoreOf(n.key, n.idx), w = view.winner(n.key, n.idx);
    const M = (D.META || {})[`${n.key}-${n.idx}`] || {};
    const known = a.code || b.code;
    const score = sc.a == null ? null : [sc.a, sc.b];
    const pens = (D.RESULTS || {})[`${n.key}-${n.idx}`]?.penScore;
    const mini = (s) => (s.code ? flagOf(s.code) : `<span class="o-seat">${/^\d[A-Z]$/.test(s.label) ? s.label : ''}</span>`);
    n.el.className = `o-tie is-${st}${known ? '' : ' is-open'}${w.called ? ' is-called' : ''}`;
    n.el.querySelector('.o-chip').innerHTML = `<span class="o-pair">${mini(a)}${mini(b)}</span>${
      score ? `<span class="o-score">${st === 'live' ? '<i class="dot-live"></i>' : ''}${score[0]}–${score[1]}${sc.pens ? '<em>p</em>' : ''}</span>` : ''}`;
    const row = (s, i) => `<span class="oc-row${w.code && s.code === w.code ? ' won' : ''}${w.code && s.code !== w.code ? ' out' : ''}">
        ${mini(s)}<b>${s.code ? nameOf(s.code) : seatName(s.label)}</b>
        ${score ? `<i>${score[i]}${pens ? `<sup>${pens[i]}</sup>` : ''}</i>` : w.called && s.code === w.code ? '<i class="tick">✓</i>' : ''}</span>`;
    const when = [UI.localDateLabel(M), M.ground && M.ground.replace(/\s*\(.*\)/, '')].filter(Boolean).join(' · ');
    n.el.querySelector('.o-card').innerHTML = `${row(a, 0)}${row(b, 1)}<span class="oc-when">${
      st === 'live' ? `<i class="dot-live"></i>Live · ${sc.min}′` : when}</span>`;
    const label = (s) => (s.code ? nameOf(s.code) : seatName(s.label));
    n.el.setAttribute('aria-label', `${ROUNDS[n.ring - 1].name}: ${label(a)}${score ? ` ${score[0]}` : ''} v ${label(b)}${score ? ` ${score[1]}` : ''}${sc.pens ? ', decided on penalties' : ''}`);
  }

  /* wires: { a0, w0, a1, w1, code, won, next, spiral, kind } */
  let wires = [];
  function buildWires() {
    wires = [];
    const angleOf = Object.fromEntries(outer.map((o) => [o.code, o.angle]));
    if (grouped) {
      D.SEATS.forEach((seat, i) => {
        const s = view.slot('r16', i >> 1, i % 2);
        const from = ringGroups.findIndex((g) => g.letter === seat[1]);
        const a1 = tieAngle(0, i >> 1);
        const a0 = s.code && angleOf[s.code] != null ? angleOf[s.code] : (from + .5) * 45;
        const second = seat[0] === '2';
        wires.push({
          a0, a1: second ? (from + .5) * 45 + 180 : a1, w0: depth[0], w1: depth[1], ring: 0,
          code: s.code, won: !!s.code, spiral: second, open: !s.code,
        });
      });
    } else {
      outer.forEach((o, i) => {
        const k = i >> 1;
        wires.push({ a0: o.angle, a1: tieAngle(0, k), w0: depth[0], w1: depth[1], ring: 0, code: o.code, won: view.winner(ROUNDS[0].key, k).code === o.code });
      });
    }
    for (let ri = 0; ri < K - 1; ri++) {
      for (let k = 0; k < ROUNDS[ri].count; k++) {
        const code = view.winner(ROUNDS[ri].key, k).code;
        const last = ri === K - 2;
        const parent = view.winner(ROUNDS[ri + 1].key, k >> 1).code;
        wires.push({
          a0: tieAngle(ri, k), a1: last ? tieAngle(ri, k) : tieAngle(ri + 1, k >> 1), w0: depth[ri + 1], w1: depth[ri + 2],
          ring: ri + 1, code, won: !!code && code === parent, open: !code, axis: last,
        });
      }
    }
  }

  /* ---------- layout: where the camera stops for each step ---------- */
  let W = 0, H = 0, U = 0, CX = 0, CY = 0, portrait = false, short = false, cardLimit = 8, stops = [];
  function layout() {
    W = stage.clientWidth; H = stage.clientHeight;
    if (!W || !H) return;
    portrait = W / H < .95;
    short = H < 560 && !portrait;                    // a phone on its side
    // the free space between the words on top and the rail below; rings are fitted to it
    const top = portrait ? (H < 620 ? 184 : W < 600 ? 242 : 278) : 0; // includes the Circle / List switch
    const bottom = H - 88, half = (bottom - top) / 2;
    U = portrait ? Math.min(W * .99, H * .6) : Math.min(W * .84, H - (short ? 84 : 150));
    CX = W / 2;
    CY = portrait ? (top + bottom) / 2 : H / 2 + (short ? -20 : 22);
    cardLimit = U > 540 ? 8 : short ? 2 : 4;
    const wide = clamp((W / 2 - 130) / (U * .4), 1, 1.5);
    // how far a ring may stretch before its cards leave the free space
    const tall = (T, reach, card, max) => clamp((half - card) / (T * U * reach), .6, max);
    const four = Math.min(.36, (W * .247) / .707 / U);
    const target = portrait
      ? {
        16: { T: W < 600 ? .425 : .43, sy: tall(.43, 1, 32, 1.3) },
        8: { T: cardLimit === 8 ? .42 : .4, sy: cardLimit === 8 ? tall(.42, .924, 54, 1.4) : tall(.4, .924, 32, 1.3) },
        4: { T: four, sy: tall(four, .707, 56, 1.7) },
        2: { T: .4, sy: tall(.4, 1, 56, 1.3), rot: 90 },
      }
      : { 16: { T: .435, sx: Math.min(wide, 1.3) }, 8: { T: .42, sx: wide }, 4: { T: .37, sx: wide }, 2: { T: .4, sx: clamp((W / 2 - 170) / (U * .4), .9, 1.4) } };
    const coin = clamp(U * .058, W < 350 ? 20 : 24, 50);
    const callRoom = portrait && book ? 62 : 0;            // the call buttons sit under the overview
    const spare = portrait && book && H < 620 ? 50 : 0;    // the smallest phones drop the heading here (css) for a bigger ring
    const s0 = portrait
      ? Math.min(W / 2 - coin / 2 - 32, half + (spare - callRoom) / 2 - coin / 2 - 24) / (U * OVERVIEW_R[0])
      : short ? .9 : .93;
    const dx0 = portrait ? 0 : clamp(W / 2 - U * OVERVIEW_R[0] * s0 - 74, 0, W * .1);
    stops = [{ c: 0, sx: s0, sy: s0, rot: 0, dx: dx0, dy: portrait ? -(callRoom + spare) / 2 : short ? 0 : -14 }];
    for (let i = 1; i < K; i++) {
      const t = target[ROUNDS[i - 1].count];
      stops.push({ c: depth[i] - 1 / t.T, sx: t.sx || 1, sy: t.sy || 1, rot: t.rot || 0, T: t.T });
    }
    const last = stops[K - 1];
    stops.push({ ...last, c: depth[K] - 2.55 }, { ...last, c: depth[K] - 2.3 });

    const dpr = DPR();
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    trophySize = Math.round(Math.min(W * 1.1, H * .92));
    trophyCanvas.style.width = trophyCanvas.style.height = `${trophySize}px`;
    if (trophy) trophy.resize(trophySize, dpr);
    stage.style.setProperty('--u', `${U}px`);
    stage.style.setProperty('--half', `${Math.min(222, W / 2 - 16)}px`);
    stage.dataset.layout = portrait ? 'portrait' : 'landscape';
    stage.classList.toggle('is-narrow', portrait && cardLimit < 8);
    stage.classList.toggle('is-snug', cardLimit < 8);
    stage.classList.toggle('is-tiny', U * OVERVIEW_R[0] * s0 < 138); // too small for scores beside every flag
    seatTrophy();
    measureSheet();
    // group letters hug the flags on small rings, clear of the ties inside
    nodes.forEach((n) => { n.last = ''; if (n.kind === 'group') n.w = 1 / (cardLimit < 8 ? .397 : .378); });
    readScroll();
    dirty = true;
  }

  /* Where the trophy stands in the last two steps: measured from the words around
     it, so it can never sit on a score or a button whatever the screen. */
  const podium = { yF: 0, hF: 1, yC: 0, hC: 1 };
  function seatTrophy() {
    const q = (sel) => finalEl.querySelector(sel);
    const score = q('.of-score'), side = q('.of-side'), crown = q('.of-crown'), under = q('.of-road, .of-ask');
    if (!H || !score || !under) return;
    const cap = Math.min(H * .5, W * .84);
    const seat = (top, bottom) => { const h = clamp(bottom - top, 70, cap); return [(top + bottom) / 2 - h * .035, h]; };
    [podium.yF, podium.hF] = seat(portrait ? side.offsetTop + side.offsetHeight + 8 : short ? 8 : Math.min(84, H * .12), score.offsetTop - 6);
    // short names stand behind the trophy; on tall screens, and for long names, the name goes on top
    const size = parseFloat(getComputedStyle(nameEl).fontSize) || 100;
    const crownEnd = crown.offsetTop + crown.offsetHeight, underTop = under.offsetTop - 10;
    const above = portrait || nameEl.textContent.length > 7;
    [podium.yC, podium.hC] = seat(above ? crownEnd + size * .72 : crownEnd + 8, underTop);
    nameEl.style.setProperty('--y', `${Math.round(above ? crownEnd + size * .5 : (crownEnd + underTop) / 2)}px`);
  }

  /* the detail panel's footprint, so the circle can move out from under it */
  let panelW = 0, panelTop = 0;
  function measureSheet() {
    if (sheet.hidden) return;
    panelW = portrait ? 0 : sheet.offsetWidth + 18;
    panelTop = portrait ? H - sheet.offsetHeight : H;
  }

  /* ---------- scroll → position along the journey ---------- */
  const SEG = K + 1, TAIL = .45, HOLD = .34; // each round rests for a third of its scroll
  let target = 0, p = 0, step = -1, dirty = true;
  function readScroll() {
    const box = track.getBoundingClientRect();
    const span = Math.max(1, box.height - H);
    const x = Math.min(SEG, clamp(-box.top / span) * (SEG + TAIL));
    const i = Math.min(SEG - 1, Math.floor(x));
    target = i + smooth((x - i - HOLD / 2) / (1 - HOLD));
    if (reduced) target = Math.round(target);
  }
  function goStep(i, behavior) {
    const box = track.getBoundingClientRect();
    const span = box.height - H;
    const y = window.scrollY + box.top + (span * Math.min(i + (i === SEG ? TAIL / 2 : 0), SEG + TAIL)) / (SEG + TAIL);
    window.scrollTo({ top: Math.round(y), behavior: behavior || (reduced ? 'instant' : 'smooth') });
  }

  /* ---------- camera ---------- */
  const HEAD = 122; // nav plus switch on tall screens: the circle never goes above this
  const cam = { c: 0, sx: 1, sy: 1, rot: 0, roll: 0, ox: 0, oy: 0, cx: 0, cy: 0, u: 0 };
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  let openness = 0; // 0 → 1 as the detail sheet makes room for itself
  function aim(time) {
    const i = Math.min(SEG - 1, Math.floor(p)), f = p - i, a = stops[i], b = stops[i + 1];
    cam.c = mix(a.c, b.c, f); cam.sx = mix(a.sx, b.sx, f); cam.sy = mix(a.sy, b.sy, f);
    cam.rot = mix(a.rot, b.rot, f);
    cam.dx = mix(a.dx || 0, b.dx || 0, f); cam.dy = mix(a.dy || 0, b.dy || 0, f);
    cam.roll = reduced ? 0 : Math.sin(f * Math.PI) * (i % 2 ? -13 : 13); // a lean into each fall
    look.x += (look.tx - look.x) * .06; look.y += (look.ty - look.y) * .06;
    cam.ox = reduced ? 0 : look.x * .1 + Math.sin(time * .3) * .012;
    cam.oy = reduced ? 0 : look.y * .1 + Math.cos(time * .24) * .012;
    let fit = 1;
    if (openness > 0 && portrait) {
      const room = (panelTop - HEAD) / 2;
      fit = mix(1, clamp((room - 14) / ((H - 88 - 242) / 2), .45, .9), openness);
      cam.cy = mix(CY + cam.dy, HEAD + room, openness);
    } else {
      fit = 1 - .12 * openness;
      cam.cy = CY + cam.dy;
      // pull the sides in so the outermost cards stay clear of the panel
      const reach = (b.T || a.T || .42) * U * fit, room = (W - panelW) / 2 - 112;
      if (openness > 0 && i > 0) cam.sx = mix(cam.sx, Math.min(cam.sx, Math.max(.7, room / reach)), openness);
    }
    cam.u = U * fit;
    cam.cx = CX + cam.dx * (1 - openness) - (panelW / 2) * openness;
    cam.ref = clamp(p, 0, K);
  }
  const NEAR = .16;
  // world (angle, radius, depth) → screen; the plane in focus stays put while the camera sways
  function project(angle, r, w, out) {
    const d = w - cam.c;
    if (d < NEAR) return false;
    const a = (angle + cam.rot + cam.roll) * RAD;
    const focus = 2.4;
    out.x = cam.cx + ((Math.sin(a) * r - cam.ox) / d + cam.ox / focus) * cam.u * cam.sx;
    out.y = cam.cy + ((-Math.cos(a) * r - cam.oy) / d + cam.oy / focus) * cam.u * cam.sy;
    out.d = d;
    return true;
  }
  const pt = { x: 0, y: 0, d: 0 };

  /* ---------- drawing ---------- */
  let ink = '255,255,255', glow = '231,181,60', gold = '231,181,60', lightMode = false;
  function readTheme() {
    const css = getComputedStyle(document.documentElement);
    const v = (name, fallback) => (css.getPropertyValue(name).trim() || fallback).replace(/\s/g, '');
    glow = v('--glow', glow); gold = v('--gold', gold); ink = v('--ink', ink);
    lightMode = document.documentElement.dataset.theme === 'light';
  }
  const dust = Array.from({ length: 170 }, () => ({ a: Math.random() * 360, r: .35 + Math.random() * 1.5, w: Math.random(), s: .5 + Math.random() * 1.1 }));

  let sel = null, hover = null, lastC = 0;
  // the road that is lit: whoever is hovered or picked, otherwise the champion
  const litCode = () => hover || sel || champion().code;

  function strokeWire(w, time, lit) {
    const n = w.spiral ? 44 : w.axis ? 10 : 18;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const e = w.spiral ? t : t * t * (3 - 2 * t);
      const r = w.axis ? 1 - t * .995 : 1;
      if (!project(w.a0 + (w.a1 - w.a0) * e, r, w.w0 + (w.w1 - w.w0) * t, pt)) { started = false; continue; }
      if (started) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y);
      started = true;
    }
    const passed = clamp(1 - (p - w.ring - .35) * 1.6);          // rounds behind the camera fade away
    const near = clamp(1.25 - Math.max(0, w.ring - p) * .22, .3); // rounds still ahead are quieter
    const alpha = passed * near;
    if (alpha <= .01) return;
    const any = !!litCode();
    if (lit) {
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(${gold},${.16 * alpha})`; ctx.lineWidth = 9; ctx.stroke();
      ctx.strokeStyle = `rgba(${gold},${alpha})`; ctx.lineWidth = 2.4; ctx.stroke();
      if (reduced) return;
      const t = (time * .32 + w.ring * .2) % 1;
      const e = w.spiral ? t : t * t * (3 - 2 * t);
      if (project(w.a0 + (w.a1 - w.a0) * e, w.axis ? 1 - t : 1, w.w0 + (w.w1 - w.w0) * t, pt)) {
        ctx.fillStyle = lightMode ? `rgba(${gold},${alpha})` : `rgba(255,246,220,${alpha})`;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.4, 0, TAU); ctx.fill();
      }
      return;
    }
    ctx.setLineDash(w.open ? [2, 6] : []);
    ctx.strokeStyle = w.won ? `rgba(${glow},${(any ? .42 : .7) * alpha})` : `rgba(${ink},${(w.open ? .3 : .15) * alpha})`;
    ctx.lineWidth = w.won ? 1.5 : 1.1;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function draw(time) {
    ctx.clearRect(0, 0, W, H);
    // dust in the shaft: long streaks while falling, points at rest
    const speed = cam.c - lastC;
    const far = depth[K] + 1;
    if (!reduced) {
      ctx.lineCap = 'round';
      dust.forEach((m) => {
        const w = cam.c + NEAR + ((m.w * far - cam.c * .9) % far + far) % far;
        if (!project(m.a, m.r, w, pt)) return;
        const x = pt.x, y = pt.y, a = clamp(pt.d < 1 ? pt.d : 1.5 / pt.d, 0, .55);
        if (x < -40 || y < -40 || x > W + 40 || y > H + 40) return;
        if (!project(m.a, m.r, w + Math.min(.9, Math.abs(speed) * 2.6 + .004), pt)) return;
        ctx.strokeStyle = `rgba(${glow},${a})`;
        ctx.lineWidth = clamp(m.s * 1.7 / Math.sqrt(pt.d), .5, 2.6);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(pt.x + .1, pt.y + .1); ctx.stroke();
      });
    }
    // the rings themselves
    for (let i = 0; i < K; i++) {
      const a = clamp(1 - (p - i - .2) * 1.5) * clamp(1 - Math.max(0, i - p) * .16, .25);
      if (a <= .01) continue;
      ctx.beginPath();
      let ok = true;
      for (let s = 0; s <= 96; s++) {
        if (!project((s / 96) * 360, 1, depth[i], pt)) { ok = false; break; }
        if (s) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y);
      }
      if (!ok) continue;
      ctx.strokeStyle = `rgba(${ink},${.1 * a})`; ctx.lineWidth = 1; ctx.stroke();
    }
    const lit = litCode();
    wires.forEach((w) => { if (!(lit && w.code === lit)) strokeWire(w, time, false); });
    if (lit) wires.forEach((w) => { if (w.code === lit) strokeWire(w, time, true); });
    drawConfetti();
    lastC = cam.c;
  }

  /* ---------- confetti, once per arrival ---------- */
  let confetti = [];
  function celebrate() {
    if (reduced) return;
    const c = champion().code;
    if (!c) return;
    const colours = [`rgb(${gold})`, '#fff4d2', TEAMS[c].cl || '#fff'];
    confetti = Array.from({ length: Math.min(170, Math.round(W / 7)) }, (_, i) => {
      const a = -Math.PI / 2 + (Math.random() - .5) * 2.3, v = 7 + Math.random() * 13;
      return { x: cam.cx, y: podium.yC, vx: Math.cos(a) * v * (W > 700 ? 1.25 : .7), vy: Math.sin(a) * v, r: Math.random() * TAU, vr: (Math.random() - .5) * .3, w: 4 + Math.random() * 6, h: 7 + Math.random() * 8, c: colours[i % 3], life: 1 };
    });
  }
  function drawConfetti() {
    if (!confetti.length) return;
    confetti = confetti.filter((q) => q.life > 0 && q.y < H + 30);
    confetti.forEach((q) => {
      q.vx *= .985; q.vy = q.vy * .985 + .24; q.x += q.vx; q.y += q.vy; q.r += q.vr; q.life -= .0045;
      ctx.save();
      ctx.translate(q.x, q.y); ctx.rotate(q.r); ctx.scale(1, Math.cos(q.r * 2.3));
      ctx.globalAlpha = clamp(q.life * 2.5); ctx.fillStyle = q.c;
      ctx.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
      ctx.restore();
    });
  }

  /* ---------- the buttons ---------- */
  function place() {
    const lit = litCode();
    nodes.forEach((n) => {
      const ahead = n.ring - p;
      let o = ahead >= 0 ? clamp(1 - Math.max(0, ahead - (p < .5 ? 9 : .55)) * .5, .28) : clamp(1 + ahead * 2.1);
      const visible = o > .04 && project(n.angle, 1, n.w, pt);
      const key = visible ? '' : 'off';
      if (!visible) {
        if (n.last !== key) { n.el.style.visibility = 'hidden'; n.el.classList.remove('show-card'); n.last = key; }
        return;
      }
      const focused = n.kind === 'tie' && Math.abs(ahead) < .5;
      const card = focused && ROUNDS[n.ring - 1].count <= cardLimit;
      let s;
      if (n.ring === 0) s = depth[0] / pt.d;
      else {
        const persp = (1 / stops[n.ring].T) / pt.d;
        s = card ? persp : clamp(persp * (portrait ? 1.08 : 1.2), .82, portrait ? 1.5 : 2.4);
      }
      s *= 1 - (portrait ? .22 : .06) * openness;
      if (lit && n.kind === 'team' && n.code !== lit && p < .8) o *= .62;
      if (Math.abs(s - 1) < .004) s = 1; // land exactly on the pixel grid
      const t = `translate(${pt.x.toFixed(s === 1 ? 0 : 1)}px,${pt.y.toFixed(s === 1 ? 0 : 1)}px) translate(-50%,-50%) scale(${s.toFixed(3)})`;
      const next = `${t}|${o.toFixed(2)}|${card}|${lit}`;
      if (next === n.last) return;
      n.last = next;
      n.el.style.transform = t;
      n.el.style.opacity = o.toFixed(2);
      n.el.style.visibility = 'visible';
      n.el.style.pointerEvents = o > .4 ? 'auto' : 'none';
      n.el.classList.toggle('show-card', card);
      if (n.kind === 'team') n.el.classList.toggle('is-lit', n.code === lit);
      if (n.kind === 'tie') n.el.classList.toggle('is-lit', !!lit && [0, 1].some((i) => view.slot(n.key, n.idx, i).code === lit));
    });
  }

  /* ---------- trophy ---------- */
  let trophySize = 0;
  const trophy = window.KC_TROPHY ? KC_TROPHY.create(trophyCanvas) : null;
  if (!trophy) stage.classList.add('no-webgl');
  let align = 0;
  function drawTrophy(time) {
    const d = depth[K] - cam.c;
    const atFinal = clamp(p - K + 1), atChampion = clamp(p - K);
    const full = mix(podium.hF, podium.hC, atChampion);
    const squeeze = portrait ? Math.min(1, mix(1, (panelTop - HEAD - 12) / full, openness)) : 1 - .1 * openness;
    const px = clamp((full * 2.45) / d, Math.min(44, full), full) * squeeze;
    const crowned = p > K + .5 && champion().code ? 1 : 0;
    align += (crowned - align) * (reduced ? 1 : .05);
    const stand = mix(podium.yF, podium.yC, atChampion);
    const y = mix(cam.cy, portrait ? mix(stand, HEAD + (panelTop - HEAD) / 2, openness) : stand, atFinal);
    trophyCanvas.style.transform = `translate(${(cam.cx - trophySize / 2 + cam.ox * 40).toFixed(1)}px,${(y - trophySize / 2).toFixed(1)}px)`;
    if (trophy) trophy.render({ px, time: reduced ? 2 : time, align, tiltX: look.y * .3, tiltY: look.x * .7 });
  }

  /* ---------- words: the round title ---------- */
  const PLURAL = { r32: 'Round of 32', r16: 'Round of 16', qf: 'Quarter-finals', sf: 'Semi-finals', final: 'The final' };
  function dateRange(key) {
    const labels = Array.from({ length: ROUNDS[KC.roundIdx(key)].count }, (_, i) => (D.META || {})[`${key}-${i}`])
      .filter((m) => m && m.date).sort((a, b) => (a.date < b.date ? -1 : 1)).map((m) => UI.localDateLabel(m));
    if (!labels.length) return '';
    return labels[0] === labels[labels.length - 1] ? labels[0] : `${labels[0]} to ${labels[labels.length - 1]}`;
  }
  function facts(key) {
    const n = ROUNDS[KC.roundIdx(key)].count;
    const done = Array.from({ length: n }, (_, i) => (D.RESULTS || {})[`${key}-${i}`]).filter(Boolean);
    const when = dateRange(key);
    if (done.length < n) return `${n} ties${when ? `, ${when}` : ''}.${done.length ? ` ${done.length} played.` : ''}`;
    const goals = done.reduce((sum, r) => sum + r.a + r.b, 0), pens = done.filter((r) => r.pens).length;
    return `${goals} goals in ${n} ties${pens ? `, ${pens} settled on penalties` : ''}. ${when}.`;
  }
  function hudCopy(i) {
    if (i === 0) {
      return grouped
        ? { k: 'The whole draw', t: 'Thirty-two in', d: 'Win your group and the road runs straight in. Finish second and it throws you to the far side of the circle.' }
        : { k: 'The whole bracket', t: 'Thirty-two in', d: `${champion().code ? 'One came out.' : 'One comes out.'} Scroll to fall through every round, or pick a flag to light its road.` };
    }
    if (i < K) return { k: `Round ${i} of ${K}`, t: PLURAL[ROUNDS[i - 1].key], d: facts(ROUNDS[i - 1].key) };
    return null;
  }
  function paintHud() {
    const c = hudCopy(step);
    hud.classList.toggle('is-off', !c);
    if (c) {
      hud.querySelector('.oh-text').innerHTML = `<span class="oh-kicker">${c.k}</span><span class="oh-title"><span>${c.t}</span></span><span class="oh-desc">${c.d}</span>`;
    }
    rail.querySelectorAll('button').forEach((b) => {
      const on = +b.dataset.step === step;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    rail.style.setProperty('--at', step / SEG);
  }
  function buildRail() {
    const labels = [['All', 'The whole circle'], ...ROUNDS.map((r) => [r.key === 'final' ? 'Final' : r.short, PLURAL[r.key]]), ['Winner', 'The champion']];
    rail.innerHTML = labels.map(([short, full], i) => `<button type="button" data-step="${i}" data-cursor aria-label="${full}"><i></i><span>${short}</span></button>`).join('');
    rail.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { closeSheet(); goStep(+b.dataset.step); }));
  }

  /* ---------- the final, and the champion ---------- */
  function roadOf(code) {
    const out = [];
    ROUNDS.forEach((r) => {
      for (let i = 0; i < r.count; i++) {
        const a = view.slot(r.key, i, 0), b = view.slot(r.key, i, 1);
        if (a.code !== code && b.code !== code) continue;
        const mine = a.code === code ? 0 : 1, sc = KC.scoreOf(r.key, i), w = view.winner(r.key, i);
        out.push({ r, idx: i, opp: (mine ? a : b), score: sc.a == null ? null : mine ? [sc.b, sc.a] : [sc.a, sc.b], pens: sc.pens, won: w.code === code, called: w.called, st: KC.statusOf(r.key, i) });
      }
    });
    return out;
  }
  function paintFinal() {
    const a = view.slot('final', 0, 0), b = view.slot('final', 0, 1), w = champion();
    const sc = KC.scoreOf('final', 0), R = (D.RESULTS || {})['final-0'], M = (D.META || {})['final-0'] || {};
    const st = KC.statusOf('final', 0);
    const sideHtml = (s, cls) => `<div class="of-side ${cls}${w.code ? (s.code === w.code ? ' won' : ' out') : ''}">
        <span class="of-flag">${s.code ? flagOf(s.code) : '<span class="fl fl-tbd"></span>'}</span>
        <strong>${s.code ? nameOf(s.code) : s.label}</strong></div>`;
    const when = [UI.localDateLabel(M), UI.localTimeLabel(M), M.venue || M.ground].filter(Boolean).join(' · ');
    const how = R ? (R.pens ? `${R.penScore ? `${R.penScore[0]}–${R.penScore[1]} ` : ''}on penalties` : R.et ? 'After extra time' : 'Full time') : st === 'live' ? `Live · ${sc.min}′` : 'Kick-off';
    const year = String(M.date || '').slice(0, 4);
    const goals = R && [...R.goalsA, ...R.goalsB].map((g) => `${g.name} ${g.minute}′`).join(' · ');
    finalEl.innerHTML = `
      <div class="of-match" aria-hidden="${step === K ? 'false' : 'true'}">
        ${sideHtml(a, 'a')}${sideHtml(b, 'b')}
        <div class="of-score">
          <span class="of-kicker">The final</span>
          <span class="of-digits">${sc.a == null ? 'v' : `${sc.a}<i>–</i>${sc.b}`}</span>
          <span class="of-how">${how}</span>
          ${goals ? `<span class="of-goals">${goals}</span>` : ''}
          <span class="of-when">${when}</span>
          <button type="button" class="o-btn" data-final>${sc.a == null && book && a.code && b.code ? 'Call the final' : 'Match details'}</button>
        </div>
      </div>
      <div class="of-champ" aria-hidden="${step === SEG ? 'false' : 'true'}">
        ${w.code ? `
          <p class="of-crown">${w.called ? `Your call for ${year}` : `World champions ${year}`}</p>
          <p class="sr-only">${nameOf(w.code)}</p>
          <ol class="of-road">${roadOf(w.code).map((m) => `<li><span>${m.r.short}</span>${m.opp.code ? flagOf(m.opp.code) : ''}<b>${m.score ? `${m.score[0]}–${m.score[1]}${m.pens ? 'p' : ''}` : m.opp.code || '–'}</b></li>`).join('')}</ol>
          <div class="of-actions">
            ${w.called ? '<button type="button" class="o-btn is-solid" data-share>Share your call</button>' : `<a class="o-btn is-solid" href="match.html?round=final&match=0" data-cursor>Relive the final</a>`}
            <button type="button" class="o-btn" data-again>Fly it again</button>
          </div>`
        : `
          <p class="of-crown">${year ? `Rio de Janeiro, ${UI.localDateLabel(M)} ${year}` : 'Still to be won'}</p>
          <p class="of-ask">${book ? 'Nobody has lifted it yet. Who do you see up here?' : 'The final decides whose name goes here.'}</p>
          <div class="of-actions">${book ? '<button type="button" class="o-btn is-solid" data-call>Call the bracket</button>' : ''}<button type="button" class="o-btn" data-again>Fly it again</button></div>`}
      </div>`;
    finalEl.querySelector('[data-final]').addEventListener('click', (ev) => openTie('final', 0, ev.currentTarget));
    finalEl.querySelector('[data-again]').addEventListener('click', () => goStep(0));
    finalEl.querySelector('[data-share]')?.addEventListener('click', shareCall);
    finalEl.querySelector('[data-call]')?.addEventListener('click', startCalling);
    const word = w.code ? nameOf(w.code) : 'Who?';
    nameEl.textContent = word;
    nameEl.style.setProperty('--len', Math.max(4.7, word.length));
    stage.style.setProperty('--champ', (w.code && TEAMS[w.code].cl) || 'transparent');
    seatTrophy();
  }

  /* ---------- detail sheet ---------- */
  let opener = null, current = null;
  function openSheet(state, from) {
    if (from) opener = from;
    current = state;
    paintSheet();
    const wasHidden = sheet.hidden;
    sheet.hidden = false;
    stage.classList.add('has-sheet');
    measureSheet();
    if (wasHidden && window.gsap && !reduced) {
      gsap.fromTo(sheet, portrait ? { yPercent: 100, xPercent: 0 } : { xPercent: 112, yPercent: 0 }, { xPercent: 0, yPercent: 0, duration: .55, ease: 'expo.out', clearProps: 'transform' });
    }
    sheet.scrollTop = 0;
    if (wasHidden) sheet.querySelector('.os-close').focus({ preventScroll: true });
  }
  function closeSheet() {
    if (sheet.hidden) return;
    const back = opener, hadFocus = sheet.contains(document.activeElement);
    sheet.hidden = true;
    stage.classList.remove('has-sheet');
    sel = null; current = null; calling = false; opener = null;
    clearTimeout(advanceTimer);
    markOpen();
    if (hadFocus && back && back.isConnected) back.focus({ preventScroll: true });
  }
  const openTie = (key, idx, from) => { sel = null; openSheet({ type: 'tie', key, idx }, from); };
  const openGroup = (letter, from) => { sel = null; openSheet({ type: 'group', letter }, from); };
  const openTeamSheet = (code, from) => { sel = code; openSheet({ type: 'team', code }, from); };
  const markOpen = () => nodes.forEach((n) => n.el.classList.toggle('is-selected', !!current
    && ((n.kind === 'tie' && current.type === 'tie' && n.key === current.key && n.idx === current.idx)
      || (n.kind === 'group' && current.type === 'group' && n.letter === current.letter))));

  function groupBody(letter) {
    const g = D.GROUPS.find((x) => x.letter === letter);
    const calls = book.groupCall(letter), locked = book.groupDecided(letter);
    const rows = g.rows.map((r) => {
      const at = calls.indexOf(r.code), t = TEAMS[r.code];
      return `<button type="button" class="os-pick${at >= 0 ? ' on' : ''}" data-pick="${r.code}" ${locked ? 'disabled' : ''} aria-pressed="${at >= 0}">
        ${flagOf(r.code)}<b>${t.n}</b><small>${g.started ? `${r.pts} pts` : t.rk ? `#${t.rk}` : 'Play-off'}</small><i>${at === 0 ? '1st' : at === 1 ? '2nd' : ''}</i></button>`;
    }).join('');
    const games = D.FIXTURES.filter((f) => f.group === letter).map((f) => `<li>
        <span class="os-date">${UI.localDateLabel(f.meta)}</span>
        <span class="os-game">${flagOf(f.a)}<b>${TEAMS[f.a].tbd ? 'TBD' : f.a}</b><i>${f.score ? `${f.score[0]}–${f.score[1]}` : UI.localTimeLabel(f.meta)}</i><b>${TEAMS[f.b].tbd ? 'TBD' : f.b}</b>${flagOf(f.b)}</span>
        <span class="os-city">${f.meta.ground}</span></li>`).join('');
    const hint = locked ? 'This group is decided.' : calls.length === 0 ? 'Tap who wins the group.' : calls.length === 1 ? 'Now tap the runner-up.' : 'Tap a side again to change it.';
    return `<p class="os-kicker">Group stage</p><h3 class="os-title">Group ${letter}</h3>
      <p class="os-hint">${hint}</p><div class="os-picks">${rows}</div>
      <h4 class="os-sub">Fixtures</h4><ul class="os-games">${games}</ul>`;
  }
  function tieBody(key, idx) {
    const ri = KC.roundIdx(key), a = view.slot(key, idx, 0), b = view.slot(key, idx, 1), w = view.winner(key, idx);
    const st = KC.statusOf(key, idx), M = (D.META || {})[`${key}-${idx}`] || {};
    const when = [UI.localDateLabel(M), UI.localTimeLabel(M), M.venue, M.ground].filter(Boolean).join(' · ');
    if (book && st === 'upcoming') {
      const both = a.code && b.code;
      const pick = (s) => (s.code
        ? `<button type="button" class="os-face${w.code === s.code ? ' on' : ''}" data-win="${s.code}" ${both ? '' : 'disabled'} aria-pressed="${w.code === s.code}">${flagOf(s.code)}<b>${nameOf(s.code)}</b><small>${TEAMS[s.code].rk ? `FIFA #${TEAMS[s.code].rk}` : 'Play-off'}</small></button>`
        : `<span class="os-face is-empty"><span class="fl fl-tbd"></span><b>${seatName(s.label)}</b><small>Not decided</small></span>`);
      return `<p class="os-kicker">${ROUNDS[ri].name}</p><h3 class="os-title">${key === 'final' ? 'Who lifts it?' : 'Who goes through?'}</h3>
        <p class="os-hint">${both ? (key === 'final' ? 'Tap your champion.' : 'Tap the side you see winning.') : 'Decide the ties before this one first.'}</p>
        <div class="os-faces">${pick(a)}<span class="os-v">v</span>${pick(b)}</div>
        <p class="os-when">${when}</p>`;
    }
    const facts2 = !book && D.REAL ? `<h4 class="os-sub">${st === 'upcoming' ? 'Team facts' : 'Goals'}</h4>
        ${st === 'upcoming' ? UI.teamFactsHTML(key, idx) : `<div class="ms-timeline">${UI.goalTimelineHTML(key, idx)}</div>`}` : '';
    const R = (D.RESULTS || {})[`${key}-${idx}`];
    return `<p class="os-kicker">${ROUNDS[ri].name}</p>
      ${UI.matchFaceHTML(key, idx)}
      ${R && R.pens && R.penScore ? `<p class="os-pens">${R.penScore[0]}–${R.penScore[1]} on penalties</p>` : ''}
      <p class="os-when">${when}</p>
      ${facts2}
      ${UI.outcomesHTML(key, idx)}
      ${book ? '' : `<a class="o-btn is-solid os-link" href="match.html?round=${encodeURIComponent(key)}&match=${idx}" data-cursor>Full match story</a>`}`;
  }
  function teamBody(code) {
    const t = TEAMS[code], road = roadOf(code);
    const rows = road.map((m) => `<button type="button" class="os-leg${m.won ? ' won' : ''}" data-tie="${m.r.key}-${m.idx}">
        <span>${m.r.short}</span>${m.opp.code ? flagOf(m.opp.code) : ''}<b>${m.opp.code ? nameOf(m.opp.code) : m.opp.label}</b>
        <i>${m.score ? `${m.score[0]}–${m.score[1]}${m.pens ? ' p' : ''}` : ''}</i></button>`).join('');
    const last = road[road.length - 1];
    const line = !last ? 'Still in the group stage.' : last.won && last.r.key === 'final' ? 'World champions.' : last.score && !last.won ? `Out in the ${last.r.name.toLowerCase()}.` : 'Still in it.';
    return `<p class="os-kicker">${t.rk ? `FIFA rank ${t.rk}` : 'Team'}</p>
      <div class="os-team">${flagOf(code)}<h3 class="os-title">${t.n}</h3></div>
      <p class="os-hint">${line}</p>
      <div class="os-legs">${rows}</div>
      <button type="button" class="o-btn" data-profile>Team profile</button>`;
  }
  function paintSheet() {
    if (!current) return;
    const body = current.type === 'group' ? groupBody(current.letter) : current.type === 'tie' ? tieBody(current.key, current.idx) : teamBody(current.code);
    const pr = book && current.type !== 'team' ? book.progress() : null;
    sheet.innerHTML = `<button type="button" class="os-close" aria-label="Close details" data-cursor>×</button>${body}
      ${pr ? `<div class="os-foot"><span class="os-bar"><i style="width:${(pr.done / pr.total) * 100}%"></i></span><span>${pr.done} of ${pr.total} called</span>
        <button type="button" class="o-btn" data-next>${pr.done === pr.total ? 'See your champion' : 'Next to call'}</button></div>` : ''}`;
    const on = (q, fn) => sheet.querySelectorAll(q).forEach((b) => b.addEventListener('click', () => fn(b)));
    on('.os-close', closeSheet);
    on('[data-pick]', (b) => { calling = true; book.pickInGroup(current.letter, b.dataset.pick); called(b.dataset.pick, book.groupCall(current.letter).length === 2); });
    on('[data-win]', (b) => { calling = true; book.pickTie(current.key, current.idx, b.dataset.win); called(b.dataset.win, !!book.winner(current.key, current.idx).code); });
    on('[data-next]', () => { calling = true; advance(); });
    on('[data-tie]', (b) => { const [key, i] = b.dataset.tie.split('-'); sel = null; goStep(KC.roundIdx(key) + 1); openTie(key, +i); });
    on('[data-profile]', () => UI.openTeam(current.code));
    on('.mm-team[data-team]', (b) => { if (b.dataset.team) openTeamSheet(b.dataset.team); });
    markOpen();
    measureSheet();
  }

  /* ---------- calling the bracket ---------- */
  let calling = false, advanceTimer = 0;
  const store = (value) => { try { localStorage.setItem('kc-call-w27', value); } catch (e) { /* private browsing */ } };
  function called(code, settled) {
    const refocus = document.activeElement && document.activeElement.dataset ? (document.activeElement.dataset.pick || document.activeElement.dataset.win) : null;
    store(book.encode());
    stage.classList.remove('is-shared');
    refresh();
    if (refocus) sheet.querySelector(`[data-pick="${refocus}"],[data-win="${refocus}"]`)?.focus({ preventScroll: true });
    clearTimeout(advanceTimer);
    if (settled && calling) advanceTimer = setTimeout(advance, 620);
  }
  function advance() {
    if (!calling) return;
    const n = book.next();
    if (!n) { closeSheet(); goStep(SEG); return; }
    const to = n.type === 'group' ? 0 : KC.roundIdx(n.key) + 1;
    if (to !== step) goStep(to);
    if (n.type === 'group') openGroup(n.letter); else openTie(n.key, n.idx);
  }
  function startCalling() { calling = true; advance(); }
  async function shareCall() {
    const url = `${location.origin}${location.pathname}?cup=w27&call=${encodeURIComponent(book.encode())}#circle`;
    const c = champion().code;
    const words = `My 2027 Women's World Cup call: ${nameOf(c)} to win it. What's yours?`;
    try {
      if (navigator.share && !fine) { await navigator.share({ title: 'Knockout Circle', text: words, url }); return; }
      await navigator.clipboard.writeText(url);
      UI.say('Link copied. Anyone who opens it sees your bracket.');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      UI.say('Copying was blocked by the browser. Your call is still saved on this device.');
    }
  }
  function paintCallBar() {
    const bar = hud.querySelector('.oh-call');
    if (!book) { bar.hidden = true; return; }
    const { done, total } = book.progress();
    const shared = stage.classList.contains('is-shared');
    bar.innerHTML = `${shared ? '<p>You are looking at a shared call. Change anything to make it yours.</p>' : ''}
      <button type="button" class="o-btn is-solid" data-go data-cursor>${done === total ? 'See your champion' : done ? `Keep calling · ${done}/${total}` : 'Call the bracket'}</button>
      ${done < total ? '<button type="button" class="o-btn" data-fill data-cursor>Fill by FIFA rank</button>' : '<button type="button" class="o-btn" data-share data-cursor>Share</button>'}
      ${done ? '<button type="button" class="o-link" data-clear data-cursor>Start over</button>' : ''}`;
    bar.querySelector('[data-go]').addEventListener('click', startCalling);
    bar.querySelector('[data-share]')?.addEventListener('click', shareCall);
    bar.querySelector('[data-fill]')?.addEventListener('click', () => { book.fillByRanking(); called(null, false); goStep(SEG); });
    bar.querySelector('[data-clear]')?.addEventListener('click', () => { book.clear(); closeSheet(); called(null, false); });
  }

  /* ---------- one place that repaints everything the data can change ---------- */
  function refresh() {
    buildWires();
    nodes.forEach((n) => { if (n.kind === 'tie') paintTie(n); n.last = ''; });
    paintFinal();
    paintCallBar();
    if (!sheet.hidden) paintSheet();
    window.dispatchEvent(new CustomEvent('kc:call'));
    dirty = true;
  }

  /* ---------- frame ---------- */
  let onScreen = false, raf = 0, before = 0;
  function setStep(i) {
    if (i === step) return;
    const first = step < 0;
    step = i;
    stage.dataset.step = i;
    stage.classList.toggle('at-final', i === K);
    stage.classList.toggle('at-champion', i === SEG);
    finalEl.querySelector('.of-match')?.setAttribute('aria-hidden', String(i !== K));
    finalEl.querySelector('.of-champ')?.setAttribute('aria-hidden', String(i !== SEG));
    paintHud();
    if (i === SEG && !first) celebrate();
    if (!calling && !first && strayed()) scheduleClose();
  }
  let closing = 0;
  const strayed = () => !!current && ((current.type === 'tie' && KC.roundIdx(current.key) + 1 !== step) || (current.type === 'group' && step !== 0));
  function scheduleClose() { // scrolled on to another round: the open tie no longer belongs here
    clearTimeout(closing);
    closing = setTimeout(() => { if (strayed()) closeSheet(); }, 700);
  }
  function frame(now) {
    raf = 0;
    if (!onScreen) return;
    const time = now / 1000, dt = Math.min(.05, time - before || .016);
    before = time;
    p += (target - p) * (reduced ? 1 : 1 - Math.exp(-dt * 8.5));
    if (Math.abs(target - p) < .0006) p = target;
    const wantOpen = sheet.hidden ? 0 : 1;
    openness += (wantOpen - openness) * (reduced ? 1 : 1 - Math.exp(-dt * 8));
    if (Math.abs(wantOpen - openness) < .002) openness = wantOpen;
    aim(time);
    draw(time);
    place();
    drawTrophy(time);
    setStep(clamp(Math.round(p), 0, SEG));
    window.KC_ORBIT_BUSY = true;
    raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (onScreen && !raf) raf = requestAnimationFrame(frame); };
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    window.KC_ORBIT_BUSY = onScreen; // fx.js rests its own particle layer meanwhile
    document.body.classList.toggle('in-orbit', onScreen);
    wake();
  }, { rootMargin: '10% 0px' }).observe(track);

  window.addEventListener('scroll', readScroll, { passive: true });
  new ResizeObserver(layout).observe(stage);
  window.addEventListener('kc:theme', readTheme);
  window.addEventListener('kc:live', refresh);
  if (fine && !reduced) {
    stage.addEventListener('pointermove', (ev) => {
      look.tx = ev.clientX / W - .5;
      look.ty = (ev.clientY - stage.getBoundingClientRect().top) / H - .5;
    }, { passive: true });
  }
  stage.addEventListener('click', (ev) => {
    if (!sheet.hidden && !ev.target.closest('button, a, .o-sheet, .o-hud')) closeSheet();
  });
  window.addEventListener('keydown', (ev) => {
    const overlay = $('overlay');
    if (ev.key !== 'Escape' || sheet.hidden || (overlay && !overlay.hidden)) return;
    closeSheet();
  });

  /* ---------- boot ---------- */
  track.style.setProperty('--segments', SEG + TAIL);
  hud.innerHTML = '<div class="oh-text"></div><div class="oh-call"></div>';
  if (window.KC_CALL_SHARED) stage.classList.add('is-shared');
  readTheme();
  buildRail();
  refresh();
  layout();
  p = target;
  setStep(Math.round(p));

  window.KC_ORBIT = { goStep, openTie, openGroup, openTeam: openTeamSheet, refresh, startCalling, get step() { return step; }, get p() { return p; } };
})();
