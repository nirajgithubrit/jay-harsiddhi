import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FirstLetterPipe } from '../../../pipes/first-letter.pipe';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { filter } from 'rxjs';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FirstLetterPipe, RouterLink],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent {
  profileImage: any;
  menuOpen = false;
  isPurchasePortal = false;

  constructor(
    private router: Router,
    public authService: AuthService,
  ) {
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.updatePortal());

    this.updatePortal();
  }

  updatePortal(): void {
    this.isPurchasePortal = this.router.url.startsWith('/purchase');
  }

  get homeLink(): string {
    return this.isPurchasePortal ? '/purchase' : '/';
  }

  toggleMenu() {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu() {
    this.menuOpen = false;
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
