/* Knockout Circle — FIFA Women's World Cup 2027.
   Pure functions shared by the browser (js/adapter.js) and the updater
   (scripts/womens-data.mjs):
     shapeSeason()  FIFA calendar + ranking responses → the compact overlay we commit
     toKcData()     overlay → the KC_DATA shape the circle, groups and list render
   Every fact comes from FIFA. A side that is not known yet is carried as its
   official bracket slot ("1A", "2B", "W49") and is never guessed. */

export const WOMENS_2027 = { competition: 103, season: 289120 };
export const FIFA_API = 'https://api.fifa.com/api/v3';
export const CALENDAR_URL = `${FIFA_API}/calendar/matches?idCompetition=${WOMENS_2027.competition}&idSeason=${WOMENS_2027.season}&language=en&count=100`;
export const RANKING_URL = `${FIFA_API}/rankings/?gender=2&count=200&language=en`;

const STAGES = {
  'First Stage': 'group', 'Round of 16': 'r16', 'Quarter-final': 'qf',
  'Semi-final': 'sf', 'Bronze final': 'third', Final: 'final',
};
const FRIENDLY = { 'DPR Korea': 'North Korea', 'Korea Republic': 'South Korea', 'China PR': 'China' };
const CITY = {
  'RIO DE JANEIRO': 'Rio de Janeiro', 'BRASÍLIA': 'Brasília', 'SÃO PAULO': 'São Paulo', SALVADOR: 'Salvador',
  FORTALEZA: 'Fortaleza', 'BELO HORIZONTE': 'Belo Horizonte', 'PORTO ALEGRE': 'Porto Alegre', RECIFE: 'Recife',
};
// ISO 3166 codes behind FIFA's three-letter codes; js/flags.js turns them into artwork
export const ISO = {
  ALG: 'dz', ARG: 'ar', AUS: 'au', AUT: 'at', BRA: 'br', CAN: 'ca', CHN: 'cn', CMR: 'cm', COL: 'co', DEN: 'dk',
  ENG: 'gb-eng', ESP: 'es', FRA: 'fr', GER: 'de', GHA: 'gh', HAI: 'ht', IRL: 'ie', ISL: 'is', ITA: 'it', JAM: 'jm',
  JPN: 'jp', KOR: 'kr', MAR: 'ma', MEX: 'mx', MWI: 'mw', NED: 'nl', NOR: 'no', NZL: 'nz', PHI: 'ph', PRK: 'kp',
  RSA: 'za', SLV: 'sv', SWE: 'se', USA: 'us', VEN: 've',
};
const COLOURS = {
  ALG: '#0a7a4b', ARG: '#6cace4', AUS: '#f2b705', AUT: '#d52b1e', BRA: '#f7d117', CAN: '#d52b1e', CHN: '#d7261e',
  CMR: '#0e7c5a', COL: '#fcd116', DEN: '#c60c30', ENG: '#e0202a', ESP: '#d4202b', FRA: '#2e4ba0', GER: '#d9b21c',
  GHA: '#0a7a4b', HAI: '#2146a8', IRL: '#169b62', ISL: '#1f58b5', ITA: '#1f6fc4', JAM: '#f2c200', JPN: '#3454b4',
  KOR: '#c8102e', MAR: '#c1272d', MEX: '#11703a', MWI: '#ce1126', NED: '#ea6c1e', NOR: '#ba0c2f', NZL: '#5a6b8c',
  PHI: '#1f4fb4', PRK: '#c8202f', RSA: '#0a7a4b', SLV: '#1f58b5', SWE: '#f2c500', USA: '#2d5bb8', VEN: '#9c1b33',
};
// senior Women's World Cup titles, 1991–2023
const TITLES = { USA: 4, GER: 2, NOR: 1, JPN: 1, ESP: 1 };
export const PAST_WINNERS = [
  [2023, 'ESP', 'Australia & New Zealand'], [2019, 'USA', 'France'], [2015, 'USA', 'Canada'],
  [2011, 'JPN', 'Germany'], [2007, 'GER', 'China'], [2003, 'GER', 'United States'],
  [1999, 'USA', 'United States'], [1995, 'NOR', 'Sweden'], [1991, 'USA', 'China'],
];

const text = (list) => (Array.isArray(list) && list[0] && list[0].Description) || null;
const friendly = (name) => FRIENDLY[name] || name;
const playoffPair = (slot) => (/\(([A-Z]{3})\/([A-Z]{3})\)/.exec(slot || '') || []).slice(1);

// draw positions held by play-off winners; remembered so an early call survives the play-offs
const PLAYOFF_SEAT = { A4: 'PO1', D4: 'PO2', E2: 'PO3' };

function side(team, placeholder) {
  const code = team && team.IdCountry;
  if (code) {
    const was = PLAYOFF_SEAT[(placeholder || '').slice(0, 2)];
    return was ? { code, was } : { code };
  }
  const pair = playoffPair(placeholder);
  if (pair.length === 2) return { code: null, slot: /PO \d/.exec(placeholder)?.[0].replace(' ', '') || 'PO', pair };
  return { code: null, slot: placeholder || null };
}

