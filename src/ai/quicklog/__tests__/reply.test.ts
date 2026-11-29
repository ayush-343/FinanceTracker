import { applyReply } from '../reply';
import { DraftItem } from '../segment';
import { Question } from '../multi';

const item = (id: string, name: string, amount: number | null, sharesAmountWith: string | null = null): DraftItem => ({
  id, item: name, amount, merchant: null, date: '2026-11-29', categoryHint: null, sharesAmountWith,
});
const milkBread = [item('i0', 'milk', 25), item('i1', 'bread', null)];
const amountQ: Question = { kind: 'amount', itemId: 'i1', text: 'How much was the bread?' };
const milkChoc = [item('i0', 'milk', 25), item('i1', 'chocolate', null, 'i0')];
const sharedQ: Question = { kind: 'shared', itemId: 'i1', withId: 'i0', amount: 25, text: 'Was the 25 for the milk and the chocolate together?' };

describe('applyReply', () => {
  it('fills a missing amount', () => {
    expect(applyReply(milkBread, amountQ, 'it was 40').items[1].amount).toBe(40);
  });
  it('skip leaves items unchanged', () => {
    expect(applyReply(milkBread, amountQ, 'skip')).toEqual({ items: milkBread, followUp: null });
  });
  it('yes to a shared amount merges into one card', () => {
    expect(applyReply(milkChoc, sharedQ, 'yeah both').items.map((x) => [x.item, x.amount])).toEqual([['milk, chocolate', 25]]);
  });
  it('no with an amount prices the second item', () => {
    const r = applyReply(milkChoc, sharedQ, 'no, chocolate was 40').items[1];
    expect([r.amount, r.sharesAmountWith]).toEqual([40, null]);
  });
  it('plain no asks for the amount next', () => {
    expect(applyReply(milkChoc, sharedQ, 'no').followUp).toEqual({ kind: 'amount', itemId: 'i1', text: 'How much was the chocolate?' });
  });
  it('unclear answer changes nothing', () => {
    expect(applyReply(milkChoc, sharedQ, 'hmm')).toEqual({ items: milkChoc, followUp: null });
  });
});
