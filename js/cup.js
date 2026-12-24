/* Knockout Circle — which World Cup is on the page.
   Loaded in <head> so the right palette is set before first paint.
   Order: ?cup= in the address → what this visit already chose → DEFAULT (the next
   tournament). The choice lasts for the visit only, so a new visit opens on DEFAULT. */
window.KC_CUP = (() => {
  const DEFAULT = 'w27';
  const CUPS = {
    m26: { id: 'm26', edition: 'men', short: 'Men 26', label: "Men's World Cup 2026", finalists: 32 },
    w27: { id: 'w27', edition: 'women', short: 'Women 27', label: "Women's World Cup 2027", finalists: 32 },
  };
  // the match story pages are built from the 2026 men's feeds
  const onMatchPage = /\/match(\.html)?\/?$/.test(location.pathname);
  const read = () => { try { return sessionStorage.getItem('kc-cup'); } catch (e) { return null; } };
  const asked = new URLSearchParams(location.search).get('cup');
  const id = onMatchPage ? 'm26' : [asked, read(), DEFAULT].find((c) => c && CUPS[c]);
  try { sessionStorage.setItem('kc-cup', id); localStorage.removeItem('kc-cup'); } catch (e) { /* private browsing */ }
  document.documentElement.dataset.cup = id;

  const COPY = {
    w27: {
      title: "Knockout Circle — Road to Rio · FIFA Women's World Cup 2027",
      description: "32 nations, 8 groups, one circle. Follow the FIFA Women's World Cup 2027 in Brazil: the draw, every knockout road to the Maracanã, and your own call on who lifts it.",
      eyebrow: "FIFA Women's World Cup 2027 · Brazil",
      heroLabel: 'Road to Rio',
      heroLine2: 'Rio',
      heroCopy: "<strong>Thirty-two nations. One way in.</strong> Eight groups send their top two into the circle, and every road from there bends towards the Maracanã. Follow the bracket, or call it yourself all the way to the champion.",
      stats: [['32', 'Nations'], ['8', 'Groups'], ['0', 'Days to kick-off']],
      groupsEyebrow: '32 nations · 8 groups',
      groupsNote: 'Eight groups of four. Only the top two go through, so there are no lucky third places this time. Sixteen sides enter the circle.',
      circleEyebrow: 'Every road bends to Rio',
      foot: "<em>Road to Rio</em> — an interactive tracker for the FIFA Women's World Cup 2027. Draw, fixtures, results and world ranking come from FIFA. Bracket calls are yours, and stay on this device unless you share them.",
    },
  };

  const set = (selector, html) => {
    const node = document.querySelector(selector);
    if (node) node.innerHTML = html;
  };
  function applyCopy() {
    document.querySelectorAll('[data-cup-link]').forEach((link) => {
      const on = link.dataset.cupLink === id;
      if (on) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    const c = COPY[id];
    if (!c || onMatchPage) return;
    document.title = c.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', c.description);
    set('#hero .eyebrow', c.eyebrow);
    document.querySelector('.hero-title')?.setAttribute('aria-label', c.heroLabel);
    set('.hero-title .outline > span', c.heroLine2);
    set('.hero-copy', c.heroCopy);
    document.querySelectorAll('.hstat').forEach((stat, i) => {
      stat.querySelector('[data-count]').dataset.count = c.stats[i][0];
      stat.querySelector('.hstat-label').textContent = c.stats[i][1];
    });
    set('#groups .eyebrow', c.groupsEyebrow);
    set('#groups .block-note', c.groupsNote);
    set('#circleEyebrow', c.circleEyebrow);
    set('.foot-note', c.foot);
  }
  return { id, ...CUPS[id], CUPS, applyCopy, onMatchPage };
})();
