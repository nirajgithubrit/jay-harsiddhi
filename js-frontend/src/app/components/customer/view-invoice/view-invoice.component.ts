import { Component, OnInit } from '@angular/core';
import { HeaderComponent } from '../header/header.component';
import { CustomerService } from '../../../services/customer.service';
import { ActivatedRoute, Router } from '@angular/router';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share';
import * as pdfjsLib from 'pdfjs-dist';
import { version } from 'pdfjs-dist'
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
(pdfjsLib as any).GlobalWorkerOptions.workerSrc =
  `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${version}/pdf.worker.min.js`

@Component({
  selector: 'app-view-invoice',
  standalone: true,
  imports: [HeaderComponent, CommonModule, FormsModule],
  templateUrl: './view-invoice.component.html',
  styleUrl: './view-invoice.component.scss'
})
export class ViewInvoiceComponent implements OnInit {

  imgSrc?: string
  customerId?: string
  pdfRef: any
  isWeb: string = Capacitor.getPlatform()

  customer: any
  materialDetails: any[] = []
  profileBrands: any[] = []
  selectedBrandId = ''

  constructor(private customerService: CustomerService,
    private activatedRoute: ActivatedRoute,
    private router: Router
  ) { }

  async ngOnInit() {
    (pdfMake as any).vfs = pdfFonts;

    this.customerId = this.activatedRoute.snapshot.params["id"]
    this.customer = await this.getCustomerDetail(this.customerId!)
    this.materialDetails = await this.loadMaterialDetails()
    await this.loadProfileBrands()
    await this.renderInvoice()
  }

  async loadMaterialDetails(): Promise<any[]> {
    let materials = this.customerService.getMaterialDetail()
    if (!materials?.length) {
      materials = await new Promise<any[]>((resolve) => {
        this.customerService.getAllMaterial().subscribe((res) => resolve(res as any[]))
      })
      this.customerService.sendMaterialDetail(materials)
    }
    return materials
  }

  async loadProfileBrands(): Promise<void> {
    const [brands, categories] = await Promise.all([
      new Promise<any[]>((resolve) => {
        this.customerService.getBrands().subscribe({
          next: (res) => resolve(res),
          error: () => resolve([]),
        })
      }),
      new Promise<any[]>((resolve) => {
        this.customerService.getAllItem('category').subscribe({
          next: (res) => resolve(res as any[]),
          error: () => resolve([]),
        })
      }),
    ])

    const profileCategoryId = categories.find((c) => c.name === 'Profile')?._id
    const profileBrandIds = new Set(
      this.materialDetails
        .filter((m) => m.categoryId === profileCategoryId)
        .map((m) => m.brandId?._id || m.brandId)
        .filter(Boolean),
    )

    this.profileBrands = brands
      .filter((b) => profileBrandIds.has(b._id))
      .sort((a, b) => a.name.localeCompare(b.name))

    const savedBrandId = this.customer?.profileBrandId
    if (savedBrandId && this.profileBrands.some((b) => b._id === savedBrandId)) {
      this.selectedBrandId = savedBrandId
      return
    }

    const blandox = this.profileBrands.find((b) => b.name?.toLowerCase() === 'blandox')
    this.selectedBrandId = blandox?._id || this.profileBrands[0]?._id || ''
  }

  get selectedBrandName(): string {
    return this.profileBrands.find((b) => b._id === this.selectedBrandId)?.name || 'Profile'
  }

  async onBrandChange(): Promise<void> {
    await this.renderInvoice()
  }

  async renderInvoice(): Promise<void> {
    const data = await this.customerService.getInvoiceDetails(
      this.customer.material,
      this.materialDetails,
      this.customer.other,
      this.selectedBrandId || undefined,
      this.selectedBrandName,
    )
    const docDefinition = await this.customerService.generateInvoice(
      this.customer,
      data.invoiceItems,
      data.grandTotal,
    )

    this.pdfRef = pdfMake.createPdf(docDefinition, pdfMake.tableLayouts, pdfMake.fonts, pdfMake.vfs)

    this.pdfRef.getDataUrl(async (res: any) => {
      const encodeData = res.replace('data:application/pdf;base64,', '');
      const pdfData = atob(encodeData);
      const pdf = await pdfjsLib.getDocument({ data: pdfData }).promise;
      this.imgSrc = await this.renderPage(pdf, 1);
    });
  }

  async renderPage(pdf: any, pageNumber: number): Promise<string> {
    return new Promise(async (resolve, reject) => {
      const page = await pdf.getPage(pageNumber);
      const scale = 3.0;
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

      const outputScale = window.devicePixelRatio || 2;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      ctx.scale(outputScale, outputScale);

      await page.render({ canvasContext: ctx, viewport }).promise;

      resolve(canvas.toDataURL('image/png', 1.0));
    });
  }

  async getCustomerDetail(id: string): Promise<any> {
    return new Promise((resolve, reject) => {
      this.customerService.getCustomerById(id).subscribe((res) => {
        resolve(res)
      })
    })
  }

  private async saveInvoiceProfileBrand(): Promise<void> {
    if (!this.customerId || !this.selectedBrandId) return

    const data = await this.customerService.getInvoiceDetails(
      this.customer.material,
      this.materialDetails,
      this.customer.other,
      this.selectedBrandId,
      this.selectedBrandName,
    )

    return new Promise<void>((resolve) => {
      this.customerService.saveInvoiceProfileBrand(this.customerId!, {
        profileBrandId: this.selectedBrandId,
        profileBrandName: this.selectedBrandName,
        amount: parseInt(data.grandTotal.toFixed(0)),
      }).subscribe({
        next: (res) => {
          this.customer = res
          resolve()
        },
        error: () => resolve(),
      })
    })
  }

  async printInvoice() {
    if (!this.pdfRef) return;

    await this.saveInvoiceProfileBrand()

    if (Capacitor.getPlatform() === 'web') {
      this.pdfRef.print();
      return;
    }

    this.pdfRef.getBase64(async (base64: string) => {
      const fileName = `Invoice_Print.pdf`;

      const savedFile = await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Cache,
      });

      await Share.share({
        title: 'Print Invoice',
        url: savedFile.uri,
      });
    });
  }

  async downloadInvoice() {
    if (!this.pdfRef) return;

    await this.saveInvoiceProfileBrand()

    if (Capacitor.getPlatform() === 'web') {
      this.pdfRef.download('Invoice.pdf');
      return;
    }

    this.pdfRef.getBase64(async (base64: string) => {
      const fileName = `Invoice_${Date.now()}.pdf`;

      const savedFile = await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Documents,
      });

      await Share.share({
        title: 'Invoice',
        text: 'Invoice PDF',
        url: savedFile.uri,
        dialogTitle: 'Open Invoice',
      });
    });

  }

  async back() {
    let index!: number
    this.customerService.getIndex.subscribe((res) => {
      index = res
      if ((index ?? 0) == 0) {
        this.router.navigate(['/'])
      } else if ((index ?? 0) == 1) {
        this.router.navigate(['/customer/view/', this.customerId!])
      }
    })
  }
}
