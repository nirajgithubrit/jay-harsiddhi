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

const PROFILE_CATEGORY = 'Profile';
const GLASS_CATEGORY = 'Glass';
const HARDWARE_CATEGORY = 'Hardware';

const PURCHASE_CATEGORY_ORDER = [PROFILE_CATEGORY, GLASS_CATEGORY, HARDWARE_CATEGORY];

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
  purchaseCategories: { id: string; name: string }[] = [];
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
      categoryId: ['', Validators.required],
      categoryName: [''],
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

    this.billForm.get('gstAmount')?.valueChanges.subscribe(() => this.recalcGrandTotal());
    this.billForm.get('roundOff')?.valueChanges.subscribe(() => this.recalcGrandTotal());
    this.billForm.get('brandId')?.valueChanges.subscribe(() => this.onBillCompanyChange());

    this.itemModalForm.get('categoryId')?.valueChanges.subscribe(() => this.onModalCategoryChange());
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

  get filteredModalMaterials(): any[] {
    const categoryId = this.itemModalForm.get('categoryId')?.value;
    if (!categoryId) return [];
    return this.materials.filter((m) => this.sameId(m.categoryId, categoryId));
  }

  get modalQtyLabel(): string {
    return this.isGlassCategory(this.itemModalForm.get('categoryName')?.value)
      ? 'Sq.Ft.'
      : 'Qty';
  }

  get isModalUnitReadonly(): boolean {
    return true;
  }

  todayString(): string {
    return new Date().toISOString().split('T')[0];
  }

  dateForInput(date: string | Date): string {
    return new Date(date).toISOString().split('T')[0];
  }

  isGlassCategory(categoryName?: string): boolean {
    return categoryName === GLASS_CATEGORY;
  }

  isProfileCategory(categoryName?: string): boolean {
    return categoryName === PROFILE_CATEGORY;
  }

  isHardwareCategory(categoryName?: string): boolean {
    return categoryName === HARDWARE_CATEGORY;
  }

  normalizeId(id: any): string {
    if (id == null || id === '') return '';
    return String(id);
  }

  sameId(a: any, b: any): boolean {
    return this.normalizeId(a) === this.normalizeId(b);
  }

  loadBrands(): void {
    this.purchaseService.getBrands().subscribe((res) => {
      this.brands = res;
      if (!this.isEditMode) {
        const blandox = res.find((b) => b.name?.toLowerCase() === 'blandox');
        if (blandox) {
          this.billForm.get('brandId')?.setValue(blandox._id, { emitEvent: true });
        } else {
          this.loadMaterials();
        }
      }
    });
  }

  loadMaterials(): void {
    const brandId = this.billForm.get('brandId')?.value;
    if (!brandId) {
      this.materials = [];
      this.purchaseCategories = [];
      return;
    }

    this.purchaseService.getMaterials(brandId).subscribe((res) => {
      this.materials = res;
      this.buildPurchaseCategories();
      this.refreshModalProductSelection();
    });
  }

  loadMaterialsAsync(): Promise<void> {
    const brandId = this.billForm.get('brandId')?.value;
    if (!brandId) {
      this.materials = [];
      this.purchaseCategories = [];
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      this.purchaseService.getMaterials(brandId).subscribe((res) => {
        this.materials = res;
        this.buildPurchaseCategories();
        this.refreshModalProductSelection();
        resolve();
      });
    });
  }

  buildPurchaseCategories(): void {
    const seen = new Map<string, string>();
    for (const m of this.materials) {
      const id = this.normalizeId(m.categoryId);
      if (id && m.categoryName && !seen.has(id)) {
        seen.set(id, m.categoryName);
      }
    }
    this.purchaseCategories = Array.from(seen.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => {
        const ai = PURCHASE_CATEGORY_ORDER.indexOf(a.name);
        const bi = PURCHASE_CATEGORY_ORDER.indexOf(b.name);
        return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
      });
  }

  onBillCompanyChange(): void {
    this.loadMaterials();
  }

  refreshModalProductSelection(): void {
    if (!this.showItemModal) return;

    const materialId = this.itemModalForm.get('materialId')?.value;
    const categoryId = this.itemModalForm.get('categoryId')?.value;
    const stillValid = this.materials.some(
      (m) => this.sameId(m._id, materialId) && this.sameId(m.categoryId, categoryId),
    );

    if (!stillValid) {
      this.itemModalForm.patchValue({
        materialId: '',
        productName: '',
        qty: null,
        rate: null,
        amount: 0,
      }, { emitEvent: false });
    }
  }

  loadBill(id: string): void {
    this.purchaseService.getBillById(id).subscribe({
      next: async (bill) => {
        const brandId = bill.brandId?._id || bill.brandId;
        this.billForm.patchValue({
          date: this.dateForInput(bill.date),
          brandId,
          referenceBillNumber: bill.referenceBillNumber || '',
          gstAmount: bill.gstAmount ?? 0,
          roundOff: bill.roundOff ?? 0,
        });
        this.billForm.get('invoiceNumber')?.setValue(bill.invoiceNumber);

        await this.loadMaterialsAsync();

        while (this.lineItems.length) {
          this.lineItems.removeAt(0);
        }

        for (const item of bill.lineItems || []) {
          const materialId = item.materialId?._id || item.materialId || '';
          this.lineItems.push(this.buildLineItem({
            materialId,
            productName: item.productName || '',
            categoryId: item.categoryId?._id || item.categoryId || '',
            categoryName: item.categoryName || this.inferCategoryName(materialId, item.unit),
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

  inferCategoryName(materialId: string, unit?: string): string {
    const material = this.materials.find((m) => this.sameId(m._id, materialId));
    if (material?.categoryName) return material.categoryName;
    if (unit === 'Sq.Ft.') return GLASS_CATEGORY;
    return PROFILE_CATEGORY;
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
    categoryId?: string;
    categoryName?: string;
    qty: number;
    rate: number;
    unit: string;
    amount: number;
  }): FormGroup {
    return this.fb.group({
      materialId: [data.materialId],
      productName: [data.productName],
      categoryId: [data.categoryId || ''],
      categoryName: [data.categoryName || ''],
      qty: [data.qty],
      rate: [data.rate],
      unit: [data.unit],
      amount: [data.amount],
    });
  }

  getDefaultCategory(): { id: string; name: string } | undefined {
    return (
      this.purchaseCategories.find((c) => c.name === PROFILE_CATEGORY) ||
      this.purchaseCategories[0]
    );
  }

  applyCategoryDefaults(categoryName: string): void {
    const unit = this.isGlassCategory(categoryName) ? 'Sq.Ft.' : 'Pcs.';
    this.itemModalForm.patchValue({ unit }, { emitEvent: false });
  }

  getDefaultRateForMaterial(material: any): number {
    const companyRate = Number(material.companyRate) || 0;
    if (this.isGlassCategory(material.categoryName)) {
      if (companyRate > 0) return companyRate;
      return Number(material.pattiPrice) || 0;
    }
    if (companyRate > 0) return companyRate;
    return Number(material.pattiPrice) || 0;
  }

  resetItemForm(): void {
    const defaultCategory = this.getDefaultCategory();
    this.itemModalForm.reset({
      categoryId: this.normalizeId(defaultCategory?.id) || '',
      categoryName: defaultCategory?.name || '',
      materialId: '',
      productName: '',
      qty: null,
      rate: null,
      unit: defaultCategory && this.isGlassCategory(defaultCategory.name) ? 'Sq.Ft.' : 'Pcs.',
      amount: 0,
    });
  }

  openItemModal(edit = false, index?: number): void {
    this.isEditItem = edit;
    this.editItemIndex = index;
    this.showItemModal = true;
    this.buildPurchaseCategories();

    if (edit && index !== undefined) {
      const item = this.lineItems.at(index).getRawValue();
      let categoryId = item.categoryId;
      let categoryName = item.categoryName;

      if (!categoryId && item.materialId) {
        const material = this.materials.find((m) => this.sameId(m._id, item.materialId));
        categoryId = material?.categoryId || '';
        categoryName = material?.categoryName || this.inferCategoryName(item.materialId, item.unit);
      }

      this.itemModalForm.patchValue({
        categoryId: this.normalizeId(categoryId),
        categoryName,
        materialId: this.normalizeId(item.materialId),
        productName: item.productName,
        qty: item.qty,
        rate: item.rate,
        unit: item.unit || 'Pcs.',
        amount: item.amount,
      }, { emitEvent: false });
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

  onModalCategoryChange(): void {
    const categoryId = this.normalizeId(this.itemModalForm.get('categoryId')?.value);
    const category = this.purchaseCategories.find((c) => this.sameId(c.id, categoryId));
    const categoryName = category?.name || '';

    this.itemModalForm.patchValue({
      categoryName,
      materialId: '',
      productName: '',
      qty: null,
      rate: null,
      amount: 0,
    }, { emitEvent: false });
    this.applyCategoryDefaults(categoryName);
  }

  onModalMaterialChange(): void {
    const materialId = this.itemModalForm.get('materialId')?.value;
    const material = this.materials.find((m) => this.sameId(m._id, materialId));
    if (material) {
      this.itemModalForm.patchValue({
        productName: material.name,
        rate: this.getDefaultRateForMaterial(material),
      }, { emitEvent: false });
      this.applyCategoryDefaults(material.categoryName);
    }
    this.recalcModalAmount();
  }

  recalcModalAmount(): void {
    const qty = Number(this.itemModalForm.get('qty')?.value) || 0;
    const rate = Number(this.itemModalForm.get('rate')?.value) || 0;
    this.itemModalForm.get('amount')?.setValue(qty * rate, { emitEvent: false });
  }

  saveItem(): void {
    if (!this.billForm.get('brandId')?.value) {
      alert('Please select a company first.');
      return;
    }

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
      categoryId: raw.categoryId,
      categoryName: raw.categoryName,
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
    const material = this.materials.find((m) => this.sameId(m._id, materialId));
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
