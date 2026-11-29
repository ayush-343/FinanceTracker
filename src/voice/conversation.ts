import type { MultiResult, Question } from '../ai/quicklog/multi';
import { applyReply } from '../ai/quicklog/reply';
import type { DraftItem } from '../ai/quicklog/segment';

export const MAX_QUESTIONS = 3;

export type Phase = 'idle' | 'listening' | 'thinking' | 'asking' | 'answering' | 'review';

export interface ConvState {
  phase: Phase;
  heard: string; // the first utterance
  items: DraftItem[];
  queue: Question[];
  asked: number;
  current: Question | null;
}

export type ConvEvent =
  | { type: 'start' }
  | { type: 'heard'; text: string }
  | { type: 'parsed'; result: MultiResult }
  | { type: 'spoken' }
  | { type: 'error' }
  | { type: 'finish' };

export const initialConv: ConvState = { phase: 'idle', heard: '', items: [], queue: [], asked: 0, current: null };

/** Ask the next queued question, or stop at review when none are left or the cap is reached. */
const next = (s: ConvState): ConvState =>
  !s.queue.length || s.asked >= MAX_QUESTIONS
    ? { ...s, phase: 'review', current: null }
    : { ...s, phase: 'asking', current: s.queue[0], queue: s.queue.slice(1), asked: s.asked + 1 };

/** Listen → think → (ask → answer)* → review. Pure, so the loop is tested without a microphone. */
export const reduce = (s: ConvState, e: ConvEvent): ConvState => {
  switch (e.type) {
    case 'start':
      return { ...initialConv, phase: 'listening' };
    case 'heard':
      if (s.phase === 'listening') return { ...s, phase: 'thinking', heard: e.text };
      if (s.phase === 'answering' && s.current) {
        const { items, followUp } = applyReply(s.items, s.current, e.text);
        return next({ ...s, items, queue: followUp ? [followUp, ...s.queue] : s.queue });
      }
      return s;
    case 'parsed':
      return s.phase === 'thinking' ? next({ ...s, items: e.result.items, queue: e.result.questions }) : s;
    case 'spoken':
      return s.phase === 'asking' ? { ...s, phase: 'answering' } : s;
    case 'error':
      if (s.phase === 'asking' || s.phase === 'answering') return next(s);
      return s.phase === 'review' || s.phase === 'idle' ? s : { ...s, phase: 'review', current: null };
    case 'finish':
      return { ...s, phase: 'review', current: null };
  }
};
