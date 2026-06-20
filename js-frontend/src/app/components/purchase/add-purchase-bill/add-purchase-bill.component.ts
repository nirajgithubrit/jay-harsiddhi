import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HeaderComponent } from '../../customer/header/header.component';
import { PurchaseService } from '../../../services/purchase.service';

@Component({
  selector: 'app-add-purchase-bill',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, HeaderComponent, RouterLink],
  templateUrl: './add-purchase-bill.component.html',
  styleUrl: './add-purchase-bill.component.scss',
})
export class AddPurchaseBillComponent implements OnInit {
  billForm: FormGroup;
  itemModalForm: FormGroup;
  brands: any[] = [];
  materials: any[] = [];
  isEditMode = false;
  billId?: string;

  showItemModal = false;
  isEditItem = false;
  editItemIndex?: number;

  constructor(
    private fb: FormBuilder,
    private purchaseService: PurchaseService,
    private router: Router,
    private activatedRoute: ActivatedRoute,
  ) {
    this.billForm = this.fb.group({
      date: [this.todayString(), Validators.required],
      brandId: ['', Validators.required],
      invoiceNumber: [{ value: '', disabled: true }],
      referenceBillNumber: [''],
      lineItems: this.fb.array([]),
      totalQty: [{ value: 0, disabled: true }],
      basicAmount: [{ value: 0, disabled: true }],
      gstAmount: [0],
      roundOff: [0],
      grandTotal: [{ value: 0, disabled: true }],
    });

    this.itemModalForm = this.fb.group({
      materialId: ['', Validators.required],
      productName: [''],
      qty: [null, [Validators.required, Validators.min(0.01)]],
      rate: [null, [Validators.required, Validators.min(0)]],
      unit: ['Pcs.'],
      amount: [{ value: 0, disabled: true }],
    });
  }

  ngOnInit(): void {
    this.billId = this.activatedRoute.snapshot.params['id'];
    this.isEditMode = !!this.billId;

    this.loadBrands();
    this.loadMaterials();

    this.billForm.get('gstAmount')?.valueChanges.subscribe(() => this.recalcGrandTotal());
    this.billForm.get('roundOff')?.valueChanges.subscribe(() => this.recalcGrandTotal());

    this.itemModalForm.get('materialId')?.valueChanges.subscribe(() => this.onModalMaterialChange());
    this.itemModalForm.get('qty')?.valueChanges.subscribe(() => this.recalcModalAmount());
    this.itemModalForm.get('rate')?.valueChanges.subscribe(() => this.recalcModalAmount());

    if (this.isEditMode && this.billId) {
      this.loadBill(this.billId);
    } else {
      this.refreshInvoiceNumber();
    }
  }

