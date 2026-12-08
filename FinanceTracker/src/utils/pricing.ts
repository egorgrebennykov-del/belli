export type ReserveMode = 'percent' | 'fixed';

export const CREATOR_HOODIE_PRICE_EUR = 35;

export interface TaxPreset {
  id: string;
  label: string;
  vatEnabled: boolean;
  vatRatePercent: number;
  profitTaxRatePercent: number;
  inputVatCreditEnabled: boolean;
}

export const TAX_PRESETS: TaxPreset[] = [
  {
    id: 'eu-standard',
    label: 'EU Standard (20% VAT / 15% Profit Tax)',
    vatEnabled: true,
    vatRatePercent: 20,
    profitTaxRatePercent: 15,
    inputVatCreditEnabled: false,
  },
  {
    id: 'moldova',
    label: 'Moldova (20% VAT / 12% Profit Tax)',
    vatEnabled: true,
    vatRatePercent: 20,
    profitTaxRatePercent: 12,
    inputVatCreditEnabled: true,
  },
  {
    id: 'germany',
    label: 'Germany (19% VAT / 15% Profit Tax)',
    vatEnabled: true,
    vatRatePercent: 19,
    profitTaxRatePercent: 15,
    inputVatCreditEnabled: true,
  },
  {
    id: 'romania',
    label: 'Romania (19% VAT / 16% Profit Tax)',
    vatEnabled: true,
    vatRatePercent: 19,
    profitTaxRatePercent: 16,
    inputVatCreditEnabled: true,
  },
  {
    id: 'small-biz-no-vat',
    label: 'Small Business / No VAT (0% VAT / 4% Tax)',
    vatEnabled: false,
    vatRatePercent: 0,
    profitTaxRatePercent: 4,
    inputVatCreditEnabled: false,
  },
];

export const PRODUCT_TEMPLATES = ['Hoodie', 'T-Shirt', 'Sweatshirt', 'Jacket', 'Cap'] as const;

export interface PricingInput {
  productName: string;
  purchaseCost: number;
  batchQuantity: number;
  designTotalCost: number;
  printCostPerUnit: number;
  packagingCostPerUnit: number;
  shippingTotalCost: number;
  extraCostPerUnit: number;
  reserveMode: ReserveMode;
  reservePercent: number;
  reserveFixedPerUnit: number;
  desiredMarginPercent: number;
  vatEnabled: boolean;
  vatRatePercent: number;
  inputVatCreditEnabled: boolean;
  profitTaxRatePercent: number;
  paymentFeePercent: number;
  paymentFeeFixed: number;
  scenarioMinMargin: number;
  scenarioStandardMargin: number;
  scenarioPremiumMargin: number;
}

export interface ScenarioResult {
  key: 'min' | 'standard' | 'premium' | 'custom';
  label: string;
  targetMarginPercent: number;
  unitCogs: number;
  priceExVat: number;
  outputVat: number;
  inputVatCredit: number;
  netVatPayable: number;
  priceIncVat: number;
  paymentFee: number;
  grossProfit: number;
  profitTax: number;
  netProfitAfterTax: number;
  effectiveMarginPercent: number;
  batchRevenueExVat: number;
  batchRevenueIncVat: number;
  batchGrossProfit: number;
  batchNetProfitAfterTax: number;
  invalidFormula?: boolean;
}

export interface PricingReport {
  input: PricingInput;
  unit: {
    purchaseCost: number;
    designPerUnit: number;
    printCost: number;
    packagingCost: number;
    shippingPerUnit: number;
    extraCost: number;
    subtotalBeforeReserve: number;
    reserveCost: number;
    totalCogs: number;
  };
  batch: {
    quantity: number;
    purchaseTotal: number;
    designTotal: number;
    printTotal: number;
    packagingTotal: number;
    shippingTotal: number;
    extraTotal: number;
    reserveTotal: number;
    totalCogs: number;
  };
  primary: ScenarioResult;
  scenarios: ScenarioResult[];
  warnings: string[];
}

/**
 * Exact Section 9 verification example:
 * Purchase 10 €, Qty 50, Design 100 € (2 €/unit), Print 3 €, Packaging 1 €,
 * Logistics 1 €/unit (50 € batch), Reserve 0.50 €/unit, Margin 40%, VAT 20%.
 * Expected: COGS = 17.50 €, Price ex VAT = 29.17 €, Price inc VAT = 35.00 €.
 */