export function shapeSeason(calendar, rankings, now = new Date()) {
  const results = (calendar && calendar.Results) || [];
  const ranks = {};
  ((rankings && rankings.Results) || []).forEach((row) => { ranks[row.IdCountry] = row; });
  const teams = {};
  const addTeam = (code, name) => {
    if (!code || teams[code]) return;
    const rank = ranks[code];
    teams[code] = {
      n: friendly(name || text(rank && rank.TeamName) || code),
      rk: (rank && rank.Rank) || null,
      cf: (rank && rank.ConfederationName) || null,
    };
  };

  const matches = results.map((m) => {
    const stage = STAGES[text(m.StageName)];
    if (!stage || !m.MatchNumber) return null;
    const a = side(m.Home, m.PlaceHolderA), b = side(m.Away, m.PlaceHolderB);
    addTeam(a.code, text(m.Home && m.Home.TeamName));
    addTeam(b.code, text(m.Away && m.Away.TeamName));
    [a, b].forEach((s) => (s.pair || []).forEach((code) => addTeam(code)));
    const live = m.MatchStatus === 3;
    const done = m.MatchStatus === 0 && m.HomeTeamScore != null;
    const out = {
      num: m.MatchNumber, stage, kickoff: m.Date,
      venue: text(m.Stadium && m.Stadium.Name),
      city: CITY[text(m.Stadium && m.Stadium.CityName)] || text(m.Stadium && m.Stadium.CityName),
      a, b, status: live ? 'live' : done ? 'finished' : 'upcoming',
    };
    if (stage === 'group') out.group = (text(m.GroupName) || '').replace(/^Group\s+/, '');
    if (live || done) out.score = [m.HomeTeamScore || 0, m.AwayTeamScore || 0];
    if (live) out.min = parseInt(m.MatchTime, 10) || 0;
    if (done) {
      if (m.HomeTeamPenaltyScore != null) out.pens = [m.HomeTeamPenaltyScore, m.AwayTeamPenaltyScore];
      out.winner = m.Winner && m.Home && m.Winner === m.Home.IdTeam ? a.code
        : m.Winner && m.Away && m.Winner === m.Away.IdTeam ? b.code : null;
    }
    return out;
  }).filter(Boolean).sort((x, y) => x.num - y.num);

  // refuse a half-served season, so a bad response can never replace a good overlay
  const count = (stage) => matches.filter((m) => m.stage === stage).length;
  if (count('group') !== 48 || count('r16') !== 8 || count('qf') !== 4 || count('sf') !== 2 || count('final') !== 1) {
    throw new Error(`unexpected Women's World Cup shape (${matches.length} matches)`);
  }
  return {
    updated: now.toISOString(), source: 'FIFA',
    rankingDate: ((rankings && rankings.Results) || [])[0]?.PubDate || null,
    teams, matches,
  };
}

const ROUNDS = [
  { key: 'r16', name: 'Round of 16', short: 'R16', count: 8 },
  { key: 'qf', name: 'Quarter-final', short: 'QF', count: 4 },
  { key: 'sf', name: 'Semi-final', short: 'SF', count: 2 },
  { key: 'final', name: 'Final', short: 'F', count: 1 },
];

/* final → semis → quarters → last 16, following each side's "W57" reference so
   the ring is laid out exactly as the bracket plays */
function bracketTiers(matches) {
  const byNum = Object.fromEntries(matches.map((m) => [m.num, m]));
  const refs = {};
  // once a side is known FIFA drops its "W57" reference, so fall back to the published tree
  const TREE = { 64: [61, 62], 61: [57, 58], 62: [59, 60], 57: [49, 50], 58: [53, 54], 59: [51, 52], 60: [55, 56] };
  matches.forEach((m) => {
    const nums = [m.a, m.b].map((s) => +(/^W(\d+)$/.exec(s.slot || '') || [])[1] || null);
    refs[m.num] = nums.map((n, i) => n || (TREE[m.num] || [])[i]);
  });
  const down = (list) => list.flatMap((m) => refs[m.num].map((n) => byNum[n]));
  const final = matches.filter((m) => m.stage === 'final');
  const sf = down(final), qf = down(sf), r16 = down(qf);
  return { r16, qf, sf, final };
}

export function standings(matches) {
  const groups = {};
  matches.filter((m) => m.stage === 'group').forEach((m) => {
    const rows = (groups[m.group] = groups[m.group] || {});
    [m.a, m.b].forEach((s) => {
      const id = s.code || s.slot;
      rows[id] = rows[id] || { code: id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0 };
    });
    if (m.status !== 'finished') return;
    const [x, y] = m.score;
    [[m.a, x, y], [m.b, y, x]].forEach(([s, gf, ga]) => {
      const r = rows[s.code || s.slot];
      r.p++; r.gf += gf; r.ga += ga; r.gd = r.gf - r.ga;
      if (gf > ga) { r.w++; r.pts += 3; } else if (gf === ga) { r.d++; r.pts++; } else r.l++;
    });
  });
  return groups;
}

