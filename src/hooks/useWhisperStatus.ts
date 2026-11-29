import { useEffect, useState } from 'react';
import { deleteWhisper, downloadWhisper, isWhisperDownloaded } from '../voice/whisperModel';

export type WhisperState = 'missing' | 'downloading' | 'ready';

/** Download state of the Whisper voice model, for Settings. */
export const useWhisperStatus = () => {
  const [state, setState] = useState<WhisperState>('missing');
  const [progress, setProgress] = useState(0);

  useEffect(() => { isWhisperDownloaded().then((ok) => setState(ok ? 'ready' : 'missing')); }, []);

  const download = async () => {
    setState('downloading');
    setProgress(0);
    try {
      await downloadWhisper(setProgress);
      setState('ready');
    } catch (e) {
      console.warn('[Whisper] download failed:', e);
      setState('missing');
      throw e;
    }
  };

  const remove = async () => { await deleteWhisper(); setState('missing'); };

  return { state, progress, download, remove };
};