export const VERIFICATION_EXAMPLE_INPUT: PricingInput = {
  productName: 'Hoodie',
  purchaseCost: 10,
  batchQuantity: 50,
  designTotalCost: 100,
  printCostPerUnit: 3,
  packagingCostPerUnit: 1,
  shippingTotalCost: 50,
  extraCostPerUnit: 0,
  reserveMode: 'fixed',
  reservePercent: 3,
  reserveFixedPerUnit: 0.5,
  desiredMarginPercent: 40,
  vatEnabled: true,
  vatRatePercent: 20,
  inputVatCreditEnabled: false,
  profitTaxRatePercent: 15,
  paymentFeePercent: 0,
  paymentFeeFixed: 0,
  scenarioMinMargin: 25,
  scenarioStandardMargin: 40,
  scenarioPremiumMargin: 55,
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function clampNonNegative(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function solveScenario(
  key: ScenarioResult['key'],
  label: string,
  marginPercent: number,
  unitCogs: number,
  eligibleInputVatBase: number,
  input: PricingInput
): ScenarioResult {
  const qty = Math.max(1, Math.round(clampNonNegative(input.batchQuantity)) || 1);
  const m = Math.max(0, Math.min(99, marginPercent)) / 100;
  const v = input.vatEnabled ? Math.max(0, input.vatRatePercent) / 100 : 0;
  const f = Math.max(0, input.paymentFeePercent) / 100;
  const feeFixed = clampNonNegative(input.paymentFeeFixed);
  const profitTaxRate = Math.max(0, Math.min(99, input.profitTaxRatePercent)) / 100;

  // Denominator solves: P - unitCogs - (P * (1 + v) * f + feeFixed) = m * P
  // => P = (unitCogs + feeFixed) / (1 - m - (1 + v) * f)
  const denominator = 1 - m - (1 + v) * f;
  if (denominator <= 0.005) {
    return {
      key,
      label,
      targetMarginPercent: marginPercent,
      unitCogs: round2(unitCogs),
      priceExVat: 0,
      outputVat: 0,
      inputVatCredit: 0,
      netVatPayable: 0,
      priceIncVat: 0,
      paymentFee: 0,
      grossProfit: 0,
      profitTax: 0,
      netProfitAfterTax: 0,
      effectiveMarginPercent: 0,
      batchRevenueExVat: 0,
      batchRevenueIncVat: 0,
      batchGrossProfit: 0,
      batchNetProfitAfterTax: 0,
      invalidFormula: true,
    };
  }

  const rawPriceExVat = (unitCogs + feeFixed) / denominator;
  const rawPriceIncVat = rawPriceExVat * (1 + v);
  const rawOutputVat = rawPriceIncVat - rawPriceExVat;
  const rawPaymentFee = rawPriceIncVat * f + feeFixed;

  // Input VAT credit: extract VAT portion from eligible supplier costs to avoid double-counting
  const rawInputVatCredit =
    input.vatEnabled && input.inputVatCreditEnabled && v > 0
      ? eligibleInputVatBase * (v / (1 + v))
      : 0;
  const rawNetVatPayable = Math.max(0, rawOutputVat - rawInputVatCredit);

  // Gross profit is before profit tax; profit tax is never included in COGS
  const rawGrossProfit = rawPriceExVat - unitCogs - rawPaymentFee;
  const rawProfitTax = rawGrossProfit > 0 ? rawGrossProfit * profitTaxRate : 0;
  const rawNetProfitAfterTax = rawGrossProfit - rawProfitTax;
  const effectiveMargin = rawPriceExVat > 0 ? (rawGrossProfit / rawPriceExVat) * 100 : 0;

  return {
    key,
    label,
    targetMarginPercent: marginPercent,
    unitCogs: round2(unitCogs),
    priceExVat: round2(rawPriceExVat),
    outputVat: round2(rawOutputVat),
    inputVatCredit: round2(rawInputVatCredit),
    netVatPayable: round2(rawNetVatPayable),
    priceIncVat: round2(rawPriceIncVat),
    paymentFee: round2(rawPaymentFee),
    grossProfit: round2(rawGrossProfit),
    profitTax: round2(rawProfitTax),
    netProfitAfterTax: round2(rawNetProfitAfterTax),
    effectiveMarginPercent: round2(effectiveMargin),
    batchRevenueExVat: round2(rawPriceExVat * qty),
    batchRevenueIncVat: round2(rawPriceIncVat * qty),
    batchGrossProfit: round2(rawGrossProfit * qty),
    batchNetProfitAfterTax: round2(rawNetProfitAfterTax * qty),
  };
}

export function calculateHoodiePricing(rawInput: PricingInput): PricingReport {
  const qty = Math.max(1, Math.round(clampNonNegative(rawInput.batchQuantity)) || 1);
  const purchaseCost = clampNonNegative(rawInput.purchaseCost);
  const designTotalCost = clampNonNegative(rawInput.designTotalCost);
  const printCost = clampNonNegative(rawInput.printCostPerUnit);
  const packagingCost = clampNonNegative(rawInput.packagingCostPerUnit);
  const shippingTotalCost = clampNonNegative(rawInput.shippingTotalCost);
  const extraCost = clampNonNegative(rawInput.extraCostPerUnit);

  const designPerUnit = designTotalCost / qty;
  const shippingPerUnit = shippingTotalCost / qty;
  const subtotalBeforeReserve =
    purchaseCost + designPerUnit + printCost + packagingCost + shippingPerUnit + extraCost;

  const reserveCost =
    rawInput.reserveMode === 'fixed'
      ? clampNonNegative(rawInput.reserveFixedPerUnit)
      : subtotalBeforeReserve * (clampNonNegative(rawInput.reservePercent) / 100);

  const totalCogs = subtotalBeforeReserve + reserveCost;

  // Eligible supplier expenses for optional input VAT deduction
  const eligibleInputVatBase = purchaseCost + printCost + packagingCost + shippingPerUnit;

  const primary = solveScenario(
    'custom',
    `Target (${rawInput.desiredMarginPercent}%)`,
    rawInput.desiredMarginPercent,
    totalCogs,
    eligibleInputVatBase,
    rawInput
  );

  const scenarios: ScenarioResult[] = [
    solveScenario(
      'min',
      'Minimum',
      rawInput.scenarioMinMargin,
      totalCogs,
      eligibleInputVatBase,
      rawInput
    ),
    solveScenario(
      'standard',
      'Standard',
      rawInput.scenarioStandardMargin,
      totalCogs,
      eligibleInputVatBase,
      rawInput
    ),
    solveScenario(
      'premium',
      'Premium',
      rawInput.scenarioPremiumMargin,
      totalCogs,
      eligibleInputVatBase,
      rawInput
    ),
  ];

  // Warnings for zero / unknown costs (Section 8: never silently treat unknown costs as 0)
  const warnings: string[] = [];
  if (purchaseCost === 0) warnings.push('Purchase cost is 0.00 € — verify blank garment cost.');
  if (designTotalCost === 0) warnings.push('Design cost is 0.00 € — confirm if design is in-house/free.');
  if (printCost === 0) warnings.push('Print application cost is 0.00 € — confirm if unprinted.');
  if (packagingCost === 0) warnings.push('Packaging & labels cost is 0.00 € — verify packaging budget.');
  if (shippingTotalCost === 0) warnings.push('Batch logistics cost is 0.00 € — verify freight/delivery.');
  if (extraCost === 0) warnings.push('Extra expenses are 0.00 € — double-check storage/marketing overhead.');
  if (reserveCost === 0) warnings.push('Defect/contingency reserve is 0.00 € — recommended 3–5%.');
  if (rawInput.paymentFeePercent === 0 && rawInput.paymentFeeFixed === 0) {
    warnings.push('Payment/marketplace fee is 0% — add Stripe/card fee (e.g. 2.9%) if selling online.');
  }
  if (primary.invalidFormula || scenarios.some((s) => s.invalidFormula)) {
    warnings.push('Margin + payment fee exceeds 100% in at least one scenario — lower margin or fee.');
  }

  return {
    input: rawInput,
    unit: {
      purchaseCost: round2(purchaseCost),
      designPerUnit: round2(designPerUnit),
      printCost: round2(printCost),
      packagingCost: round2(packagingCost),
      shippingPerUnit: round2(shippingPerUnit),
      extraCost: round2(extraCost),
      subtotalBeforeReserve: round2(subtotalBeforeReserve),
      reserveCost: round2(reserveCost),
      totalCogs: round2(totalCogs),
    },
    batch: {
      quantity: qty,
      purchaseTotal: round2(purchaseCost * qty),
      designTotal: round2(designTotalCost),
      printTotal: round2(printCost * qty),
      packagingTotal: round2(packagingCost * qty),
      shippingTotal: round2(shippingTotalCost),
      extraTotal: round2(extraCost * qty),
      reserveTotal: round2(reserveCost * qty),
      totalCogs: round2(totalCogs * qty),
    },
    primary,
    scenarios,
    warnings,
  };
}

export function formatEur(amount: number): string {
  return `${amount.toFixed(2)} €`;
}
