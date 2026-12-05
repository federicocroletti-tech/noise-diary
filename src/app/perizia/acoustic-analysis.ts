/**
 * Analisi tecnica delle registrazioni: caratteristiche misurabili, tipo di suono, somiglianza e
 * indizi di direzione. Lavora su campioni PCM già decodificati e non usa API del browser,
 * così ogni calcolo è ripetibile e testabile.
 *
 * I livelli sono in dBFS (riferiti al fondo scala del dispositivo), non in dB SPL: senza un
 * microfono calibrato non sono misure fonometriche.
 */

export interface AudioSignal {
  sampleRate: number;
  /** Uno o due canali (mono o stereo), stessa lunghezza. */
  channels: Float32Array[];
}

export const OCTAVE_BANDS_HZ = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000] as const;

export interface StereoCue {
  /** Livello del canale destro meno il sinistro, in dB. */
  levelDifferenceDb: number;
  /** Ritardo del canale destro rispetto al sinistro, in millisecondi. */
  delayMs: number;
  side: 'left' | 'right' | 'center';
}

export interface AcousticFeatures {
  durationMs: number;
  channelCount: number;
  sampleRate: number;
  rmsDbfs: number;
  peakDbfs: number;
  /** Differenza tra picco e RMS: alta per i suoni impulsivi. */
  crestDb: number;
  /** Livello del 10% dei frame più silenziosi: stima del rumore di fondo. */
  noiseFloorDbfs: number;
  dominantFrequencies: number[];
  spectralCentroidHz: number;
  /** Quota di energia sotto i 200 Hz (0–1). */
  lowFrequencyShare: number;
  /** Livelli per banda d'ottava, in dB rispetto alla banda più forte (≤ 0). */
  bandProfileDb: number[];
  /** Planarità spettrale 50–4000 Hz: vicina a 0 per i toni puri, a 1 per il rumore bianco. */
  spectralFlatness: number;
  /** Quota di energia vicino ai multipli di 50 Hz (rete elettrica): indizio di motori o trasformatori. */
  mainsHarmonicShare: number;
  impulseCount: number;
  impulsesPerSecond: number;
  /** Quota della durata con livello di almeno 10 dB sopra il fondo. */
  activeShare: number;
  stereo: StereoCue | null;
}

export type SoundType = 'silence' | 'impulsive' | 'hum' | 'tonal' | 'low-frequency' | 'broadband';

export const SOUND_TYPE_LABELS: Record<SoundType, string> = {
  silence: 'Segnale troppo debole',
  impulsive: 'Impulsivo (colpi)',
  hum: 'Ronzio continuo',
  tonal: 'Tonale (fischio o nota stabile)',
  'low-frequency': 'Basse frequenze (rombo o vibrazione)',
  broadband: 'Banda larga (fruscio, acqua, aria)',
};

/** Sorgenti tipicamente compatibili: indicazioni per le verifiche, mai un'attribuzione. */
export const SOUND_TYPE_HINTS: Record<SoundType, string> = {
  silence: 'Registra più vicino alla parete o con il volume di ingresso più alto.',
  impulsive: 'Colpi d’ariete nei tubi, valvole, porte, passi, oggetti che cadono.',
  hum: 'Motori, pompe, trasformatori, ventilatori, compressori.',
  tonal: 'Fischi di valvole o tubazioni, elettrodomestici, ventole.',
  'low-frequency': 'Impianti e macchine trasmessi dalla struttura, traffico pesante, scarichi.',
  broadband: 'Scorrimento d’acqua negli scarichi, aria nei condotti, ventilazione.',
};

export interface Classification {
  type: SoundType;
  /** Altre caratteristiche presenti nello stesso suono. */
  secondary: SoundType[];
  confidence: 'bassa' | 'media' | 'alta';
  reasons: string[];
}

export interface SimilarityResult {
  /** 0–100. */
  score: number;
  spectrum: number;
  temporal: number;
  tonal: number;
}

