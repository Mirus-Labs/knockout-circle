/* Knockout Circle — which game a headline is about, and an even mix of both. */
const WOMEN = /\bwom[ae]n'?s?\b|\bfemale\b|\bNWSL\b|\bB?WSL\b|\bUSWNT\b|\bCANWNT\b|\blionesse?s?\b|\bmatildas\b|\bWWC\b|\bfemin(?:ina|ino|in)\b|\bfrauen\b/i;

const count = (text, re) => (text.match(re) || []).length;

/* The headline decides when it says so. Many don't ("Cecilie Fløe has six goals"),
   so the opening lines get a vote through the pronouns they use. */
export const editionOf = (title = '', source = '', lede = '') => {
  if (WOMEN.test(`${title} ${source}`.replace(/[’‘]/g, "'"))) return 'women';
  const she = count(lede, /\b(?:she|her|hers|herself)\b/gi), he = count(lede, /\b(?:he|his|him|himself)\b/gi);
  return she > he ? 'women' : 'men';
};

/* Alternates women / men so both lead the feed. When one side runs short the
   other fills in, so the panel is always full. */
export function interleave(women, men, total) {
  const w = [...women], m = [...men], out = [];
  while (out.length < total && (w.length || m.length)) {
    const next = out.length % 2 === 0 ? (w.shift() || m.shift()) : (m.shift() || w.shift());
    out.push(next);
  }
  return out;
}
