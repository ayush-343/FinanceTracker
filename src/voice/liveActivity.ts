import type { ConvState } from './conversation';

/** What the lock-screen Live Activity says at each step of the voice conversation. Null before it starts. */
export const liveActivityText = (s: ConvState, symbol: string): { title: string; subtitle: string } | null => {
  switch (s.phase) {
    case 'idle':
      return null;
    case 'listening':
      return { title: 'Listening…', subtitle: 'Say what you spent' };
    case 'thinking':
      return { title: 'Splitting what you said…', subtitle: 'On this phone' };
    case 'asking':
    case 'answering':
      return { title: s.current?.text ?? 'One question…', subtitle: 'Answer out loud' };
    case 'review': {
      const n = s.items.length;
      if (!n) return { title: 'Nothing heard', subtitle: 'Open the app to try again' };
      const total = s.items.reduce((sum, x) => sum + (x.amount ?? 0), 0);
      return { title: `${n} expense${n === 1 ? '' : 's'} ready`, subtitle: `${symbol}${total} · open to check and save` };
    }
  }
};
