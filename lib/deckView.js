// The deck page toolbar's options (view / group / order / filter). Grouping
// itself is groupCards in cardInsights.js. Pure; no I/O.
import { GROUP_MODES } from './cardInsights.js';

const VIEWS = ['grid', 'list'];
const DIRS = ['asc', 'desc'];

const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

// Query string -> safe options; anything unexpected falls back to the default.
export const readViewOptions = (query = {}) => ({
  view: pick(query.view, VIEWS),
  group: pick(query.group, GROUP_MODES),
  dir: pick(query.dir, DIRS),
  q: typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '',
});

// Cards whose name contains q, case-insensitively; all of them when q is empty.
export const filterByName = (cards, q) => {
  const needle = (q || '').toLowerCase();
  return needle ? (cards || []).filter((c) => (c.name || '').toLowerCase().includes(needle)) : cards || [];
};