export interface ListeningPoint {
  label: string;
  features: AcousticFeatures;
}

export interface ListeningComparison {
  ranking: { label: string; rmsDbfs: number; differenceDb: number }[];
  /** Punto con il livello più alto, se supera gli altri di almeno 3 dB. */
  closest: string | null;
  note: string;
}

const FFT_SIZE = 4096;
const FRAME_SIZE = 1024;
const SILENCE_DBFS = -70;
const MIN_DB = -120;
const PROFILE_FLOOR_DB = -60;

function toDb(power: number): number {
  return power > 0 ? Math.max(MIN_DB, 10 * Math.log10(power)) : MIN_DB;
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function fftInPlace(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let curRe = 1;
      let curIm = 0;
      for (let k = 0; k < size / 2; k++) {
        const a = start + k;
        const b = a + size / 2;
        const tRe = re[b] * curRe - im[b] * curIm;
        const tIm = re[b] * curIm + im[b] * curRe;
        re[b] = re[a] - tRe;
        im[b] = im[a] - tIm;
        re[a] += tRe;
        im[a] += tIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

export function mixToMono(signal: AudioSignal): Float32Array {
  const [first, ...rest] = signal.channels;
  if (!first) {
    return new Float32Array(0);
  }
  if (rest.length === 0) {
    return first;
  }
  const mono = new Float32Array(first.length);
  for (const channel of signal.channels) {
    for (let i = 0; i < mono.length; i++) {
      mono[i] += (channel[i] ?? 0) / signal.channels.length;
    }
  }
  return mono;
}

/** Spettro di potenza medio (Welch, finestra di Hann, sovrapposizione 50%). */
export function averagePowerSpectrum(samples: Float32Array): Float64Array {
  const half = FFT_SIZE / 2;
  const power = new Float64Array(half);
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  const window = new Float64Array(FFT_SIZE);
  let windowPower = 0;
  for (let i = 0; i < FFT_SIZE; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1));
    windowPower += window[i] ** 2;
  }
  let frames = 0;
  const hop = FFT_SIZE / 2;
  const last = Math.max(0, samples.length - FFT_SIZE);
  for (let start = 0; start <= last; start += hop) {
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] = (samples[start + i] ?? 0) * window[i];
      im[i] = 0;
    }
    fftInPlace(re, im);
    for (let k = 0; k < half; k++) {
      power[k] += (re[k] ** 2 + im[k] ** 2) / windowPower;
    }
    frames++;
  }
  for (let k = 0; k < half; k++) {
    power[k] /= Math.max(frames, 1);
  }
  return power;
}

function bandPower(power: Float64Array, binHz: number, lowHz: number, highHz: number): number {
  const from = Math.max(1, Math.ceil(lowHz / binHz));
  const to = Math.min(power.length - 1, Math.floor(highHz / binHz));
  let sum = 0;
  for (let k = from; k <= to; k++) {
    sum += power[k];
  }
  return sum;
}

function dominantPeaks(power: Float64Array, binHz: number, count: number): number[] {
  const peaks: { hz: number; value: number }[] = [];
  const minBin = Math.max(2, Math.ceil(20 / binHz));
  for (let k = minBin; k < power.length - 1; k++) {
    const value = power[k];
    if (value > 0 && value >= power[k - 1] && value > power[k + 1]) {
      peaks.push({ hz: k * binHz, value });
    }
  }
  peaks.sort((a, b) => b.value - a.value);
  const chosen: number[] = [];
  for (const peak of peaks) {
    if (chosen.every((hz) => Math.abs(hz - peak.hz) > 3 * binHz)) {
      chosen.push(Math.round(peak.hz));
    }
    if (chosen.length === count) {
      break;
    }
  }
  return chosen;
}

function frameLevels(samples: Float32Array): number[] {
  const levels: number[] = [];
  for (let start = 0; start + FRAME_SIZE <= samples.length; start += FRAME_SIZE) {
    let sum = 0;
    for (let i = start; i < start + FRAME_SIZE; i++) {
      sum += samples[i] ** 2;
    }
    levels.push(toDb(sum / FRAME_SIZE));
  }
  return levels;
}

