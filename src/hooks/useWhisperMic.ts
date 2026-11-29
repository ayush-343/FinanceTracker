import { useRef, useState } from 'react';
import { initWhisper, initWhisperVad, WhisperContext, WhisperVadContext } from 'whisper.rn/index';
import { RealtimeTranscriber, RingBufferVad } from 'whisper.rn/realtime-transcription/index';
import { AudioPcmStreamAdapter } from 'whisper.rn/realtime-transcription/adapters/AudioPcmStreamAdapter';
import { speechEvents } from '../voice/speechEvents';
import { whisperPaths } from '../voice/whisperModel';
import { joinSlices, WHISPER_PROMPT } from '../voice/whisperText';

/** A pause this long after speech ends the turn. Shorter VAD "speech end" events are just breaths between items. */
export const END_OF_TURN_MS = 1500;
/** Nothing said at all for this long → give up the turn. */
const NO_SPEECH_MS = 8000;

let contexts: Promise<{ whisper: WhisperContext; vad: WhisperVadContext }> | null = null;
const loadContexts = () => {
  if (!contexts) {
    const { model, vad } = whisperPaths();
    contexts = Promise.all([initWhisper({ filePath: model, useGpu: true }), initWhisperVad({ filePath: vad, useGpu: true })])
      .then(([whisper, v]) => ({ whisper, vad: v }))
      .catch((e) => { contexts = null; throw e; });
  }
  return contexts;
};

/** On-device Whisper dictation with the same shape as useDictation. Publishes results through speechEvents. */
export const useWhisperMic = () => {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const transcriber = useRef<RealtimeTranscriber | null>(null);
  const slices = useRef(new Map<number, string>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishing = useRef(false);

  const clearTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const endIn = (ms: number) => { clearTimer(); timer.current = setTimeout(() => { finish(); }, ms); };

  const finish = async () => {
    const t = transcriber.current;
    if (!t || finishing.current) return;
    finishing.current = true;
    clearTimer();
    await t.stop().catch(() => {}); // waits for queued slice transcriptions
    transcriber.current = null;
    finishing.current = false;
    setListening(false);
    const text = joinSlices(slices.current);
    if (text) speechEvents.emitResult(text, true);
    speechEvents.emitEnd();
  };

  /** Throws when Whisper can't start, so the caller can fall back to Apple's recognizer. */
  const start = async () => {
    setError(null);
    setTranscript('');
    slices.current = new Map();
    const { whisper, vad } = await loadContexts();
    const t = new RealtimeTranscriber(
      { whisperContext: whisper, vadContext: new RingBufferVad(vad), audioStream: new AudioPcmStreamAdapter() },
      { audioSliceSec: 30, initialPrompt: WHISPER_PROMPT, transcribeOptions: { language: 'en' } },
      {
        onTranscribe: (event) => {
          if (event.type !== 'transcribe' || !event.data?.result) return;
          slices.current.set(event.sliceIndex, event.data.result);
          const text = joinSlices(slices.current);
          setTranscript(text);
          speechEvents.emitResult(text, false);
        },
        onVad: (event) => {
          if (event.type === 'speech_start' || event.type === 'speech_continue') clearTimer();
          else if (event.type === 'speech_end') endIn(END_OF_TURN_MS);
        },
        onError: (message) => { setError(String(message)); finish(); },
      },
    );
    transcriber.current = t;
    await t.start();
    setListening(true);
    endIn(NO_SPEECH_MS);
  };

  const stop = () => { finish(); };

  return { available: true, listening, transcript, error, start, stop };
};
