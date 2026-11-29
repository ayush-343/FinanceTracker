/** One stream of recognition events, whichever recognizer (Apple or Whisper) is listening. */
type ResultListener = (text: string, isFinal: boolean) => void;
type EndListener = () => void;

const results = new Set<ResultListener>();
const ends = new Set<EndListener>();

export const speechEvents = {
  emitResult: (text: string, isFinal: boolean) => results.forEach((l) => l(text, isFinal)),
  emitEnd: () => ends.forEach((l) => l()),
  onResult: (l: ResultListener) => { results.add(l); return () => { results.delete(l); }; },
  onEnd: (l: EndListener) => { ends.add(l); return () => { ends.delete(l); }; },
};
