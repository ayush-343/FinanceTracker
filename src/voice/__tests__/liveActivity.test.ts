import { liveActivityText } from '../liveActivity';
import { initialConv, ConvState } from '../conversation';

const s = (p: Partial<ConvState>): ConvState => ({ ...initialConv, ...p });
const item = (id: string, amount: number | null) => ({ id, item: id, amount, merchant: null, date: '2026-11-29', categoryHint: null, sharesAmountWith: null });

describe('liveActivityText', () => {
  it('nothing before the conversation starts', () => expect(liveActivityText(s({ phase: 'idle' }), 'en-IN')).toBeNull());
  it('listening', () => expect(liveActivityText(s({ phase: 'listening' }), '₹')).toEqual({ title: 'Listening…', subtitle: 'Say what you spent' }));
  it('thinking', () => expect(liveActivityText(s({ phase: 'thinking' }), '₹')?.title).toBe('Splitting what you said…'));
  it('shows the spoken question', () => {
    const current = { kind: 'amount' as const, itemId: 'i1', text: 'How much was the bread?' };
    expect(liveActivityText(s({ phase: 'answering', current }), '₹')).toEqual({ title: 'How much was the bread?', subtitle: 'Answer out loud' });
  });
  it('summarises at review with the total', () => {
    expect(liveActivityText(s({ phase: 'review', items: [item('pasta', 200), item('cab', 400), item('gum', null)] }), '₹'))
      .toEqual({ title: '3 expenses ready', subtitle: '₹600 · open to check and save' });
  });
  it('one expense, singular', () => expect(liveActivityText(s({ phase: 'review', items: [item('tea', 20)] }), '₹')?.title).toBe('1 expense ready'));
  it('nothing heard', () => expect(liveActivityText(s({ phase: 'review', items: [] }), '₹')).toEqual({ title: 'Nothing heard', subtitle: 'Open the app to try again' }));
});
