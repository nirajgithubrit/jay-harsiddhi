import { Component, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from './services/auth.service';
import { LoaderComponent } from './shared/loader/loader.component';
import { PwaUpdateComponent } from './shared/pwa-update/pwa-update.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, LoaderComponent, PwaUpdateComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit {
  title = 'js-frontend';
  constructor(
    private authService: AuthService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    const getToken = localStorage.getItem('accessToken');
    const url = this.router.url;

    if (!getToken) {
      if (!url.startsWith('/login') && !url.startsWith('/register')) {
        this.router.navigate(['/login']);
      }
      return;
    }

    if (this.authService.isAdmin()) {
      if (url === '/' || url === '/login' || url === '/register') {
        this.router.navigate(['/admin']);
      }
      return;
    }

    if (this.authService.isSalesPerson()) {
      if (url === '/login' || url === '/register') {
        this.router.navigate(['/']);
      }
      return;
    }

    if (url === '/login' || url === '/register' || url === '/') {
      this.router.navigate(['/account-pending']);
    }
  }
}
