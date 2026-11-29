import { toCards } from '../multi';
import { segmentRules, DraftItem } from '../../ai/quicklog/segment';
import { Category } from '../../types';

const TODAY = new Date(2026, 10, 29);
const USER =
  'I had pasta in the restaurant which was 260, and then while coming back the cab was 400. Also I had milk which was 25 with one chocolate';
const categories = [{ id: 1, name: 'Food' }, { id: 2, name: 'Transport' }, { id: 3, name: 'Groceries' }] as Category[];
const ctx = { categories, memory: { rows: [], items: [] }, validIds: new Set([1, 2, 3]) };

describe('toCards', () => {
  it('categorises the user example', () => {
    const cards = toCards(segmentRules(USER, TODAY), ctx, []);
    expect(cards.map((x) => [x.draft.what, x.draft.amount, x.draft.categoryId])).toEqual([
      ['pasta', '260', 1], ['cab', '400', 2], ['milk', '25', 3], ['chocolate', '', null],
    ]);
  });

  it('uses the model category hint when nothing else matches', () => {
    const item: DraftItem = { id: 'i0', item: 'thingamajig', amount: 50, merchant: null, date: '2026-11-29', categoryHint: 'Groceries', sharesAmountWith: null };
    expect(toCards([item], ctx, [])[0].draft).toMatchObject({ categoryId: 3, categorySource: 'model' });
  });

  it('keeps fields the user edited when items are re-read', () => {
    const [first] = toCards(segmentRules('tea 20', TODAY), ctx, []);
    const edited = { ...first, draft: { ...first.draft, amount: '30' }, touched: { amount: true } };
    expect(toCards(segmentRules('tea 20', TODAY), ctx, [edited])[0].draft.amount).toBe('30');
  });
});
