# Whisper speech-to-text — design

Date: 2026-11-30 · Status: approved in chat

## Why
Apple's on-device recognizer mishears Indian English and Hindi spending words. Voice logging is only as good as the transcript.

## Approaches
- **Whisper on device (chosen):** whisper.rn (whisper.cpp, GPU), multilingual *small* q5_1 (~190 MB), one-time download. Private, offline, strong on accents/Hinglish.
- Apple SpeechAnalyzer (iOS 26+): no download, but needs a custom native module; weaker on Hinglish.
- Cloud STT: most accurate, but audio leaves the phone and costs per use. Rejected.

## Design
- Models: `ggml-small-q5_1.bin` (ggerganov/whisper.cpp) + Silero VAD `ggml-silero-v5.1.2.bin` (ggml-org/whisper-vad), downloaded from Hugging Face into the app's documents folder.
- Recording: whisper.rn `RealtimeTranscriber` + `@fugood/react-native-audio-pcm-stream`, VAD on, language `en`, initial prompt biasing spending words and rupee amounts.
- End of turn: VAD "speech end" fires on short pauses, so a turn ends after **1.5 s** with no new speech; then the transcriber is stopped and the joined slice texts are the final transcript.
- Clean-up: drop Whisper markers (`[BLANK_AUDIO]`, `(music)`, `[inaudible]`…), collapse spaces.
- Fallback: until the model is downloaded (or if Whisper fails to start), Apple's recognizer is used — voice logging never breaks.
- Only the mic layer changes: both recognizers publish the same events (partial text, final text, end) and the conversation loop, cards and Live Activity consume those.
- Settings → AI: "Better voice recognition (Whisper, 190 MB)" download / remove.

## Non-goals
Model picker, Parakeet, cloud STT, Android.

## Verification
Unit tests for text clean-up and slice joining. Accuracy can only be judged by speaking on the phone.
