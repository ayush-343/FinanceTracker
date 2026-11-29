import { cleanWhisperText, joinSlices, WHISPER_PROMPT } from '../whisperText';

describe('cleanWhisperText', () => {
  it('drops Whisper markers and extra spaces', () => {
    expect(cleanWhisperText(' [BLANK_AUDIO]  I had pasta  (music) for 200 [inaudible] ')).toBe('I had pasta for 200');
  });
  it('empty when only markers', () => expect(cleanWhisperText('[BLANK_AUDIO]')).toBe(''));
  it('keeps normal punctuation', () => expect(cleanWhisperText('Cab was 400. Milk 25.')).toBe('Cab was 400. Milk 25.'));
});

describe('joinSlices', () => {
  it('joins slice texts in slice order, latest text per slice wins', () => {
    const slices = new Map<number, string>([[1, 'then a cab for 400'], [0, 'I had pasta for 200']]);
    expect(joinSlices(slices)).toBe('I had pasta for 200 then a cab for 400');
  });
  it('skips empty slices', () => expect(joinSlices(new Map([[0, ' [BLANK_AUDIO] '], [1, 'tea 20']]))).toBe('tea 20'));
});

it('prompt mentions rupees and common spending words', () => {
  expect(WHISPER_PROMPT).toMatch(/rupees/i);
  expect(WHISPER_PROMPT).toMatch(/auto/);
});
