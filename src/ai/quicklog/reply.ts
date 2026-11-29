import { Question } from './multi';
import { preParse } from './preParse';
import { DraftItem } from './segment';

const YES = /\b(yes|yeah|yep|yup|both|together|haan|correct|right)\b/i;
const NO = /\b(no|nope|nah|separate|separately|nahi|not)\b/i;

const spokenAmount = (reply: string): number | null => preParse(reply, new Date()).amount;

/** Applies a spoken answer to the one item a question was about. Anything unclear leaves the items as they were. */
export const applyReply = (items: DraftItem[], q: Question, reply: string): { items: DraftItem[]; followUp: Question | null } => {
  const amount = spokenAmount(reply);
  const setAmount = (value: number) =>
    items.map((x) => (x.id === q.itemId ? { ...x, amount: value, sharesAmountWith: null } : x));

  if (amount != null) return { items: setAmount(amount), followUp: null };
  if (q.kind === 'amount') return { items, followUp: null };

  if (YES.test(reply) && !NO.test(reply)) {
    const extra = items.find((x) => x.id === q.itemId);
    const merged = items
      .filter((x) => x.id !== q.itemId)
      .map((x) => (x.id === q.withId && extra?.item ? { ...x, item: [x.item, extra.item].filter(Boolean).join(', ') } : x));
    return { items: merged, followUp: null };
  }
  if (NO.test(reply)) {
    const target = items.find((x) => x.id === q.itemId);
    return { items, followUp: { kind: 'amount', itemId: q.itemId, text: `How much was the ${target?.item ?? target?.merchant ?? 'that'}?` } };
  }
  return { items, followUp: null };
};
