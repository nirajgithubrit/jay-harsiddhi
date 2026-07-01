import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface LedgerRow {
  billId?: string;
  creditId?: string;
  date?: string;
  dateLabel?: string;
  docNo: string;
  accountName: string;
  debitAmount: number | null;
  creditAmount: number | null;
  type: string;
}

export interface PurchaseStatement {
  rows: LedgerRow[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  financialYear: string | null;
  priorFinancialYear?: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class PurchaseService {
  constructor(private http: HttpClient) {}

  getBrands(): Observable<any[]> {
    return this.http.get<any[]>(`${environment.apiUrl}/purchase/brands`);
  }

  getMaterials(brandId?: string): Observable<any[]> {
    let params = new HttpParams();
    if (brandId) {
      params = params.set('brandId', brandId);
    }
    return this.http.get<any[]>(`${environment.apiUrl}/purchase/materials`, { params });
  }

  getNextInvoiceNumber(date: string): Observable<{ invoiceNumber: string; financialYear: string }> {
    const params = new HttpParams().set('date', date);
    return this.http.get<{ invoiceNumber: string; financialYear: string }>(
      `${environment.apiUrl}/purchase/next-invoice-number`,
      { params },
    );
  }

  getNextCreditDoc(date: string): Observable<{ docNumber: string; financialYear: string }> {
    const params = new HttpParams().set('date', date);
    return this.http.get<{ docNumber: string; financialYear: string }>(
      `${environment.apiUrl}/purchase/next-credit-doc`,
      { params },
    );
  }

  addBill(data: any): Observable<any> {
    return this.http.post(`${environment.apiUrl}/purchase/bill`, data);
  }

  getBillById(id: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/purchase/bill/${id}`);
  }

  updateBill(id: string, data: any): Observable<any> {
    return this.http.put(`${environment.apiUrl}/purchase/bill/${id}`, data);
  }

  addCredit(data: any): Observable<any> {
    return this.http.post(`${environment.apiUrl}/purchase/credit`, data);
  }

  getCreditById(id: string): Observable<any> {
    return this.http.get(`${environment.apiUrl}/purchase/credit/${id}`);
  }

  updateCredit(id: string, data: any): Observable<any> {
    return this.http.put(`${environment.apiUrl}/purchase/credit/${id}`, data);
  }

  getStatement(filters: {
    brandId?: string;
    financialYear?: string;
    reference?: string;
  }): Observable<PurchaseStatement> {
    let params = new HttpParams();
    if (filters.brandId) params = params.set('brandId', filters.brandId);
    if (filters.financialYear) params = params.set('financialYear', filters.financialYear);
    if (filters.reference) params = params.set('reference', filters.reference);
    return this.http.get<PurchaseStatement>(`${environment.apiUrl}/purchase/statement`, { params });
  }

  getFinancialYear(date: Date = new Date()): string {
    const month = date.getMonth();
    const year = date.getFullYear();
    if (month >= 3) {
      return `${year}-${String(year + 1).slice(-2)}`;
    }
    return `${year - 1}-${String(year).slice(-2)}`;
  }

  getFinancialYearOptions(count = 6): string[] {
    const current = this.getFinancialYear();
    const [startYear] = current.split('-').map(Number);
    const options: string[] = [];
    for (let i = 0; i < count; i++) {
      options.push(`${startYear - i}-${String(startYear - i + 1).slice(-2)}`);
    }
    return options;
  }

  getFyDateRange(financialYear: string): { from: string; to: string } {
    const [startYear] = financialYear.split('-').map(Number);
    const from = `01/04/${String(startYear).slice(-2)}`;
    const to = `31/03/${String(startYear + 1).slice(-2)}`;
    return { from, to };
  }

  formatDateDDMMYYYY(date: string | Date): string {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  formatAmount(amount: number | null): string {
    if (amount == null) return '';
    return amount.toFixed(2);
  }

  async generateStatementPdf(
    statement: PurchaseStatement,
    financialYear: string,
    brandName?: string,
  ): Promise<any> {
    const { from, to } = this.getFyDateRange(financialYear);
    const fyLabel = financialYear.replace('-', '-').slice(2).replace('-', '-');
    const shortFy = `${financialYear.split('-')[0].slice(-2)}-${financialYear.split('-')[1]}`;

    const tableBody: any[] = [
      [
        { text: 'Date', bold: true },
        { text: 'Doc.No.', bold: true },
        { text: 'Account Name', bold: true },
        { text: 'Dr. Amount', bold: true, alignment: 'right' },
        { text: 'Cr. Amount', bold: true, alignment: 'right' },
      ],
    ];

    for (const row of statement.rows) {
      const dateText = row.dateLabel || this.formatDateDDMMYYYY(row.date!);
      tableBody.push([
        { text: dateText, noWrap: true },
        { text: row.docNo, noWrap: true },
        { text: row.accountName, noWrap: true },
        { text: row.debitAmount != null ? this.formatAmount(row.debitAmount) : '', alignment: 'right', noWrap: true },
        { text: row.creditAmount != null ? this.formatAmount(row.creditAmount) : '', alignment: 'right', noWrap: true },
      ]);
    }

    tableBody.push([
      { text: '*** TOTAL ***', colSpan: 3, bold: true },
      {},
      {},
      { text: this.formatAmount(statement.totalDebit), alignment: 'right', bold: true },
      { text: this.formatAmount(statement.totalCredit), alignment: 'right', bold: true },
    ]);

    return {
      pageSize: 'A4',
      pageMargins: [30, 30, 30, 30],
      content: [
        {
          text: shortFy,
          alignment: 'center',
          fontSize: 10,
          margin: [0, 0, 0, 4],
        },
        {
          columns: [
            { text: 'LEDGER ACCOUNT : JAY HARSIDDHI', bold: true, fontSize: 11 },
            { text: `PROFILE SURENDERNAGAR`, alignment: 'right', fontSize: 10 },
          ],
          margin: [0, 0, 0, 4],
        },
        {
          text: `From ${from}  To ${to}${brandName ? '  |  Company: ' + brandName : ''}`,
          fontSize: 9,
          margin: [0, 0, 0, 10],
        },
        {
          table: {
            headerRows: 1,
            widths: [82, 62, 95, 72, 72],
            body: tableBody,
          },
          layout: {
            hLineWidth: () => 0.5,
            vLineWidth: () => 0.5,
            hLineColor: () => '#000',
            vLineColor: () => '#000',
          },
        },
        {
          text: `Closing Balance  ${this.formatAmount(statement.closingBalance)}`,
          bold: true,
          alignment: 'right',
          margin: [0, 10, 0, 0],
          fontSize: 11,
        },
      ],
    };
  }
}
