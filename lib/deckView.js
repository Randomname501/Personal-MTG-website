// The deck page's toolbar options (view / group / sort / filter) and the card
// grouping they drive. Pure; no I/O.
import { primaryType, bucketKey, TYPE_ORDER, CURVE_BUCKETS } from './cardInsights.js';

const VIEWS = ['grid', 'list'];
const GROUPS = ['type', 'cmc', 'color', 'none'];
const SORTS = ['name', 'cmc'];
const COLOR_NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
const COLOR_ORDER = [...Object.values(COLOR_NAMES), 'Multicolor', 'Colorless'];

const pick = (value, allowed) => (allowed.includes(value) ? value : allowed[0]);

// Query string -> safe options; anything unexpected falls back to the default.
export const readViewOptions = (query = {}) => ({
  view: pick(query.view, VIEWS),
  group: pick(query.group, GROUPS),
  sort: pick(query.sort, SORTS),
  q: typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '',
});

const colorGroup = (card) => {
  const colors = (card.colors || []).filter((c) => COLOR_NAMES[c]);
  if (colors.length === 0) return 'Colorless';
  return colors.length > 1 ? 'Multicolor' : COLOR_NAMES[colors[0]];
};

const GROUPERS = {
  type: { key: (c) => primaryType(c.typeLine), order: TYPE_ORDER },
  cmc: { key: (c) => bucketKey(c.cmc), order: CURVE_BUCKETS },
  color: { key: colorGroup, order: COLOR_ORDER },
  none: { key: () => 'All cards', order: ['All cards'] },
};

const byName = (a, b) => a.name.localeCompare(b.name);
const SORTERS = {
  name: byName,
  cmc: (a, b) => (Number(a.cmc) || 0) - (Number(b.cmc) || 0) || byName(a, b),
};

// -> [{ label, count, cards }], commander(s) first, empty groups dropped.
// count sums quantities, so it reads as "cards in this pile".
export const groupDeckCards = (cards, { group, sort, q }, commanderName) => {
  const needle = (q || '').toLowerCase();
  const commander = (commanderName || '').trim().toLowerCase();
  const { key, order } = GROUPERS[group] || GROUPERS.type;
  const buckets = new Map([['Commander', []], ...order.map((label) => [label, []])]);

  for (const c of cards || []) {
    if (needle && !c.name.toLowerCase().includes(needle)) continue;
    const label = commander && c.name.toLowerCase() === commander ? 'Commander' : key(c);
    buckets.get(label).push(c);
  }

  return [...buckets]
    .filter(([, list]) => list.length)
    .map(([label, list]) => ({
      label,
      count: list.reduce((n, c) => n + (c.quantity || 0), 0),
      cards: list.sort(SORTERS[sort] || byName),
    }));
};
