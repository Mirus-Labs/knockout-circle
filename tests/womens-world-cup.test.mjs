import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SEAT_LABELS, toKcData } from '../js/womens-data.mjs';
import { createBook } from '../js/picks.mjs';
import { editionOf, interleave } from '../scripts/news-mix.mjs';

const overlay = JSON.parse(await readFile(new URL('../data/womens-2027.json', import.meta.url), 'utf8'));
const fresh = () => toKcData(structuredClone(overlay));

test('the women\'s data has 8 groups of 4 and every group fixture', () => {
  const D = fresh();
  assert.equal(D.GROUPS.length, 8);
  D.GROUPS.forEach((g) => assert.equal(g.rows.length, 4, `group ${g.letter}`));
  assert.equal(D.FIXTURES.length, 64);
  assert.equal(D.FIXTURES.filter((f) => f.group).length, 48);
  D.GROUPS.forEach((g) => assert.equal(D.FIXTURES.filter((f) => f.group === g.letter).length, 6));
});

test('each group sends its top two to opposite halves, once each', () => {
  assert.equal(new Set(SEAT_LABELS).size, 16);
  for (const letter of 'ABCDEFGH') {
    const first = SEAT_LABELS.indexOf(`1${letter}`), second = SEAT_LABELS.indexOf(`2${letter}`);
    assert.ok(first >= 0 && second >= 0);
    assert.notEqual(first < 8, second < 8, `group ${letter} winner and runner-up can only meet in the final`);
  }
});

test('filling by ranking calls every tie and crowns the top-ranked side', () => {
  const D = fresh(), book = createBook(D);
  assert.deepEqual([book.progress().done, book.progress().total], [0, 23]);
  book.fillByRanking();
  assert.equal(book.progress().done, 23);
  assert.equal(book.next(), null);
  const top = Object.entries(D.TEAMS).filter(([, t]) => t.rk).sort((a, b) => a[1].rk - b[1].rk)[0][0];
  assert.equal(book.winner('final', 0).code, top);
  assert.equal(book.winner('final', 0).called, true);
});

test('a call survives the share link and rejects junk', () => {
  const D = fresh(), book = createBook(D);
  book.fillByRanking();
  const code = book.encode(), copy = createBook(fresh(), code);
  assert.equal(copy.encode(), code);
  assert.equal(copy.winner('final', 0).code, book.winner('final', 0).code);
  for (const junk of ['', '....', '<script>', 'x'.repeat(5000), 'BRABRA.ZZZZZZ~111111111111111']) {
    assert.doesNotThrow(() => createBook(fresh(), junk).progress());
  }
  assert.equal(createBook(fresh(), '<script>').progress().done, 0);
});

test('changing a group call drops the later picks that depended on it', () => {
  const D = fresh(), book = createBook(D);
  book.fillByRanking();
  const champ = book.winner('final', 0).code;
  const group = D.GROUPS.find((g) => g.rows.some((r) => r.code === champ));
  book.pickInGroup(group.letter, champ); // tapping a called side takes it out
  assert.ok(!book.groupCall(group.letter).includes(champ));
  assert.notEqual(book.winner('final', 0).code, champ);
  assert.ok(book.progress().done < 23);
});

test('headlines are filed under the right game', () => {
  assert.equal(editionOf('Women’s World Cup draw in full'), 'women');
  assert.equal(editionOf('Sophia Wilson leaves Portland Thorns | NWSL 2027'), 'women');
  assert.equal(editionOf('Lionesses name squad'), 'women');
  assert.equal(editionOf('Infantino: 2026 World Cup was the greatest'), 'men');
  // no clue in the headline: the opening lines decide
  assert.equal(editionOf('Cecilie Fløe has six goals', 'X', 'She ends the year as a key figure. The 25-year-old says she is ready.'), 'women');
  assert.equal(editionOf('Kane has six goals', 'X', 'He ends the year in form, his best yet.'), 'men');
});

test('the feed alternates and tops up from whichever side has more', () => {
  assert.deepEqual(interleave(['w1', 'w2'], ['m1', 'm2'], 4), ['w1', 'm1', 'w2', 'm2']);
  assert.deepEqual(interleave(['w1'], ['m1', 'm2', 'm3'], 4), ['w1', 'm1', 'm2', 'm3']);
  assert.deepEqual(interleave([], [], 4), []);
});
