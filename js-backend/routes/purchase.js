const express = require("express");
const {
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
} = require("../handlers/purchase-handler");

const router = express.Router();

router.get("/brands", async (req, res) => {
  const result = await getBrands();
  res.send(result);
});

router.get("/materials", async (req, res) => {
  const brandId = req.query.brandId || undefined;
  const result = await getMaterials(brandId);
  res.send(result);
});

router.get("/next-invoice-number", async (req, res) => {
  const date = req.query.date || new Date().toISOString();
  const result = await previewNextInvoiceNumber(date);
  res.send(result);
});

router.get("/next-credit-doc", async (req, res) => {
  const date = req.query.date || new Date().toISOString();
  const result = await previewNextCreditDoc(date);
  res.send(result);
});

router.post("/bill", async (req, res) => {
  const result = await addBill(req.body, req.user.email);
  res.send(result);
});

router.get("/bill/:id", async (req, res) => {
  const result = await getBillById(req.params.id, req.user.email);
  if (!result) {
    return res.status(404).send({ error: "Bill not found" });
  }
  res.send(result);
});

router.put("/bill/:id", async (req, res) => {
  const result = await updateBill(req.params.id, req.body, req.user.email);
  if (!result) {
    return res.status(404).send({ error: "Bill not found" });
  }
  res.send(result);
});

router.post("/credit", async (req, res) => {
  const result = await addCredit(req.body, req.user.email);
  res.send(result);
});

router.get("/credit/:id", async (req, res) => {
  const result = await getCreditById(req.params.id, req.user.email);
  if (!result) {
    return res.status(404).send({ error: "Credit not found" });
  }
  res.send(result);
});

router.put("/credit/:id", async (req, res) => {
  const result = await updateCredit(req.params.id, req.body, req.user.email);
  if (!result) {
    return res.status(404).send({ error: "Credit not found" });
  }
  res.send(result);
});

router.get("/statement", async (req, res) => {
  const { brandId, financialYear, reference } = req.query;
  const result = await getStatement(req.user.email, {
    brandId,
    financialYear,
    reference,
  });
  res.send(result);
});

module.exports = router;
