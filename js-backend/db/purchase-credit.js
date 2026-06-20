const mongoose = require("mongoose");

const purchaseCreditSchema = new mongoose.Schema(
  {
    date: Date,
    paymentMethod: String,
    brandId: { type: mongoose.Schema.Types.ObjectId, ref: "brands" },
    payAmount: Number,
    docNumber: String,
    financialYear: String,
    salesPersonId: String,
  },
  { timestamps: true },
);

const PurchaseCredit = mongoose.model("purchase_credits", purchaseCreditSchema);
module.exports = PurchaseCredit;
