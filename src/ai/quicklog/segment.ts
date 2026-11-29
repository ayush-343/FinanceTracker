import { AMOUNT_RE, extractDate } from './preParse';

export interface DraftItem {
  id: string; // 'i0', 'i1', … in spoken order
  item: string | null;
  amount: number | null;
  merchant: string | null;
  date: string; // yyyy-MM-dd
  categoryHint: string | null;
  sharesAmountWith: string | null; // id of the item whose amount may cover this one
}

export const GENERIC_PLACES = new Set([
  'restaurant', 'restaurants', 'shop', 'store', 'market', 'cafe', 'mall', 'supermarket', 'hotel', 'dhaba', 'canteen', 'office', 'there',
]);

const STOPWORDS = new Set([
  'i', 'me', 'my', 'we', 'our', 'you', 'he', 'she', 'they', 'it', 'its', 'this', 'that', 'these', 'those',
  'had', 'have', 'has', 'having', 'was', 'were', 'is', 'are', 'be', 'been', 'got', 'get', 'took', 'take', 'came', 'went',
  'bought', 'buy', 'spent', 'spend', 'paid', 'pay', 'cost', 'costs', 'ordered', 'order',
  'for', 'on', 'of', 'a', 'an', 'the', 'and', 'then', 'also', 'which', 'who', 'while', 'when', 'after', 'before',
  'coming', 'going', 'back', 'home', 'way', 'with', 'in', 'at', 'from', 'to', 'here', 'some', 'just', 'so', 'like',
  'um', 'uh', 'okay', 'ok', 'around', 'about', 'only', 'approximately', 'roughly', 'nearly', 'almost', 'something',
  'next', 'first', 'later', 'finally', 'last', 'again', 'rs', 'rupees', 'rupee', 'inr', 'bucks',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
]);

const MERCHANT_RE = /(?:^|\s)(?:at|from|@)\s*(.+)$/i;
const GENERIC_PHRASE_RE = new RegExp(`\\b(?:in|at|from|to)\\s+(?:the\\s+|a\\s+)?(?:${[...GENERIC_PLACES].join('|')})\\b`, 'gi');

/** The purchased thing in a phrase, without fillers or generic places. Null when nothing is left. */
export const cleanItemName = (phrase: string): string | null => {
  const words = phrase
    .replace(GENERIC_PHRASE_RE, ' ')
    .replace(/[^\p{L}\p{N}'&\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOPWORDS.has(w.toLowerCase()) && !GENERIC_PLACES.has(w.toLowerCase()));
  return words.length ? words.join(' ') : null;
};

interface Found { value: number; start: number; end: number }

/** Spoken amounts in a phrase. A bare leading number before a noun, with a price later, is a quantity ("2 coffees for 300"). */
const findAmounts = (text: string): Found[] => {
  const all = [...text.matchAll(new RegExp(AMOUNT_RE.source, 'gi'))].map((m) => {
    let value = Number(`${m[1].replace(/,/g, '')}${m[2] ? `.${m[2]}` : ''}`);
    if (m[3]) value *= 1000;
    const lead = m[0].length - m[0].trimStart().length;
    return { value, start: m.index! + lead, end: m.index! + m[0].length, bare: /^\d/.test(m[0].trimStart()) };
  });
  return all.filter((a, i) => {
    const quantity =
      a.bare && i < all.length - 1 && /^\s*\p{L}/u.test(text.slice(a.end)) && cleanItemName(text.slice(i ? all[i - 1].end : 0, a.start)) === null;
    return !quantity;
  });
};

type Partial = Omit<DraftItem, 'id' | 'date' | 'categoryHint'>;

const toItem = (text: string, amount: number | null): Partial => {
  const m = text.match(MERCHANT_RE);
  let merchant: string | null = null;
  let rest = text;
  if (m && m.index !== undefined) {
    const name = m[1].trim().replace(/\s+/g, ' ');
    if (cleanItemName(name) !== null) merchant = name;
    rest = text.slice(0, m.index);
  }
  return { item: cleanItemName(rest), amount, merchant, sharesAmountWith: null };
};

/** Items in one phrase: each amount pairs with the words before it (or after it, when the phrase starts with a number). */
const itemsInPart = (part: string): Partial[] => {
  const amounts = findAmounts(part);
  if (!amounts.length) {
    const item = toItem(part, null);
    return item.item || item.merchant ? [item] : [];
  }
  const chunks = amounts.map((a, i) => part.slice(i ? amounts[i - 1].end : 0, a.start));
  const tail = part.slice(amounts[amounts.length - 1].end);
  const amountFirst = cleanItemName(chunks[0]) === null && !MERCHANT_RE.test(chunks[0]);
  if (amountFirst) {
    const after = [...chunks.slice(1), tail];
    return amounts.map((a, i) => toItem(after[i], a.value));
  }
  const items = amounts.map((a, i) => toItem(chunks[i], a.value));
  if (MERCHANT_RE.test(tail)) {
    const last = items.length - 1;
    items[last] = toItem(`${chunks[last]} ${tail}`, amounts[last].value);
  } else if (cleanItemName(tail)) {
    items.push(toItem(tail, null));
  }
  return items;
};

/** "milk 25 with one chocolate": the chocolate may be covered by the milk's 25. */
const itemsInPiece = (piece: string): Partial[] => {
  const parts = piece.split(/\bwith\b/i);
  if (parts.length < 2 || !findAmounts(parts[0]).length) return itemsInPart(piece);
  const out: Partial[] = [];
  for (const [i, part] of parts.entries()) {
    const items = itemsInPart(part);
    if (i > 0 && !findAmounts(part).length) {
      const priced = [...out].reverse().find((x) => x.amount !== null);
      items.forEach((x) => (x.sharesAmountWith = priced ? `#${out.indexOf(priced)}` : null));
    }
    out.push(...items);
  }
  return out;
};

const hasContent = (s: string) => cleanItemName(s) !== null || findAmounts(s).length > 0;

/** Splits "and" when both sides name or price something. An unpriced side then gets its own "how much?" question rather than being merged. */
const splitAnd = (clause: string): string[] => {
  const sides = clause.split(/\band\b/i);
  const out: string[] = [sides[0]];
  for (const side of sides.slice(1)) {
    const prev = out[out.length - 1];
    if (hasContent(side) && hasContent(prev)) out.push(side);
    else out[out.length - 1] = `${prev} and ${side}`;
  }
  return out;
};

/** Deterministic multi-purchase parse. Always available, with or without a language model. */
export const segmentRules = (text: string, today: Date): DraftItem[] => {
  const { date, rest } = extractDate(text, today);
  const pieces = rest
    .split(/[,.;!?]|\band then\b|\balso\b|\bthen\b|\bnext\b|\bafter that\b/i)
    .flatMap(splitAnd)
    .filter((p) => p.trim());

  const flat: Partial[] = [];
  for (const piece of pieces) {
    const items = itemsInPiece(piece);
    const offset = flat.length;
    for (const x of items) {
      if (x.sharesAmountWith) x.sharesAmountWith = `i${offset + Number(x.sharesAmountWith.slice(1))}`;
      flat.push(x);
    }
  }
  return flat.map((x, i) => ({ id: `i${i}`, item: x.item, amount: x.amount, merchant: x.merchant, date, categoryHint: null, sharesAmountWith: x.sharesAmountWith }));
};
