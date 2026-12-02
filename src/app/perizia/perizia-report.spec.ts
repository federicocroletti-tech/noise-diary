import { analyzeSignal, AudioSignal, classifySound } from './acoustic-analysis';
import { AnalyzedClip, buildReport, compareSimilarPlaces, rankClips } from './perizia-report';

const RATE = 16000;

function tone(hz: number, amplitude: number): AudioSignal {
  const data = new Float32Array(3 * RATE);
  for (let i = 0; i < data.length; i++) {
    data[i] = amplitude * Math.sin((2 * Math.PI * hz * i) / RATE);
  }
  return { sampleRate: RATE, channels: [data] };
}

function clip(id: string, place: string, signal: AudioSignal): AnalyzedClip {
  const features = analyzeSignal(signal);
  return {
    id,
    source: 'diary',
    label: `Episodio ${id}`,
    place,
    fileName: `${id}.webm`,
    features,
    classification: classifySound(features),
  };
}

describe('perizia report', () => {
  const bathroomWall = clip('a', 'Parete bagno', tone(100, 0.4));
  const window = clip('b', 'Finestra', tone(100, 0.05));
  const sameWallQuieter = clip('c', 'Parete bagno', tone(100, 0.1));
  const differentSound = clip('d', 'Soggiorno', tone(3000, 0.8));

  it('compares listening points using only recordings of the same sound', () => {
    const ranked = rankClips(window, [bathroomWall, window, sameWallQuieter, differentSound]);
    expect(ranked.map((item) => item.id)).not.toContain('b');
    expect(ranked.at(-1)?.id).toBe('d');

    const places = compareSimilarPlaces(window, ranked);
    expect(places.closest).toBe('Parete bagno');
    expect(places.ranking.map((point) => point.label)).toEqual(['Parete bagno', 'Finestra']);
  });

  it('writes a report with disclaimer, ranking and direction', () => {
    const report = buildReport([bathroomWall, window, differentSound], window, new Date(0));
    expect(report).toContain('non una perizia fonometrica');
    expect(report).toContain('| Episodio a | Parete bagno |');
    expect(report).toContain('## Direzione');
    expect(report).toContain('“Parete bagno” supera il secondo punto');
  });
});