function percentile(values: number[], fraction: number): number {
  if (values.length === 0) {
    return MIN_DB;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))];
}

/** Attacchi rapidi: salto di almeno 9 dB rispetto al frame precedente e 12 dB sopra il fondo. */
function countImpulses(levels: number[], floorDb: number, sampleRate: number): number {
  const refractoryFrames = Math.max(1, Math.round((0.15 * sampleRate) / FRAME_SIZE));
  let count = 0;
  let lastOnset = -Infinity;
  for (let i = 1; i < levels.length; i++) {
    if (
      levels[i] - levels[i - 1] >= 9 &&
      levels[i] >= floorDb + 12 &&
      i - lastOnset > refractoryFrames
    ) {
      count++;
      lastOnset = i;
    }
  }
  return count;
}

function stereoCue(signal: AudioSignal): StereoCue | null {
  const [left, right] = signal.channels;
  if (!left || !right || signal.channels.length !== 2) {
    return null;
  }
  const n = Math.min(left.length, right.length, signal.sampleRate * 10);
  let leftPower = 0;
  let rightPower = 0;
  let differencePower = 0;
  for (let i = 0; i < n; i++) {
    leftPower += left[i] ** 2;
    rightPower += right[i] ** 2;
    differencePower += (left[i] - right[i]) ** 2;
  }
  // Canali identici (microfono mono duplicato): nessuna informazione di direzione.
  if (differencePower <= 1e-6 * Math.max(leftPower, rightPower)) {
    return null;
  }
  const levelDifferenceDb = round(toDb(rightPower / n) - toDb(leftPower / n));
  // Ritardo cercato entro ±1,5 ms: è il massimo plausibile tra i microfoni di un telefono o di un registratore.
  const maxLag = Math.max(1, Math.round(0.0015 * signal.sampleRate));
  let bestLag = 0;
  let best = -Infinity;
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = Math.max(0, -lag); i < n - Math.max(0, lag); i++) {
      sum += left[i] * right[i + lag];
    }
    if (sum > best) {
      best = sum;
      bestLag = lag;
    }
  }
  const delayMs = round((bestLag / signal.sampleRate) * 1000, 2);
  const balanced = Math.abs(levelDifferenceDb) < 1.5;
  let side: StereoCue['side'] = 'center';
  if (levelDifferenceDb >= 1.5 || (balanced && delayMs < 0)) {
    side = 'right';
  } else if (levelDifferenceDb <= -1.5 || (balanced && delayMs > 0)) {
    side = 'left';
  }
  return { levelDifferenceDb, delayMs, side };
}

export interface SignalAnalysis {
  features: AcousticFeatures;
  spectrogram: Spectrogram;
}

/** Analisi completa in un solo passaggio: caratteristiche e spettrogramma. */
export function analyzeFull(signal: AudioSignal): SignalAnalysis {
  return {
    features: analyzeSignal(signal),
    spectrogram: computeSpectrogram(mixToMono(signal), signal.sampleRate),
  };
}

