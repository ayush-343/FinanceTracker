jest.mock('@react-native-ai/apple', () => ({}));
jest.mock('@react-native-ai/llama', () => ({}));
jest.mock('ai', () => ({}));

import { parseQuickLogMulti, mergeMulti, buildQuestions } from '../multi';
import { segmentRules } from '../segment';
import { LanguageEngine } from '../../engine';
import { MultiDraft } from '../../schemas';

const TODAY = new Date(2026, 10, 29);
const USER =
  'I had pasta in the restaurant which was 260, and then while coming back the cab was 400. Also I had milk which was 25 with one chocolate';
const deps = (engine: LanguageEngine | null) => ({ engine, today: TODAY, currency: 'INR', categoryNames: ['Food', 'Transport', 'Groceries'] });
const engineReturning = (reply: string | Error): LanguageEngine => ({
  id: 'apple',
  isReady: async () => true,
  generate: async () => { if (reply instanceof Error) throw reply; return reply; },
});
const model = (rows: [string | null, number | null][]): MultiDraft => ({
  items: rows.map(([item, amount]) => ({ item, amount, merchant: null, date: null, categoryHint: null, sharesAmountWith: null })),
});

describe('mergeMulti', () => {
  it('drops model amounts that were not spoken', () => {
    expect(mergeMulti('tea 20', TODAY, model([['tea', 30]]))[0].amount).toBeNull();
  });
  it('a repeated spoken amount can be used twice', () => {
    expect(mergeMulti('tea 20 and coffee 20', TODAY, model([['tea', 20], ['coffee', 20]])).map((x) => x.amount)).toEqual([20, 20]);
  });
  it('an amount spoken once cannot be used twice', () => {
    expect(mergeMulti('tea 20 and coffee', TODAY, model([['tea', 20], ['coffee', 20]])).map((x) => x.amount)).toEqual([20, null]);
  });
  it('drops empty model items', () => {
    expect(mergeMulti('tea 20', TODAY, model([['tea', 20], [null, null]]))).toHaveLength(1);
  });
  it('no usable model items → rules', () => {
    expect(mergeMulti(USER, TODAY, model([]))).toHaveLength(4);
  });
  it('maps sharesAmountWith index to id and drops out-of-range', () => {
    const m = model([['milk', 25], ['chocolate', null], ['gum', null]]);
    m.items[1].sharesAmountWith = 0;
    m.items[2].sharesAmountWith = 9;
    expect(mergeMulti('milk 25 with chocolate and gum', TODAY, m).map((x) => x.sharesAmountWith)).toEqual([null, 'i0', null]);
  });
  it('spoken date phrase wins over the model date', () => {
    const m = model([['tea', 20]]);
    m.items[0].date = '2026-11-01';
    expect(mergeMulti('yesterday tea 20', TODAY, m)[0].date).toBe('2026-11-28');
  });
});

describe('parseQuickLogMulti', () => {
  it('engine null → rule segmentation', async () => {
    expect((await parseQuickLogMulti(USER, deps(null))).items).toHaveLength(4);
  });
  it('model failure → rules', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await parseQuickLogMulti(USER, deps(engineReturning(new Error('x'))))).items).toHaveLength(4);
  });
  it('uses model items and its category hints', async () => {
    const reply = JSON.stringify({ items: [{ item: 'pasta', amount: 260, categoryHint: 'Food' }, { item: 'cab', amount: 400, categoryHint: 'Transport' }] });
    const r = await parseQuickLogMulti('pasta 260 cab 400', deps(engineReturning(reply)));
    expect(r.items.map((x) => [x.item, x.amount, x.categoryHint])).toEqual([['pasta', 260, 'Food'], ['cab', 400, 'Transport']]);
  });
});

describe('buildQuestions', () => {
  it('asks about the shared amount in the user example', () => {
    expect(buildQuestions(segmentRules(USER, TODAY))).toEqual([
      { kind: 'shared', itemId: 'i3', withId: 'i2', amount: 25, text: 'Was the 25 for the milk and the chocolate together?' },
    ]);
  });
  it('asks for a missing amount', () => {
    expect(buildQuestions(segmentRules('milk 25 and bread', TODAY))[0]).toMatchObject({ kind: 'amount', itemId: 'i1', text: 'How much was the bread?' });
  });
});
