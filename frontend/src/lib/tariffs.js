// Mirrors backend/shared/tariffs.json and backend/shared/slab_engine.py
// for instant client-side recalculation in the Heater-Hours Slider.

export const HEATER_KW = 2.0; // Standard 2 kW room heater / geyser = 2 units/hour

export const TARIFFS = {
  UPPCL_URBAN: {
    name: 'UPPCL Urban Domestic (LMV-1, FY 2026-27)',
    state: 'Uttar Pradesh',
    fixed_charge_per_kw: 110.0,
    duty_percent: 5.0,
    slabs: [
      { upto: 150, rate: 5.5, label: '0-150 units' },
      { upto: 300, rate: 6.0, label: '151-300 units' },
      { upto: null, rate: 6.5, label: '301+ units' },
    ],
  },
  UPPCL_RURAL: {
    name: 'UPPCL Rural Metered Domestic (LMV-1, FY 2026-27)',
    state: 'Uttar Pradesh',
    fixed_charge_per_kw: 90.0,
    duty_percent: 5.0,
    slabs: [
      { upto: 100, rate: 3.35, label: '0-100 units' },
      { upto: 150, rate: 3.85, label: '101-150 units' },
      { upto: 300, rate: 5.0, label: '151-300 units' },
      { upto: null, rate: 5.5, label: '301+ units' },
    ],
  },
  DELHI_DOMESTIC: {
    name: 'Delhi Domestic (BSES / TPDDL)',
    state: 'Delhi',
    fixed_charge_per_kw: 50.0,
    duty_percent: 5.0,
    slabs: [
      { upto: 200, rate: 3.0, label: '0-200 units' },
      { upto: 400, rate: 4.5, label: '201-400 units' },
      { upto: 800, rate: 6.5, label: '401-800 units' },
      { upto: 1200, rate: 7.0, label: '801-1200 units' },
      { upto: null, rate: 8.0, label: '1201+ units' },
    ],
  },
  BESCOM_KARNATAKA: {
    name: 'BESCOM Domestic (LT-1, FY 2026-27)',
    state: 'Karnataka',
    fixed_charge_per_kw: 150.0,
    duty_percent: 5.0,
    slabs: [
      { upto: 100, rate: 4.75, label: '0-100 units' },
      { upto: 200, rate: 5.8, label: '101-200 units' },
      { upto: null, rate: 7.0, label: '201+ units' },
    ],
  },
  MSEDCL_MAHARASHTRA: {
    name: 'MSEDCL Maharashtra Domestic (LT-1)',
    state: 'Maharashtra',
    fixed_charge_per_kw: 125.0,
    duty_percent: 16.0,
    slabs: [
      { upto: 100, rate: 4.71, label: '0-100 units' },
      { upto: 300, rate: 10.29, label: '101-300 units' },
      { upto: 500, rate: 14.55, label: '301-500 units' },
      { upto: null, rate: 16.64, label: '501+ units' },
    ],
  },
};

export function getTariff(discomCode) {
  return TARIFFS[discomCode] || TARIFFS.UPPCL_URBAN;
}

export function computeBillClient(units, sanctionedLoadKw, discomCode) {
  const tariff = getTariff(discomCode);
  let remaining = Math.max(0, Number(units) || 0);
  let prevLimit = 0;
  let energyCharge = 0;
  let currentSlabIndex = 0;

  tariff.slabs.forEach((slab, idx) => {
    const capacity = slab.upto === null ? remaining : slab.upto - prevLimit;
    const slabUnits = Math.min(remaining, capacity);
    if (slabUnits > 0) {
      energyCharge += Math.round(slabUnits * slab.rate * 100) / 100;
      currentSlabIndex = idx;
      remaining -= slabUnits;
    }
    if (slab.upto !== null) {
      prevLimit = slab.upto;
    }
  });

  const fixedCharge = Math.round((Number(sanctionedLoadKw) || 0) * tariff.fixed_charge_per_kw * 100) / 100;
  const duty = Math.round(energyCharge * (tariff.duty_percent / 100) * 100) / 100;
  const totalBill = Math.round((energyCharge + fixedCharge + duty) * 100) / 100;

  return {
    energyCharge: Math.round(energyCharge * 100) / 100,
    fixedCharge,
    electricityDuty: duty,
    totalBill,
    currentSlab: tariff.slabs[currentSlabIndex].label,
    currentRate: tariff.slabs[currentSlabIndex].rate,
  };
}