export function analyzeSignal(signal: AudioSignal): AcousticFeatures {
  const samples = mixToMono(signal);
  const { sampleRate } = signal;
  const durationMs = Math.round((samples.length / sampleRate) * 1000);
  let sumSquares = 0;
  let peak = 0;
  for (const sample of samples) {
    sumSquares += sample ** 2;
    peak = Math.max(peak, Math.abs(sample));
  }
  const rmsDbfs = toDb(sumSquares / Math.max(samples.length, 1));
  const peakDbfs = toDb(peak ** 2);
  const levels = frameLevels(samples);
  const noiseFloorDbfs = percentile(levels, 0.1);
  const activeShare =
    levels.length > 0
      ? levels.filter((level) => level >= noiseFloorDbfs + 10).length / levels.length
      : 0;
  const impulseCount = countImpulses(levels, noiseFloorDbfs, sampleRate);

  const power = averagePowerSpectrum(samples);
  const binHz = sampleRate / FFT_SIZE;
  const nyquist = sampleRate / 2;
  const total = bandPower(power, binHz, 20, nyquist);
  let weighted = 0;
  for (let k = 1; k < power.length; k++) {
    weighted += k * binHz * power[k];
  }
  const bandPowers = OCTAVE_BANDS_HZ.map((center) =>
    center * Math.SQRT2 > nyquist
      ? 0
      : bandPower(power, binHz, center / Math.SQRT2, center * Math.SQRT2),
  );
  const maxBand = Math.max(...bandPowers);
  const bandProfileDb = bandPowers.map((value) =>
    maxBand > 0 ? round(Math.max(PROFILE_FLOOR_DB, toDb(value) - toDb(maxBand))) : PROFILE_FLOOR_DB,
  );

  const from = Math.ceil(50 / binHz);
  const to = Math.min(power.length - 1, Math.floor(4000 / binHz));
  let logSum = 0;
  let linSum = 0;
  for (let k = from; k <= to; k++) {
    const value = power[k] + 1e-20;
    logSum += Math.log(value);
    linSum += value;
  }
  const bins = Math.max(1, to - from + 1);
  const spectralFlatness = linSum > 0 ? Math.exp(logSum / bins) / (linSum / bins) : 1;

  let mains = 0;
  for (let harmonic = 50; harmonic <= 1000; harmonic += 50) {
    mains += bandPower(power, binHz, harmonic - 2 * binHz, harmonic + 2 * binHz);
  }
  const mainsReference = bandPower(power, binHz, 40, 1050);

  return {
    durationMs,
    channelCount: signal.channels.length,
    sampleRate,
    rmsDbfs: round(rmsDbfs),
    peakDbfs: round(peakDbfs),
    crestDb: round(peakDbfs - rmsDbfs),
    noiseFloorDbfs: round(noiseFloorDbfs),
    dominantFrequencies: dominantPeaks(power, binHz, 3),
    spectralCentroidHz: total > 0 ? Math.round(weighted / total) : 0,
    lowFrequencyShare: round(total > 0 ? bandPower(power, binHz, 20, 200) / total : 0, 3),
    bandProfileDb,
    spectralFlatness: round(spectralFlatness, 3),
    mainsHarmonicShare: round(mainsReference > 0 ? mains / mainsReference : 0, 3),
    impulseCount,
    impulsesPerSecond: round(durationMs > 0 ? impulseCount / (durationMs / 1000) : 0, 2),
    activeShare: round(activeShare, 3),
    stereo: stereoCue(signal),
  };
}

export interface Spectrogram {
  /** Colonne (tempo) per righe (frequenza, dalla più bassa), livelli 0–255 relativi al massimo. */
  width: number;
  height: number;
  durationMs: number;
  minHz: number;
  maxHz: number;
  data: Uint8Array;
}

const SPECTROGRAM_MIN_HZ = 20;
const SPECTROGRAM_RANGE_DB = 70;

/**
 * Spettrogramma compatto (STFT, righe a scala logaritmica) di dimensione limitata:
 * il costo di memoria non dipende dalla durata della registrazione.
 */
