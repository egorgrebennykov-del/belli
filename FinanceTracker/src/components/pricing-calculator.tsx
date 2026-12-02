import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';

import { BelliButton } from '@/components/belli-ui';
import { radius, spacing, typography, useBelliColors } from '@/theme';
import {
  calculateHoodiePricing,
  formatEur,
  PricingInput,
  PRODUCT_TEMPLATES,
  TAX_PRESETS,
  VERIFICATION_EXAMPLE_INPUT,
} from '@/utils/pricing';

function NumField({
  label,
  value,
  onChange,
  suffix,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  hint?: string;
}) {
  const colors = useBelliColors();
  return (
    <View style={{ flex: 1, minWidth: 130, gap: 4 }}>
      <Text style={[typography.micro, { color: colors.textSecondary }]}>{label}</Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          height: 40,
          borderRadius: radius.sm,
          backgroundColor: colors.surfaceElevated,
          borderWidth: 1,
          borderColor: colors.border,
          paddingHorizontal: 10,
        }}>
        <TextInput
          value={value}
          onChangeText={(t) => onChange(t.replace(',', '.'))}
          keyboardType="decimal-pad"
          style={{
            flex: 1,
            color: colors.text,
            fontSize: 14,
            fontWeight: '700',
            paddingVertical: 0,
          }}
        />
        {suffix ? (
          <Text style={[typography.caption, { color: colors.textMuted, fontWeight: '700' }]}>
            {suffix}
          </Text>
        ) : null}
      </View>
      {hint ? (
        <Text style={[typography.micro, { color: colors.accent }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function PricingCalculator({
  initialConfig,
  onSave,
  saving,
}: {
  initialConfig?: PricingInput;
  onSave?: (config: PricingInput) => void;
  saving?: boolean;
}) {
  const colors = useBelliColors();
  const base = initialConfig || VERIFICATION_EXAMPLE_INPUT;

  const [productName, setProductName] = useState(base.productName);
  const [purchaseCost, setPurchaseCost] = useState(String(base.purchaseCost));
  const [batchQuantity, setBatchQuantity] = useState(String(base.batchQuantity));
  const [designTotalCost, setDesignTotalCost] = useState(String(base.designTotalCost));
  const [printCostPerUnit, setPrintCostPerUnit] = useState(String(base.printCostPerUnit));
  const [packagingCostPerUnit, setPackagingCostPerUnit] = useState(
    String(base.packagingCostPerUnit)
  );
  const [shippingTotalCost, setShippingTotalCost] = useState(String(base.shippingTotalCost));
  const [extraCostPerUnit, setExtraCostPerUnit] = useState(String(base.extraCostPerUnit));
  const [reserveMode, setReserveMode] = useState<'percent' | 'fixed'>(base.reserveMode);
  const [reservePercent, setReservePercent] = useState(String(base.reservePercent));
  const [reserveFixedPerUnit, setReserveFixedPerUnit] = useState(String(base.reserveFixedPerUnit));
  const [desiredMarginPercent, setDesiredMarginPercent] = useState(
    String(base.desiredMarginPercent)
  );
  const [vatEnabled, setVatEnabled] = useState(base.vatEnabled);
  const [vatRatePercent, setVatRatePercent] = useState(String(base.vatRatePercent));
  const [inputVatCreditEnabled, setInputVatCreditEnabled] = useState(base.inputVatCreditEnabled);
  const [profitTaxRatePercent, setProfitTaxRatePercent] = useState(
    String(base.profitTaxRatePercent)
  );
  const [paymentFeePercent, setPaymentFeePercent] = useState(String(base.paymentFeePercent));
  const [paymentFeeFixed, setPaymentFeeFixed] = useState(String(base.paymentFeeFixed));
  const [scenarioMinMargin, setScenarioMinMargin] = useState(String(base.scenarioMinMargin));
  const [scenarioStandardMargin, setScenarioStandardMargin] = useState(
    String(base.scenarioStandardMargin)
  );
  const [scenarioPremiumMargin, setScenarioPremiumMargin] = useState(
    String(base.scenarioPremiumMargin)
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const loadPreset = (cfg: PricingInput) => {
    setProductName(cfg.productName);
    setPurchaseCost(String(cfg.purchaseCost));
    setBatchQuantity(String(cfg.batchQuantity));
    setDesignTotalCost(String(cfg.designTotalCost));
    setPrintCostPerUnit(String(cfg.printCostPerUnit));
    setPackagingCostPerUnit(String(cfg.packagingCostPerUnit));
    setShippingTotalCost(String(cfg.shippingTotalCost));
    setExtraCostPerUnit(String(cfg.extraCostPerUnit));
    setReserveMode(cfg.reserveMode);
    setReservePercent(String(cfg.reservePercent));
    setReserveFixedPerUnit(String(cfg.reserveFixedPerUnit));
    setDesiredMarginPercent(String(cfg.desiredMarginPercent));
    setVatEnabled(cfg.vatEnabled);
    setVatRatePercent(String(cfg.vatRatePercent));
    setInputVatCreditEnabled(cfg.inputVatCreditEnabled);
    setProfitTaxRatePercent(String(cfg.profitTaxRatePercent));
    setPaymentFeePercent(String(cfg.paymentFeePercent));
    setPaymentFeeFixed(String(cfg.paymentFeeFixed));
    setScenarioMinMargin(String(cfg.scenarioMinMargin));
    setScenarioStandardMargin(String(cfg.scenarioStandardMargin));
    setScenarioPremiumMargin(String(cfg.scenarioPremiumMargin));
  };

  useEffect(() => {
    if (initialConfig) {
      loadPreset(initialConfig);
    }
  }, [initialConfig]);

  const parsedInput: PricingInput = useMemo(
    () => ({
      productName,
      purchaseCost: Number(purchaseCost) || 0,
      batchQuantity: Math.max(1, Number(batchQuantity) || 1),
      designTotalCost: Number(designTotalCost) || 0,
      printCostPerUnit: Number(printCostPerUnit) || 0,
      packagingCostPerUnit: Number(packagingCostPerUnit) || 0,
      shippingTotalCost: Number(shippingTotalCost) || 0,
      extraCostPerUnit: Number(extraCostPerUnit) || 0,
      reserveMode,
      reservePercent: Number(reservePercent) || 0,
      reserveFixedPerUnit: Number(reserveFixedPerUnit) || 0,
      desiredMarginPercent: Number(desiredMarginPercent) || 0,
      vatEnabled,
      vatRatePercent: Number(vatRatePercent) || 0,
      inputVatCreditEnabled,
      profitTaxRatePercent: Number(profitTaxRatePercent) || 0,
      paymentFeePercent: Number(paymentFeePercent) || 0,
      paymentFeeFixed: Number(paymentFeeFixed) || 0,
      scenarioMinMargin: Number(scenarioMinMargin) || 0,
      scenarioStandardMargin: Number(scenarioStandardMargin) || 0,
      scenarioPremiumMargin: Number(scenarioPremiumMargin) || 0,
    }),
    [
      productName,
      purchaseCost,
      batchQuantity,
      designTotalCost,
      printCostPerUnit,
      packagingCostPerUnit,
      shippingTotalCost,
      extraCostPerUnit,
      reserveMode,
      reservePercent,
      reserveFixedPerUnit,
      desiredMarginPercent,
      vatEnabled,
      vatRatePercent,
      inputVatCreditEnabled,
      profitTaxRatePercent,
      paymentFeePercent,
      paymentFeeFixed,
      scenarioMinMargin,
      scenarioStandardMargin,
      scenarioPremiumMargin,
    ]
  );

  const report = useMemo(() => calculateHoodiePricing(parsedInput), [parsedInput]);

  const cardStyle = {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  } as const;

  const unitRows: Array<{ label: string; unit: string; batch: string; highlight?: 'accent' | 'gold' | 'success' }> = [
    {
      label: '1. Purchase Cost (Blank)',
      unit: formatEur(report.unit.purchaseCost),
      batch: formatEur(report.batch.purchaseTotal),
    },
    {
      label: '2. Design Development',
      unit: formatEur(report.unit.designPerUnit),
      batch: formatEur(report.batch.designTotal),
    },
    {
      label: '3. Print Application',
      unit: formatEur(report.unit.printCost),
      batch: formatEur(report.batch.printTotal),
    },
    {
      label: '4. Packaging & Labels',
      unit: formatEur(report.unit.packagingCost),
      batch: formatEur(report.batch.packagingTotal),
    },
    {
      label: '5. Logistics & Freight',
      unit: formatEur(report.unit.shippingPerUnit),
      batch: formatEur(report.batch.shippingTotal),
    },
    {
      label: '6. Extra Expenses',
      unit: formatEur(report.unit.extraCost),
      batch: formatEur(report.batch.extraTotal),
    },
    {
      label: '   Defect / Contingency Reserve',
      unit: formatEur(report.unit.reserveCost),
      batch: formatEur(report.batch.reserveTotal),
    },
    {
      label: '7. Full COGS (Unit / Batch)',
      unit: formatEur(report.unit.totalCogs),
      batch: formatEur(report.batch.totalCogs),
      highlight: 'gold',
    },
    {
      label: `8. Recommended Price ex VAT (${parsedInput.desiredMarginPercent}% margin)`,
      unit: formatEur(report.primary.priceExVat),
      batch: formatEur(report.primary.batchRevenueExVat),
      highlight: 'accent',
    },
    {
      label: `9. Output VAT (${parsedInput.vatEnabled ? `${parsedInput.vatRatePercent}%` : 'OFF'})`,
      unit: formatEur(report.primary.outputVat),
      batch: formatEur(report.primary.outputVat * report.batch.quantity),
    },
    ...(parsedInput.vatEnabled && parsedInput.inputVatCreditEnabled
      ? [
          {
            label: '   Input VAT Credit (Deductible)',
            unit: `−${formatEur(report.primary.inputVatCredit)}`,
            batch: `−${formatEur(report.primary.inputVatCredit * report.batch.quantity)}`,
          },
          {
            label: '   Net VAT Payable to State',
            unit: formatEur(report.primary.netVatPayable),
            batch: formatEur(report.primary.netVatPayable * report.batch.quantity),
          },
        ]
      : []),
    {
      label: '10. Recommended Retail Price inc VAT',
      unit: formatEur(report.primary.priceIncVat),
      batch: formatEur(report.primary.batchRevenueIncVat),
      highlight: 'accent',
    },
    ...(report.primary.paymentFee > 0
      ? [
          {
            label: `    Payment / Marketplace Fee (${parsedInput.paymentFeePercent}%)`,
            unit: `−${formatEur(report.primary.paymentFee)}`,
            batch: `−${formatEur(report.primary.paymentFee * report.batch.quantity)}`,
          },
        ]
      : []),
    {
      label: '11. Gross Profit (Before Profit Tax)',
      unit: formatEur(report.primary.grossProfit),
      batch: formatEur(report.primary.batchGrossProfit),
      highlight: 'success',
    },
    {
      label: `    Profit Tax (${parsedInput.profitTaxRatePercent}% — excluded from COGS)`,
      unit: `−${formatEur(report.primary.profitTax)}`,
      batch: `−${formatEur(report.primary.profitTax * report.batch.quantity)}`,
    },
    {
      label: '12. Net Profit After Tax',
      unit: formatEur(report.primary.netProfitAfterTax),
      batch: formatEur(report.primary.batchNetProfitAfterTax),
      highlight: 'success',
    },
  ];

  return (
    <View style={{ gap: spacing.md }}>
      {/* Header & Product Template Selector */}
      <View style={cardStyle}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}>
          <View>
            <Text style={[typography.sectionTitle, { color: colors.text }]}>
              EUR Unit & Batch Economics
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              Full cost, margin, VAT, payment fee & profit tax calculator (€)
            </Text>
          </View>
          <Pressable
            onPress={() => loadPreset(VERIFICATION_EXAMPLE_INPUT)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: radius.pill,
              backgroundColor: colors.warningTint,
              borderWidth: 1,
              borderColor: colors.gold,
            }}>
            <Text style={[typography.micro, { color: colors.gold }]}>
              Load Test Case (17.50 € → 35.00 €)
            </Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {PRODUCT_TEMPLATES.map((tpl) => {
            const active = productName === tpl;
            return (
              <Pressable
                key={tpl}
                onPress={() => setProductName(tpl)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: radius.pill,
                  backgroundColor: active ? colors.accent : colors.surfaceElevated,
                  borderWidth: 1,
                  borderColor: active ? colors.accent : colors.border,
                }}>
                <Text
                  style={[
                    typography.caption,
                    { color: active ? colors.onAccent : colors.textSecondary, fontWeight: '700' },
                  ]}>
                  {tpl}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* KPI Summary Strip */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {[
          {
            label: 'UNIT COGS',
            val: formatEur(report.unit.totalCogs),
            sub: `Batch: ${formatEur(report.batch.totalCogs)}`,
            color: colors.gold,
          },
          {
            label: 'PRICE EX VAT',
            val: formatEur(report.primary.priceExVat),
            sub: `Margin: ${report.primary.effectiveMarginPercent}%`,
            color: colors.text,
          },
          {
            label: 'RETAIL INC VAT',
            val: formatEur(report.primary.priceIncVat),
            sub: `VAT: ${formatEur(report.primary.outputVat)}`,
            color: colors.accent,
          },
          {
            label: 'NET PROFIT / UNIT',
            val: formatEur(report.primary.netProfitAfterTax),
            sub: `Batch: ${formatEur(report.primary.batchNetProfitAfterTax)}`,
            color: colors.success,
          },
        ].map((kpi) => (
          <View
            key={kpi.label}
            style={{
              flex: 1,
              minWidth: 145,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.sm + 2,
              gap: 2,
            }}>
            <Text style={[typography.micro, { color: colors.textMuted }]}>{kpi.label}</Text>
            <Text style={[typography.sectionTitle, { color: kpi.color }]}>{kpi.val}</Text>
            <Text style={[typography.micro, { color: colors.textSecondary }]}>{kpi.sub}</Text>
          </View>
        ))}
      </View>

      {/* Section 1: Production & Batch Cost Inputs */}
      <View style={cardStyle}>
        <Text style={[typography.cardTitle, { color: colors.text }]}>
          1. Production & Batch Parameters ({productName})
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          <NumField
            label="Purchase Cost / Unit"
            value={purchaseCost}
            onChange={setPurchaseCost}
            suffix="€"
          />
          <NumField
            label="Batch Quantity"
            value={batchQuantity}
            onChange={setBatchQuantity}
            suffix="pcs"
          />
          <NumField
            label="Design Total (Batch)"
            value={designTotalCost}
            onChange={setDesignTotalCost}
            suffix="€"
            hint={`= ${formatEur(report.unit.designPerUnit)} / unit`}
          />
          <NumField
            label="Print Cost / Unit"
            value={printCostPerUnit}
            onChange={setPrintCostPerUnit}
            suffix="€"
          />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          <NumField
            label="Packaging & Labels / Unit"
            value={packagingCostPerUnit}
            onChange={setPackagingCostPerUnit}
            suffix="€"
          />
          <NumField
            label="Batch Logistics Total"
            value={shippingTotalCost}
            onChange={setShippingTotalCost}
            suffix="€"
            hint={`= ${formatEur(report.unit.shippingPerUnit)} / unit`}
          />
          <NumField
            label="Extra Costs / Unit"
            value={extraCostPerUnit}
            onChange={setExtraCostPerUnit}
            suffix="€"
          />
        </View>

        {/* Defect Reserve Mode */}
        <View style={{ gap: 6, paddingTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={[typography.micro, { color: colors.textSecondary }]}>
              DEFECT & CONTINGENCY RESERVE
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(
                [
                  { id: 'percent', label: '% of Cost' },
                  { id: 'fixed', label: 'Fixed €/unit' },
                ] as const
              ).map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => setReserveMode(m.id)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: radius.pill,
                    backgroundColor: reserveMode === m.id ? colors.accent : colors.surfaceElevated,
                    borderWidth: 1,
                    borderColor: reserveMode === m.id ? colors.accent : colors.border,
                  }}>
                  <Text
                    style={[
                      typography.micro,
                      { color: reserveMode === m.id ? colors.onAccent : colors.textSecondary },
                    ]}>
                    {m.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            {reserveMode === 'percent' ? (
              <NumField
                label="Reserve Percentage"
                value={reservePercent}
                onChange={setReservePercent}
                suffix="%"
                hint={`= ${formatEur(report.unit.reserveCost)} / unit`}
              />
            ) : (
              <NumField
                label="Reserve Fixed / Unit"
                value={reserveFixedPerUnit}
                onChange={setReserveFixedPerUnit}
                suffix="€"
                hint={`= ${formatEur(report.batch.reserveTotal)} batch`}
              />
            )}
            <NumField
              label="Target Margin"
              value={desiredMarginPercent}
              onChange={setDesiredMarginPercent}
              suffix="%"
            />
          </View>
        </View>
      </View>

      {/* Section 2: Taxes & Payment/Marketplace Fees */}
      <View style={cardStyle}>
        <Text style={[typography.cardTitle, { color: colors.text }]}>
          2. Taxes & Payment / Marketplace Fees
        </Text>

        {/* Country Tax Presets */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {TAX_PRESETS.map((preset) => (
            <Pressable
              key={preset.id}
              onPress={() => {
                setVatEnabled(preset.vatEnabled);
                setVatRatePercent(String(preset.vatRatePercent));
                setProfitTaxRatePercent(String(preset.profitTaxRatePercent));
                setInputVatCreditEnabled(preset.inputVatCreditEnabled);
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: radius.pill,
                backgroundColor: colors.surfaceElevated,
                borderWidth: 1,
                borderColor: colors.border,
              }}>
              <Text style={[typography.micro, { color: colors.textSecondary }]}>
                {preset.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingVertical: 4,
          }}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
              Apply VAT to Retail Price
            </Text>
            <Text style={[typography.micro, { color: colors.textSecondary }]}>
              Price inc VAT = Price ex VAT × (1 + VAT)
            </Text>
          </View>
          <Switch
            value={vatEnabled}
            onValueChange={setVatEnabled}
            trackColor={{ false: colors.border, true: colors.accentSoft }}
            thumbColor={vatEnabled ? colors.accent : colors.surface}
          />
        </View>

        {vatEnabled ? (
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingVertical: 4,
            }}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.text, fontWeight: '700' }]}>
                Deduct Input VAT Credit
              </Text>
              <Text style={[typography.micro, { color: colors.textSecondary }]}>
                Offsets output VAT against supplier VAT (avoids double-counting)
              </Text>
            </View>
            <Switch
              value={inputVatCreditEnabled}
              onValueChange={setInputVatCreditEnabled}
              trackColor={{ false: colors.border, true: colors.accentSoft }}
              thumbColor={inputVatCreditEnabled ? colors.accent : colors.surface}
            />
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          <NumField
            label="VAT Rate"
            value={vatRatePercent}
            onChange={setVatRatePercent}
            suffix="%"
          />
          <NumField
            label="Profit Tax Rate"
            value={profitTaxRatePercent}
            onChange={setProfitTaxRatePercent}
            suffix="%"
          />
          <NumField
            label="Payment / Marketplace Fee"
            value={paymentFeePercent}
            onChange={setPaymentFeePercent}
            suffix="%"
          />
          <NumField
            label="Fixed Fee / Order"
            value={paymentFeeFixed}
            onChange={setPaymentFeeFixed}
            suffix="€"
          />
        </View>
      </View>

      {/* Zero / Unknown Cost Warnings (Section 8) */}
      {report.warnings.length > 0 ? (
        <View
          style={{
            backgroundColor: colors.warningTint,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.gold,
            padding: spacing.md,
            gap: 4,
          }}>
          <Text style={[typography.caption, { color: colors.gold, fontWeight: '700' }]}>
            ⚠ Cost & Formula Checks ({report.warnings.length})
          </Text>
          {report.warnings.map((w, idx) => (
            <Text key={idx} style={[typography.micro, { color: colors.text }]}>
              • {w}
            </Text>
          ))}
        </View>
      ) : null}

      {/* Section 3: Detailed 12-Row Economics Table (Unit + Batch) */}
      <View style={cardStyle}>
        <Text style={[typography.cardTitle, { color: colors.text }]}>
          3. Detailed Unit & Batch Economics ({report.batch.quantity} pcs)
        </Text>

        {/* Table Header */}
        <View
          style={{
            flexDirection: 'row',
            paddingBottom: 6,
            borderBottomWidth: 1,
            borderColor: colors.borderStrong,
          }}>
          <Text style={[typography.micro, { flex: 2, color: colors.textMuted }]}>METRIC</Text>
          <Text
            style={[typography.micro, { flex: 1, textAlign: 'right', color: colors.textMuted }]}>
            PER UNIT
          </Text>
          <Text
            style={[typography.micro, { flex: 1, textAlign: 'right', color: colors.textMuted }]}>
            BATCH ({report.batch.quantity})
          </Text>
        </View>

        {unitRows.map((row, idx) => {
          const valColor =
            row.highlight === 'accent'
              ? colors.accent
              : row.highlight === 'gold'
                ? colors.gold
                : row.highlight === 'success'
                  ? colors.success
                  : colors.text;

          return (
            <View
              key={idx}
              style={{
                flexDirection: 'row',
                paddingVertical: 6,
                borderBottomWidth: idx === unitRows.length - 1 ? 0 : 1,
                borderColor: colors.border,
                backgroundColor: row.highlight ? colors.surfaceElevated : 'transparent',
                paddingHorizontal: row.highlight ? 6 : 0,
                borderRadius: row.highlight ? 6 : 0,
              }}>
              <Text
                style={[
                  typography.caption,
                  {
                    flex: 2,
                    color: row.highlight ? colors.text : colors.textSecondary,
                    fontWeight: row.highlight ? '700' : '500',
                  },
                ]}>
                {row.label}
              </Text>
              <Text
                style={[
                  typography.caption,
                  {
                    flex: 1,
                    textAlign: 'right',
                    color: valColor,
                    fontWeight: row.highlight ? '700' : '600',
                  },
                ]}>
                {row.unit}
              </Text>
              <Text
                style={[
                  typography.caption,
                  {
                    flex: 1,
                    textAlign: 'right',
                    color: valColor,
                    fontWeight: row.highlight ? '700' : '500',
                  },
                ]}>
                {row.batch}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Section 4: 3-Scenario Comparison Analysis */}
      <View style={cardStyle}>
        <Text style={[typography.cardTitle, { color: colors.text }]}>
          4. Scenario Analysis (Minimum / Standard / Premium)
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          <NumField
            label="Min Margin"
            value={scenarioMinMargin}
            onChange={setScenarioMinMargin}
            suffix="%"
          />
          <NumField
            label="Standard Margin"
            value={scenarioStandardMargin}
            onChange={setScenarioStandardMargin}
            suffix="%"
          />
          <NumField
            label="Premium Margin"
            value={scenarioPremiumMargin}
            onChange={setScenarioPremiumMargin}
            suffix="%"
          />
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {report.scenarios.map((sc) => {
            const borderCol =
              sc.key === 'standard'
                ? colors.accent
                : sc.key === 'premium'
                  ? colors.gold
                  : colors.border;
            return (
              <View
                key={sc.key}
                style={{
                  flex: 1,
                  minWidth: 160,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: borderCol,
                  padding: spacing.sm + 2,
                  gap: 4,
                }}>
                <Text
                  style={[
                    typography.caption,
                    {
                      color:
                        sc.key === 'premium'
                          ? colors.gold
                          : sc.key === 'standard'
                            ? colors.accent
                            : colors.text,
                      fontWeight: '700',
                    },
                  ]}>
                  {sc.label} ({sc.targetMarginPercent}%)
                </Text>
                {sc.invalidFormula ? (
                  <Text style={[typography.micro, { color: colors.danger }]}>
                    Margin + fee ≥ 100%
                  </Text>
                ) : (
                  <>
                    <Text style={[typography.sectionTitle, { color: colors.text }]}>
                      {formatEur(sc.priceIncVat)}
                    </Text>
                    <Text style={[typography.micro, { color: colors.textSecondary }]}>
                      Ex VAT: {formatEur(sc.priceExVat)} · VAT: {formatEur(sc.outputVat)}
                    </Text>
                    <Text style={[typography.micro, { color: colors.success }]}>
                      Gross Profit: {formatEur(sc.grossProfit)} / unit
                    </Text>
                    <Text style={[typography.micro, { color: colors.gold }]}>
                      After Tax: {formatEur(sc.netProfitAfterTax)} / unit
                    </Text>
                    <Text style={[typography.micro, { color: colors.textMuted }]}>
                      Batch Net: {formatEur(sc.batchNetProfitAfterTax)}
                    </Text>
                  </>
                )}
              </View>
            );
          })}
        </View>
      </View>

      {onSave ? (
        <View style={{ gap: 6 }}>
          <BelliButton
            title={savedNotice ? '✓ Pricing Config Saved' : 'Save Pricing Configuration'}
            loading={saving}
            onPress={() => {
              onSave(parsedInput);
              setSavedNotice(true);
              setTimeout(() => setSavedNotice(false), 2500);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}
