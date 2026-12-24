#!/usr/bin/env node
/* Knockout Circle — writes data/womens-2027.json (draw, fixtures, results and
   world ranking for the FIFA Women's World Cup 2027) from FIFA's public API.
   Runs inside update-data.mjs; also usable alone: node scripts/womens-data.mjs */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CALENDAR_URL, RANKING_URL, shapeSeason } from '../js/womens-data.mjs';

const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'womens-2027.json');
const UA = { 'User-Agent': 'KnockoutCircle/1.0 (+static site data updater)' };

const getJson = async (url) => {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`FIFA HTTP ${res.status}`);
  return res.json();
};

export async function updateWomens() {
  const [calendar, rankings] = await Promise.all([getJson(CALENDAR_URL), getJson(RANKING_URL)]);
  const next = shapeSeason(calendar, rankings);
  let previous = null;
  try { previous = JSON.parse(await readFile(FILE, 'utf8')); } catch { /* first run */ }
  // `updated` alone is not news: skip the write so the scheduled job has nothing to commit
  const body = ({ updated, ...rest }) => JSON.stringify(rest);
  if (previous && body(previous) === body(next)) return { changed: false, data: previous };
  await writeFile(FILE, JSON.stringify(next, null, 1));
  return { changed: true, data: next };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { changed, data } = await updateWomens();
  console.log(`womens-2027.json ${changed ? 'written' : 'unchanged'} (${data.matches.length} matches, ${Object.keys(data.teams).length} teams)`);
}
