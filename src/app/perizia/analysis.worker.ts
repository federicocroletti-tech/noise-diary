/// <reference lib="webworker" />
import { analyzeFull, AudioSignal } from './acoustic-analysis';

addEventListener('message', ({ data }: MessageEvent<{ id: number; signal: AudioSignal }>) => {
  try {
    postMessage({ id: data.id, result: analyzeFull(data.signal) });
  } catch (error) {
    postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) });
  }
});
