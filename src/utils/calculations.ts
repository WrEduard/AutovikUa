import {
  CalcMode,
  CostBase,
  FuelConfig,
  FuelType,
  HorizonKey,
  RefuelEntry,
  ServiceEntry,
  Vehicle,
} from '../types';

export function parseDecimalInput(raw: string): number | null {
  const normalized = raw.replace(',', '.').replace(/[^\d.]/g, '');
  if (!normalized) return null;
  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) ? num : null;
}

export function formatUAH(value: number, decimals = 2): string {
  const fixed = value.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return decPart !== undefined ? `${formattedInt}.${decPart} ₴` : `${formattedInt} ₴`;
}

export function formatNum(value: number, decimals = 2): string {
  const fixed = value.toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
}

export function formatKm(value: number): string {
  return `${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} км`;
}

/**
 * Effective price per liter after active discounts.
 */
export function getDiscountedPricePerLiter(
  pumpPrice: number,
  instantDiscount: number,
  percentDiscount: number,
  cashbackPercent: number,
  applyCashback = true
): number {
  const afterInstant = Math.max(0, pumpPrice - Math.max(0, instantDiscount));
  const afterPercent = afterInstant * (1 - Math.max(0, percentDiscount) / 100);
  const afterCashback = applyCashback
    ? afterPercent * (1 - Math.max(0, cashbackPercent) / 100)
    : afterPercent;
  return Math.max(0, afterCashback);
}

/**
 * Effective price of a FuelConfig (single discounted liter, without cashback or with cashback flag).
 */
export function getFuelEffectivePrice(
  fuel: FuelConfig,
  includeCashback = false,
  pumpPriceOverride?: number
): number {
  const base = pumpPriceOverride ?? fuel.pumpPrice;
  return getDiscountedPricePerLiter(
    base,
    fuel.useInstantDiscount ? fuel.instantDiscount : 0,
    fuel.usePercentDiscount ? fuel.percentDiscount : 0,
    fuel.useCashback ? fuel.cashbackPercent : 0,
    includeCashback
  );
}

/**
 * Weighted average effective price when monthly liters exceed station discount limit.
 */
export function getWeightedAveragePrice(
  fuel: FuelConfig,
  requiredMonthlyLiters: number,
  includeCashback = false,
  pumpPriceOverride?: number
): {
  weightedPrice: number;
  discountedLiters: number;
  fullPriceLiters: number;
  isLimitExceeded: boolean;
} {
  const fullPrice = pumpPriceOverride ?? fuel.pumpPrice;
  const discountedPrice = getFuelEffectivePrice(fuel, includeCashback, fullPrice);
  const limit = Math.max(0, fuel.monthlyLimitLiters);

  if (limit <= 0 || requiredMonthlyLiters <= 0 || requiredMonthlyLiters <= limit) {
    return {
      weightedPrice: discountedPrice,
      discountedLiters: Math.min(requiredMonthlyLiters, limit || requiredMonthlyLiters),
      fullPriceLiters: 0,
      isLimitExceeded: false,
    };
  }

  const discountedLiters = limit;
  const fullPriceLiters = requiredMonthlyLiters - limit;
  const weightedPrice = (discountedLiters * discountedPrice + fullPriceLiters * fullPrice) / requiredMonthlyLiters;

  return {
    weightedPrice,
    discountedLiters,
    fullPriceLiters,
    isLimitExceeded: true,
  };
}

export function getRefuelNetTotal(entry: RefuelEntry): {
  grossTotal: number;
  pumpPayable: number;
  cashbackAmount: number;
  netTotal: number;
  effectivePricePerLiter: number;
  totalSavings: number;
} {
  const grossTotal = entry.liters * entry.pumpPrice;
  const afterInstant = Math.max(0, entry.pumpPrice - entry.instantDiscount);
  const afterPercent = afterInstant * (1 - entry.percentDiscount / 100);
  const pumpPayable = entry.liters * afterPercent;
  const cashbackAmount = pumpPayable * (entry.cashbackPercent / 100);
  const netTotal = pumpPayable - cashbackAmount;
  const effectivePricePerLiter = entry.liters > 0 ? netTotal / entry.liters : entry.pumpPrice;
  return {
    grossTotal,
    pumpPayable,
    cashbackAmount,
    netTotal,
    effectivePricePerLiter,
    totalSavings: grossTotal - netTotal,
  };
}

