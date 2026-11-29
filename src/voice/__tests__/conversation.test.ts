jest.mock('@react-native-ai/apple', () => ({}));
jest.mock('@react-native-ai/llama', () => ({}));
jest.mock('ai', () => ({}));

import { reduce, initialConv, MAX_QUESTIONS, ConvState, ConvEvent } from '../conversation';
import { segmentRules } from '../../ai/quicklog/segment';
import { buildQuestions, Question } from '../../ai/quicklog/multi';

const TODAY = new Date(2026, 10, 29);
const USER =
  'I had pasta in the restaurant which was 260, and then while coming back the cab was 400. Also I had milk which was 25 with one chocolate';
const run = (events: ConvEvent[], from: ConvState = initialConv) => events.reduce(reduce, from);
const userResult = () => {
  const items = segmentRules(USER, TODAY);
  return { items, questions: buildQuestions(items) };
};

describe('conversation reducer', () => {
  it('walks the user example to review', () => {
    const s = run([
      { type: 'start' },
      { type: 'heard', text: USER },
    ]);
    expect([s.phase, s.heard]).toEqual(['thinking', USER]);
    const asked = run([{ type: 'parsed', result: userResult() }], s);
    expect([asked.phase, asked.current?.text]).toEqual(['asking', 'Was the 25 for the milk and the chocolate together?']);
    const done = run([{ type: 'spoken' }, { type: 'heard', text: 'yeah both' }], asked);
    expect(done.phase).toBe('review');
    expect(done.items.map((x) => [x.item, x.amount])).toEqual([['pasta', 260], ['cab', 400], ['milk, chocolate', 25]]);
  });

  it('goes straight to review when nothing needs asking', () => {
    const items = segmentRules('tea 20 and auto 60', TODAY);
    expect(run([{ type: 'start' }, { type: 'heard', text: 'x' }, { type: 'parsed', result: { items, questions: [] } }]).phase).toBe('review');
  });

  it(`stops after ${MAX_QUESTIONS} questions`, () => {
    const items = segmentRules('milk 25 and bread and eggs and jam and butter', TODAY);
    const questions: Question[] = buildQuestions(items);
    expect(questions.length).toBeGreaterThan(MAX_QUESTIONS);
    let s = run([{ type: 'start' }, { type: 'heard', text: 'x' }, { type: 'parsed', result: { items, questions } }]);
    for (let i = 0; i < MAX_QUESTIONS; i++) s = run([{ type: 'spoken' }, { type: 'heard', text: 'skip' }], s);
    expect([s.phase, s.asked]).toEqual(['review', MAX_QUESTIONS]);
  });

  it('a recognition error while answering moves on', () => {
    const s = run([{ type: 'start' }, { type: 'heard', text: USER }, { type: 'parsed', result: userResult() }, { type: 'spoken' }, { type: 'error' }]);
    expect(s.phase).toBe('review');
    expect(s.items).toHaveLength(4);
  });

  it('a plain no queues the follow-up amount question', () => {
    const s = run([{ type: 'start' }, { type: 'heard', text: USER }, { type: 'parsed', result: userResult() }, { type: 'spoken' }, { type: 'heard', text: 'no' }]);
    expect([s.phase, s.current?.text]).toEqual(['asking', 'How much was the chocolate?']);
  });

  it('finish from any phase goes to review', () => {
    expect(run([{ type: 'start' }, { type: 'finish' }]).phase).toBe('review');
  });

  it('an error before anything was heard goes to review with no items', () => {
    expect(run([{ type: 'start' }, { type: 'error' }])).toMatchObject({ phase: 'review', items: [] });
  });
});
