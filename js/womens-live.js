/* Knockout Circle — Women's World Cup 2027 scores while matches are being played.
   The committed overlay is enough the rest of the time, so FIFA is only asked
   while the page is visible and a match that has kicked off is not finished in
   the data yet. The scheduled refresh can run hours late, so AFTER is long: a
   final score must not disappear while waiting for it. */
(() => {
  const D = window.KC_DATA;
  const BEFORE = 10 * 60 * 1000, AFTER = 36 * 60 * 60 * 1000, POLL = 60 * 1000;
  const playing = (now) => D.FIXTURES.some((f) => {
    const kickoff = Date.parse(f.meta.kickoffUtc);
    return f.status !== 'finished' && now > kickoff - BEFORE && now < kickoff + AFTER;
  });
  const swap = (target, source) => { // other modules hold these objects, so change them in place
    Object.keys(target).forEach((k) => { if (!(k in source)) delete target[k]; });
    Object.assign(target, source);
  };

  async function poll() {
    if (document.hidden || !playing(Date.now())) return;
    try {
      const { CALENDAR_URL, shapeSeason, toKcData } = await import('./womens-data.mjs?v=1');
      const res = await fetch(CALENDAR_URL, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
      if (!res.ok) return;
      const fresh = shapeSeason(await res.json(), null);
      Object.keys(fresh.teams).forEach((c) => { fresh.teams[c] = D.WOMENS.teams[c] || fresh.teams[c]; });
      const next = toKcData(fresh);
      const changed = JSON.stringify([next.STATUS, next.LIVE, next.FIXTURES]) !== JSON.stringify([D.STATUS, D.LIVE, D.FIXTURES]);
      if (!changed) return;
      ['PICK', 'RESULTS', 'STATUS', 'META', 'LIVE'].forEach((k) => swap(D[k], next[k]));
      ['ORDER', 'GROUPS', 'FIXTURES'].forEach((k) => D[k].splice(0, D[k].length, ...next[k]));
      D.UPNEXT = next.UPNEXT;
      window.dispatchEvent(new CustomEvent('kc:live'));
    } catch (e) { /* keep the last known state and try again next minute */ }
  }
  setInterval(poll, POLL);
  window.KC_LIVE = { ready: poll(), poll };
})();
