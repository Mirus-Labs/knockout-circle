/* Knockout Circle — "Call it": a fan's own bracket for a tournament still to be
   played. Pure logic, no DOM. Real results always win over a call, and calls that
   stop making sense (their team can no longer be there) are dropped. */

export const emptyCall = () => ({ groups: {}, ties: {} });

export function createBook({ SEATS, ORDER, GROUPS, ROUNDS, PICK, TEAMS, ALIAS = {} }, saved) {
  let call = emptyCall();
  const groupOf = (letter) => GROUPS.find((g) => g.letter === letter);
  const inGroup = (letter, code) => !!groupOf(letter)?.rows.some((r) => r.code === code);
  const roundIdx = (key) => ROUNDS.findIndex((r) => r.key === key);

  /* who is in a slot: { code, called, label } — code is null when nobody is yet */
  function slot(key, idx, s) {
    const ri = roundIdx(key);
    if (ri > 0) {
      const w = winner(ROUNDS[ri - 1].key, idx * 2 + s);
      return { ...w, label: `Winner ${ROUNDS[ri - 1].short} ${idx * 2 + s + 1}` };
    }
    const seat = idx * 2 + s, label = SEATS[seat];
    if (ORDER[seat]) return { code: ORDER[seat], called: false, label };
    const code = (call.groups[label[1]] || [])[+label[0] - 1] || null;
    return { code, called: !!code, label };
  }

  function winner(key, idx) {
    const real = PICK[`${key}-${idx}`];
    if (real) return { code: real, called: false };
    const code = call.ties[`${key}-${idx}`] || null;
    const there = code && [0, 1].some((s) => slot(key, idx, s).code === code);
    return there ? { code, called: true } : { code: null, called: false };
  }

  const groupDecided = (letter) => SEATS.every((label, i) => label[1] !== letter || ORDER[i]);

  function prune() {
    Object.keys(call.groups).forEach((letter) => {
      call.groups[letter] = (call.groups[letter] || []).filter((c, i, all) => inGroup(letter, c) && all.indexOf(c) === i).slice(0, 2);
      if (!call.groups[letter].length) delete call.groups[letter];
    });
    // inward, so a dropped team also leaves every later round
    ROUNDS.forEach(({ key, count }) => {
      for (let i = 0; i < count; i++) {
        const id = `${key}-${i}`;
        if (call.ties[id] && !winner(key, i).code) delete call.ties[id];
      }
    });
  }

  /* first tap: group winner · second tap: runner-up · tap again: take it back */
  function pickInGroup(letter, code) {
    if (groupDecided(letter) || !inGroup(letter, code)) return;
    const list = [...(call.groups[letter] || [])];
    const at = list.indexOf(code);
    if (at >= 0) list.splice(at, 1);
    else if (list.length < 2) list.push(code);
    else list[1] = code;
    call.groups[letter] = list;
    prune();
  }

  function pickTie(key, idx, code) {
    const id = `${key}-${idx}`;
    if (PICK[id] || ![0, 1].some((s) => slot(key, idx, s).code === code)) return;
    if (call.ties[id] === code) delete call.ties[id];
    else call.ties[id] = code;
    prune();
  }

  /* the next thing to decide, outside in */
  function next() {
    const open = GROUPS.find((g) => !groupDecided(g.letter) && (call.groups[g.letter] || []).length < 2);
    if (open) return { type: 'group', letter: open.letter };
    for (const { key, count } of ROUNDS) {
      for (let i = 0; i < count; i++) if (!winner(key, i).code) return { type: 'tie', key, idx: i };
    }
    return null;
  }

  function progress() {
    let done = 0, total = 0;
    GROUPS.forEach((g) => { total++; if (groupDecided(g.letter) || (call.groups[g.letter] || []).length === 2) done++; });
    ROUNDS.forEach(({ key, count }) => { for (let i = 0; i < count; i++) { total++; if (winner(key, i).code) done++; } });
    return { done, total };
  }

  /* finish whatever is still open with the higher FIFA ranking */
  function fillByRanking() {
    const rank = (code) => (TEAMS[code] && TEAMS[code].rk) || 999;
    GROUPS.forEach((g) => {
      if (groupDecided(g.letter)) return;
      const list = call.groups[g.letter] || [];
      const rest = g.rows.map((r) => r.code).filter((c) => !list.includes(c)).sort((a, b) => rank(a) - rank(b));
      call.groups[g.letter] = [...list, ...rest].slice(0, 2);
    });
    ROUNDS.forEach(({ key, count }) => {
      for (let i = 0; i < count; i++) {
        if (winner(key, i).code) continue;
        const [a, b] = [slot(key, i, 0).code, slot(key, i, 1).code];
        if (a && b) call.ties[`${key}-${i}`] = rank(a) <= rank(b) ? a : b;
      }
    });
  }

  /* "BRAPRK.ENGDEN.…~0110-…": group codes, then which side won each tie */
  function encode() {
    const groups = GROUPS.map((g) => (call.groups[g.letter] || []).join('')).join('.');
    const ties = ROUNDS.flatMap(({ key, count }) => Array.from({ length: count }, (_, i) => {
      const code = call.ties[`${key}-${i}`];
      return !code ? '-' : slot(key, i, 0).code === code ? '0' : '1';
    })).join('');
    return `${groups}~${ties}`;
  }
  function decode(textValue) {
    const [groups = '', ties = ''] = String(textValue || '').split('~');
    call = emptyCall();
    groups.split('.').slice(0, GROUPS.length).forEach((codes, i) => {
      const list = (codes.match(/[A-Z0-9]{3}/g) || []).map((c) => ALIAS[c] || c);
      if (list.length) call.groups[GROUPS[i].letter] = list;
    });
    prune();
    let n = 0;
    ROUNDS.forEach(({ key, count }) => {
      for (let i = 0; i < count; i++) {
        const side = ties[n++];
        const code = side === '0' || side === '1' ? slot(key, i, +side).code : null;
        if (code) call.ties[`${key}-${i}`] = code;
      }
    });
    prune();
  }
  if (saved) decode(saved);

  return {
    slot, winner, pickInGroup, pickTie, next, progress, fillByRanking, encode, decode, groupDecided,
    groupCall: (letter) => call.groups[letter] || [],
    clear() { call = emptyCall(); },
  };
}
