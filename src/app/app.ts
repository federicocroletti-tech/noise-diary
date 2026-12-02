import { DatePipe } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  OnDestroy,
  signal,
  effect,
} from '@angular/core';
import { MapContext } from './floor-map/map-context.service';
import { PlanScope, PlanStore } from './floor-map/plan-store';
import type { ListeningPoint, PlanPoint } from './floor-map/plan-point-picker';
import { PlanPointPicker } from './floor-map/plan-point-picker';
import { AudioClip, AudioClipKind } from './audio/models/audio-clip.model';
import { AudioClipRepository } from './audio/audio-clip.repository';
import {
  AudioRecordingService,
  createAudioClipFromFile,
  formatRecordingError,
  MAX_RECORDING_DURATION_SECONDS,
} from './audio/audio-recording.service';
import { LocalVaultService } from './services/local-vault.service';
import { NoiseStorageService } from './services/noise-storage.service';
import { NoiseEvent, NoiseEventCorrection, NoiseEventDraft } from './domain/noise-event.model';
import {
  CONTINUITY_OPTIONS,
  EFFECT_OPTIONS,
  EVENT_TYPE_OPTIONS,
  intensityLabel,
  labelFor,
  OPENING_STATE_OPTIONS,
  STATUS_OPTIONS,
} from './domain/noise-labels';
import { LocalBackupService } from './services/local-backup.service';
import { LocalDiaryProfile, LocalProfileService } from './services/local-profile.service';
import { AccountUser, NeonAuthService } from './services/neon-auth.service';
import { NeonAudioRepository } from './services/neon-audio.repository';
import { NeonDiaryService } from './services/neon-diary.service';
import { NativeFileService } from './services/native-file.service';
import { DiaryGridState } from './diary/diary-grid.state';
import { EventGrid } from './diary/event-grid/event-grid';
import { EventDetail } from './diary/event-detail/event-detail';
import { ImportGuide } from './diary/import-guide';
import { HomePlanScope, HomePlanStore } from './home-plan/home-plan.store';
import { Icon } from './shared/icon';

type ImportChoice = 'keep-current' | 'use-file';
type AuthMode = 'loading' | 'profiles' | 'setup' | 'locked' | 'unavailable' | 'unlocked';
type AccountMode =
  | 'loading'
  | 'login'
  | 'signup'
  | 'verify-email'
  | 'forgot-password'
  | 'reset-password'
  | 'signed-in'
  | 'local';
const MAX_BACKUP_FILE_SIZE = 120 * 1024 * 1024;

interface ImportConflict {
  current: NoiseEvent;
  incoming: NoiseEvent;
  choice: ImportChoice;
}

interface PendingAppendImport {
  additions: NoiseEvent[];
  conflicts: ImportConflict[];
  duplicateCount: number;
  audioClips: AudioClip[];
}

function currentLocalDateTime(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function toLocalDateTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return currentLocalDateTime();
  }
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function normalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeJson(item));
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([first], [second]) => first.localeCompare(second))
        .map(([key, item]) => [key, normalizeJson(item)]),
    );
  }
  return value;
}

function sameEvent(first: NoiseEvent, second: NoiseEvent): boolean {
  return JSON.stringify(normalizeJson(first)) === JSON.stringify(normalizeJson(second));
}

/** Bozza vuota con l'ora corrente: l'ora viene calcolata a ogni apertura, non al caricamento dell'app. */
function createEmptyDraft(): NoiseEventDraft {
  return {
    locationLabel: '',
    room: '',
    eventType: 'HUM',
    continuityType: 'unknown',
    perceivedIntensity: 3,
    suspectedSource: '',
    description: '',
    notes: '',
    tags: '',
    perceivedEffects: 'simple-observation',
    windowsState: '',
    doorsState: '',
    microphonePosition: '',
    startedAt: currentLocalDateTime(),
    durationMinutes: null,
    status: 'draft',
  };
}

function withoutStartTime(draft: NoiseEventDraft): string {
  const { startedAt: _startedAt, ...rest } = draft;
  return JSON.stringify(normalizeJson(rest));
}

const PRISTINE_DRAFT = withoutStartTime(createEmptyDraft());
const DETAIL_MODAL_QUERY = '(max-width: 1099.98px)';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    PlanPointPicker,
    EventGrid,
    EventDetail,
    ImportGuide,
    Icon,
  ],
  providers: [DiaryGridState],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  host: {
    '(document:click)': 'closeMenus($event)',
    '(document:keydown.escape)': 'onEscape()',
    '(document:pointerdown)': 'resetInactivityTimer()',
    '(document:keydown)': 'resetInactivityTimer()',
    '(document:visibilitychange)': 'onVisibilityChange()',
  },
})
export class App implements OnDestroy {
  private readonly injector = inject(Injector);
  protected readonly mapContext = inject(MapContext);
  private readonly router = inject(Router);
  protected readonly gridState = inject(DiaryGridState);
  private readonly homePlans = inject(HomePlanStore);
  private diaryRevision = 0;
  private audioRequestId = 0;
  private inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly inactivityTimeoutMs = 15 * 60 * 1000;
  private lastFocusedRowId: string | null = null;

  protected readonly title = signal('Diario Rumore');
  protected readonly guideOpen = signal(false);
  protected readonly authMode = signal<AuthMode>('loading');
  protected readonly accountMode = signal<AccountMode>('loading');
  protected readonly accountUser = signal<AccountUser | null>(null);
  protected readonly diaryOpen = computed(
    () =>
      this.accountMode() === 'signed-in' ||
      (this.accountMode() === 'local' && this.authMode() === 'unlocked'),
  );
  protected readonly accountEmailInput = signal('');
  protected readonly accountPasswordInput = signal('');
  protected readonly accountPasswordConfirmation = signal('');
  protected readonly accountOtpInput = signal('');
  protected readonly accountError = signal('');
  protected readonly accountStatus = signal('');
  protected readonly accountBusy = signal(false);
  protected readonly profiles = signal<LocalDiaryProfile[]>([]);
  protected readonly activeProfile = signal<LocalDiaryProfile | null>(null);
  protected readonly profileNameInput = signal('');
  protected readonly passwordInput = signal('');
  protected readonly passwordConfirmation = signal('');
  protected readonly recoveryKeyInput = signal('');
  protected readonly recoveryPassword = signal('');
  protected readonly recoveryPasswordConfirmation = signal('');
  protected readonly recoveryMode = signal(false);
  protected readonly recoveryCode = signal('');
  protected readonly recoveryCodeSaved = signal(false);
  protected readonly recoveryNotice = signal('');
  protected readonly authError = signal('');
  protected readonly authStatus = signal('');
  protected readonly authBusy = signal(false);
  protected readonly deletingDiary = signal(false);
  protected readonly showForm = signal(false);
  protected readonly editingEventId = signal<string | null>(null);
  protected readonly correctionReason = signal('');
  protected readonly intensityUnreported = signal(false);
  protected readonly effectsUnreported = signal(false);
  protected readonly pendingAppendImport = signal<PendingAppendImport | null>(null);
  protected readonly loadingEvents = signal(true);
  protected readonly storageError = signal('');
  protected readonly draft = signal<NoiseEventDraft>(createEmptyDraft());
  /** Ultima stanza compilata dalla piantina: si aggiorna solo se l'utente non l'ha cambiata. */
  protected readonly autoRoom = signal('');
  protected readonly draftPlanPoint = computed<PlanPoint | null>(() => {
    const draft = this.draft();
    return draft.planX === undefined || draft.planY === undefined
      ? null
      : { x: draft.planX, y: draft.planY, planId: draft.planId };
  });
  protected readonly draftListenPoint = computed<PlanPoint | null>(() => {
    const draft = this.draft();
    return draft.listenX === undefined || draft.listenY === undefined
      ? null
      : { x: draft.listenX, y: draft.listenY, planId: draft.listenPlanId };
  });
  protected readonly draftDirty = computed(() => withoutStartTime(this.draft()) !== PRISTINE_DRAFT);
  protected readonly events = signal<NoiseEvent[]>([]);
  protected readonly selectedEventId = signal<string | null>(null);
  protected readonly audioClips = signal<AudioClip[]>([]);
  protected readonly audioUrls = signal<Record<string, string>>({});
  protected readonly audioError = signal('');
  protected readonly audioStatus = signal('');
  protected readonly importStatus = signal('');
  protected readonly recordingKind = signal<AudioClipKind>('event');
  protected readonly recordingActive = signal(false);
  protected readonly recordingPaused = signal(false);
  protected readonly recordingPauseSupported = signal(false);
  protected readonly recordingDurationMs = signal(0);
  protected readonly maxRecordingSeconds = MAX_RECORDING_DURATION_SECONDS;
  protected readonly averageIntensity = computed(() => {
    const values = this.events()
      .map((event) => event.perceivedIntensity)
      .filter((value): value is number => value !== null);
    if (values.length === 0) {
      return 'Non disponibile';
    }
    return (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1);
  });

