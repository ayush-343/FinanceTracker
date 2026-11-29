/** Biases Whisper toward how people here talk about spending, and toward digits for amounts. */
export const WHISPER_PROMPT =
  'Expenses in rupees: chai 20, auto 60, cab 400, Swiggy 250, Zomato, sabzi 80, milk 25, petrol 500, Blinkit, DMart.';

const MARKER = /\[[^\]]*\]|\([^)]*\)/g;

/** Whisper's raw text without markers like [BLANK_AUDIO] or (music), with spaces collapsed. */
export const cleanWhisperText = (raw: string): string => raw.replace(MARKER, ' ').replace(/\s+/g, ' ').trim();

/** One transcript from Whisper's audio slices, in order. */
export const joinSlices = (slices: Map<number, string>): string =>
  [...slices.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, text]) => cleanWhisperText(text))
    .filter(Boolean)
    .join(' ');