export function simulateHeaterCut({
  projection,
  cutHoursPerDay,
  sanctionedLoadKw,
  discomCode,
}) {
  if (!projection) return null;

  const daysRemaining = Math.max(1, Number(projection.daysRemaining) || 1);
  const usedUnits = Math.max(0, Number(projection.usedUnits) || 0);
  const baseProjectedUnits = Math.max(usedUnits, Number(projection.projectedUnits) || 0);
  const baseProjectedBill =
    Number(projection.projectedBill?.totalBill) ||
    computeBillClient(baseProjectedUnits, sanctionedLoadKw, discomCode).totalBill;

  const savedUnits = Math.round(cutHoursPerDay * HEATER_KW * daysRemaining * 100) / 100;
  const adjustedUnits = Math.max(usedUnits, Math.round((baseProjectedUnits - savedUnits) * 100) / 100);
  const actualSavedUnits = Math.max(0, Math.round((baseProjectedUnits - adjustedUnits) * 100) / 100);
  const adjustedBill = computeBillClient(adjustedUnits, sanctionedLoadKw, discomCode);
  const savingsInr = Math.max(0, Math.round(baseProjectedBill - adjustedBill.totalBill));

  const targetThreshold = projection.targetSlabThreshold;
  let adjustedRisk = projection.slabRisk;
  if (targetThreshold !== null && targetThreshold !== undefined) {
    if (adjustedUnits > targetThreshold) {
      adjustedRisk = 'RED';
    } else if (adjustedUnits >= targetThreshold * 0.85) {
      adjustedRisk = 'AMBER';
    } else {
      adjustedRisk = 'GREEN';
    }
  }

  return {
    savedUnits: actualSavedUnits,
    adjustedUnits,
    adjustedBill,
    savingsInr,
    adjustedRisk,
    avoidsSlabJump:
      targetThreshold !== null &&
      targetThreshold !== undefined &&
      baseProjectedUnits > targetThreshold &&
      adjustedUnits <= targetThreshold,
  };
}

export const APPLIANCE_PRESETS = [
  { key: 'heater', label: 'Room Heater', kw: 2.0, maxHours: 6, step: 0.5 },
  { key: 'geyser', label: 'Storage Geyser', kw: 2.0, maxHours: 3, step: 0.5 },
  { key: 'kettle', label: 'Kettle / Blower', kw: 1.5, maxHours: 2, step: 0.5 },
];

export function calculateBillBreakdown(units, discomCode, sanctionedLoadKw) {
  const tariff = getTariff(discomCode);
  const safeUnits = Math.max(0, Number(units) || 0);
  let remaining = safeUnits;
  let prevLimit = 0;
  let energyCharge = 0;
  const slabs = [];

  const thresholds = tariff.slabs
    .map((s) => s.upto)
    .filter((u) => u !== null && u !== undefined);

  // Determine the active cliff threshold: first threshold >= safeUnits,
  // or the highest finite slab boundary if already past all boundaries.
  const cliffThreshold =
    thresholds.find((t) => safeUnits <= t) ??
    (thresholds.length > 0 ? thresholds[thresholds.length - 1] : null);

  tariff.slabs.forEach((slab) => {
    const capacity = slab.upto === null ? remaining : slab.upto - prevLimit;
    const unitsInSlab = Math.max(0, Math.min(remaining, capacity));
    const cost = Math.round(unitsInSlab * slab.rate * 100) / 100;
    energyCharge += cost;

    slabs.push({
      label: slab.label,
      ratePerUnit: slab.rate,
      unitsInSlab: Math.round(unitsInSlab * 100) / 100,
      cost,
    });

    remaining -= unitsInSlab;
    if (slab.upto !== null) {
      prevLimit = slab.upto;
    }
  });

  const roundedEnergy = Math.round(energyCharge * 100) / 100;
  const fixedChargePerKw = Number(tariff.fixed_charge_per_kw) || 0;
  const dutyPercent = Number(tariff.duty_percent) || 0;
  const fixedCharge =
    Math.round((Number(sanctionedLoadKw) || 0) * fixedChargePerKw * 100) / 100;
  const electricityDuty = Math.round(roundedEnergy * (dutyPercent / 100) * 100) / 100;
  const totalBill = Math.round((roundedEnergy + fixedCharge + electricityDuty) * 100) / 100;

  return {
    slabs,
    energyCharge: roundedEnergy,
    fixedCharge,
    fixedChargePerKw,
    electricityDuty,
    dutyPercent,
    totalBill,
    cliffThreshold,
  };
}

export function computeAutoStayUnderCliffCuts({
  projectedUnits,
  usedUnits,
  daysRemaining,
  cliffThreshold,
}) {
  const zero = { heater: 0, geyser: 0, kettle: 0 };
  const safeRemaining = Math.max(0, Number(daysRemaining) || 0);
  if (!cliffThreshold || projectedUnits <= cliffThreshold || safeRemaining === 0) {
    return zero;
  }
  const maxReducible = Math.max(0, projectedUnits - usedUnits);
  const targetReduction = Math.min(maxReducible, projectedUnits - cliffThreshold + 0.01);
  const neededDailyUnits = targetReduction / safeRemaining;

  // Allocate realistically in 0.5h increments: start with Room Heater, then Storage Geyser, then Kettle
  const next = { heater: 0, geyser: 0, kettle: 0 };
  let savedDaily = 0;

  const order = ['heater', 'geyser', 'kettle'];
  // Alternate small realistic steps between heater & geyser first before touching kettle
  let safety = 0;
  while (savedDaily + 1e-6 < neededDailyUnits && safety < 40) {
    safety += 1;
    let progressed = false;
    for (const key of order) {
      const preset = APPLIANCE_PRESETS.find((p) => p.key === key);
      if (next[key] + preset.step <= preset.maxHours + 1e-6) {
        if (key === 'kettle' && (next.heater < 2 || next.geyser < 1)) {
          continue;
        }
        next[key] = Math.round((next[key] + preset.step) * 10) / 10;
        savedDaily += preset.step * preset.kw;
        progressed = true;
        if (savedDaily + 1e-6 >= neededDailyUnits) break;
      }
    }
    if (!progressed) break;
  }

  return next;
}

export function formatInr(amount) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}
