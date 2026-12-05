import {
  AcousticFeatures,
  ANALYSIS_DISCLAIMER,
  Classification,
  compareListeningPoints,
  ListeningComparison,
  rankBySimilarity,
  SimilarityResult,
  Spectrogram,
  SOUND_TYPE_HINTS,
  SOUND_TYPE_LABELS,
} from './acoustic-analysis';

export interface AnalyzedClip {
  id: string;
  source: 'diary' | 'file';
  label: string;
  /** Punto di ascolto (stanza o posizione del microfono). */
  place: string;
  startedAt?: string;
  fileName: string;
  features: AcousticFeatures;
  classification: Classification;
  spectrogram?: Spectrogram;
}

export type RankedClip = AnalyzedClip & { similarity: SimilarityResult };

/** Soglia oltre la quale due registrazioni sono trattate come lo stesso suono. */
export const SAME_SOUND_SCORE = 70;

export function rankClips(reference: AnalyzedClip, clips: readonly AnalyzedClip[]): RankedClip[] {
  return rankBySimilarity(
    reference.features,
    clips.filter((clip) => clip.id !== reference.id),
  );
}

/**
 * Confronto dei livelli tra punti di ascolto, usando solo il riferimento e le registrazioni
 * simili: per ogni punto vale la registrazione più forte.
 */
export function compareSimilarPlaces(
  reference: AnalyzedClip,
  ranked: readonly RankedClip[],
): ListeningComparison {
  const strongest = new Map<string, AnalyzedClip>();
  for (const clip of [
    reference,
    ...ranked.filter((item) => item.similarity.score >= SAME_SOUND_SCORE),
  ]) {
    const current = strongest.get(clip.place);
    if (!current || clip.features.rmsDbfs > current.features.rmsDbfs) {
      strongest.set(clip.place, clip);
    }
  }
  return compareListeningPoints(
    [...strongest.entries()].map(([label, clip]) => ({ label, features: clip.features })),
  );
}

function stereoText(features: AcousticFeatures): string {
  const stereo = features.stereo;
  if (!stereo) {
    return features.channelCount > 1 ? 'canali identici' : 'mono';
  }
  const side = { left: 'sinistra', right: 'destra', center: 'centro' }[stereo.side];
  return `${side} (${stereo.levelDifferenceDb} dB, ${stereo.delayMs} ms)`;
}

export function clipSummary(clip: AnalyzedClip): string {
  const f = clip.features;
  return [
    `${SOUND_TYPE_LABELS[clip.classification.type]} (affidabilità ${clip.classification.confidence})`,
    `${(f.durationMs / 1000).toFixed(1)} s`,
    `RMS ${f.rmsDbfs} dBFS, picco ${f.peakDbfs} dBFS`,
    `frequenze dominanti ${f.dominantFrequencies.join(', ') || '—'} Hz`,
    `stereo: ${stereoText(f)}`,
  ].join(' · ');
}

export function buildReport(
  clips: readonly AnalyzedClip[],
  reference: AnalyzedClip | null,
  generatedAt = new Date(),
): string {
  const lines = [
    '# Perizia acustica di supporto — Diario Rumore',
    '',
    `Generata il ${generatedAt.toLocaleString('it-IT')}. Registrazioni analizzate: ${clips.length}.`,
    '',
    `> ${ANALYSIS_DISCLAIMER}`,
    '',
    '## Registrazioni',
    '',
  ];
  for (const clip of clips) {
    lines.push(`### ${clip.label}`, '');
    lines.push(`- Punto di ascolto: ${clip.place}`);
    lines.push(
      `- File: ${clip.fileName} (${clip.source === 'diary' ? 'diario' : 'file caricato'})`,
    );
    lines.push(`- ${clipSummary(clip)}`);
    lines.push(
      `- Baricentro spettrale ${clip.features.spectralCentroidHz} Hz; energia sotto 200 Hz ${Math.round(clip.features.lowFrequencyShare * 100)}%; impulsi ${clip.features.impulseCount}`,
    );
    for (const reason of clip.classification.reasons) {
      lines.push(`- ${reason}`);
    }
    lines.push(
      `- Sorgenti compatibili da verificare: ${SOUND_TYPE_HINTS[clip.classification.type]}`,
      '',
    );
  }
  if (reference) {
    const ranked = rankClips(reference, clips);
    lines.push(
      '## Somiglianza',
      '',
      `Riferimento: **${reference.label}** (${reference.place}).`,
      '',
    );
    lines.push(
      '| Registrazione | Punto | Somiglianza | Spettro | Andamento | Toni |',
      '|---|---|---|---|---|---|',
    );
    for (const item of ranked) {
      lines.push(
        `| ${item.label} | ${item.place} | ${item.similarity.score}/100 | ${item.similarity.spectrum} | ${item.similarity.temporal} | ${item.similarity.tonal} |`,
      );
    }
    const places = compareSimilarPlaces(reference, ranked);
    lines.push('', '## Direzione (confronto tra punti di ascolto)', '', places.note, '');
    for (const point of places.ranking) {
      lines.push(`- ${point.label}: ${point.rmsDbfs} dBFS (${point.differenceDb} dB)`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
