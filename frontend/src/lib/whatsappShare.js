import { formatRiskBadge } from './riskBadge';
import { formatInr, getTariff } from './tariffs';

const WHOLE_NUMBER_FORMAT = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const KWH_FORMAT = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 1,
});

const DEFAULT_RECOMMENDATION =
  'Trimming the room heater or geyser by 1–2 hrs/day can help avoid the higher rate slab.';

function formatWhole(value) {
  return WHOLE_NUMBER_FORMAT.format(Math.max(0, Math.round(Number(value) || 0)));
}

function formatKwh(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return '—';
  return KWH_FORMAT.format(num);
}

function formatCutHours(hours) {
  const num = Math.max(0, Number(hours) || 0);
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

function resolveBaselineRisk(projectedUnits, cliffThreshold, fallbackRisk = 'GREEN') {
  if (cliffThreshold !== null && cliffThreshold !== undefined) {
    if (projectedUnits > cliffThreshold) return 'RED';
    if (projectedUnits >= cliffThreshold * 0.85) return 'AMBER';
    return 'GREEN';
  }
  return fallbackRisk || 'GREEN';
}

function getRateJumpText(discomCode, cliffThreshold) {
  if (cliffThreshold === null || cliffThreshold === undefined) return '';
  const tariff = getTariff(discomCode);
  const slabs = tariff?.slabs || [];
  const idx = slabs.findIndex((s) => s.upto === cliffThreshold);
  if (idx >= 0 && slabs[idx + 1]) {
    const baseRate = `₹${Number(slabs[idx].rate).toFixed(2)}`;
    const nextRate = `₹${Number(slabs[idx + 1].rate).toFixed(2)}`;
    return ` (${baseRate} → ${nextRate}/unit)`;
  }
  return '';
}

function formatTip(recommendation) {
  const raw = typeof recommendation === 'string' ? recommendation.trim() : '';
  const cleaned = raw
    .replace(/\bRs\.?\s*/gi, '₹')
    .replace(/^tip:\s*/i, '')
    .trim();
  return `Tip: ${cleaned || DEFAULT_RECOMMENDATION}`;
}

export function buildFamilyShareMessage({
  discomCode = 'UPPCL_URBAN',
  discomName = '',
  elapsedDays = 1,
  usedUnits = 0,
  projectedUnits = 0,
  baselineBill = 0,
  baselineRisk = null,
  cliffThreshold = null,
  appliancePresets = [],
  applianceCuts = {},
  adjustedProjectedUnits = 0,
  adjustedBill = 0,
  savingsInr = 0,
  latestKwh = null,
  cycleStartKwh = 0,
  recommendation = '',
}) {
  const safeProjected = Math.max(0, Number(projectedUnits) || 0);
  const safeElapsed = Math.max(1, Math.min(30, Math.round(Number(elapsedDays) || 1)));
  const resolvedRisk =
    baselineRisk || resolveBaselineRisk(safeProjected, cliffThreshold, 'GREEN');
  const isAlert = resolvedRisk === 'RED' || resolvedRisk === 'AMBER';
  const rateJumpText = getRateJumpText(discomCode, cliffThreshold);
  const formattedLatestKwh = formatKwh(latestKwh);
  const formattedCycleStartKwh = formatKwh(cycleStartKwh);
  const formattedThreshold =
    cliffThreshold !== null && cliffThreshold !== undefined
      ? formatWhole(cliffThreshold)
      : null;

  const lines = [
    isAlert
      ? '*SlabWatch — Higher Tariff Alert*'
      : '*SlabWatch — Home Electricity Update*',
    discomName
      ? `${discomName} · Day ${safeElapsed} of 30`
      : `Day ${safeElapsed} of 30`,
    '',
  ];

  const activeCuts = (appliancePresets || [])
    .map((preset) => ({
      label: preset.label,
      hours: Math.max(0, Number(applianceCuts?.[preset.key]) || 0),
    }))
    .filter((item) => item.hours > 0);
  const roundedSavings = Math.max(0, Math.round(Number(savingsInr) || 0));

  if (activeCuts.length > 0 && roundedSavings > 0) {
    // Branch A: Active cuts with savings
    lines.push('*Current Pace (No Cuts):*');
    lines.push(
      `• Month-end forecast: *${formatWhole(safeProjected)} units* (est. *₹${formatInr(baselineBill)}*)`
    );
    if (formattedThreshold) {
      if (safeProjected > cliffThreshold) {
        lines.push(
          `• Rate jump: Crosses *${formattedThreshold}-unit* base slab${rateJumpText}`
        );
      } else {
        lines.push(`• Rate jump: Within *${formattedThreshold}-unit* base slab`);
      }
    }
    lines.push('');
    lines.push(`*Plan to Save ₹${formatInr(roundedSavings)}:*`);
    for (const cut of activeCuts) {
      lines.push(`• ${cut.label}: −${formatCutHours(cut.hours)}h/day`);
    }
    lines.push(
      `• New estimate: *${formatWhole(adjustedProjectedUnits)} units* (*₹${formatInr(adjustedBill)}*)`
    );
  } else if (isAlert) {
    // Branch B: No cuts active, RED or AMBER
    const riskLabel = formatRiskBadge(resolvedRisk).label;
    lines.push(
      `• Used so far: *${formatWhole(usedUnits)} units* (Meter: ${formattedLatestKwh} kWh)`
    );
    lines.push(
      `• Month-end pace: *${formatWhole(safeProjected)} units* (est. *₹${formatInr(baselineBill)}*)`
    );
    if (formattedThreshold) {
      lines.push(
        `• Status: *${riskLabel}* — ${formattedThreshold}-unit base slab${rateJumpText}`
      );
    } else {
      lines.push(`• Status: *${riskLabel}*`);
    }
    lines.push(formatTip(recommendation));
  } else {
    // Branch C: No cuts active, GREEN
    const remainingBeforeCliff =
      cliffThreshold !== null && cliffThreshold !== undefined
        ? Math.max(0, Math.round(cliffThreshold - safeProjected))
        : null;
    lines.push('• Status: *Safe · Base Rate*');
    lines.push(
      `• Used so far: *${formatWhole(usedUnits)} units* (Meter: ${formattedLatestKwh} kWh)`
    );
    lines.push(
      `• Month-end pace: *${formatWhole(safeProjected)} units* (est. *₹${formatInr(baselineBill)}*)`
    );
    if (formattedThreshold && remainingBeforeCliff !== null) {
      lines.push(
        `• Headroom: *${formatWhole(remainingBeforeCliff)} units* left before the ${formattedThreshold}-unit rate jump`
      );
    }
  }

  lines.push('');
  lines.push(
    `Meter: ${formattedLatestKwh} kWh (Cycle start: ${formattedCycleStartKwh} kWh)`
  );

  return lines.join('\n');
}

export function buildWhatsAppShareUrl(message) {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
