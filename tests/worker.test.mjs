import assert from 'node:assert/strict';
import test from 'node:test';

import worker, { kickoffAt, latestOverlay, retryDelay, withinMatchWindow } from '../worker/index.mjs';

test('kickoffAt applies an explicit UTC offset', () => {
  assert.equal(
    kickoffAt({ date: '2026-07-11', time: '15:00 UTC-4' }),
    Date.parse('2026-07-11T19:00:00Z'),
  );
});

test('withinMatchWindow activates shortly before kickoff and expires after four hours', () => {
  const matches = [{ date: '2026-07-11', time: '15:00 UTC-4' }];
  assert.equal(withinMatchWindow(matches, Date.parse('2026-07-11T18:51:00Z')), true);
  assert.equal(withinMatchWindow(matches, Date.parse('2026-07-11T23:01:00Z')), false);
});

test('retryDelay backs off and caps at fifteen minutes', () => {
  assert.equal(retryDelay(1), 60_000);
  assert.equal(retryDelay(3), 240_000);
  assert.equal(retryDelay(99), 900_000);
});

test('latestOverlay serves the current main-branch overlay', async () => {
  const upstream = { updated: '2026-07-12T20:00:00.000Z', news: [{ title: 'Latest' }] };
  const response = await latestOverlay(
    new Request('https://example.test/data/news.json'),
    { ASSETS: { fetch: () => assert.fail('static fallback should not be used') } },
    async () => Response.json(upstream),
  );
  assert.deepEqual(await response.json(), upstream);
  assert.equal(response.headers.get('x-overlay-source'), 'github-main');
});

test('latestOverlay falls back to the deployed asset when GitHub is unavailable', async () => {
  const fallback = Response.json({ updated: 'fallback', news: [{ title: 'Cached' }] });
  const response = await latestOverlay(
    new Request('https://example.test/data/news.json'),
    { ASSETS: { fetch: async () => fallback } },
    async () => new Response('unavailable', { status: 503 }),
  );
  assert.deepEqual(await response.json(), { updated: 'fallback', news: [{ title: 'Cached' }] });
});

const WOMENS = { updated: '2027-06-25T02:00:00.000Z', teams: { BRA: {} }, matches: [{ no: 1 }] };
const womensRequest = () => new Request('https://example.test/data/womens-2027.json?refresh=1');

test("latestOverlay serves the women's data from main, without the cache-busting query", async () => {
  let asked;
  const response = await latestOverlay(
    womensRequest(),
    { ASSETS: { fetch: () => assert.fail('static fallback should not be used') } },
    async (url) => { asked = url; return Response.json(WOMENS); },
  );
  assert.deepEqual(await response.json(), WOMENS);
  assert.equal(asked, 'https://raw.githubusercontent.com/Mirus-Labs/knockout-circle/main/data/womens-2027.json');
});

test("latestOverlay keeps the deployed women's data when main is broken", async () => {
  const broken = [
    async () => Response.json({ ...WOMENS, matches: [] }),
    async () => Response.json({ ...WOMENS, teams: {} }),
    async () => Response.json({ ...WOMENS, updated: null }),
    async () => new Response('<<<<<<< HEAD'),
    async () => { throw new Error('timed out'); },
  ];
  for (const upstream of broken) {
    const response = await latestOverlay(womensRequest(), { ASSETS: { fetch: async () => new Response('deployed') } }, upstream);
    assert.equal(await response.text(), 'deployed');
  }
});

test('other data files still come from the deployment', async () => {
  const env = { ASSETS: { fetch: async () => new Response('deployed') } };
  for (const path of ['/data/stats.json', '/data/constructor', '/']) {
    const response = await worker.fetch(new Request(`https://example.test${path}`), env);
    assert.equal(await response.text(), 'deployed');
  }
});