export function computeSpectrogram(
  samples: Float32Array,
  sampleRate: number,
  maxColumns = 240,
  rows = 64,
): Spectrogram {
  const size = 1024;
  const maxHz = Math.min(8000, sampleRate / 2);
  const columns = Math.max(1, Math.min(maxColumns, Math.floor(samples.length / (size / 2)) || 1));
  const data = new Uint8Array(columns * rows);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const window = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
  }
  const binHz = sampleRate / size;
  const edges = Array.from(
    { length: rows + 1 },
    (_, r) => SPECTROGRAM_MIN_HZ * (maxHz / SPECTROGRAM_MIN_HZ) ** (r / rows),
  );
  const db = new Float64Array(columns * rows);
  let max = MIN_DB;
  const span = Math.max(0, samples.length - size);
  for (let c = 0; c < columns; c++) {
    const start = columns > 1 ? Math.round((c / (columns - 1)) * span) : 0;
    for (let i = 0; i < size; i++) {
      re[i] = (samples[start + i] ?? 0) * window[i];
      im[i] = 0;
    }
    fftInPlace(re, im);
    for (let r = 0; r < rows; r++) {
      const from = Math.max(1, Math.floor(edges[r] / binHz));
      const to = Math.min(size / 2 - 1, Math.max(from, Math.ceil(edges[r + 1] / binHz)));
      let sum = 0;
      for (let k = from; k <= to; k++) {
        sum += re[k] ** 2 + im[k] ** 2;
      }
      const value = toDb(sum / (to - from + 1) / size);
      db[c * rows + r] = value;
      max = Math.max(max, value);
    }
  }
  for (let i = 0; i < db.length; i++) {
    data[i] = Math.round(clamp01(1 + (db[i] - max) / SPECTROGRAM_RANGE_DB) * 255);
  }
  return {
    width: columns,
    height: rows,
    durationMs: Math.round((samples.length / sampleRate) * 1000),
    minHz: SPECTROGRAM_MIN_HZ,
    maxHz: Math.round(maxHz),
    data,
  };
}

export function classifySound(features: AcousticFeatures): Classification {
  const reasons: string[] = [];
  const traits: SoundType[] = [];
  if (features.rmsDbfs < SILENCE_DBFS && features.peakDbfs < SILENCE_DBFS + 20) {
    return {
      type: 'silence',
      secondary: [],
      confidence: 'alta',
      reasons: [`Livello medio ${features.rmsDbfs} dBFS: troppo basso per un’analisi affidabile.`],
    };
  }
  const impulsive =
    features.impulseCount > 0 && (features.crestDb >= 12 || features.impulsesPerSecond >= 0.5);
  if (impulsive) {
    traits.push('impulsive');
    reasons.push(
      `${features.impulseCount} attacchi rapidi; picco ${features.crestDb} dB sopra la media.`,
    );
  }
  const tonal = features.spectralFlatness < 0.12;
  const steady = features.activeShare >= 0.6 || features.crestDb < 8;
  if (tonal) {
    const main = features.dominantFrequencies[0] ?? 0;
    const hum = (main > 0 && main < 250) || features.mainsHarmonicShare >= 0.3;
    if (hum && steady) {
      traits.push('hum');
      reasons.push(
        `Componente stabile a ${main} Hz` +
          (features.mainsHarmonicShare >= 0.3
            ? `; ${Math.round(features.mainsHarmonicShare * 100)}% dell’energia sui multipli di 50 Hz.`
            : '.'),
      );
    } else {
      traits.push('tonal');
      reasons.push(
        `Spettro concentrato su poche frequenze (planarità ${features.spectralFlatness}), picco a ${main} Hz.`,
      );
    }
  }
  if (features.lowFrequencyShare >= 0.6) {
    traits.push('low-frequency');
    reasons.push(`${Math.round(features.lowFrequencyShare * 100)}% dell’energia sotto i 200 Hz.`);
  }
  if (traits.length === 0) {
    traits.push('broadband');
    reasons.push(
      `Energia distribuita su molte frequenze (planarità ${features.spectralFlatness}, baricentro ${features.spectralCentroidHz} Hz).`,
    );
  }
  const [type, ...secondary] = traits;
  const shortClip = features.durationMs < 3000;
  if (shortClip) {
    reasons.push('Registrazione inferiore a 3 secondi: risultato indicativo.');
  }
  let confidence: Classification['confidence'] = 'alta';
  if (shortClip || traits.length > 2) {
    confidence = 'bassa';
  } else if (traits.length === 2) {
    confidence = 'media';
  }
  return { type, secondary, confidence, reasons };
}