/**
 * Computes actual fuel consumption per 100 km from consecutive full-tank refuels.
 */
export function computeRealFuelStats(
  refuels: RefuelEntry[],
  vehicleId: string,
  fuelType: FuelType
): {
  computedConsumption: number | null;
  pairCount: number;
  totalLiters: number;
  totalNetSpent: number;
  avgEffectivePrice: number | null;
  currentMonthLiters: number;
  consumptionById: Record<string, number>;
} {
  const filtered = refuels
    .filter((r) => r.vehicleId === vehicleId && r.fuelType === fuelType)
    .sort((a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date));

  const now = new Date();
  const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  let totalLiters = 0;
  let totalNetSpent = 0;
  let currentMonthLiters = 0;

  for (const r of filtered) {
    totalLiters += r.liters;
    totalNetSpent += getRefuelNetTotal(r).netTotal;
    if (r.date.startsWith(currentMonthPrefix)) {
      currentMonthLiters += r.liters;
    }
  }

  let validDistance = 0;
  let validLiters = 0;
  let pairCount = 0;
  let lastFullIndex = -1;
  const consumptionById: Record<string, number> = {};

  for (let i = 0; i < filtered.length; i++) {
    const entry = filtered[i];
    if (entry.fullTank) {
      if (lastFullIndex >= 0) {
        const dist = entry.odometer - filtered[lastFullIndex].odometer;
        let segmentLiters = 0;
        for (let j = lastFullIndex + 1; j <= i; j++) {
          segmentLiters += filtered[j].liters;
        }
        if (dist > 20 && segmentLiters > 0) {
          const l100 = (segmentLiters / dist) * 100;
          if (l100 > 2 && l100 < 35) {
            consumptionById[entry.id] = l100;
            validDistance += dist;
            validLiters += segmentLiters;
            pairCount += 1;
          }
        }
      }
      lastFullIndex = i;
    }
  }

  return {
    computedConsumption: validDistance > 0 ? (validLiters / validDistance) * 100 : null,
    pairCount,
    totalLiters,
    totalNetSpent,
    avgEffectivePrice: totalLiters > 0 ? totalNetSpent / totalLiters : null,
    currentMonthLiters,
    consumptionById,
  };
}

/**
 * Computes maintenance cost per km (total and LPG-specific).
 */
export function computeServiceStats(
  services: ServiceEntry[],
  vehicle: Vehicle
): {
  totalSpent: number;
  lpgSpent: number;
  generalSpent: number;
  costPerKmTotal: number;
  lpgSurchargePerKm: number;
} {
  const list = services.filter((s) => s.vehicleId === vehicle.id);
  const totalSpent = list.reduce((sum, s) => sum + s.cost, 0);
  const lpgSpent = list.filter((s) => s.isLpgSpecific).reduce((sum, s) => sum + s.cost, 0);
  const generalSpent = totalSpent - lpgSpent;

  let trackedKm = vehicle.monthlyKm * 6;
  if (list.length >= 2) {
    const odoValues = list.map((s) => s.odometer).sort((a, b) => a - b);
    const span = Math.max(vehicle.odometer, odoValues[odoValues.length - 1]) - odoValues[0];
    if (span >= 3000) {
      trackedKm = span;
    }
  }

  const computedLpgPerKm = lpgSpent > 0 ? lpgSpent / Math.max(trackedKm, 10000) : 0;
  const lpgSurchargePerKm =
    computedLpgPerKm > 0
      ? Math.max(0.05, Math.min(0.8, computedLpgPerKm))
      : vehicle.lpgMaintenanceSurchargePerKm;

  const costPerKmTotal = totalSpent > 0 ? totalSpent / Math.max(trackedKm, 10000) : 0;

  return {
    totalSpent,
    lpgSpent,
    generalSpent,
    costPerKmTotal,
    lpgSurchargePerKm,
  };
}

export function getHorizonKm(vehicle: Vehicle, horizon: HorizonKey, customKm: number): number {
  switch (horizon) {
    case '100':
      return 100;
    case 'month':
      return Math.max(1, vehicle.monthlyKm);
    case 'year':
      return Math.max(1, vehicle.monthlyKm * 12);
    case 'custom':
      return Math.max(1, customKm);
  }
}

