import * as FileSystem from 'expo-file-system/legacy';

const HF = 'https://huggingface.co';
const FILES = [
  { name: 'ggml-silero-v5.1.2.bin', url: `${HF}/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin`, mb: 1 },
  { name: 'ggml-small-q5_1.bin', url: `${HF}/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin`, mb: 190 },
];
export const WHISPER_SIZE_MB = FILES.reduce((n, f) => n + f.mb, 0);

const dir = `${FileSystem.documentDirectory}whisper/`;
export const whisperPaths = () => ({ vad: `${dir}${FILES[0].name}`, model: `${dir}${FILES[1].name}` });

export const isWhisperDownloaded = async (): Promise<boolean> => {
  try {
    const infos = await Promise.all(FILES.map((f) => FileSystem.getInfoAsync(`${dir}${f.name}`)));
    return infos.every((i) => i.exists && (i.size ?? 0) > 0);
  } catch {
    return false;
  }
};

/** Downloads the VAD then the model; progress is 0–100 across both, weighted by size. Partial files are removed on failure. */
export const downloadWhisper = async (onProgress: (percent: number) => void): Promise<void> => {
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  let done = 0;
  for (const f of FILES) {
    const target = `${dir}${f.name}`;
    const task = FileSystem.createDownloadResumable(f.url, `${target}.part`, {}, (p) => {
      const frac = p.totalBytesExpectedToWrite > 0 ? p.totalBytesWritten / p.totalBytesExpectedToWrite : 0;
      onProgress(Math.round(((done + frac * f.mb) / WHISPER_SIZE_MB) * 100));
    });
    try {
      const res = await task.downloadAsync();
      if (!res || res.status !== 200) throw new Error(`Download failed (${res?.status ?? 'no response'})`);
      await FileSystem.moveAsync({ from: `${target}.part`, to: target });
    } catch (e) {
      await FileSystem.deleteAsync(`${target}.part`, { idempotent: true });
      throw e;
    }
    done += f.mb;
  }
  onProgress(100);
};

export const deleteWhisper = () => FileSystem.deleteAsync(dir, { idempotent: true });