function closeness(a: number, b: number, scale: number): number {
  return clamp01(1 - Math.abs(a - b) / scale);
}

function frequencyCloseness(a: number, b: number): number {
  if (a <= 0 || b <= 0) {
    return a === b ? 1 : 0;
  }
  // Un'ottava di differenza azzera la somiglianza.
  return clamp01(1 - Math.abs(Math.log2(a / b)));
}

/** Somiglianza tra due suoni, indipendente dal volume di registrazione. */
export function compareFeatures(a: AcousticFeatures, b: AcousticFeatures): SimilarityResult {
  const diffs = a.bandProfileDb.map((value, index) =>
    Math.abs(value - (b.bandProfileDb[index] ?? PROFILE_FLOOR_DB)),
  );
  const spectrum = clamp01(1 - diffs.reduce((sum, value) => sum + value, 0) / diffs.length / 20);
  const temporal =
    (closeness(a.crestDb, b.crestDb, 15) +
      closeness(a.activeShare, b.activeShare, 0.6) +
      closeness(Math.min(a.impulsesPerSecond, 3), Math.min(b.impulsesPerSecond, 3), 2)) /
    3;
  const peakMatch = Math.max(
    0,
    ...a.dominantFrequencies.map((fa) =>
      Math.max(0, ...b.dominantFrequencies.map((fb) => frequencyCloseness(fa, fb))),
    ),
  );
  const tonal =
    (peakMatch +
      frequencyCloseness(a.spectralCentroidHz, b.spectralCentroidHz) +
      closeness(a.spectralFlatness, b.spectralFlatness, 0.4)) /
    3;
  const score = Math.round((0.5 * spectrum + 0.25 * temporal + 0.25 * tonal) * 100);
  return {
    score,
    spectrum: round(spectrum, 2),
    temporal: round(temporal, 2),
    tonal: round(tonal, 2),
  };
}

export function rankBySimilarity<T extends { features: AcousticFeatures }>(
  reference: AcousticFeatures,
  candidates: readonly T[],
): (T & { similarity: SimilarityResult })[] {
  return candidates
    .map((candidate) => ({
      ...candidate,
      similarity: compareFeatures(reference, candidate.features),
    }))
    .sort((a, b) => b.similarity.score - a.similarity.score);
}

/**
 * Confronta lo stesso suono registrato in punti diversi con lo stesso dispositivo:
 * il livello più alto indica il punto più vicino alla sorgente o al percorso di trasmissione.
 */
export function compareListeningPoints(points: readonly ListeningPoint[]): ListeningComparison {
  const sorted = [...points].sort((a, b) => b.features.rmsDbfs - a.features.rmsDbfs);
  const top = sorted[0];
  const ranking = sorted.map((point) => ({
    label: point.label,
    rmsDbfs: point.features.rmsDbfs,
    differenceDb: round(point.features.rmsDbfs - (top?.features.rmsDbfs ?? 0)),
  }));
  if (sorted.length < 2 || !top) {
    return { ranking, closest: null, note: 'Servono almeno due punti di ascolto.' };
  }
  const gap = top.features.rmsDbfs - sorted[1].features.rmsDbfs;
  if (gap >= 3) {
    return {
      ranking,
      closest: top.label,
      note: `“${top.label}” supera il secondo punto di ${round(gap)} dB: è il più vicino alla sorgente o al suo percorso.`,
    };
  }
  return {
    ranking,
    closest: null,
    note: `Differenza di ${round(gap)} dB tra i primi due punti: troppo piccola per indicare una direzione.`,
  };
}

export const ANALYSIS_DISCLAIMER =
  'Analisi automatica di supporto, non una perizia fonometrica: i livelli sono in dBFS non calibrati e ' +
  'dipendono da dispositivo, distanza e guadagno. Tipo di suono, somiglianza e direzione sono indizi ' +
  'da verificare con un tecnico competente in acustica.';
