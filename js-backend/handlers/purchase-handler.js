const PurchaseBill = require("../db/purchase-bill");
const PurchaseCredit = require("../db/purchase-credit");
const PurchaseSequence = require("../db/purchase-sequence");
const Material = require("../db/material");
const Brand = require("../db/brand");
const Category = require("../db/category");
const {
  getFinancialYear,
  getInvoicePrefix,
  getFyDateRange,
} = require("../utils/financial-year");

async function getNextSequence(financialYear, type) {
  const field = type === "invoice" ? "lastInvoiceSeq" : "lastCreditSeq";
  const seq = await PurchaseSequence.findOneAndUpdate(
    { financialYear },
    { $inc: { [field]: 1 } },
    { new: true, upsert: true },
  );
  return seq[field];
}

async function previewNextInvoiceNumber(date) {
  const financialYear = getFinancialYear(date);
  const prefix = getInvoicePrefix(financialYear);
  const seq = await PurchaseSequence.findOne({ financialYear });
  const nextSeq = (seq?.lastInvoiceSeq || 0) + 1;
  return { invoiceNumber: `${prefix}${String(nextSeq).padStart(3, "0")}`, financialYear };
}

async function previewNextCreditDoc(date) {
  const financialYear = getFinancialYear(date);
  const seq = await PurchaseSequence.findOne({ financialYear });
  const nextSeq = (seq?.lastCreditSeq || 0) + 1;
  return { docNumber: `CR${String(nextSeq).padStart(3, "0")}`, financialYear };
}

async function getBrands() {
  const brands = await Brand.find().sort({ name: 1 });
  return brands.map((b) => b.toObject());
}

async function getMaterials() {
  const profileCategory = await Category.findOne({ name: "Profile" });
  if (!profileCategory) {
    return [];
  }

  const materials = await Material.find({ categoryId: profileCategory._id }).sort({ name: 1 });
  return materials.map((m) => ({
    _id: m._id,
    name: m.name,
    productCode: m.productCode || "",
    companyRate: m.companyRate ?? 0,
  }));
}

async function addBill(model, salesPersonId) {
  const date = new Date(model.date);
  const financialYear = getFinancialYear(date);
  const prefix = getInvoicePrefix(financialYear);
  const seq = await getNextSequence(financialYear, "invoice");
  const invoiceNumber = `${prefix}${String(seq).padStart(3, "0")}`;

  const bill = new PurchaseBill({
    ...model,
    date,
    invoiceNumber,
    financialYear,
    salesPersonId,
  });
  await bill.save();
  const saved = await PurchaseBill.findById(bill._id).populate("brandId", "name");
  return saved.toObject();
}

async function addCredit(model, salesPersonId) {
  const date = new Date(model.date);
  const financialYear = getFinancialYear(date);
  const seq = await getNextSequence(financialYear, "credit");
  const docNumber = `CR${String(seq).padStart(3, "0")}`;

  const credit = new PurchaseCredit({
    ...model,
    date,
    docNumber,
    financialYear,
    salesPersonId,
  });
  await credit.save();
  const saved = await PurchaseCredit.findById(credit._id).populate("brandId", "name");
  return saved.toObject();
}

async function getStatement(salesPersonId, filters = {}) {
  const { brandId, financialYear, reference } = filters;

  const billQuery = { salesPersonId };
  const creditQuery = { salesPersonId };

  if (brandId) {
    billQuery.brandId = brandId;
    creditQuery.brandId = brandId;
  }

  if (financialYear) {
    const { from, to } = getFyDateRange(financialYear);
    billQuery.date = { $gte: from, $lte: to };
    creditQuery.date = { $gte: from, $lte: to };
  }

  if (reference) {
    const refRegex = new RegExp(reference, "i");
    billQuery.$or = [
      { referenceBillNumber: refRegex },
      { invoiceNumber: refRegex },
    ];
  }

  const [bills, credits] = await Promise.all([
    PurchaseBill.find(billQuery).populate("brandId", "name").sort({ date: 1 }),
    PurchaseCredit.find(creditQuery).populate("brandId", "name").sort({ date: 1 }),
  ]);

  const rows = [];

  for (const bill of bills) {
    rows.push({
      billId: bill._id.toString(),
      date: bill.date,
      docNo: bill.invoiceNumber,
      accountName: bill.brandId?.name || "INVOICE",
      debitAmount: bill.grandTotal || 0,
      creditAmount: null,
      type: "debit",
    });
  }

  for (const credit of credits) {
    if (reference) continue;
    rows.push({
      creditId: credit._id.toString(),
      date: credit.date,
      docNo: credit.docNumber,
      accountName: credit.paymentMethod || "Cash A/C",
      debitAmount: null,
      creditAmount: credit.payAmount || 0,
      type: "credit",
    });
  }

  rows.sort((a, b) => new Date(a.date) - new Date(b.date));

  const totalDebit = rows.reduce((sum, r) => sum + (r.debitAmount || 0), 0);
  const totalCredit = rows.reduce((sum, r) => sum + (r.creditAmount || 0), 0);

  return {
    rows,
    totalDebit,
    totalCredit,
    closingBalance: totalDebit - totalCredit,
    financialYear: financialYear || null,
  };
}

async function getBillById(id, salesPersonId) {
  const bill = await PurchaseBill.findOne({ _id: id, salesPersonId }).populate(
    "brandId",
    "name",
  );
  if (!bill) return null;
  return bill.toObject();
}

async function updateBill(id, model, salesPersonId) {
  const date = new Date(model.date);
  const financialYear = getFinancialYear(date);
  const { invoiceNumber, salesPersonId: _sp, ...updateData } = model;
  const updated = await PurchaseBill.findOneAndUpdate(
    { _id: id, salesPersonId },
    {
      ...updateData,
      date,
      financialYear,
    },
    { new: true },
  ).populate("brandId", "name");
  if (!updated) return null;
  return updated.toObject();
}

async function getCreditById(id, salesPersonId) {
  const credit = await PurchaseCredit.findOne({ _id: id, salesPersonId }).populate(
    "brandId",
    "name",
  );
  if (!credit) return null;
  return credit.toObject();
}

async function updateCredit(id, model, salesPersonId) {
  const date = new Date(model.date);
  const financialYear = getFinancialYear(date);
  const { docNumber, salesPersonId: _sp, ...updateData } = model;
  const updated = await PurchaseCredit.findOneAndUpdate(
    { _id: id, salesPersonId },
    {
      ...updateData,
      date,
      financialYear,
    },
    { new: true },
  ).populate("brandId", "name");
  if (!updated) return null;
  return updated.toObject();
}

module.exports = {
  getBrands,
  getMaterials,
  previewNextInvoiceNumber,
  previewNextCreditDoc,
  addBill,
  addCredit,
  getStatement,
  getBillById,
  updateBill,
  getCreditById,
  updateCredit,
};
