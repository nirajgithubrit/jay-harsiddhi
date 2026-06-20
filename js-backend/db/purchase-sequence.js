const mongoose = require("mongoose");

const purchaseSequenceSchema = new mongoose.Schema({
  financialYear: { type: String, unique: true },
  lastInvoiceSeq: { type: Number, default: 0 },
  lastCreditSeq: { type: Number, default: 0 },
});

const PurchaseSequence = mongoose.model(
  "purchase_sequences",
  purchaseSequenceSchema,
);
module.exports = PurchaseSequence;
