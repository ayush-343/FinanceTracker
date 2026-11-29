import { segmentRules, cleanItemName } from '../segment';

const TODAY = new Date(2026, 10, 29);
const USER =
  'I had pasta in the restaurant which was 260, and then while coming back the cab was 400. Also I had milk which was 25 with one chocolate';

describe('segmentRules', () => {
  it('splits the user example into four items', () => {
    const r = segmentRules(USER, TODAY);
    expect(r.map((x) => [x.item, x.amount])).toEqual([['pasta', 260], ['cab', 400], ['milk', 25], ['chocolate', null]]);
    expect(r[3].sharesAmountWith).toBe(r[2].id);
    expect(r.every((x) => x.merchant === null)).toBe(true);
  });

  it('quantity is not an amount', () => {
    expect(segmentRules('2 coffees for 300', TODAY).map((x) => x.amount)).toEqual([300]);
  });

  it('keeps a named merchant', () => {
    expect(segmentRules('coffee at Starbucks 250', TODAY)[0].merchant).toBe('Starbucks');
  });

  it('one date for all items', () => {
    expect(new Set(segmentRules('yesterday tea 20 and auto 60', TODAY).map((x) => x.date))).toEqual(new Set(['2026-11-28']));
  });

  it('a single purchase stays one item', () => {
    expect(segmentRules('250 uber', TODAY)).toEqual([
      { id: 'i0', item: 'uber', amount: 250, merchant: null, date: '2026-11-29', categoryHint: null, sharesAmountWith: null },
    ]);
  });

  it('does not merge unpriced items joined by and', () => {
    expect(segmentRules('milk 25 and bread and eggs', TODAY).map((x) => [x.item, x.amount])).toEqual([['milk', 25], ['bread', null], ['eggs', null]]);
  });

  it('handles "around" and "next" from real speech', () => {
    expect(segmentRules('I had pasta which was around 200 and then next I had a cab which was around 400', TODAY).map((x) => [x.item, x.amount]))
      .toEqual([['pasta', 200], ['cab', 400]]);
  });

  it('amount said before the item ("150 was milk")', () => {
    expect(segmentRules('150 was milk and then I had a beer which was 270 and then I had a dinner which was 190', TODAY).map((x) => [x.item, x.amount]))
      .toEqual([['milk', 150], ['beer', 270], ['dinner', 190]]);
  });

  it('repeated amounts each stay on their own item', () => {
    expect(segmentRules('tea 20 and coffee 20', TODAY).map((x) => [x.item, x.amount])).toEqual([['tea', 20], ['coffee', 20]]);
  });
});

describe('cleanItemName', () => {
  it('strips fillers', () => expect(cleanItemName('I had chocolate for')).toBe('chocolate'));
  it('drops generic place phrases', () => expect(cleanItemName('pasta in the restaurant which was')).toBe('pasta'));
  it('returns null when nothing is left', () => expect(cleanItemName('and then while coming back')).toBeNull());
});
