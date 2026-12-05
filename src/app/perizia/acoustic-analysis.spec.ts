import {
  analyzeFull,
  analyzeSignal,
  AudioSignal,
  classifySound,
  compareFeatures,
  compareListeningPoints,
  computeSpectrogram,
  rankBySimilarity,
} from './acoustic-analysis';

const RATE = 16000;

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32 - 0.5;
  };
}

function mono(seconds: number, sample: (t: number, i: number) => number): AudioSignal {
  const data = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < data.length; i++) {
    data[i] = sample(i / RATE, i);
  }
  return { sampleRate: RATE, channels: [data] };
}

function hum(amplitude = 0.2): AudioSignal {
  return mono(
    4,
    (t) => amplitude * (Math.sin(2 * Math.PI * 100 * t) + 0.5 * Math.sin(2 * Math.PI * 150 * t)),
  );
}

function noise(seed: number, amplitude = 0.2): AudioSignal {
  const random = seeded(seed);
  return mono(4, () => amplitude * random());
}

function knocks(seed: number): AudioSignal {
  const random = seeded(seed);
  return mono(4, (t) => {
    const sinceKnock = t % 0.8;
    const decay = sinceKnock < 0.03 ? Math.exp(-sinceKnock * 200) : 0;
    return 0.001 * random() + 0.8 * decay * Math.sin(2 * Math.PI * 300 * t);
  });
}

describe('acoustic analysis', () => {
  it('finds the dominant frequency and classifies a steady low tone as hum', () => {
    const features = analyzeSignal(hum());
    expect(Math.abs(features.dominantFrequencies[0] - 100)).toBeLessThanOrEqual(4);
    expect(features.mainsHarmonicShare).toBeGreaterThan(0.8);
    expect(features.lowFrequencyShare).toBeGreaterThan(0.9);
    expect(classifySound(features).type).toBe('hum');
  });

  it('classifies white noise as broadband and a train of knocks as impulsive', () => {
    expect(classifySound(analyzeSignal(noise(1))).type).toBe('broadband');
    const knock = analyzeSignal(knocks(2));
    expect(knock.impulseCount).toBeGreaterThanOrEqual(4);
    expect(classifySound(knock).type).toBe('impulsive');
  });

  it('reports a silent clip instead of guessing', () => {
    expect(classifySound(analyzeSignal(mono(2, () => 0))).type).toBe('silence');
  });

  it('scores the same kind of sound as similar regardless of recording volume', () => {
    const quietHum = analyzeSignal(hum(0.02));
    const loudHum = analyzeSignal(hum(0.3));
    const otherNoise = analyzeSignal(noise(3));
    const ranked = rankBySimilarity(quietHum, [
      { id: 'noise', features: otherNoise },
      { id: 'hum', features: loudHum },
    ]);
    expect(ranked.map((item) => item.id)).toEqual(['hum', 'noise']);
    expect(compareFeatures(quietHum, loudHum).score).toBeGreaterThanOrEqual(90);
    expect(ranked[1].similarity.score).toBeLessThan(60);
  });

  it('builds a bounded spectrogram that places a tone on the right row', () => {
    const tone = mono(6, (t) => 0.3 * Math.sin(2 * Math.PI * 1000 * t));
    const spectrogram = computeSpectrogram(tone.channels[0], RATE);
    expect(spectrogram.width).toBeLessThanOrEqual(240);
    expect(spectrogram.data.length).toBe(spectrogram.width * spectrogram.height);
    const column = 5;
    let best = 0;
    for (let row = 0; row < spectrogram.height; row++) {
      if (
        spectrogram.data[column * spectrogram.height + row] >
        spectrogram.data[column * spectrogram.height + best]
      ) {
        best = row;
      }
    }
    const rowHz =
      spectrogram.minHz *
      (spectrogram.maxHz / spectrogram.minHz) ** ((best + 0.5) / spectrogram.height);
    expect(Math.abs(Math.log2(rowHz / 1000))).toBeLessThan(0.15);
  });

  it('keeps spectrogram size independent of duration and handles tiny or silent clips', () => {
    const long = computeSpectrogram(new Float32Array(RATE * 60).fill(0.1), RATE);
    expect(long.width).toBe(240);
    const tiny = computeSpectrogram(new Float32Array(10), RATE);
    expect(tiny.width).toBe(1);
    const silent = computeSpectrogram(new Float32Array(RATE), RATE);
    expect(silent.data.length).toBe(silent.width * silent.height);
    expect(analyzeFull(hum()).spectrogram.durationMs).toBe(4000);
  });

  it('does not rank a rising sweep as the same sound as a steady hum', () => {
    const sweep = analyzeSignal(
      mono(4, (t) => 0.3 * Math.sin(2 * Math.PI * (200 * t + 400 * t * t))),
    );
    expect(compareFeatures(analyzeSignal(hum()), sweep).score).toBeLessThan(70);
  });

  it('detects the louder and earlier stereo channel', () => {
    const random = seeded(4);
    const length = 2 * RATE;
    const source = new Float32Array(length).map(() => random());
    const delay = 8;
    const left = new Float32Array(length);
    const right = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      left[i] = 0.3 * source[i];
      right[i] = i >= delay ? 0.15 * source[i - delay] : 0;
    }
    const stereo = analyzeSignal({ sampleRate: RATE, channels: [left, right] }).stereo;
    expect(stereo?.side).toBe('left');
    expect(stereo?.levelDifferenceDb).toBeLessThan(-5);
    expect(stereo?.delayMs).toBeCloseTo((delay / RATE) * 1000, 2);
    expect(analyzeSignal(hum()).stereo).toBeNull();
    expect(analyzeSignal({ sampleRate: RATE, channels: [left, left] }).stereo).toBeNull();
  });

  it('points to the listening point only when the level gap is meaningful', () => {
    const wall = { label: 'Parete bagno', features: analyzeSignal(noise(5, 0.4)) };
    const window = { label: 'Finestra', features: analyzeSignal(noise(6, 0.1)) };
    const clear = compareListeningPoints([window, wall]);
    expect(clear.closest).toBe('Parete bagno');
    expect(clear.ranking[1].differenceDb).toBeLessThan(-10);

    const similar = { label: 'Letto', features: analyzeSignal(noise(7, 0.38)) };
    expect(compareListeningPoints([wall, similar]).closest).toBeNull();
    expect(compareListeningPoints([wall]).closest).toBeNull();
  });
});