  protected readonly recentEventCount = computed(() => {
    const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return this.events().filter((event) => Date.parse(event.startedAt) >= since).length;
  });

  protected readonly latestEventAt = computed(() =>
    this.events().reduce<string | null>(
      (latest, event) =>
        latest === null || Date.parse(event.startedAt) > Date.parse(latest)
          ? event.startedAt
          : latest,
      null,
    ),
  );

  protected readonly selectedEvent = computed(() => {
    const selectedId = this.selectedEventId();
    return this.events().find((event) => event.id === selectedId) ?? null;
  });

  /** Sotto i 1100 px il dettaglio diventa un foglio a tutto schermo invece di un pannello laterale. */
  protected readonly detailModal = signal(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(DETAIL_MODAL_QUERY).matches
      : false,
  );

  protected readonly detailPosition = computed(() => {
    const id = this.selectedEventId();
    return id ? this.gridState.sorted().findIndex((event) => event.id === id) + 1 : 0;
  });

  protected readonly eventTypeOptions = EVENT_TYPE_OPTIONS;
  protected readonly continuityOptions = CONTINUITY_OPTIONS;
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly perceivedEffectOptions = EFFECT_OPTIONS;
  protected readonly openingStateOptions = OPENING_STATE_OPTIONS;
  protected readonly intensityLevels = [1, 2, 3, 4, 5] as const;
  protected readonly labelFor = labelFor;
  protected readonly intensityLabel = intensityLabel;

