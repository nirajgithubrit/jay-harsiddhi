import { Injectable, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class PwaUpdateService {
  readonly updateAvailable = signal(false);
  private updating = false;

  constructor(private swUpdate: SwUpdate) {
    if (!this.swUpdate.isEnabled) {
      return;
    }

    this.swUpdate.versionUpdates
      .pipe(filter((evt): evt is VersionReadyEvent => evt.type === 'VERSION_READY'))
      .subscribe(() => this.updateAvailable.set(true));

    this.checkForUpdate();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.checkForUpdate();
      }
    });

    setInterval(() => this.checkForUpdate(), 30 * 60 * 1000);
  }

  checkForUpdate(): void {
    if (!this.swUpdate.isEnabled) {
      return;
    }

    this.swUpdate.checkForUpdate().catch(() => {
      // Ignore network errors during background checks
    });
  }

  dismiss(): void {
    this.updateAvailable.set(false);
  }

  async applyUpdate(): Promise<void> {
    if (!this.swUpdate.isEnabled || this.updating) {
      return;
    }

    this.updating = true;

    try {
      await this.swUpdate.activateUpdate();
      document.location.reload();
    } catch {
      this.updating = false;
    }
  }
}