export function toKcData(overlay) {
  const { teams, matches } = overlay;
  const TEAMS = {};
  Object.entries(teams).forEach(([code, t]) => {
    TEAMS[code] = { n: t.n, rk: t.rk, cf: t.cf, ti: TITLES[code] || 0, iso: ISO[code] || null, cl: COLOURS[code] || '#5be49b', fm: [] };
  });
  // an undecided playoff place is one entry on the ring that carries both contenders
  matches.forEach((m) => [m.a, m.b].forEach((s) => {
    if (!s.pair || TEAMS[s.slot]) return;
    TEAMS[s.slot] = {
      n: s.pair.map((c) => teams[c].n).join(' / '), rk: null, cf: 'Play-off', ti: 0, fm: [],
      pair: s.pair, iso: null, cl: COLOURS[s.pair[0]], tbd: true,
    };
  }));

  const ALIAS = {}; // PO1 → the side that won that play-off
  matches.forEach((m) => [m.a, m.b].forEach((s) => { if (s.was) ALIAS[s.was] = s.code; }));

  const form = {};
  matches.filter((m) => m.status === 'finished').sort((x, y) => (x.kickoff < y.kickoff ? -1 : 1)).forEach((m) => {
    const [x, y] = m.score;
    [[m.a.code, x, y], [m.b.code, y, x]].forEach(([c, f, g]) => {
      if (c) (form[c] = form[c] || []).push(f > g ? 'W' : f === g ? 'D' : 'L');
    });
  });
  Object.keys(form).forEach((c) => { TEAMS[c].fm = form[c].slice(-5); });

  const tiers = bracketTiers(matches);
  const ORDER = tiers.r16.flatMap((m) => [m.a.code, m.b.code]);
  const SEATS = tiers.r16.flatMap((m) => [m.a, m.b]).map((s, i) => s.slot || SEAT_LABELS[i]);
  const PICK = {}, RESULTS = {}, STATUS = {}, META = {}, LIVE = {}, idOfNum = {};
  const metaOf = (m) => ({
    date: m.kickoff.slice(0, 10), time: 'TBC', kickoffUtc: m.kickoff, ground: m.city, venue: m.venue, num: m.num, source: 'FIFA',
  });
  ROUNDS.forEach(({ key }) => tiers[key].forEach((m, i) => {
    const id = `${key}-${i}`;
    idOfNum[m.num] = { key, idx: i };
    STATUS[id] = m.status;
    META[id] = metaOf(m);
    if (m.status === 'live') LIVE[id] = { a: m.score[0], b: m.score[1], min: m.min };
    if (m.status !== 'finished') return;
    if (m.winner) PICK[id] = m.winner;
    RESULTS[id] = { a: m.score[0], b: m.score[1], pens: !!m.pens, penScore: m.pens || null, w: m.winner, goalsA: [], goalsB: [] };
  }));

  const reached = new Set(ORDER.filter(Boolean));
  const table = standings(matches);
  const GROUPS = Object.keys(table).sort().map((letter) => {
    const rows = Object.values(table[letter]);
    const started = rows.some((r) => r.p);
    // draw order (seed first) until a ball is kicked, then the table
    const seed = (r) => (TEAMS[r.code].tbd ? 999 : TEAMS[r.code].rk || 998);
    rows.sort((x, y) => (started ? y.pts - x.pts || y.gd - x.gd || y.gf - x.gf : 0) || seed(x) - seed(y));
    return {
      name: `Group ${letter}`, letter, started,
      rows: rows.map((r) => ({ ...r, name: TEAMS[r.code].n, adv: reached.has(r.code) })),
    };
  });

  const FIXTURES = matches.map((m) => ({
    num: m.num, stage: m.stage, group: m.group || null, status: m.status, score: m.score || null,
    a: m.a.code || (m.a.pair ? m.a.slot : null), b: m.b.code || (m.b.pair ? m.b.slot : null),
    slotA: m.a.slot || null, slotB: m.b.slot || null, min: m.min || null,
    tie: idOfNum[m.num] || null, meta: metaOf(m),
  })).sort((x, y) => (x.meta.kickoffUtc < y.meta.kickoffUtc ? -1 : 1));

  return {
    TEAMS, ORDER, SEATS, ROUNDS, PICK, RESULTS, STATUS, META, LIVE, GROUPS, FIXTURES, ALIAS,
    UPNEXT: FIXTURES.filter((f) => f.tie && f.status !== 'finished').map((f) => f.tie),
  };
}

// the published last-16 slots in ring order: M49 M50 · M53 M54 · M51 M52 · M55 M56
export const SEAT_LABELS = ['1A', '2B', '1C', '2D', '1E', '2F', '1G', '2H', '1B', '2A', '1D', '2C', '1F', '2E', '1H', '2G'];
