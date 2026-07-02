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
  getPreviousFinancialYear,
} = require("../utils/financial-year");

async function getNextSequence(financialYear, type) {
  await syncSequence(financialYear);
  const field = type === "invoice" ? "lastInvoiceSeq" : "lastCreditSeq";
  const seq = await PurchaseSequence.findOneAndUpdate(
    { financialYear },
    { $inc: { [field]: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: { financialYear } },
  );
  return seq[field];
}

async function getMaxCreditSeqFromDb(financialYear) {
  const credits = await PurchaseCredit.find({ financialYear }).select("docNumber");
  let max = 0;
  for (const credit of credits) {
    const match = String(credit.docNumber || "").match(/^CR(\d+)$/i);
    if (match) {
      max = Math.max(max, parseInt(match[1], 10));
    }
  }
  return max;
}

async function getMaxInvoiceSeqFromDb(financialYear) {
  const prefix = getInvoicePrefix(financialYear);
  const bills = await PurchaseBill.find({ financialYear }).select("invoiceNumber");
  let max = 0;
  for (const bill of bills) {
    const invoiceNumber = String(bill.invoiceNumber || "");
    if (!invoiceNumber.startsWith(prefix)) continue;
    const suffix = invoiceNumber.slice(prefix.length);
    const num = parseInt(suffix, 10);
    if (!isNaN(num)) {
      max = Math.max(max, num);
    }
  }
  return max;
}

async function syncSequence(financialYear) {
  const [maxCredit, maxInvoice] = await Promise.all([
    getMaxCreditSeqFromDb(financialYear),
    getMaxInvoiceSeqFromDb(financialYear),
  ]);

  await PurchaseSequence.findOneAndUpdate(
    { financialYear },
    { $max: { lastCreditSeq: maxCredit, lastInvoiceSeq: maxInvoice } },
    { upsert: true, setDefaultsOnInsert: { financialYear } },
  );
}

async function previewNextInvoiceNumber(date) {
  const financialYear = getFinancialYear(date);
  await syncSequence(financialYear);
  const prefix = getInvoicePrefix(financialYear);
  const seq = await PurchaseSequence.findOne({ financialYear });
  const nextSeq = (seq?.lastInvoiceSeq || 0) + 1;
  return { invoiceNumber: `${prefix}${String(nextSeq).padStart(3, "0")}`, financialYear };
}

async function previewNextCreditDoc(date) {
  const financialYear = getFinancialYear(date);
  await syncSequence(financialYear);
  const seq = await PurchaseSequence.findOne({ financialYear });
  const nextSeq = (seq?.lastCreditSeq || 0) + 1;
  return { docNumber: `CR${String(nextSeq).padStart(3, "0")}`, financialYear };
}

async function getBrands() {
  const brands = await Brand.find().sort({ name: 1 });
  return brands.map((b) => b.toObject());
}

async function getMaterials(brandId) {
  const allowedCategories = ["Profile", "Glass", "Hardware"];
  const categories = await Category.find({ name: { $in: allowedCategories } });
  if (!categories.length) {
    return [];
  }

  const categoryMap = Object.fromEntries(
    categories.map((c) => [c._id.toString(), c.name]),
  );
  const categoryIds = categories.map((c) => c._id);

  const query = { categoryId: { $in: categoryIds } };
  if (brandId) {
    query.brandId = brandId;
  }

  const materials = await Material.find(query).sort({ name: 1 });
  return materials.map((m) => ({
    _id: m._id,
    name: m.name,
    productCode: m.productCode || "",
    brandId: m.brandId,
    categoryId: m.categoryId,
    categoryName: categoryMap[m.categoryId?.toString()] || "",
    companyRate: m.companyRate ?? 0,
    pattiPrice: m.pattiPrice ?? 0,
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

async function getOpeningBalanceRows(salesPersonId, financialYear, brandId) {
  const priorYear = getPreviousFinancialYear(financialYear);
  const { from, to } = getFyDateRange(priorYear);

  const billQuery = { salesPersonId, date: { $gte: from, $lte: to } };
  const creditQuery = { salesPersonId, date: { $gte: from, $lte: to } };

  if (brandId) {
    billQuery.brandId = brandId;
    creditQuery.brandId = brandId;
  }

  const [bills, credits] = await Promise.all([
    PurchaseBill.find(billQuery).populate("brandId", "name"),
    PurchaseCredit.find(creditQuery).populate("brandId", "name"),
  ]);

  const byBrand = new Map();

  const ensureBrand = (brand) => {
    const id = brand?._id?.toString() || brand?.toString() || "unknown";
    const name = brand?.name || "Unknown";
    if (!byBrand.has(id)) {
      byBrand.set(id, { accountName: name, debit: 0, credit: 0 });
    }
    return byBrand.get(id);
  };

  for (const bill of bills) {
    const entry = ensureBrand(bill.brandId);
    entry.debit += bill.grandTotal || 0;
  }

  for (const credit of credits) {
    const entry = ensureBrand(credit.brandId);
    entry.credit += credit.payAmount || 0;
  }

  const rows = [];
  for (const [, data] of byBrand) {
    const closing = data.debit - data.credit;
    if (closing === 0) continue;

    rows.push({
      type: "opening",
      dateLabel: priorYear,
      docNo: "-",
      accountName: data.accountName,
      debitAmount: closing > 0 ? closing : null,
      creditAmount: closing < 0 ? Math.abs(closing) : null,
    });
  }

  rows.sort((a, b) => a.accountName.localeCompare(b.accountName));
  return rows;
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

  let openingRows = [];
  if (financialYear && !reference) {
    openingRows = await getOpeningBalanceRows(salesPersonId, financialYear, brandId);
  }

  const allRows = [...openingRows, ...rows];

  const totalDebit = allRows.reduce((sum, r) => sum + (r.debitAmount || 0), 0);
  const totalCredit = allRows.reduce((sum, r) => sum + (r.creditAmount || 0), 0);

  return {
    rows: allRows,
    totalDebit,
    totalCredit,
    closingBalance: totalDebit - totalCredit,
    financialYear: financialYear || null,
    priorFinancialYear: financialYear ? getPreviousFinancialYear(financialYear) : null,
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
