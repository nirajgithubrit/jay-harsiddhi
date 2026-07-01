import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HeaderComponent } from '../../customer/header/header.component';
import { PurchaseService, PurchaseStatement } from '../../../services/purchase.service';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';

(pdfMake as any).vfs = pdfFonts;

@Component({
  selector: 'app-purchase-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, HeaderComponent, RouterLink],
  templateUrl: './purchase-dashboard.component.html',
  styleUrl: './purchase-dashboard.component.scss',
})
export class PurchaseDashboardComponent implements OnInit {
  brands: any[] = [];
  financialYears: string[] = [];
  selectedBrandId = '';
  selectedFinancialYear = '';
  referenceSearch = '';
  statement: PurchaseStatement = {
    rows: [],
    totalDebit: 0,
    totalCredit: 0,
    closingBalance: 0,
    financialYear: null,
  };

  constructor(
    private purchaseService: PurchaseService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.financialYears = this.purchaseService.getFinancialYearOptions();
    this.selectedFinancialYear = this.purchaseService.getFinancialYear();
    this.loadBrands();
    this.loadStatement();
  }

  loadBrands(): void {
    this.purchaseService.getBrands().subscribe((res: any[]) => {
      this.brands = res;
    });
  }

  loadStatement(): void {
    this.purchaseService
      .getStatement({
        brandId: this.selectedBrandId || undefined,
        financialYear: this.selectedFinancialYear || undefined,
        reference: this.referenceSearch || undefined,
      })
      .subscribe((res: PurchaseStatement) => {
        this.statement = res;
      });
  }

  onFilterChange(): void {
    this.loadStatement();
  }

  onReferenceSearch(event: Event): void {
    this.referenceSearch = (event.target as HTMLInputElement).value;
    this.loadStatement();
  }

  getBrandName(): string {
    if (!this.selectedBrandId) return '';
    return this.brands.find((b) => b._id === this.selectedBrandId)?.name || '';
  }

  formatDate(row: { date?: string; dateLabel?: string }): string {
    if (row.dateLabel) return row.dateLabel;
    if (!row.date) return '';
    return this.purchaseService.formatDateDDMMYYYY(row.date);
  }

  formatAmount(amount: number | null): string {
    if (amount == null) return '';
    return '₹' + amount.toFixed(2);
  }

  goToAddBill(): void {
    this.router.navigate(['/purchase/add-bill']);
  }

  goToAddCredit(): void {
    this.router.navigate(['/purchase/add-credit']);
  }

  editBill(billId: string): void {
    this.router.navigate(['/purchase/edit-bill', billId]);
  }

  editCredit(creditId: string): void {
    this.router.navigate(['/purchase/edit-credit', creditId]);
  }

  async downloadPdf(): Promise<void> {
    const docDefinition = await this.purchaseService.generateStatementPdf(
      this.statement,
      this.selectedFinancialYear,
      this.getBrandName() || undefined,
    );
    const fileName = `purchase-statement-${this.selectedFinancialYear}.pdf`;
    pdfMake.createPdf(docDefinition).download(fileName);
  }
}
