import { useEffect, useReducer, useRef } from 'react';
import * as Speech from 'expo-speech';
import { useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { parseQuickLogMulti } from '../ai/quicklog/multi';
import { QuickLogDeps } from '../ai/quicklog/parse';
import { initialConv, reduce } from '../voice/conversation';

interface Mic { start(): Promise<void> | void; stop(): void }

/**
 * Drives the listen → ask → answer loop. The mic is stopped before the app speaks and restarted after,
 * so the app never hears its own question.
 */
export const useVoiceConversation = (mic: Mic, getDeps: () => Promise<QuickLogDeps>) => {
  const [state, dispatch] = useReducer(reduce, initialConv);
  const phase = useRef(state.phase);
  phase.current = state.phase;
  const gotFinal = useRef(false);
  const hearing = () => phase.current === 'listening' || phase.current === 'answering';

  const latest = useRef('');
  useSpeechRecognitionEvent('result', (event) => {
    if (!hearing()) return;
    latest.current = event.results[0]?.transcript ?? '';
    if (!event.isFinal) return;
    gotFinal.current = true;
    dispatch({ type: 'heard', text: latest.current });
  });
  // Stopped by hand or by silence without a final result: use what was heard so far; nothing heard → move on.
  useSpeechRecognitionEvent('end', () => {
    if (!gotFinal.current && hearing()) dispatch(latest.current.trim() ? { type: 'heard', text: latest.current } : { type: 'error' });
    gotFinal.current = false;
    latest.current = '';
  });

  useEffect(() => {
    if (state.phase === 'thinking') {
      getDeps()
        .then((deps) => parseQuickLogMulti(state.heard, deps))
        .then((result) => dispatch({ type: 'parsed', result }))
        .catch((e) => { console.warn('[Voice] parse failed:', e); dispatch({ type: 'error' }); });
    } else if (state.phase === 'asking' && state.current) {
      mic.stop();
      const done = () => dispatch({ type: 'spoken' });
      Speech.speak(state.current.text, { language: 'en-IN', onDone: done, onError: done, onStopped: done });
    } else if (state.phase === 'answering') {
      gotFinal.current = false;
      Promise.resolve(mic.start()).catch(() => dispatch({ type: 'error' }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.current]);

  const start = () => {
    gotFinal.current = false;
    dispatch({ type: 'start' });
    Promise.resolve(mic.start()).catch(() => dispatch({ type: 'error' }));
  };

  const finish = () => {
    Speech.stop();
    mic.stop();
    dispatch({ type: 'finish' });
  };

  return { state, start, finish };
};
