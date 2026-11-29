import { useEffect, useState } from 'react';
import { isWhisperDownloaded } from '../voice/whisperModel';
import { useDictation } from './useDictation';
import { useWhisperMic } from './useWhisperMic';

/** Whisper when its model is downloaded and it starts; otherwise Apple's recognizer. Same shape as useDictation. */
export const useSpeech = () => {
  const apple = useDictation();
  const whisper = useWhisperMic();
  const [whisperReady, setWhisperReady] = useState(false);
  const [whisperFailed, setWhisperFailed] = useState(false);

  useEffect(() => { isWhisperDownloaded().then(setWhisperReady); }, []);

  if (!whisperReady || whisperFailed) return apple;
  return {
    ...whisper,
    start: async () => {
      try {
        await whisper.start();
      } catch (e) {
        console.warn('[Speech] Whisper failed to start, using Apple:', e);
        setWhisperFailed(true);
        await apple.start();
      }
    },
  };
};
