function getFinancialYear(date) {
  const d = new Date(date);
  const month = d.getMonth();
  const year = d.getFullYear();
  if (month >= 3) {
    return `${year}-${String(year + 1).slice(-2)}`;
  }
  return `${year - 1}-${String(year).slice(-2)}`;
}

function getInvoicePrefix(financialYear) {
  const [startYear] = financialYear.split("-");
  const endYear = String(Number(startYear) + 1).slice(-2);
  return `${String(startYear).slice(-2)}${endYear}`;
}

function getFyDateRange(financialYear) {
  const [startYear] = financialYear.split("-").map(Number);
  const from = new Date(startYear, 3, 1);
  const to = new Date(startYear + 1, 2, 31, 23, 59, 59, 999);
  return { from, to };
}

function getFinancialYearOptions(count = 6) {
  const now = new Date();
  const current = getFinancialYear(now);
  const [startYear] = current.split("-").map(Number);
  const options = [];
  for (let i = 0; i < count; i++) {
    const fy = `${startYear - i}-${String(startYear - i + 1).slice(-2)}`;
    options.push(fy);
  }
  return options;
}

function getPreviousFinancialYear(financialYear) {
  const [startYear] = financialYear.split("-").map(Number);
  return `${startYear - 1}-${String(startYear).slice(-2)}`;
}

module.exports = {
  getFinancialYear,
  getInvoicePrefix,
  getFyDateRange,
  getFinancialYearOptions,
  getPreviousFinancialYear,
};
