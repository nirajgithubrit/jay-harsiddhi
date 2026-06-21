import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PwaUpdateService } from '../../services/pwa-update.service';

@Component({
  selector: 'app-pwa-update',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './pwa-update.component.html',
  styleUrl: './pwa-update.component.scss',
})
export class PwaUpdateComponent {
  constructor(readonly pwaUpdate: PwaUpdateService) {}

  applyUpdate(): void {
    this.pwaUpdate.applyUpdate();
  }

  dismiss(): void {
    this.pwaUpdate.dismiss();
  }
}
