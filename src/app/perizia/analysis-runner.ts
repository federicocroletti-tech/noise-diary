import { analyzeFull, AudioSignal, SignalAnalysis } from './acoustic-analysis';

interface Pending {
  resolve: (value: SignalAnalysis) => void;
  reject: (error: Error) => void;
}

/**
 * Esegue l'analisi in un Web Worker per non bloccare l'interfaccia; senza Worker
 * (test, browser datati) ripiega sul thread principale cedendo il controllo tra un clip e l'altro.
 */
export class AnalysisRunner {
  private worker: Worker | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();

  analyze(signal: AudioSignal): Promise<SignalAnalysis> {
    const worker = this.ensureWorker();
    if (!worker) {
      return new Promise((resolve, reject) =>
        setTimeout(() => {
          try {
            resolve(analyzeFull(signal));
          } catch (error) {
            reject(error as Error);
          }
        }),
      );
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage(
        { id, signal },
        signal.channels.map((channel) => channel.buffer),
      );
    });
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const entry of this.pending.values()) {
      entry.reject(new Error('Analisi annullata.'));
    }
    this.pending.clear();
  }

  private ensureWorker(): Worker | null {
    if (this.worker || typeof Worker === 'undefined') {
      return this.worker;
    }
    try {
      const worker = new Worker(new URL('./analysis.worker', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        const entry = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) {
          entry?.reject(new Error(data.error));
        } else {
          entry?.resolve(data.result);
        }
      };
      worker.onerror = () => {
        this.worker = null;
        for (const entry of this.pending.values()) {
          entry.reject(new Error('Analisi non riuscita.'));
        }
        this.pending.clear();
      };
      this.worker = worker;
    } catch {
      this.worker = null;
    }
    return this.worker;
  }
}
