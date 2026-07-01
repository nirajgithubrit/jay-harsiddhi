const mongoose = require("mongoose");

const lineItemSchema = new mongoose.Schema({
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: "materials" },
  productName: String,
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "categories" },
  categoryName: String,
  qty: Number,
  rate: Number,
  unit: String,
  amount: Number,
});

const purchaseBillSchema = new mongoose.Schema(
  {
    date: Date,
    brandId: { type: mongoose.Schema.Types.ObjectId, ref: "brands" },
    invoiceNumber: String,
    referenceBillNumber: String,
    lineItems: [lineItemSchema],
    totalQty: Number,
    basicAmount: Number,
    gstAmount: Number,
    roundOff: Number,
    grandTotal: Number,
    financialYear: String,
    salesPersonId: String,
  },
  { timestamps: true },
);

const PurchaseBill = mongoose.model("purchase_bills", purchaseBillSchema);
module.exports = PurchaseBill;
