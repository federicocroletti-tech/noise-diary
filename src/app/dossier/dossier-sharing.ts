import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DossierRepository } from './dossier.repository';
import { DossierAccessLogRow, DossierShare, DossierShareState, normalizeShareEmail, shareState } from './dossier.model';

const STATE_LABELS: Record<DossierShareState, string> = {
  active: 'Attivo',
  expired: 'Scaduto',
  revoked: 'Revocato',
};

const ACTION_LABELS: Record<string, string> = {
  view: 'Consultazione del fascicolo',
  'download-document': 'Download documento',
  'download-audio': 'Download audio',
};

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

@Component({
  selector: 'app-dossier-sharing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  templateUrl: './dossier-sharing.html',
  styleUrl: './dossier-sharing.scss',
})
export class DossierSharing {
  private readonly repository = inject(DossierRepository);

  readonly shares = signal<DossierShare[]>([]);
  readonly log = signal<DossierAccessLogRow[]>([]);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly invitation = signal('');

  email = '';
  label = '';
  expiresOn = '';

  constructor() {
    void this.reload();
  }

  stateOf(share: DossierShare): DossierShareState {
    return shareState(share);
  }

  stateLabel(share: DossierShare): string {
    return STATE_LABELS[shareState(share)];
  }

  actionLabel(action: string): string {
    return ACTION_LABELS[action] ?? action;
  }

  formatDateTime(value: string | null): string {
    if (!value) {
      return '—';
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? value
      : date.toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Rome' });
  }

  async reload(): Promise<void> {
    try {
      const [shares, log] = await Promise.all([this.repository.listShares(), this.repository.listAccessLog()]);
      this.shares.set(shares);
      this.log.set(log);
    } catch (error) {
      this.error.set(errorText(error));
    }
  }

  async invite(): Promise<void> {
    this.error.set('');
    this.message.set('');
    this.busy.set(true);
    try {
      const email = normalizeShareEmail(this.email);
      const expiresAt = this.expiresOn ? new Date(`${this.expiresOn}T23:59:59`).toISOString() : null;
      await this.repository.createShare(email, this.label, expiresAt);
      this.invitation.set(this.invitationText(email, this.expiresOn));
      this.message.set(`Invito creato per ${email}. Copia il testo qui sotto e invialo tu al professionista.`);
      this.email = '';
      this.label = '';
      this.expiresOn = '';
      await this.reload();
    } catch (error) {
      this.error.set(errorText(error));
    } finally {
      this.busy.set(false);
    }
  }

  async revoke(share: DossierShare): Promise<void> {
    if (!confirm(`Revocare subito l’accesso di ${share.granteeEmail}? I file già scaricati restano in suo possesso.`)) {
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.repository.revokeShare(share.id);
      this.message.set(`Accesso revocato per ${share.granteeEmail}.`);
      await this.reload();
    } catch (error) {
      this.error.set(errorText(error));
    } finally {
      this.busy.set(false);
    }
  }

  async copyInvitation(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.invitation());
      this.message.set('Testo dell’invito copiato negli appunti.');
    } catch {
      this.message.set('Copia non riuscita: seleziona il testo e copialo manualmente.');
    }
  }

  private invitationText(email: string, expiresOn: string): string {
    const appUrl = `${location.origin}${location.pathname}`;
    const expiry = expiresOn
      ? `L’accesso scade il ${new Date(`${expiresOn}T12:00:00`).toLocaleDateString('it-IT')}.`
      : 'L’accesso resta attivo finché non lo revoco.';
    return [
      'Buongiorno,',
      'Le ho dato accesso in sola lettura al mio fascicolo sui rumori (diario, registrazioni e documenti) su Diario Rumore.',
      `1. Apra ${appUrl}`,
      `2. Crei un account con questo indirizzo (${email}) e confermi il codice ricevuto via email, oppure acceda se ha già un account.`,
      '3. Apra la voce «Condivisi con me» nel menu in alto.',
      `Ogni consultazione e ogni download vengono registrati. ${expiry}`,
    ].join('\n');
  }
}