export function getHorizonLabel(horizon: HorizonKey, km: number): string {
  switch (horizon) {
    case '100':
      return '100 км';
    case 'month':
      return 'міс.';
    case 'year':
      return 'рік';
    case 'custom':
      return `${formatKm(km)}`;
  }
}

export interface FuelComparisonResult {
  type: FuelType;
  label: string;
  enabled: boolean;
  effectivePrice: number;
  weightedPrice: number;
  isLimitExceeded: boolean;
  activeConsumption: number;
  isUsingRealConsumption: boolean;
  plannedConsumption: number;
  factConsumption: number;
  variancePct: number; // fact vs plan
  currentMonthLiters: number;
  requiredMonthlyLiters: number;
  costPer100Fuel: number;
  costPer100Warmup: number;
  costPer100Service: number;
  costPer100Total: number;
  horizonCost: number;
  costPerKm: number;
  plannedHorizonCost: number;
}

export function computeFuelComparison(params: {
  vehicle: Vehicle;
  refuels: RefuelEntry[];
  services: ServiceEntry[];
  calcMode: CalcMode;
  horizon: HorizonKey;
  customKm: number;
  costBase: CostBase;
  sensitivityPct?: number;
  includeWarmupInLpg: boolean;
}): {
  results: FuelComparisonResult[];
  leader: FuelComparisonResult | null;
  runnerUp: FuelComparisonResult | null;
  savingsPerHorizon: number;
  savingsPerKm: number;
  horizonKm: number;
  planVsFactPct: number;
  breakEvenLpgIncreasePct: number | null;
  breakEvenLpgPumpPrice: number | null;
  lpgServiceSurchargePerKm: number;
} {
  const {
    vehicle,
    refuels,
    services,
    calcMode,
    horizon,
    customKm,
    costBase,
    sensitivityPct = 0,
    includeWarmupInLpg,
  } = params;

  const horizonKm = getHorizonKm(vehicle, horizon, customKm);
  const serviceStats = computeServiceStats(services, vehicle);
  const petrolEffectiveForWarmup = getFuelEffectivePrice(vehicle.fuels.petrol, true);

  const fuelOrder: FuelType[] = ['lpg', 'petrol', 'diesel'];

  const results: FuelComparisonResult[] = fuelOrder.map((type) => {
    const cfg = vehicle.fuels[type];
    const stats = computeRealFuelStats(refuels, vehicle.id, type);
    const factConsumption = stats.computedConsumption ?? cfg.manualActualConsumption;
    const isUsingReal = calcMode !== 'theory' && stats.computedConsumption !== null;
    const activeConsumption = calcMode === 'theory' ? cfg.plannedConsumption : factConsumption;

    const stressedPumpPrice =
      type === 'lpg' && sensitivityPct !== 0
        ? Math.max(0.01, cfg.pumpPrice * (1 + sensitivityPct / 100))
        : cfg.pumpPrice;

    const effectivePrice = getFuelEffectivePrice(cfg, true, stressedPumpPrice);
    const requiredMonthlyLiters = (vehicle.monthlyKm / 100) * activeConsumption;
    const weighted = getWeightedAveragePrice(cfg, requiredMonthlyLiters, true, stressedPumpPrice);

    const priceForCalc =
      horizon === 'month' || horizon === 'year' ? weighted.weightedPrice : effectivePrice;

    const costPer100Fuel = activeConsumption * priceForCalc;
    const costPer100Warmup =
      type === 'lpg' && includeWarmupInLpg
        ? vehicle.lpgWarmupPetrolPer100 * petrolEffectiveForWarmup
        : 0;
    const costPer100Service =
      costBase === 'fuel_service' && type === 'lpg' ? serviceStats.lpgSurchargePerKm * 100 : 0;

    const costPer100Total = costPer100Fuel + costPer100Warmup + costPer100Service;
    const costPerKm = costPer100Total / 100;
    const horizonCost = costPerKm * horizonKm;

    const plannedPrice = getFuelEffectivePrice(cfg, true, stressedPumpPrice);
    const plannedPer100 =
      cfg.plannedConsumption * plannedPrice + costPer100Warmup + costPer100Service;
    const plannedHorizonCost = (plannedPer100 / 100) * horizonKm;

    const variancePct =
      cfg.plannedConsumption > 0
        ? ((factConsumption - cfg.plannedConsumption) / cfg.plannedConsumption) * 100
        : 0;

    return {
      type,
      label: cfg.label,
      enabled: cfg.enabled,
      effectivePrice,
      weightedPrice: weighted.weightedPrice,
      isLimitExceeded: weighted.isLimitExceeded,
      activeConsumption,
      isUsingRealConsumption: isUsingReal,
      plannedConsumption: cfg.plannedConsumption,
      factConsumption,
      variancePct,
      currentMonthLiters: stats.currentMonthLiters,
      requiredMonthlyLiters,
      costPer100Fuel,
      costPer100Warmup,
      costPer100Service,
      costPer100Total,
      horizonCost,
      costPerKm,
      plannedHorizonCost,
    };
  });

  const enabledSorted = results
    .filter((r) => r.enabled)
    .sort((a, b) => a.costPer100Total - b.costPer100Total);

  const leader = enabledSorted[0] ?? null;
  const runnerUp = enabledSorted[1] ?? null;

  const savingsPerHorizon =
    leader && runnerUp ? runnerUp.horizonCost - leader.horizonCost : 0;
  const savingsPerKm = leader && runnerUp ? runnerUp.costPerKm - leader.costPerKm : 0;

  // Plan vs fact variance for leader (or LPG if enabled)
  const varianceTarget = results.find((r) => r.type === 'lpg' && r.enabled) ?? leader;
  const planVsFactPct = varianceTarget ? varianceTarget.variancePct : 0;

  // Compute exact LPG board price & % change from current board price where LPG ties the cheapest non-LPG enabled fuel
  let breakEvenLpgIncreasePct: number | null = null;
  let breakEvenLpgPumpPrice: number | null = null;
  const lpg = results.find((r) => r.type === 'lpg' && r.enabled);
  const bestNonLpg = results
    .filter((r) => r.type !== 'lpg' && r.enabled)
    .sort((a, b) => a.costPer100Total - b.costPer100Total)[0];

  if (lpg && bestNonLpg && lpg.activeConsumption > 0) {
    const lpgCfg = vehicle.fuels.lpg;
    const basePumpPrice = Number(lpgCfg.pumpPrice) || 0;
    const baseFixedPer100 = lpg.costPer100Warmup + lpg.costPer100Service;
    const targetWeightedPrice =
      (bestNonLpg.costPer100Total - baseFixedPer100) / lpg.activeConsumption;

    if (basePumpPrice > 0) {
      if (targetWeightedPrice <= 0) {
        breakEvenLpgPumpPrice = 0;
      } else {
        const pctDisc = lpgCfg.usePercentDiscount ? Math.max(0, Number(lpgCfg.percentDiscount) || 0) : 0;
        const cbDisc = lpgCfg.useCashback ? Math.max(0, Number(lpgCfg.cashbackPercent) || 0) : 0;
        const mult = Math.max(0, 1 - pctDisc / 100) * Math.max(0, 1 - cbDisc / 100);
        const instant = lpgCfg.useInstantDiscount ? Math.max(0, Number(lpgCfg.instantDiscount) || 0) : 0;

        const limit = Math.max(0, Number(lpgCfg.monthlyLimitLiters) || 0);
        const useWeighted =
          (horizon === 'month' || horizon === 'year') &&
          limit > 0 &&
          lpg.requiredMonthlyLiters > limit;
        const discountedShare = useWeighted ? limit / lpg.requiredMonthlyLiters : 1;
        const fullShare = 1 - discountedShare;

        // Solve: discountedShare * max(0, P - instant) * mult + fullShare * P = targetWeightedPrice
        let solvedPump: number | null = null;
        const highSlope = discountedShare * mult + fullShare;
        if (highSlope > 0) {
          const pHigh = (targetWeightedPrice + discountedShare * instant * mult) / highSlope;
          if (pHigh >= instant) {
            solvedPump = pHigh;
          }
        }
        if (solvedPump === null && fullShare > 0) {
          const pLow = targetWeightedPrice / fullShare;
          if (pLow >= 0 && pLow < instant) {
            solvedPump = pLow;
          }
        }
        if (solvedPump === null && highSlope > 0) {
          solvedPump = Math.max(0, targetWeightedPrice / highSlope);
        }

        breakEvenLpgPumpPrice =
          solvedPump !== null && Number.isFinite(solvedPump) ? Math.max(0, solvedPump) : null;
      }

      if (breakEvenLpgPumpPrice !== null) {
        const rawPct = ((breakEvenLpgPumpPrice - basePumpPrice) / basePumpPrice) * 100;
        if (Math.abs(rawPct) < 0.05) {
          breakEvenLpgIncreasePct = 0;
        } else if (Math.abs(rawPct) < 1) {
          breakEvenLpgIncreasePct = Math.round(rawPct * 10) / 10;
        } else {
          breakEvenLpgIncreasePct = Math.round(rawPct);
        }
      }
    }
  }

  return {
    results,
    leader,
    runnerUp,
    savingsPerHorizon,
    savingsPerKm,
    horizonKm,
    planVsFactPct,
    breakEvenLpgIncreasePct,
    breakEvenLpgPumpPrice,
    lpgServiceSurchargePerKm: serviceStats.lpgSurchargePerKm,
  };
}