  get lineItems(): FormArray {
    return this.billForm.get('lineItems') as FormArray;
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
          this.billForm.get('brandId')?.setValue(blandox._id);
        }
      }
    });
  }

  loadMaterials(): void {
    this.purchaseService.getMaterials().subscribe((res) => {
      this.materials = res;
    });
  }

  loadBill(id: string): void {
    this.purchaseService.getBillById(id).subscribe({
      next: (bill) => {
        const brandId = bill.brandId?._id || bill.brandId;
        this.billForm.patchValue({
          date: this.dateForInput(bill.date),
          brandId,
          referenceBillNumber: bill.referenceBillNumber || '',
          gstAmount: bill.gstAmount ?? 0,
          roundOff: bill.roundOff ?? 0,
        });
        this.billForm.get('invoiceNumber')?.setValue(bill.invoiceNumber);

        while (this.lineItems.length) {
          this.lineItems.removeAt(0);
        }

        for (const item of bill.lineItems || []) {
          this.lineItems.push(this.buildLineItem({
            materialId: item.materialId?._id || item.materialId || '',
            productName: item.productName || '',
            qty: item.qty ?? 0,
            rate: item.rate ?? 0,
            unit: item.unit || 'Pcs.',
            amount: item.amount ?? 0,
          }));
        }

        this.recalcTotals();
      },
      error: () => {
        alert('Bill not found.');
        this.router.navigate(['/purchase']);
      },
    });
  }

  refreshInvoiceNumber(): void {
    const date = this.billForm.get('date')?.value;
    if (!date) return;
    this.purchaseService.getNextInvoiceNumber(date).subscribe((res) => {
      this.billForm.get('invoiceNumber')?.setValue(res.invoiceNumber);
    });
  }

  onDateChange(): void {
    if (!this.isEditMode) {
      this.refreshInvoiceNumber();
    }
  }

  buildLineItem(data: {
    materialId: string;
    productName: string;
    qty: number;
    rate: number;
    unit: string;
    amount: number;
  }): FormGroup {
    return this.fb.group({
      materialId: [data.materialId],
      productName: [data.productName],
      qty: [data.qty],
      rate: [data.rate],
      unit: [data.unit],
      amount: [data.amount],
    });
  }

  resetItemForm(): void {
    this.itemModalForm.reset({
      materialId: '',
      productName: '',
      qty: null,
      rate: null,
      unit: 'Pcs.',
      amount: 0,
    });
  }

  openItemModal(edit = false, index?: number): void {
    this.isEditItem = edit;
    this.editItemIndex = index;
    this.showItemModal = true;

    if (edit && index !== undefined) {
      const item = this.lineItems.at(index).getRawValue();
      this.itemModalForm.patchValue({
        materialId: item.materialId,
        productName: item.productName,
        qty: item.qty,
        rate: item.rate,
        unit: item.unit || 'Pcs.',
        amount: item.amount,
      });
    } else {
      this.resetItemForm();
    }
  }

  closeItemModal(): void {
    this.showItemModal = false;
    this.isEditItem = false;
    this.editItemIndex = undefined;
    this.resetItemForm();
  }

  onModalMaterialChange(): void {
    const materialId = this.itemModalForm.get('materialId')?.value;
    const material = this.materials.find((m) => m._id === materialId);
    if (material) {
      this.itemModalForm.get('productName')?.setValue(material.name);
      if (material.companyRate != null && material.companyRate !== '') {
        this.itemModalForm.get('rate')?.setValue(Number(material.companyRate) || 0);
      }
    }
    this.recalcModalAmount();
  }

  recalcModalAmount(): void {
    const qty = Number(this.itemModalForm.get('qty')?.value) || 0;
    const rate = Number(this.itemModalForm.get('rate')?.value) || 0;
    this.itemModalForm.get('amount')?.setValue(qty * rate, { emitEvent: false });
  }

  saveItem(): void {
    if (this.itemModalForm.invalid) {
      this.itemModalForm.markAllAsTouched();
      return;
    }

    const raw = this.itemModalForm.getRawValue();
    const qty = Number(raw.qty);
    const rate = Number(raw.rate);
    const itemData = {
      materialId: raw.materialId,
      productName: raw.productName,
      qty,
      rate,
      unit: raw.unit || 'Pcs.',
      amount: qty * rate,
    };

    if (this.isEditItem && this.editItemIndex !== undefined) {
      this.lineItems.at(this.editItemIndex).patchValue(itemData);
    } else {
      this.lineItems.push(this.buildLineItem(itemData));
    }

    this.recalcTotals();
    this.closeItemModal();
  }

  removeLineItem(index: number): void {
    this.lineItems.removeAt(index);
    this.recalcTotals();
  }

  recalcTotals(): void {
    let totalQty = 0;
    let basicAmount = 0;
    for (const ctrl of this.lineItems.controls) {
      totalQty += Number(ctrl.get('qty')?.value) || 0;
      basicAmount += Number(ctrl.get('amount')?.value) || 0;
    }
    this.billForm.get('totalQty')?.setValue(totalQty);
    this.billForm.get('basicAmount')?.setValue(basicAmount);
    this.recalcGrandTotal();
  }

  recalcGrandTotal(): void {
    const basic = Number(this.billForm.get('basicAmount')?.value) || 0;
    const gst = Number(this.billForm.get('gstAmount')?.value) || 0;
    const roundOff = Number(this.billForm.get('roundOff')?.value) || 0;
    this.billForm.get('grandTotal')?.setValue(basic + gst + roundOff, { emitEvent: false });
  }

  getMaterialLabel(material: any): string {
    if (material.productCode) {
      return `${material.name} (${material.productCode})`;
    }
    return material.name;
  }

  getItemProductName(item: AbstractControl): string {
    const name = item.get('productName')?.value;
    if (name) return name;
    const materialId = item.get('materialId')?.value;
    const material = this.materials.find((m) => m._id === materialId);
    return material ? this.getMaterialLabel(material) : '-';
  }

  formatAmount(value: number | null): string {
    if (value == null) return '0.00';
    return Number(value).toFixed(2);
  }

  submit(): void {
    if (this.lineItems.length === 0) {
      alert('Please add at least one item.');
      return;
    }

    if (this.billForm.invalid) {
      this.billForm.markAllAsTouched();
      return;
    }

    const raw = this.billForm.getRawValue();
    const payload = {
      ...raw,
      lineItems: raw.lineItems.map((item: any) => ({
        ...item,
        qty: Number(item.qty),
        rate: Number(item.rate),
        amount: Number(item.amount),
      })),
      totalQty: Number(raw.totalQty),
      basicAmount: Number(raw.basicAmount),
      gstAmount: Number(raw.gstAmount) || 0,
      roundOff: Number(raw.roundOff) || 0,
      grandTotal: Number(raw.grandTotal),
    };

    const request =
      this.isEditMode && this.billId
        ? this.purchaseService.updateBill(this.billId, payload)
        : this.purchaseService.addBill(payload);

    request.subscribe({
      next: () => {
        alert(this.isEditMode ? 'Bill updated successfully!' : 'Bill added successfully!');
        this.router.navigate(['/purchase']);
      },
      error: () =>
        alert(this.isEditMode ? 'Failed to update bill.' : 'Failed to add bill. Please try again.'),
    });
  }
}
