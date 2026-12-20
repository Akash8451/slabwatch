import { formatInr } from '../lib/tariffs';
import { formatRiskBadge } from '../lib/riskBadge';

export default function CliffMarginGaugeCard({
  projectedUnits = 0,
  cliffThreshold = null,
  activeRisk = 'GREEN',
  hasCuts = false,
  savingsInr = 0,
  dailyCutUnits = 0,
  recommendation = '',
}) {
  const pctRaw = cliffThreshold
    ? Math.round((Math.max(0, Number(projectedUnits) || 0) / cliffThreshold) * 100)
    : 100;
  const arcFill = Math.max(0, Math.min(1, pctRaw / 130));
  const riskBadge = formatRiskBadge(activeRisk);

  // Semicircular arc geometry (radius 74, center 100,96)
  const r = 74;
  const circumference = Math.PI * r;
  const dashOffset = circumference * (1 - arcFill);

  const cleanRecommendation =
    typeof recommendation === 'string'
      ? recommendation.replace(/\bRs\.?\s*/gi, '₹')
      : '';
  const summarySentence =
    hasCuts && savingsInr > 0
      ? `Saving ${dailyCutUnits.toFixed(1)} units/day keeps you at ${Math.round(projectedUnits)} units and saves ₹${formatInr(savingsInr)}.`
      : cleanRecommendation ||
        (cliffThreshold
          ? `Currently at ${pctRaw}% of your ${cliffThreshold}-unit base slab limit.`
          : 'Usage is in your top tariff slab.');

  return (
    <section
      aria-label="Base slab quota gauge"
      className="flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-[#111827]">
          Base Slab Quota
        </h2>
        <span
          title={riskBadge.subtext}
          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${riskBadge.pillClass}`}
        >
          {riskBadge.label}
        </span>
      </div>

      {/* Semicircular SVG Arc Gauge */}
      <div className="relative mx-auto my-2 w-full max-w-[210px]">
        <svg viewBox="0 0 200 118" className="h-auto w-full" role="img" aria-label={`${pctRaw}% of base slab limit used`}>
          <title>{pctRaw}% of base slab limit used</title>
          {/* Track arc */}
          <path
            d="M 26 98 A 74 74 0 0 1 174 98"
            fill="none"
            stroke="#E5E7EB"
            strokeWidth="16"
            strokeLinecap="round"
          />
          {/* Progress arc */}
          <path
            d="M 26 98 A 74 74 0 0 1 174 98"
            fill="none"
            stroke={riskBadge.gaugeStroke}
            strokeWidth="16"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 220ms ease-out, stroke 200ms ease' }}
          />
        </svg>

        <div className="absolute inset-x-0 bottom-2 text-center">
          <p className={`font-mono text-3xl font-semibold leading-none tracking-tight tabular-nums ${riskBadge.gaugeTextClass}`}>
            {pctRaw}%
          </p>
          <p className="mt-1 text-[11px] text-[#6B7280]">
            {cliffThreshold ? `of ${cliffThreshold}-unit base limit` : 'top slab'}
          </p>
        </div>
      </div>

      <p className="text-center text-xs leading-relaxed text-[#6B7280]">
        {summarySentence}
      </p>
    </section>
  );
}