export function computePaybackData(
  vehicle: Vehicle,
  refuels: RefuelEntry[],
  services: ServiceEntry[]
) {
  const baseComp = computeFuelComparison({
    vehicle,
    refuels,
    services,
    calcMode: 'compare',
    horizon: '100',
    customKm: 100,
    costBase: 'fuel_service',
    sensitivityPct: 0,
    includeWarmupInLpg: true,
  });

  const lpg = baseComp.results.find((r) => r.type === 'lpg')!;
  const petrol = baseComp.results.find((r) => r.type === 'petrol')!;
  const totalInvestment = vehicle.lpgInstallCost + vehicle.lpgRegistrationCost;

  const netSavingsPerKm = petrol.costPerKm - lpg.costPerKm;
  const breakEvenKm = netSavingsPerKm > 0 ? Math.round(totalInvestment / netSavingsPerKm) : null;
  const breakEvenMonths =
    breakEvenKm && vehicle.monthlyKm > 0 ? breakEvenKm / vehicle.monthlyKm : null;

  const drivenOnLpgKm = Math.max(0, vehicle.odometer - vehicle.lpgInstallOdometer);
  const savedSoFar = netSavingsPerKm > 0 ? drivenOnLpgKm * netSavingsPerKm : 0;
  const remainingToBreakEven = Math.max(0, totalInvestment - savedSoFar);
  const progressPct =
    totalInvestment > 0 ? Math.min(100, Math.max(0, (savedSoFar / totalInvestment) * 100)) : 0;

  const maxChartKm = Math.max(
    40000,
    breakEvenKm ? Math.ceil((breakEvenKm * 1.6) / 5000) * 5000 : 50000
  );
  const step = Math.max(2500, Math.round(maxChartKm / 10 / 500) * 500);
  const chartPoints: Array<{ km: number; kmLabel: string; petrolCost: number; lpgTotalCost: number; savings: number }> = [];

  for (let km = 0; km <= maxChartKm; km += step) {
    const pCost = Math.round(petrol.costPerKm * km);
    const gCost = Math.round(totalInvestment + lpg.costPerKm * km);
    chartPoints.push({
      km,
      kmLabel: km === 0 ? '0' : `${(km / 1000).toFixed(km % 1000 === 0 ? 0 : 1)} тис.`,
      petrolCost: pCost,
      lpgTotalCost: gCost,
      savings: pCost - gCost,
    });
  }

  return {
    totalInvestment,
    netSavingsPerKm,
    savingsPerMonth: netSavingsPerKm * vehicle.monthlyKm,
    savingsPerYear: netSavingsPerKm * vehicle.monthlyKm * 12,
    breakEvenKm,
    breakEvenMonths,
    drivenOnLpgKm,
    savedSoFar,
    remainingToBreakEven,
    progressPct,
    lpgCostPer100: lpg.costPer100Total,
    petrolCostPer100: petrol.costPer100Total,
    chartPoints,
    lpg,
    petrol,
  };
}
