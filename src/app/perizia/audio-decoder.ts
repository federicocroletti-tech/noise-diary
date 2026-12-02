import { AudioSignal } from './acoustic-analysis';

/** Oltre questa durata analizzo solo l'inizio della registrazione, per non bloccare il dispositivo. */
export const MAX_ANALYSIS_SECONDS = 120;

/** Decodifica un file audio nel browser, mantenendo al massimo due canali (stereo). */
export async function decodeAudio(blob: Blob): Promise<AudioSignal> {
  if (typeof OfflineAudioContext === 'undefined') {
    throw new Error('Questo browser non può decodificare l’audio.');
  }
  const context = new OfflineAudioContext(1, 1, 44100);
  const buffer = await context.decodeAudioData(await blob.arrayBuffer());
  const length = Math.min(buffer.length, Math.round(MAX_ANALYSIS_SECONDS * buffer.sampleRate));
  const channels: Float32Array[] = [];
  for (let index = 0; index < Math.min(buffer.numberOfChannels, 2); index++) {
    channels.push(buffer.getChannelData(index).slice(0, length));
  }
  return { sampleRate: buffer.sampleRate, channels };
}