  constructor(
    private readonly storageService: NoiseStorageService,
    private readonly audioRecordingService: AudioRecordingService,
    private readonly audioClipRepository: AudioClipRepository,
    private readonly vault: LocalVaultService,
    private readonly backupService: LocalBackupService,
    private readonly profileService: LocalProfileService,
    private readonly accountService: NeonAuthService,
    private readonly neonDiary: NeonDiaryService,
    private readonly neonAudioRepository: NeonAudioRepository,
    private readonly nativeFileService: NativeFileService,
  ) {
    effect(() => this.mapContext.events.set(this.events()));
    this.gridState.connect(this.events);
    effect(() => {
      const loading =
        this.accountMode() === 'loading' ||
        (this.accountMode() === 'local' && this.authMode() === 'loading');
      const open = !loading && this.diaryOpen();
      this.mapContext.sessionState.set(loading ? 'loading' : open ? 'open' : 'closed');
      this.mapContext.planScope.set(open ? this.planScope() : null);
    });
    effect(() => {
      if (
        this.mapContext.sessionState() === 'closed' &&
        /^\/(mappa|palazzina)/.test(this.router.url)
      ) {
        void this.router.navigateByUrl('/');
      }
    });
    effect(() => {
      document.body.classList.toggle(
        'has-modal-sheet',
        this.detailModal() && !!this.selectedEvent() && !this.guideOpen(),
      );
    });
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const query = window.matchMedia(DETAIL_MODAL_QUERY);
      const listener = (change: MediaQueryListEvent) => this.detailModal.set(change.matches);
      query.addEventListener?.('change', listener);
      this.removeMediaListener = () => query.removeEventListener?.('change', listener);
    }
    this.mapContext.placeEvent = (id, x, y, planId) => this.setEventPlan(id, x, y, planId);
    this.mapContext.placeListening = (id, x, y, planId, roomName) =>
      this.setEventListening(id, x, y, planId, roomName);
    this.mapContext.openInDiary = (id) => this.openFromMap(id);
    this.mapContext.loadClips = (ids) => this.getClipsByIds(ids);
    void this.initialize();
  }

  private removeMediaListener: () => void = () => undefined;

  private async setEventPlan(
    id: string,
    x: number | null,
    y: number | null,
    planId?: string,
  ): Promise<void> {
    const updatedEvents = this.events().map((item) => {
      if (item.id !== id) {
        return item;
      }
      const { planX: _x, planY: _y, planId: _p, ...rest } = item;
      return {
        ...rest,
        ...(x === null || y === null ? {} : { planX: x, planY: y, ...(planId ? { planId } : {}) }),
        updatedAt: new Date().toISOString(),
      };
    });
    await this.saveEventsForActiveDiary(updatedEvents);
    this.events.set(updatedEvents);
  }

  /** Dalla mappa: aggiorna la posizione di ascolto e, se vuota, la stanza dell'episodio. */
  private async setEventListening(
    id: string,
    x: number | null,
    y: number | null,
    planId?: string,
    roomName?: string,
  ): Promise<void> {
    const updatedEvents = this.events().map((item) => {
      if (item.id !== id) {
        return item;
      }
      const { listenX: _x, listenY: _y, listenPlanId: _p, ...rest } = item;
      return {
        ...rest,
        ...(x === null || y === null
          ? {}
          : { listenX: x, listenY: y, ...(planId ? { listenPlanId: planId } : {}) }),
        room: item.room.trim() || roomName?.trim() || item.room,
        updatedAt: new Date().toISOString(),
      };
    });
    await this.saveEventsForActiveDiary(updatedEvents);
    this.events.set(updatedEvents);
  }

  private async openFromMap(id: string): Promise<void> {
    await this.router.navigateByUrl('/');
    if (this.events().some((event) => event.id === id)) {
      this.openEventDetail(id);
    }
  }

  protected setAccountMode(mode: AccountMode): void {
    if (this.accountBusy()) {
      return;
    }
    this.accountError.set('');
    this.accountStatus.set('');
    this.accountOtpInput.set('');
    this.accountPasswordInput.set('');
    this.accountPasswordConfirmation.set('');
    this.accountMode.set(mode);
  }

  protected async submitAccountSignIn(): Promise<void> {
    this.accountError.set('');
    this.accountStatus.set('');
    this.accountBusy.set(true);
    try {
      const user = await this.accountService.signIn(
        this.accountEmailInput().trim(),
        this.accountPasswordInput(),
      );
      await this.activateAccount(user);
      this.accountPasswordInput.set('');
    } catch (error) {
      this.accountError.set(
        error instanceof Error ? error.message : 'Accesso non riuscito. Verifica email e password.',
      );
    } finally {
      this.accountBusy.set(false);
    }
  }

  protected async submitAccountSignUp(): Promise<void> {
    this.accountError.set('');
    this.accountStatus.set('');
    const email = this.accountEmailInput().trim();
    const password = this.accountPasswordInput();
    if (password !== this.accountPasswordConfirmation()) {
      this.accountError.set('Le password non coincidono.');
      return;
    }

    this.accountBusy.set(true);
    try {
      await this.accountService.signUp(email, password);
      this.accountMode.set('verify-email');
      this.accountOtpInput.set('');
      this.accountPasswordInput.set('');
      this.accountPasswordConfirmation.set('');
      this.accountStatus.set('Ti abbiamo inviato un codice email per verificare l’account.');
    } catch (error) {
      this.accountError.set(
        error instanceof Error ? error.message : 'Impossibile creare l’account.',
      );
    } finally {
      this.accountBusy.set(false);
    }
  }

  protected async verifyAccountEmail(): Promise<void> {
    this.accountError.set('');
    this.accountStatus.set('');
    this.accountBusy.set(true);
    try {
      const email = this.accountEmailInput().trim();
      await this.accountService.verifyEmail(email, this.accountOtpInput().trim());
      const user = await this.accountService.getCurrentUser();
      if (user?.emailVerified) {
        await this.activateAccount(user);
      } else {
        this.accountMode.set('login');
        this.accountStatus.set('Email verificata. Accedi con la tua password.');
      }
    } catch (error) {
      this.accountError.set(
        error instanceof Error ? error.message : 'Il codice email non è valido o è scaduto.',
      );
    } finally {
      this.accountBusy.set(false);
    }
  }

  protected async resendVerificationOtp(): Promise<void> {
    this.accountError.set('');
    this.accountStatus.set('');
    this.accountBusy.set(true);
    try {
      await this.accountService.sendVerificationOtp(this.accountEmailInput().trim());
      this.accountStatus.set('Un nuovo codice di verifica è stato inviato.');
    } catch (error) {
      this.accountError.set(
        error instanceof Error ? error.message : 'Impossibile inviare il codice di verifica.',
      );
    } finally {
      this.accountBusy.set(false);
    }
  }

  protected async requestAccountPasswordReset(): Promise<void> {
    this.accountError.set('');
    this.accountStatus.set('');
    this.accountBusy.set(true);
    try {
      await this.accountService.requestPasswordReset(this.accountEmailInput().trim());
      this.accountMode.set('reset-password');
      this.accountOtpInput.set('');
      this.accountStatus.set(
        'Se l’account esiste, riceverai un codice per reimpostare la password.',
      );
    } catch (error) {
      this.accountError.set(
        error instanceof Error ? error.message : 'Impossibile richiedere il recupero password.',
      );
    } finally {
      this.accountBusy.set(false);
    }
  }

  protected async resetAccountPassword(): Promise<void> {
    this.accountError.set('');
    this.accountStatus.set('');
    const password = this.accountPasswordInput();
    if (password.length < 12) {
      this.accountError.set('La nuova password deve contenere almeno 12 caratteri.');
      return;
    }
    if (password !== this.accountPasswordConfirmation()) {
      this.accountError.set('Le password non coincidono.');
      return;
    }

    this.accountBusy.set(true);
    try {
      await this.accountService.resetPassword(
        this.accountEmailInput().trim(),
        this.accountOtpInput().trim(),
        password,
      );
      this.accountPasswordInput.set('');
      this.accountPasswordConfirmation.set('');
      this.accountOtpInput.set('');
      this.accountMode.set('login');
      this.accountStatus.set('Password aggiornata. Accedi con la nuova password.');
    } catch (error) {
      this.accountError.set(
        error instanceof Error ? error.message : 'Impossibile reimpostare la password.',
      );
    } finally {
      this.accountBusy.set(false);
    }
  }

  protected async signOutAccount(): Promise<void> {
    if (this.accountBusy() || this.recordingActive()) {
      return;
    }
    this.accountBusy.set(true);
    try {
      await this.accountService.signOut();
      this.audioRecordingService.useSaveHandler();
      this.accountUser.set(null);
      this.clearPrivateDiary();
      this.authMode.set('loading');
      this.accountMode.set('login');
      this.accountStatus.set('Hai terminato la sessione.');
    } catch (error) {
      this.accountError.set(
        error instanceof Error ? error.message : 'Impossibile terminare la sessione.',
      );
    } finally {
      this.accountBusy.set(false);
    }
  }

  protected async openLocalDiary(): Promise<void> {
    if (this.accountBusy() || this.recordingActive()) {
      return;
    }
    this.clearPrivateDiary();
    this.accountMode.set('local');
    this.accountError.set('');
    this.accountStatus.set('');
    await this.initializeLocalProfiles();
  }

  protected async returnToAccount(): Promise<void> {
    if (this.accountBusy() || this.recordingActive()) {
      return;
    }
    this.vault.lock();
    this.storageService.close();
    this.audioClipRepository.close();
    this.clearPrivateDiary();
    this.activeProfile.set(null);
    this.authMode.set('loading');
    this.accountMode.set('loading');
    this.accountError.set('');
    const revision = this.diaryRevision;
    try {
      const user = await this.accountService.getCurrentUser();
      if (revision !== this.diaryRevision) {
        return;
      }
      if (user?.emailVerified) {
        await this.activateAccount(user);
      } else {
        this.accountMode.set('login');
      }
    } catch (error) {
      if (revision !== this.diaryRevision) {
        return;
      }
      this.accountMode.set('login');
      this.accountError.set(
        error instanceof Error ? error.message : 'Impossibile verificare la sessione account.',
      );
    }
  }

  ngOnDestroy(): void {
    this.clearInactivityTimer();
    this.removeMediaListener();
    document.body.classList.remove('has-modal-sheet');
    this.audioRecordingService.cancel();
    this.vault.lock();
    this.storageService.close();
    this.audioClipRepository.close();
    this.clearPrivateDiary();
  }

  protected resetInactivityTimer(): void {
    if (!this.diaryOpen()) {
      this.clearInactivityTimer();
      return;
    }
    this.clearInactivityTimer();
    this.inactivityTimer = setTimeout(() => {
      this.inactivityTimer = null;
      if (!this.diaryOpen() || this.recordingActive()) {
        return;
      }
      if (this.accountMode() === 'local') {
        this.lockDiary();
      } else if (this.accountMode() === 'signed-in') {
        void this.signOutAccount();
      }
    }, this.inactivityTimeoutMs);
  }

  protected onVisibilityChange(): void {
    if (document.visibilityState !== 'hidden') {
      this.resetInactivityTimer();
      return;
    }
    if (!this.diaryOpen() || this.recordingActive()) {
      return;
    }
    // Only the local vault locks on hide: revoking the account session here would also fire
    // on every reload or tab switch. Accounts still sign out via the inactivity timer.
    if (this.accountMode() === 'local') {
      this.lockDiary();
    }
  }

  private clearInactivityTimer(): void {
    if (this.inactivityTimer !== null) {
      clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }
  }

  protected createProfile(): void {
    this.authError.set('');
    try {
      const profile = this.profileService.createProfile(this.profileNameInput());
      this.profiles.set(this.profileService.listProfiles());
      this.profileNameInput.set('');
      this.activateProfile(profile);
    } catch (error) {
      this.authError.set(
        error instanceof Error ? error.message : 'Impossibile creare il profilo locale.',
      );
    }
  }

  protected selectProfile(profile: LocalDiaryProfile): void {
    this.activateProfile(profile);
  }

  protected async showProfiles(): Promise<void> {
    if (this.authBusy() || this.recordingActive()) {
      return;
    }
    this.accountMode.set('local');
    this.audioRecordingService.useSaveHandler();
    this.vault.lock();
    this.storageService.close();
    this.audioClipRepository.close();
    this.clearPrivateDiary();
    this.activeProfile.set(null);
    this.authError.set('');
    this.passwordInput.set('');
    this.passwordConfirmation.set('');
    try {
      this.profiles.set(this.profileService.listProfiles());
      this.authMode.set('profiles');
    } catch (error) {
      this.authMode.set('unavailable');
      this.authError.set(
        error instanceof Error ? error.message : 'Impossibile leggere i profili locali.',
      );
    }
  }

  protected async submitVaultAccess(): Promise<void> {
    this.authError.set('');
    const password = this.passwordInput();
    const mode = this.authMode();
    if (mode === 'setup') {
      if (password.length < 12) {
        this.authError.set('Scegli una password di almeno 12 caratteri.');
        return;
      }
      if (password !== this.passwordConfirmation()) {
        this.authError.set('Le password non coincidono.');
        return;
      }
    } else if (mode !== 'locked') {
      return;
    }

    this.authBusy.set(true);
    try {
      let generatedRecoveryKey: string | null;
      if (mode === 'setup') {
        generatedRecoveryKey = await this.vault.create(password);
        this.authMode.set('locked');
      } else {
        generatedRecoveryKey = await this.vault.unlock(password);
      }
      if (!(await this.loadPrivateDiary())) {
        return;
      }
      this.authMode.set('unlocked');
      if (generatedRecoveryKey) {
        this.presentRecoveryKey(generatedRecoveryKey);
      }
      this.resetInactivityTimer();
      this.passwordInput.set('');
      this.passwordConfirmation.set('');
      this.authError.set('');
    } catch (error) {
      this.vault.lock();
      this.clearPrivateDiary();
      this.passwordInput.set('');
      this.passwordConfirmation.set('');
      this.authError.set(
        error instanceof Error ? error.message : 'Impossibile sbloccare il diario locale.',
      );
    } finally {
      this.authBusy.set(false);
    }
  }

  protected async recoverDiary(): Promise<void> {
    this.authError.set('');
    const newPassword = this.recoveryPassword();
    if (newPassword.length < 12) {
      this.authError.set('La nuova password deve contenere almeno 12 caratteri.');
      return;
    }
    if (newPassword !== this.recoveryPasswordConfirmation()) {
      this.authError.set('Le nuove password non coincidono.');
      return;
    }

    this.authBusy.set(true);
    try {
      const newRecoveryKey = await this.vault.recover(this.recoveryKeyInput(), newPassword);
      if (!(await this.loadPrivateDiary())) {
        return;
      }
      this.authMode.set('unlocked');
      this.recoveryMode.set(false);
      this.recoveryKeyInput.set('');
      this.recoveryPassword.set('');
      this.recoveryPasswordConfirmation.set('');
      this.presentRecoveryKey(newRecoveryKey);
      this.authError.set('');
    } catch (error) {
      this.vault.lock();
      this.clearPrivateDiary();
      this.authError.set(
        error instanceof Error ? error.message : 'Impossibile recuperare il diario locale.',
      );
    } finally {
      this.authBusy.set(false);
    }
  }

  protected toggleRecoveryMode(): void {
    this.recoveryMode.update((value) => !value);
    this.authError.set('');
  }

  protected finishRecoverySetup(): void {
    if (!this.recoveryCodeSaved()) {
      return;
    }
    try {
      this.vault.commitRecoveryChange();
      this.recoveryCode.set('');
      this.recoveryCodeSaved.set(false);
      this.recoveryNotice.set('Chiave di recupero salvata e attivata.');
    } catch (error) {
      this.storageError.set(
        error instanceof Error ? error.message : 'Impossibile attivare il recupero del diario.',
      );
    }
  }

  protected async rotateRecoveryKey(): Promise<void> {
    if (
      !window.confirm(
        'Rigenerare la chiave di recupero? Quella precedente smetterà di funzionare quando confermerai la nuova chiave.',
      )
    ) {
      return;
    }
    try {
      const recoveryKey = await this.vault.rotateRecoveryKey();
      this.presentRecoveryKey(recoveryKey);
      this.recoveryNotice.set('');
    } catch (error) {
      this.storageError.set(
        error instanceof Error ? error.message : 'Impossibile rigenerare la chiave di recupero.',
      );
    }
  }

  protected downloadRecoveryKey(): void {
    const recoveryKey = this.recoveryCode();
    if (!recoveryKey) {
      return;
    }
    const blob = new Blob(
      [
        `Diario Rumore - chiave di recupero\n\n${recoveryKey}\n\nConserva questo file separatamente dal dispositivo e dalla password principale. Chiunque abbia questa chiave può impostare una nuova password per il diario.\n`,
      ],
      { type: 'text/plain;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'diario-rumore-chiave-recupero.txt';
    anchor.click();
    // La revoca immediata può annullare il download in alcuni browser.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private presentRecoveryKey(recoveryKey: string): void {
    this.recoveryCode.set(recoveryKey);
    this.recoveryCodeSaved.set(false);
    this.recoveryNotice.set('');
  }

  protected lockDiary(): void {
    if (this.recordingActive()) {
      this.audioError.set('Ferma la registrazione prima di bloccare il diario.');
      return;
    }
    this.clearInactivityTimer();
    this.vault.lock();
    this.clearPrivateDiary();
    this.authMode.set('locked');
    this.passwordInput.set('');
    this.passwordConfirmation.set('');
    this.authError.set('');
    this.storageError.set('');
    this.audioError.set('');
    this.audioStatus.set('');
    this.importStatus.set('');
  }

  protected async deleteLocalDiary(): Promise<void> {
    if (this.authMode() !== 'unlocked' || this.authBusy()) {
      return;
    }
    if (this.recordingActive()) {
      this.audioError.set('Ferma la registrazione prima di cancellare il diario.');
      return;
    }

    const cloudAccount = this.accountMode() === 'signed-in';
    const confirmation = window.prompt(
      cloudAccount
        ? 'Questa operazione elimina in modo permanente tutti gli episodi, gli audio, la piantina e la palazzina dell’account da tutti i dispositivi. I backup esportati non verranno eliminati. Digita ELIMINA per confermare.'
        : `Questa operazione elimina episodi, registrazioni e chiave del profilo "${this.activeProfile()?.name ?? ''}" da questo browser. ` +
            'Non elimina backup esportati, file scaricati o copie di altri dispositivi. ' +
            'Chiudi le altre schede del diario, poi digita ELIMINA per confermare.',
    );
    if (confirmation !== 'ELIMINA') {
      return;
    }

    this.authBusy.set(true);
    this.deletingDiary.set(true);
    this.storageError.set('');
    this.authStatus.set('');
    this.audioError.set('');
    this.audioStatus.set('');
    this.importStatus.set('');
    try {
      if (cloudAccount) {
        await this.neonDiary.deleteAll();
        this.clearPrivateDiary();
        this.authMode.set('unlocked');
        this.storageError.set('');
        this.importStatus.set(
          'Tutti gli episodi, gli audio, la piantina e la palazzina dell’account sono stati eliminati.',
        );
        return;
      }
      this.audioClipRepository.close();
      await this.storageService.deleteAllLocalData(() =>
        this.storageError.set(
          'Cancellazione in attesa: chiudi le altre schede del diario per completarla.',
        ),
      );
      const profile = this.activeProfile();
      this.vault.deleteConfiguration();
      this.clearPrivateDiary();
      this.activeProfile.set(null);
      if (profile) {
        await this.homePlans.removeScope(`local:${profile.id}`).catch(() => undefined);
        await PlanStore.clearScope(`local:${profile.id}`).catch(() => undefined);
        // Pulizia non bloccante: senza la chiave del profilo il record è già indecifrabile.
        void import('./building/building-storage')
          .then(({ deleteBuildingRecord }) => deleteBuildingRecord(`local:${profile.id}`))
          .catch(() => undefined);
      }
      if (profile && !profile.legacy) {
        this.profileService.deleteProfile(profile.id);
      }
      this.profiles.set(this.profileService.listProfiles());
      this.authMode.set('profiles');
      this.passwordInput.set('');
      this.passwordConfirmation.set('');
      this.authStatus.set('I dati del profilo sono stati eliminati da questo browser.');
    } catch (error) {
      this.vault.lock();
      this.clearPrivateDiary();
      try {
        this.authMode.set(this.vault.isConfigured() ? 'locked' : 'unavailable');
      } catch {
        this.authMode.set('unavailable');
      }
      this.storageError.set(
        error instanceof Error ? error.message : 'Impossibile cancellare il diario locale.',
      );
    } finally {
      this.deletingDiary.set(false);
      this.authBusy.set(false);
    }
  }

  protected async importDiary(event: Event, mode: 'replace' | 'append'): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      this.storageError.set('Seleziona un backup Diario Rumore valido da importare.');
      return;
    }
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (!/\.(?:json|ndbackup)$/i.test(file.name)) {
      this.storageError.set(
        'Seleziona un file .ndbackup o .json. Puoi usare il modello nella guida di importazione.',
      );
      return;
    }
    if (file.size > MAX_BACKUP_FILE_SIZE) {
      this.storageError.set('Il backup supera il limite di 120 MiB.');
      return;
    }

    this.storageError.set('');
    this.importStatus.set('');
    try {
      const contents: unknown = JSON.parse(await file.text());
      let importedEvents: NoiseEvent[];
      let importedClips: AudioClip[] = [];
      if (this.backupService.isEncryptedEnvelope(contents)) {
        const password = window.prompt(
          'Inserisci la passphrase o password usata per cifrare questo backup.',
        );
        if (password === null) {
          this.importStatus.set('Importazione annullata; nessun episodio è stato modificato.');
          return;
        }
        const backup = await this.backupService.decrypt(contents, password);
        importedEvents = backup.events.length ? this.storageService.parseImport(backup.events) : [];
        importedClips = backup.audioClips;
      } else {
        if (
          !window.confirm(
            'Questo file JSON non è cifrato e non contiene registrazioni audio. Importarlo solo se proviene da una fonte attendibile?',
          )
        ) {
          this.importStatus.set('Importazione annullata; nessun episodio è stato modificato.');
          return;
        }
        importedEvents = this.storageService.parseImport(contents);
      }

      if (mode === 'replace') {
        if (
          !confirm(
            'Sostituire tutti gli episodi e le registrazioni locali con quelli del backup? Le registrazioni locali non presenti nel backup verranno eliminate.',
          )
        ) {
          return;
        }
        await this.saveEventsAndClipsForActiveDiary(importedEvents, importedClips, true);
        this.events.set(importedEvents);
        this.selectedEventId.set(null);
        this.audioRequestId += 1;
        this.revokeAudioUrls();
        this.audioClips.set([]);
        this.importStatus.set(
          `Sostituiti gli episodi con ${importedEvents.length} elementi e importate ${importedClips.length} registrazioni audio dal backup.`,
        );
        return;
      }

      if (importedEvents.length === 0) {
        this.importStatus.set('Il backup non contiene episodi; nessun dato è stato modificato.');
        return;
      }

      const currentById = new Map(this.events().map((item) => [item.id, item]));
      const additions: NoiseEvent[] = [];
      const conflicts: ImportConflict[] = [];
      let duplicateCount = 0;
      for (const incoming of importedEvents) {
        const current = currentById.get(incoming.id);
        if (!current) {
          additions.push(incoming);
        } else if (sameEvent(current, incoming)) {
          duplicateCount += 1;
        } else {
          conflicts.push({ current, incoming, choice: 'keep-current' });
        }
      }

      if (conflicts.length > 0) {
        this.pendingAppendImport.set({
          additions,
          conflicts,
          duplicateCount,
          audioClips: importedClips,
        });
        this.importStatus.set(
          'Rivedi gli episodi con lo stesso ID prima di completare l’importazione.',
        );
        return;
      }
      await this.applyAppendImport(additions, [], duplicateCount, importedClips);
    } catch (error) {
      this.storageError.set(
        error instanceof Error ? error.message : 'Impossibile importare il file selezionato.',
      );
    }
  }

  protected resolveImportConflict(eventId: string, choice: ImportChoice): void {
    this.pendingAppendImport.update((pending) =>
      pending
        ? {
            ...pending,
            conflicts: pending.conflicts.map((conflict) =>
              conflict.current.id === eventId ? { ...conflict, choice } : conflict,
            ),
          }
        : null,
    );
  }

  protected resolveAllImportConflicts(choice: ImportChoice): void {
    this.pendingAppendImport.update((pending) =>
      pending
        ? {
            ...pending,
            conflicts: pending.conflicts.map((conflict) => ({ ...conflict, choice })),
          }
        : null,
    );
  }

  protected cancelAppendImport(): void {
    this.pendingAppendImport.set(null);
    this.importStatus.set('Importazione annullata; nessun episodio è stato modificato.');
  }

  protected async confirmAppendImport(): Promise<void> {
    const pending = this.pendingAppendImport();
    if (!pending) {
      return;
    }
    try {
      await this.applyAppendImport(
        pending.additions,
        pending.conflicts,
        pending.duplicateCount,
        pending.audioClips,
      );
      this.pendingAppendImport.set(null);
    } catch (error) {
      this.storageError.set(
        error instanceof Error ? error.message : 'Impossibile completare l’importazione.',
      );
    }
  }

  private async applyAppendImport(
    additions: NoiseEvent[],
    conflicts: ImportConflict[],
    duplicateCount: number,
    audioClips: AudioClip[],
  ): Promise<void> {
    const mergedById = new Map(this.events().map((item) => [item.id, item]));
    for (const addition of additions) {
      mergedById.set(addition.id, addition);
    }
    for (const conflict of conflicts) {
      if (conflict.choice === 'use-file') {
        mergedById.set(conflict.incoming.id, conflict.incoming);
      }
    }
    const mergedEvents = [...mergedById.values()];
    const retainedEventIds = new Set(
      conflicts
        .filter((conflict) => conflict.choice === 'keep-current')
        .map((conflict) => conflict.current.id),
    );
    const acceptedClips = audioClips.filter((clip) => !retainedEventIds.has(clip.eventId));
    const existingClips = await this.getClipsByIds(acceptedClips.map((clip) => clip.id));
    const existingById = new Map(existingClips.map((clip) => [clip.id, clip]));
    const clipsToSave: AudioClip[] = [];
    for (const clip of acceptedClips) {
      const existing = existingById.get(clip.id);
      if (!existing) {
        clipsToSave.push(clip);
      } else if (
        existing.eventId !== clip.eventId ||
        existing.sha256 !== clip.sha256 ||
        existing.sizeBytes !== clip.sizeBytes
      ) {
        throw new Error(
          `La registrazione "${clip.fileName}" ha un ID già usato per contenuti diversi; nessun dato è stato importato.`,
        );
      }
    }
    if (clipsToSave.length > 0) {
      await this.saveEventsAndClipsForActiveDiary(mergedEvents, clipsToSave);
    } else {
      await this.saveEventsForActiveDiary(mergedEvents);
    }
    this.events.set(mergedEvents);
    const importedCount =
      additions.length + conflicts.filter((item) => item.choice === 'use-file').length;
    const openEventId = this.selectedEventId();
    if (openEventId) {
      await this.loadAudioForEvent(openEventId);
    }
    const duplicateSummary =
      duplicateCount + conflicts.filter((item) => item.choice === 'keep-current').length;
    const importedMessage =
      importedCount === 1
        ? 'Aggiunto o aggiornato 1 episodio'
        : `Aggiunti o aggiornati ${importedCount} episodi`;
    const retainedMessage =
      duplicateSummary === 1
        ? 'mantenuto 1 elemento locale non sostituito'
        : `mantenuti ${duplicateSummary} elementi locali non sostituiti`;
    this.importStatus.set(
      `${importedMessage}; ${retainedMessage}; importate ${clipsToSave.length} registrazioni audio.`,
    );
  }

  protected toggleForm(): void {
    if (this.showForm()) {
      if (!this.editingEventId()) {
        this.showForm.set(false);
      }
      return;
    }
    this.openNewEpisode();
  }

  /** Esc chiude prima i menu aperti, poi il dettaglio dell'episodio. */
  protected onEscape(): void {
    const menuOpen = !!document.querySelector('details.menu[open]');
    this.closeMenus();
    if (!menuOpen && this.selectedEvent() && !this.guideOpen()) {
      this.closeEventDetail();
    }
  }

  protected closeMenus(event?: Event): void {
    const target = event?.target;
    document.querySelectorAll<HTMLDetailsElement>('details.menu[open]').forEach((menu) => {
      if (!(target instanceof Node && menu.contains(target))) {
        menu.open = false;
      }
    });
  }

  protected openNewEpisode(): void {
    if (this.editingEventId()) {
      return;
    }
    if (!this.draftDirty()) {
      this.draft.set(createEmptyDraft());
      this.autoRoom.set('');
    }
    if (this.detailModal()) {
      this.closeEventDetail(false);
    }
    this.showForm.set(true);
    this.focusForm();
  }

  /** Chiude il modulo del nuovo episodio; chiede conferma se contiene dati non salvati. */
  protected discardNewEpisode(): void {
    if (this.editingEventId()) {
      return;
    }
    if (
      this.draftDirty() &&
      !confirm('Eliminare i dati inseriti nel nuovo episodio non salvato?')
    ) {
      return;
    }
    this.draft.set(createEmptyDraft());
    this.autoRoom.set('');
    this.showForm.set(false);
    this.storageError.set('');
  }

  protected setStartNow(): void {
    this.onFieldChange('startedAt', currentLocalDateTime());
  }

  protected beginEdit(event: NoiseEvent): void {
    if (this.recordingActive()) {
      this.storageError.set('Ferma la registrazione prima di modificare un episodio.');
      return;
    }
    if (
      this.showForm() &&
      !this.editingEventId() &&
      this.draftDirty() &&
      !confirm(
        'Il nuovo episodio non è stato salvato. Abbandonarlo per modificare questo episodio?',
      )
    ) {
      return;
    }

    this.editingEventId.set(event.id);
    this.correctionReason.set('');
    this.intensityUnreported.set(event.perceivedIntensity === null);
    this.effectsUnreported.set(event.perceivedEffects.length === 0);
    this.autoRoom.set('');
    this.draft.set({
      locationLabel: event.locationLabel,
      room: event.room,
      planX: event.planX,
      planY: event.planY,
      planId: event.planId,
      listenX: event.listenX,
      listenY: event.listenY,
      listenPlanId: event.listenPlanId,
      eventType: event.eventType,
      continuityType: event.continuityType,
      perceivedIntensity: event.perceivedIntensity ?? 3,
      suspectedSource: event.suspectedSource.replace(/\s*\(ipotesi\)\s*$/i, ''),
      description: event.description,
      notes: event.notes,
      tags: event.tags.join(', '),
      perceivedEffects: event.perceivedEffects[0] ?? 'simple-observation',
      startedAt: toLocalDateTime(event.startedAt),
      durationMinutes:
        event.duration === undefined ? null : Math.round((event.duration / 60) * 100) / 100,
      status: event.status,
      windowsState: event.windowsState ?? '',
      doorsState: event.doorsState ?? '',
      microphonePosition: event.microphonePosition ?? '',
    });
    this.closeEventDetail(false);
    this.showForm.set(true);
    this.storageError.set('');
    this.focusForm();
  }

  protected cancelEdit(): void {
    const editingId = this.editingEventId();
    if (!editingId) {
      return;
    }
    this.editingEventId.set(null);
    this.correctionReason.set('');
    this.intensityUnreported.set(false);
    this.effectsUnreported.set(false);
    this.draft.set(createEmptyDraft());
    this.autoRoom.set('');
    this.showForm.set(false);
    this.storageError.set('');
    if (this.events().some((event) => event.id === editingId)) {
      this.openEventDetail(editingId);
    }
  }

  protected async deleteEvent(event: NoiseEvent): Promise<void> {
    if (this.recordingActive()) {
      this.storageError.set('Ferma la registrazione prima di eliminare un episodio.');
      return;
    }
    const cloudAccount = this.accountMode() === 'signed-in';
    if (
      !confirm(
        cloudAccount
          ? 'Eliminare definitivamente questo episodio e tutte le registrazioni audio associate dall’account cloud? Questa operazione non garantisce la cancellazione da backup esportati o copie esterne.'
          : 'Eliminare definitivamente questo episodio e tutte le registrazioni audio associate da questo profilo locale? Questa operazione non garantisce la cancellazione da backup o copie esterne.',
      )
    ) {
      return;
    }

    this.storageError.set('');
    try {
      if (this.accountMode() === 'signed-in') {
        await this.neonDiary.deleteEvent(event.id);
      } else {
        await this.storageService.deleteEvent(event.id);
      }
      const updatedEvents = this.events().filter((item) => item.id !== event.id);
      if (this.selectedEventId() === event.id) {
        this.closeEventDetail(false);
      }
      this.events.set(updatedEvents);
      this.importStatus.set(
        cloudAccount
          ? 'Episodio e registrazioni associate eliminati dall’archivio dell’account.'
          : 'Episodio e registrazioni associate eliminati dall’archivio locale.',
      );
    } catch (error) {
      this.storageError.set(
        error instanceof Error
          ? error.message
          : 'Impossibile eliminare l’episodio dal dispositivo.',
      );
    }
  }

  /** Apre il dettaglio dell'episodio (pannello laterale o foglio a tutto schermo). */
  protected openEventDetail(id: string, focusHeading = true): void {
    if (this.recordingActive() && this.selectedEventId() !== id) {
      this.audioError.set('Ferma la registrazione prima di cambiare episodio.');
      return;
    }
    this.lastFocusedRowId = id;
    if (this.selectedEventId() !== id) {
      this.selectEvent(id);
    }
    if (focusHeading) {
      afterNextRender(() => document.getElementById('event-detail-title')?.focus(), {
        injector: this.injector,
      });
    }
  }

  protected closeEventDetail(restoreFocus = true): void {
    if (this.recordingActive()) {
      this.audioError.set('Ferma la registrazione prima di chiudere il dettaglio.');
      return;
    }
    const rowId = this.lastFocusedRowId ?? this.selectedEventId();
    this.audioRequestId += 1;
    this.selectedEventId.set(null);
    this.revokeAudioUrls();
    this.audioClips.set([]);
    this.audioError.set('');
    this.audioStatus.set('');
    if (restoreFocus && rowId) {
      afterNextRender(() => document.getElementById(`row-open-${rowId}`)?.focus(), {
        injector: this.injector,
      });
    }
  }

  protected stepDetail(delta: number): void {
    const ordered = this.gridState.sorted();
    const index = ordered.findIndex((event) => event.id === this.selectedEventId());
    const next = index < 0 ? undefined : ordered[index + delta];
    if (next) {
      this.gridState.revealEvent(next.id);
      this.openEventDetail(next.id, false);
    }
  }

  private focusForm(): void {
    afterNextRender(
      () => {
        const field = document.getElementById('episode-location');
        field?.focus();
        document
          .getElementById('episode-form-panel')
          ?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      },
      { injector: this.injector },
    );
  }

  protected onFieldChange<K extends keyof NoiseEventDraft>(
    field: K,
    value: NoiseEventDraft[K],
  ): void {
    this.draft.update((current) => ({ ...current, [field]: value }));
  }

  protected setDraftPlanPoint(point: PlanPoint | null): void {
    this.draft.update((current) => {
      const { planX: _planX, planY: _planY, planId: _planId, ...rest } = current;
      return point ? { ...rest, planX: point.x, planY: point.y, planId: point.planId } : rest;
    });
  }

  /** Posizione di ascolto dalla piantina: compila la stanza se vuota o compilata in automatico. */
  protected setDraftListenPoint(point: ListeningPoint | null): void {
    const roomName = point?.roomName?.trim() ?? '';
    const currentRoom = this.draft().room.trim();
    const fillRoom = !!roomName && (!currentRoom || currentRoom === this.autoRoom());
    this.draft.update((current) => {
      const { listenX: _x, listenY: _y, listenPlanId: _p, ...rest } = current;
      const next = point
        ? { ...rest, listenX: point.x, listenY: point.y, listenPlanId: point.planId }
        : rest;
      return fillRoom ? { ...next, room: roomName } : next;
    });
    if (fillRoom) {
      this.autoRoom.set(roomName);
    }
  }

  private planPointFields(draft: NoiseEventDraft): Pick<NoiseEvent, 'planX' | 'planY' | 'planId'> {
    return draft.planX === undefined || draft.planY === undefined
      ? {}
      : {
          planX: draft.planX,
          planY: draft.planY,
          ...(draft.planId ? { planId: draft.planId } : {}),
        };
  }

  private listenPointFields(
    draft: NoiseEventDraft,
  ): Pick<NoiseEvent, 'listenX' | 'listenY' | 'listenPlanId'> {
    return draft.listenX === undefined || draft.listenY === undefined
      ? {}
      : {
          listenX: draft.listenX,
          listenY: draft.listenY,
          ...(draft.listenPlanId ? { listenPlanId: draft.listenPlanId } : {}),
        };
  }

  protected async submitDraft(): Promise<void> {
    const draft = this.draft();
    const editingId = this.editingEventId();
    const existingEvent = editingId
      ? this.events().find((event) => event.id === editingId)
      : undefined;
    if (editingId && !existingEvent) {
      this.storageError.set('L’episodio da modificare non è più disponibile.');
      return;
    }
    const reason = this.correctionReason().trim();
    if (editingId && !reason) {
      this.storageError.set('Indica il motivo della modifica prima di salvare la correzione.');
      return;
    }
    if (
      draft.durationMinutes !== null &&
      (!Number.isFinite(draft.durationMinutes) || draft.durationMinutes <= 0)
    ) {
      this.storageError.set('La durata deve essere un numero di minuti maggiore di zero.');
      return;
    }
    const startedAtDate = new Date(draft.startedAt);
    if (!Number.isFinite(startedAtDate.getTime())) {
      this.storageError.set('Inserisci una data e un’ora di inizio valide.');
      return;
    }

    const startedAt = startedAtDate.toISOString();
    const timestamp = new Date().toISOString();
    const durationSeconds =
      draft.durationMinutes !== null && draft.durationMinutes > 0
        ? Math.round(draft.durationMinutes * 60)
        : undefined;
    const endedAt = durationSeconds
      ? new Date(startedAtDate.getTime() + durationSeconds * 1000).toISOString()
      : undefined;
    let event: NoiseEvent;
    let events: NoiseEvent[];
    if (existingEvent) {
      const { correctionHistory: _correctionHistory, ...previousSnapshot } = existingEvent;
      const correction: NoiseEventCorrection = {
        changedAt: timestamp,
        reason,
        previousSnapshot: JSON.stringify(previousSnapshot),
      };
      const {
        planX: _planX,
        planY: _planY,
        planId: _planId,
        listenX: _listenX,
        listenY: _listenY,
        listenPlanId: _listenPlanId,
        ...eventWithoutPlanPoint
      } = existingEvent;
      event = {
        ...eventWithoutPlanPoint,
        ...this.planPointFields(draft),
        ...this.listenPointFields(draft),
        startedAt,
        endedAt,
        duration: durationSeconds,
        updatedAt: timestamp,
        locationLabel: draft.locationLabel.trim(),
        room: draft.room.trim(),
        windowsState: draft.windowsState.trim() || undefined,
        doorsState: draft.doorsState.trim() || undefined,
        microphonePosition: draft.microphonePosition.trim() || undefined,
        eventType: draft.eventType,
        continuityType: draft.continuityType,
        perceivedIntensity: this.intensityUnreported() ? null : draft.perceivedIntensity,
        perceivedEffects: this.effectsUnreported()
          ? existingEvent.perceivedEffects
          : [
              draft.perceivedEffects,
              ...existingEvent.perceivedEffects
                .slice(1)
                .filter((effect) => effect !== draft.perceivedEffects),
            ],
        suspectedSource: draft.suspectedSource.trim()
          ? `${draft.suspectedSource.trim()} (ipotesi)`
          : 'Non specificata (ipotesi)',
        description: draft.description.trim(),
        notes: draft.notes.trim(),
        status: draft.status,
        tags: draft.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        correctionHistory: [...(existingEvent.correctionHistory ?? []), correction],
      };
      events = this.events().map((item) => (item.id === event.id ? event : item));
    } else {
      event = {
        id: `evt-${crypto.randomUUID()}`,
        startedAt,
        endedAt,
        duration: durationSeconds,
        createdAt: timestamp,
        updatedAt: timestamp,
        locationLabel: draft.locationLabel.trim(),
        room: draft.room.trim(),
        ...this.planPointFields(draft),
        ...this.listenPointFields(draft),
        microphonePosition: draft.microphonePosition.trim() || undefined,
        windowsState: draft.windowsState.trim() || undefined,
        doorsState: draft.doorsState.trim() || undefined,
        eventType: draft.eventType,
        continuityType: draft.continuityType,
        perceivedIntensity: draft.perceivedIntensity,
        perceivedEffects: [draft.perceivedEffects],
        suspectedSource: draft.suspectedSource.trim()
          ? `${draft.suspectedSource.trim()} (ipotesi)`
          : 'Non specificata (ipotesi)',
        description: draft.description.trim(),
        notes: draft.notes.trim(),
        status: draft.status,
        tags: draft.tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        attachmentIds: [],
      };
      events = [event, ...this.events()];
    }

    try {
      await this.saveEventsForActiveDiary(events);
      this.events.set(events);
      this.draft.set(createEmptyDraft());
      this.autoRoom.set('');
      this.editingEventId.set(null);
      this.correctionReason.set('');
      this.intensityUnreported.set(false);
      this.effectsUnreported.set(false);
      this.showForm.set(false);
      this.storageError.set('');
      this.importStatus.set(
        existingEvent
          ? 'Correzione salvata con il motivo e la versione precedente.'
          : 'Episodio salvato. Puoi aggiungere subito una registrazione audio dal dettaglio.',
      );
      this.gridState.revealEvent(event.id);
      this.selectedEventId.set(null);
      this.openEventDetail(event.id);
    } catch (error) {
      this.storageError.set(
        error instanceof Error ? error.message : 'Impossibile salvare l’episodio nel dispositivo.',
      );
    }
  }

  protected selectEvent(id: string): void {
    if (this.recordingActive()) {
      this.audioError.set('Ferma la registrazione prima di cambiare episodio.');
      return;
    }
    this.selectedEventId.set(id);
    this.audioError.set('');
    void this.loadAudioForEvent(id);
  }

  protected setRecordingKind(kind: AudioClipKind): void {
    this.recordingKind.set(kind);
  }

  protected async startAudioRecording(): Promise<void> {
    const event = this.selectedEvent();
    if (!event) {
      this.audioError.set('Salva o seleziona un episodio prima di avviare una registrazione.');
      return;
    }

    this.audioError.set('');
    this.audioStatus.set('');
    this.recordingDurationMs.set(0);
    try {
      await this.audioRecordingService.start(
        event.id,
        this.recordingKind(),
        (duration) => {
          this.recordingDurationMs.set(duration);
          if (duration >= this.maxRecordingSeconds * 1000 && this.recordingActive()) {
            void this.stopAudioRecording();
          }
        },
        (error) => {
          this.audioError.set(formatRecordingError(error));
          this.recordingActive.set(false);
          this.recordingPaused.set(false);
        },
      );
      this.recordingActive.set(true);
      this.recordingPauseSupported.set(this.audioRecordingService.supportsPause);
      this.audioStatus.set('Registrazione attiva: il microfono sta acquisendo audio localmente.');
    } catch (error) {
      this.audioError.set(formatRecordingError(error));
      this.recordingActive.set(false);
      this.recordingPauseSupported.set(false);
    }
  }

  protected pauseAudioRecording(): void {
    this.audioRecordingService.pause();
    this.recordingPaused.set(this.audioRecordingService.isPaused);
    this.audioStatus.set(
      this.recordingPaused() ? 'Registrazione in pausa.' : 'Pausa non supportata.',
    );
  }

  protected resumeAudioRecording(): void {
    this.audioRecordingService.resume();
    this.recordingPaused.set(false);
    this.audioStatus.set('Registrazione ripresa.');
  }

  protected async stopAudioRecording(): Promise<void> {
    try {
      const clip = await this.audioRecordingService.stop();
      await this.addClipToEvent(clip);
      await this.loadAudioForEvent(clip.eventId);
      this.audioStatus.set(
        this.accountMode() === 'signed-in'
          ? 'Registrazione caricata e associata al tuo account.'
          : 'Registrazione salvata solo su questo dispositivo.',
      );
    } catch (error) {
      this.audioError.set(formatRecordingError(error));
    } finally {
      this.recordingActive.set(false);
      this.recordingPaused.set(false);
      this.recordingPauseSupported.set(false);
    }
  }

  protected async deleteAudioClip(clip: AudioClip): Promise<void> {
    if (
      !confirm(
        `Eliminare definitivamente la registrazione "${clip.fileName}" da questo dispositivo?`,
      )
    ) {
      return;
    }

    try {
      await this.deleteClip(clip.id);
      const event = this.events().find((item) => item.id === clip.eventId);
      if (event) {
        const updatedEvent = {
          ...event,
          attachmentIds: event.attachmentIds.filter((id) => id !== clip.id),
          backgroundRecordingId:
            event.backgroundRecordingId === clip.id ? undefined : event.backgroundRecordingId,
          updatedAt: new Date().toISOString(),
        };
        const updatedEvents = this.events().map((item) =>
          item.id === updatedEvent.id ? updatedEvent : item,
        );
        await this.saveEventsForActiveDiary(updatedEvents);
        this.events.set(updatedEvents);
      }
      this.revokeAudioUrl(clip.id);
      this.audioClips.update((clips) => clips.filter((item) => item.id !== clip.id));
      this.audioStatus.set('Registrazione eliminata dal dispositivo.');
    } catch (error) {
      this.audioError.set(formatRecordingError(error));
    }
  }

  protected async attachAudioFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }

    const selected = this.selectedEvent();
    if (!selected) {
      this.audioError.set('Salva o seleziona un episodio prima di allegare un audio.');
      return;
    }
    if (this.recordingActive()) {
      this.audioError.set('Ferma la registrazione prima di allegare un file audio.');
      return;
    }

    this.audioError.set('');
    this.audioStatus.set('');
    try {
      const clip = await createAudioClipFromFile(file, {
        eventId: selected.id,
        kind: this.recordingKind(),
      });
      await this.audioRecordingService.saveAttachedClip(clip);
      await this.addClipToEvent(clip);
      await this.loadAudioForEvent(clip.eventId);
      this.audioStatus.set(
        this.accountMode() === 'signed-in'
          ? 'File audio caricato e associato al tuo account.'
          : 'File audio salvato solo su questo dispositivo.',
      );
    } catch (error) {
      this.audioError.set(formatRecordingError(error));
    }
  }

  protected async downloadAudioClip(clip: AudioClip): Promise<void> {
    try {
      await this.nativeFileService.saveOrShare(clip.fileName, clip.blob);
    } catch (error) {
      this.audioError.set(formatRecordingError(error));
    }
  }

  protected async downloadAudioIntegrityReport(clip: AudioClip): Promise<void> {
    this.audioError.set('');
    this.audioStatus.set('');
    try {
      const event = this.events().find((item) => item.id === clip.eventId);
      if (!event) {
        throw new Error('Episodio non disponibile: rapporto di integrità non generato.');
      }
      const { createAudioIntegrityReport } = await import('./audio/audio-integrity-report');
      const report = await createAudioIntegrityReport(event, clip);
      const safeClipId = clip.id.replace(/[^a-zA-Z0-9-]/g, '-');
      await this.nativeFileService.saveOrShare(
        `verifica-integrita-audio-${safeClipId}.json`,
        report,
      );
      this.audioStatus.set(
        'SHA-256 verificato sui byte salvati. Il rapporto non certifica origine o data.',
      );
    } catch (error) {
      this.audioError.set(formatRecordingError(error));
    }
  }

  protected getAudioUrl(clipId: string): string {
    return this.audioUrls()[clipId] ?? '';
  }

  protected formatDuration(durationMs: number): string {
    const totalSeconds = Math.floor(durationMs / 1000);
    return `${Math.floor(totalSeconds / 60)
      .toString()
      .padStart(2, '0')}:${(totalSeconds % 60).toString().padStart(2, '0')}`;
  }

  protected async downloadExport(): Promise<void> {
    if (!this.diaryOpen() || this.authMode() !== 'unlocked') {
      return;
    }
    this.storageError.set('');
    this.importStatus.set('');
    const source = this.accountMode() === 'signed-in' ? 'account' : 'local';
    const password = window.prompt(
      source === 'account'
        ? 'Scegli una passphrase di almeno 12 caratteri per questo backup. Non è la password dell’account. Conservala: sarà necessaria per importare il file.'
        : 'Inserisci la password principale per cifrare il backup.',
    );
    if (password === null) {
      return;
    }
    if (source === 'account') {
      if (password.length < 12) {
        this.storageError.set('La passphrase del backup deve contenere almeno 12 caratteri.');
        return;
      }
      const confirmation = window.prompt('Conferma la passphrase del backup.');
      if (confirmation === null) {
        return;
      }
      if (password !== confirmation) {
        this.storageError.set('Le passphrase del backup non coincidono.');
        return;
      }
    }
    const events = this.events();
    const revision = this.diaryRevision;
    try {
      const audioClips = (
        await Promise.all(events.map((diaryEvent) => this.listClipsByEvent(diaryEvent.id)))
      ).flat();
      if (revision !== this.diaryRevision || !this.diaryOpen()) {
        return;
      }
      const serialized = await this.backupService.encrypt(events, audioClips, password, source);
      if (revision !== this.diaryRevision || !this.diaryOpen()) {
        return;
      }
      const blob = new Blob([serialized], { type: 'application/json' });
      if (blob.size > MAX_BACKUP_FILE_SIZE) {
        throw new Error(
          'Il backup supera il limite di 120 MiB e non può essere esportato in un unico file.',
        );
      }
      await this.nativeFileService.saveOrShare('diario-rumore-backup.ndbackup', blob);
      this.importStatus.set(
        `Backup cifrato creato con ${events.length} episodi e ${audioClips.length} registrazioni audio.`,
      );
    } catch (error) {
      if (revision !== this.diaryRevision) {
        return;
      }
      this.storageError.set(
        error instanceof Error ? error.message : 'Impossibile creare il backup cifrato.',
      );
    }
  }

  private async initialize(): Promise<void> {
    const revision = this.diaryRevision;
    try {
      const user = await this.accountService.getCurrentUser();
      if (revision !== this.diaryRevision) {
        return;
      }
      if (user?.emailVerified) {
        await this.activateAccount(user);
      } else {
        this.accountMode.set('login');
        this.authMode.set('loading');
      }
    } catch (error) {
      if (revision !== this.diaryRevision) {
        return;
      }
      this.accountMode.set('login');
      this.authMode.set('loading');
      this.accountError.set(
        error instanceof Error ? error.message : 'Impossibile verificare la sessione account.',
      );
    }
  }

  private async initializeLocalProfiles(): Promise<void> {
    try {
      const profiles = this.profileService.listProfiles();
      this.profiles.set(profiles);
      if (profiles.length === 1) {
        this.activateProfile(profiles[0]);
      } else {
        this.authMode.set('profiles');
      }
    } catch (error) {
      this.authMode.set('unavailable');
      this.authError.set(
        error instanceof Error
          ? error.message
          : 'Impossibile leggere la configurazione del diario.',
      );
    }
  }

  private async activateAccount(user: AccountUser): Promise<void> {
    this.clearPrivateDiary();
    if (!user.emailVerified) {
      this.accountEmailInput.set(user.email);
      this.accountOtpInput.set('');
      this.accountMode.set('verify-email');
      this.accountStatus.set('Verifica l’indirizzo email prima di accedere al diario.');
      return;
    }
    this.vault.lock();
    this.storageService.close();
    this.audioClipRepository.close();
    this.audioRecordingService.useSaveHandler((clip) => this.neonAudioRepository.save(clip));
    this.activeProfile.set(null);
    this.accountUser.set(user);
    this.accountEmailInput.set(user.email);
    this.accountPasswordInput.set('');
    this.accountPasswordConfirmation.set('');
    this.accountError.set('');
    this.accountMode.set('signed-in');
    this.authMode.set('unlocked');
    this.resetInactivityTimer();
    const revision = this.diaryRevision;
    try {
      await this.loadPrivateDiary();
    } catch (error) {
      if (revision === this.diaryRevision) {
        this.storageError.set(
          error instanceof Error ? error.message : 'Impossibile caricare il diario dell’account.',
        );
      }
    }
  }

  private activateProfile(profile: LocalDiaryProfile): void {
    this.clearPrivateDiary();
    try {
      this.accountMode.set('local');
      this.accountUser.set(null);
      this.audioRecordingService.useSaveHandler();
      this.vault.useProfile(profile.id);
      this.storageService.useProfile(profile.id);
      this.audioClipRepository.useProfile(profile.id);
      this.activeProfile.set(profile);
      this.authError.set('');
      this.authStatus.set('');
      this.authMode.set(this.vault.isConfigured() ? 'locked' : 'setup');
    } catch (error) {
      this.activeProfile.set(profile);
      this.authMode.set('unavailable');
      this.authError.set(
        error instanceof Error ? error.message : 'Impossibile aprire il profilo locale.',
      );
    }
  }

  /** Archivio privato del diario aperto: vale per piantina e palazzina. */
  private diaryScope(): HomePlanScope {
    if (this.accountMode() === 'signed-in') {
      return {
        id: `account:${this.accountUser()?.id ?? 'sconosciuto'}`,
        encrypted: false,
        remote: true,
      };
    }
    return { id: `local:${this.activeProfile()?.id ?? 'legacy'}`, encrypted: true };
  }

  private planScope(): PlanScope {
    const scope = this.diaryScope();
    return scope.encrypted
      ? {
          id: scope.id,
          cipher: {
            encrypt: (bytes) => this.vault.encryptBytes(bytes),
            decrypt: (payload) => this.vault.decryptBytes(payload),
          },
        }
      : { id: scope.id };
  }

  private async loadPrivateDiary(): Promise<boolean> {
    const revision = this.diaryRevision;
    const cloudAccount = this.accountMode() === 'signed-in';
    this.loadingEvents.set(true);
    try {
      const initialEvents = cloudAccount
        ? await this.neonDiary.loadEvents()
        : await this.storageService.loadEvents();
      if (revision !== this.diaryRevision) {
        return false;
      }
      if (!cloudAccount) {
        await this.audioClipRepository.encryptLegacyRecords();
      }
      if (revision !== this.diaryRevision) {
        return false;
      }
      this.events.set(initialEvents);
      this.selectedEventId.set(null);
      this.storageError.set('');
      void this.homePlans.open(this.diaryScope());
      this.mapContext.diaryScope.set(this.diaryScope());
      return revision === this.diaryRevision;
    } catch (error) {
      if (revision !== this.diaryRevision) {
        return false;
      }
      throw error;
    } finally {
      if (revision === this.diaryRevision) {
        this.loadingEvents.set(false);
      }
    }
  }

  private clearPrivateDiary(): void {
    this.diaryRevision += 1;
    this.audioRequestId += 1;
    this.homePlans.close();
    this.mapContext.diaryScope.set(null);
    this.revokeAudioUrls();
    this.events.set([]);
    this.audioClips.set([]);
    this.selectedEventId.set(null);
    this.lastFocusedRowId = null;
    this.editingEventId.set(null);
    this.correctionReason.set('');
    this.intensityUnreported.set(false);
    this.effectsUnreported.set(false);
    this.draft.set(createEmptyDraft());
    this.autoRoom.set('');
    this.gridState.clearAll();
    this.showForm.set(false);
    this.pendingAppendImport.set(null);
    this.recoveryCode.set('');
    this.recoveryCodeSaved.set(false);
    this.recoveryNotice.set('');
    this.recoveryMode.set(false);
    this.recoveryKeyInput.set('');
    this.recoveryPassword.set('');
    this.recoveryPasswordConfirmation.set('');
    this.importStatus.set('');
    this.audioError.set('');
    this.audioStatus.set('');
    this.storageError.set('');
    this.authStatus.set('');
    this.loadingEvents.set(false);
  }

  private async loadAudioForEvent(eventId: string): Promise<void> {
    const revision = this.diaryRevision;
    const requestId = ++this.audioRequestId;
    this.revokeAudioUrls();
    this.audioClips.set([]);
    try {
      const clips = await this.listClipsByEvent(eventId);
      if (
        revision !== this.diaryRevision ||
        requestId !== this.audioRequestId ||
        this.selectedEventId() !== eventId
      ) {
        return;
      }
      const urls: Record<string, string> = {};
      for (const clip of clips) {
        urls[clip.id] = URL.createObjectURL(clip.blob);
      }
      this.audioUrls.set(urls);
      this.audioClips.set(clips);
    } catch (error) {
      if (
        revision === this.diaryRevision &&
        requestId === this.audioRequestId &&
        this.selectedEventId() === eventId
      ) {
        this.audioError.set(formatRecordingError(error));
      }
    }
  }

  private async saveEventsForActiveDiary(events: NoiseEvent[]): Promise<void> {
    if (this.accountMode() === 'signed-in') {
      await this.neonDiary.saveEvents(events);
    } else {
      await this.storageService.saveEvents(events);
    }
  }

  private async saveEventsAndClipsForActiveDiary(
    events: NoiseEvent[],
    clips: AudioClip[],
    replaceAudio = false,
  ): Promise<void> {
    if (this.accountMode() === 'signed-in') {
      await this.neonDiary.saveEventsAndClips(events, clips, replaceAudio);
    } else {
      await this.storageService.saveEventsAndClips(events, clips, replaceAudio);
    }
  }

  private async listClipsByEvent(eventId: string): Promise<AudioClip[]> {
    return this.accountMode() === 'signed-in'
      ? this.neonAudioRepository.listByEvent(eventId)
      : this.audioClipRepository.listByEvent(eventId);
  }

  private async getClipsByIds(ids: string[]): Promise<AudioClip[]> {
    return this.accountMode() === 'signed-in'
      ? this.neonAudioRepository.getByIds(ids)
      : this.audioClipRepository.getByIds(ids);
  }

  private async deleteClip(id: string): Promise<void> {
    if (this.accountMode() === 'signed-in') {
      await this.neonAudioRepository.delete(id);
    } else {
      await this.audioClipRepository.delete(id);
    }
  }

  private async addClipToEvent(clip: AudioClip): Promise<void> {
    const event = this.events().find((item) => item.id === clip.eventId);
    if (!event) {
      return;
    }

    const updatedEvent = {
      ...event,
      attachmentIds: [...new Set([...event.attachmentIds, clip.id])],
      backgroundRecordingId: clip.kind === 'background' ? clip.id : event.backgroundRecordingId,
      updatedAt: new Date().toISOString(),
    };
    const updatedEvents = this.events().map((item) => (item.id === event.id ? updatedEvent : item));
    await this.saveEventsForActiveDiary(updatedEvents);
    this.events.set(updatedEvents);
  }

  private revokeAudioUrl(clipId: string): void {
    const url = this.audioUrls()[clipId];
    if (url) {
      URL.revokeObjectURL(url);
      this.audioUrls.update((current) => {
        const { [clipId]: _removed, ...remaining } = current;
        return remaining;
      });
    }
  }

  private revokeAudioUrls(): void {
    for (const url of Object.values(this.audioUrls())) {
      URL.revokeObjectURL(url);
    }
    this.audioUrls.set({});
  }
}
