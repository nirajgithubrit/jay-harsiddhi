import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HeaderComponent } from '../../customer/header/header.component';
import { PurchaseService } from '../../../services/purchase.service';

@Component({
  selector: 'app-add-purchase-credit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, HeaderComponent, RouterLink],
  templateUrl: './add-purchase-credit.component.html',
  styleUrl: './add-purchase-credit.component.scss',
})
export class AddPurchaseCreditComponent implements OnInit {
  creditForm: FormGroup;
  brands: any[] = [];
  paymentMethods = ['Cash', 'Cheque', 'UPI', 'Bank Transfer'];
  isEditMode = false;
  creditId?: string;

  constructor(
    private fb: FormBuilder,
    private purchaseService: PurchaseService,
    private router: Router,
    private activatedRoute: ActivatedRoute,
  ) {
    this.creditForm = this.fb.group({
      date: [this.todayString(), Validators.required],
      paymentMethod: ['Cash', Validators.required],
      brandId: ['', Validators.required],
      payAmount: [0, [Validators.required, Validators.min(0.01)]],
      docNumber: [{ value: '', disabled: true }],
    });
  }

  ngOnInit(): void {
    this.creditId = this.activatedRoute.snapshot.params['id'];
    this.isEditMode = !!this.creditId;

    this.loadBrands();

    if (this.isEditMode && this.creditId) {
      this.loadCredit(this.creditId);
    } else {
      this.refreshDocNumber();
    }
  }

  todayString(): string {
    return new Date().toISOString().split('T')[0];
  }

  dateForInput(date: string | Date): string {
    return new Date(date).toISOString().split('T')[0];
  }

  loadBrands(): void {
    this.purchaseService.getBrands().subscribe((res) => {
      this.brands = res;
      if (!this.isEditMode) {
        const blandox = res.find((b) => b.name?.toLowerCase() === 'blandox');
        if (blandox) {
          this.creditForm.get('brandId')?.setValue(blandox._id);
        }
      }
    });
  }

  loadCredit(id: string): void {
    this.purchaseService.getCreditById(id).subscribe({
      next: (credit) => {
        const brandId = credit.brandId?._id || credit.brandId;
        this.creditForm.patchValue({
          date: this.dateForInput(credit.date),
          paymentMethod: credit.paymentMethod || 'Cash',
          brandId,
          payAmount: credit.payAmount ?? 0,
        });
        this.creditForm.get('docNumber')?.setValue(credit.docNumber);
      },
      error: () => {
        alert('Credit entry not found.');
        this.router.navigate(['/purchase']);
      },
    });
  }

  refreshDocNumber(): void {
    const date = this.creditForm.get('date')?.value;
    if (!date) return;
    this.purchaseService.getNextCreditDoc(date).subscribe((res) => {
      this.creditForm.get('docNumber')?.setValue(res.docNumber);
    });
  }

  onDateChange(): void {
    if (!this.isEditMode) {
      this.refreshDocNumber();
    }
  }

  submit(): void {
    if (this.creditForm.invalid) {
      this.creditForm.markAllAsTouched();
      return;
    }

    const payload = {
      ...this.creditForm.getRawValue(),
      payAmount: Number(this.creditForm.get('payAmount')?.value),
    };

    const request =
      this.isEditMode && this.creditId
        ? this.purchaseService.updateCredit(this.creditId, payload)
        : this.purchaseService.addCredit(payload);

    request.subscribe({
      next: () => {
        alert(this.isEditMode ? 'Credit updated successfully!' : 'Credit entry added successfully!');
        this.router.navigate(['/purchase']);
      },
      error: () =>
        alert(this.isEditMode ? 'Failed to update credit.' : 'Failed to add credit. Please try again.'),
    });
  }
}
