import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  viewChild,
} from '@angular/core';
import { Spectrogram } from './acoustic-analysis';

/** Mappa colori scura → ciano → giallo, coerente con il tema dell'app. */
function color(level: number): [number, number, number] {
  const t = level / 255;
  if (t < 0.5) {
    const u = t / 0.5;
    return [Math.round(10 + 10 * u), Math.round(16 + 150 * u), Math.round(40 + 140 * u)];
  }
  const u = (t - 0.5) / 0.5;
  return [Math.round(20 + 235 * u), Math.round(166 + 74 * u), Math.round(180 - 120 * u)];
}

@Component({
  selector: 'app-spectrogram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure>
      <canvas
        #canvas
        role="img"
        [attr.aria-label]="'Spettrogramma: frequenza (20–' + data().maxHz + ' Hz) nel tempo'"
      ></canvas>
      <figcaption>
        <span>0 s</span>
        <span>asse verticale: {{ data().minHz }}–{{ data().maxHz }} Hz (scala logaritmica)</span>
        <span>{{ (data().durationMs / 1000).toFixed(1) }} s</span>
      </figcaption>
    </figure>
  `,
  styles: `
    :host {
      display: block;
    }
    figure {
      margin: 0;
    }
    canvas {
      display: block;
      width: 100%;
      height: 160px;
      border-radius: 8px;
      image-rendering: pixelated;
      background: #0a1028;
    }
    figcaption {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.75rem;
      color: var(--muted);
    }
  `,
})
export class SpectrogramView {
  readonly data = input.required<Spectrogram>();
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect(() => {
      const spectrogram = this.data();
      const element = this.canvas().nativeElement;
      element.width = spectrogram.width;
      element.height = spectrogram.height;
      const context = element.getContext('2d');
      if (!context) {
        return;
      }
      const image = context.createImageData(spectrogram.width, spectrogram.height);
      for (let x = 0; x < spectrogram.width; x++) {
        for (let y = 0; y < spectrogram.height; y++) {
          const [r, g, b] = color(spectrogram.data[x * spectrogram.height + y]);
          const offset = ((spectrogram.height - 1 - y) * spectrogram.width + x) * 4;
          image.data[offset] = r;
          image.data[offset + 1] = g;
          image.data[offset + 2] = b;
          image.data[offset + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);
    });
  }
}
