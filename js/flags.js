/* Knockout Circle — flags as vector artwork, so they stay sharp at any size and
   also show on Windows, which draws flag emoji as two letters.
   Artwork: HatScripts/circle-flags (MIT) via jsDelivr. */
window.KC_FLAG = (() => {
  const BASE = 'https://cdn.jsdelivr.net/gh/HatScripts/circle-flags@2.7.0/flags/';

  // 🇧🇷 → "br" · 🏴󠁧󠁢󠁥󠁮󠁧󠁿 → "gb-eng"
  function isoOf(emoji) {
    const points = [...String(emoji || '')].map((ch) => ch.codePointAt(0));
    if (points[0] === 0x1F3F4) {
      const tag = points.filter((p) => p >= 0xE0061 && p <= 0xE007A).map((p) => String.fromCharCode(p - 0xE0000)).join('');
      return tag ? `${tag.slice(0, 2)}-${tag.slice(2)}` : null;
    }
    const letters = points.filter((p) => p >= 0x1F1E6 && p <= 0x1F1FF).map((p) => String.fromCharCode(p - 0x1F1E6 + 97));
    return letters.length === 2 ? letters.join('') : null;
  }

  const img = (iso, cls = '') => `<img class="fl ${cls}" src="${BASE}${iso}.svg" alt="" draggable="false" decoding="async">`;
  const fromEmoji = (emoji) => { const iso = isoOf(emoji); return iso ? img(iso) : (emoji || ''); };

  // a team's flag; an undecided play-off place shows both contenders, split down the middle
  function team(t, teams) {
    if (!t) return '<span class="fl fl-tbd" aria-hidden="true"></span>';
    if (t.pair) {
      return `<span class="fl fl-split" aria-hidden="true">${t.pair.map((c) => img(teams[c].iso)).join('')}</span>`;
    }
    const iso = t.iso || isoOf(t.emoji || t.f);
    return iso ? img(iso) : (t.f || '');
  }
  return { isoOf, img, fromEmoji, team };
})();
