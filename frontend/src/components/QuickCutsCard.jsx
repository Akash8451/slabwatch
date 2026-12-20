import { ArrowRight, Minus, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { buildFamilyShareMessage } from '../lib/whatsappShare';
import ShareActions from './ShareActions';

export default function QuickCutsCard({
  appliancePresets,
  applianceCuts,
  onApplianceCutChange,
  onAutoStayUnderCliff,
  onResetCuts,
  onOpenBudgeter,
  aboveCliff = false,
  hasCuts = false,
  isCycleComplete = false,
  hasProjection = false,
  discomCode = 'UPPCL_URBAN',
  discomName = '',
  elapsedDays = 1,
  usedUnits = 0,
  projectedUnits = 0,
  baselineBill = 0,
  baselineRisk = null,
  adjustedProjectedUnits = 0,
  adjustedBill = 0,
  savingsInr = 0,
  cliffThreshold = null,
  latestKwh = null,
  cycleStartKwh = 0,
  recommendation = '',
}) {
  // Show only Room Heater and Storage Geyser on Overview
  const quickPresets = appliancePresets.filter(
    (p) => p.key === 'heater' || p.key === 'geyser'
  );

  const shareMessage = buildFamilyShareMessage({
    discomCode,
    discomName,
    elapsedDays,
    usedUnits,
    projectedUnits,
    baselineBill,
    baselineRisk,
    cliffThreshold,
    appliancePresets,
    applianceCuts,
    adjustedProjectedUnits,
    adjustedBill,
    savingsInr,
    latestKwh,
    cycleStartKwh,
    recommendation,
  });

  return (
    <section
      aria-label="Quick load cuts"
      className="flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight text-[#111827]">
            Quick Load Cuts
          </h2>
          <div className="flex items-center gap-1.5">
            {aboveCliff && !isCycleComplete && (
              <button
                type="button"
                onClick={onAutoStayUnderCliff}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-[#111827] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
              >
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                Avoid rate jump
              </button>
            )}
            {hasCuts && (
              <button
                type="button"
                onClick={onResetCuts}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] font-medium text-[#6B7280] transition hover:text-[#111827]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className={`divide-y divide-[#E5E7EB] ${isCycleComplete ? 'opacity-60' : ''}`}>
          {quickPresets.map((preset) => {
            const val = Math.min(preset.maxHours, Number(applianceCuts?.[preset.key]) || 0);
            const pct = preset.maxHours > 0 ? (val / preset.maxHours) * 100 : 0;
            const dailyUnits = val * Number(preset.kw || 0);

            return (
              <div key={preset.key} className="py-3 first:pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <label
                      htmlFor={`quick-${preset.key}`}
                      className="block whitespace-nowrap text-xs font-semibold text-[#111827]"
                    >
                      {preset.label}
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-[#6B7280]">
                      {Number(preset.kw).toFixed(1)} kW
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={isCycleComplete || val <= 0}
                      aria-label={`Decrease ${preset.label} cut`}
                      onClick={() =>
                        onApplianceCutChange(
                          preset.key,
                          Math.max(0, Math.round((val - preset.step) * 10) / 10)
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                    <span className="w-11 text-center font-mono text-[11px] font-semibold tabular-nums text-[#111827]">
                      {val.toFixed(1)}h
                    </span>
                    <button
                      type="button"
                      disabled={isCycleComplete || val >= preset.maxHours}
                      aria-label={`Increase ${preset.label} cut`}
                      onClick={() =>
                        onApplianceCutChange(
                          preset.key,
                          Math.min(
                            preset.maxHours,
                            Math.round((val + preset.step) * 10) / 10
                          )
                        )
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8F9FA] disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-2.5">
                  <input
                    id={`quick-${preset.key}`}
                    type="range"
                    disabled={isCycleComplete}
                    min="0"
                    max={preset.maxHours}
                    step={preset.step}
                    value={val}
                    aria-valuetext={`${val.toFixed(1)} hours per day`}
                    onChange={(e) =>
                      onApplianceCutChange(preset.key, Number(e.target.value))
                    }
                    className="heater-slider w-full flex-1 cursor-pointer"
                    style={{
                      background: `linear-gradient(to right, #111827 0%, #111827 ${pct}%, #E5E7EB ${pct}%, #E5E7EB 100%)`,
                    }}
                  />
                  <span
                    className={`w-20 shrink-0 text-right font-mono text-[11px] tabular-nums ${
                      dailyUnits > 0 ? 'font-semibold text-[#047857]' : 'text-[#6B7280]'
                    }`}
                  >
                    {dailyUnits > 0 ? `−${dailyUnits.toFixed(1)}/d` : '0.0/d'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-3 space-y-3 border-t border-[#E5E7EB] pt-3">
        <ShareActions message={shareMessage} disabled={!hasProjection} />
        <button
          type="button"
          onClick={onOpenBudgeter}
          className="inline-flex w-full items-center justify-between text-xs font-semibold text-[#111827] transition hover:text-[#047857]"
        >
          <span>All appliances &amp; slab diff</span>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </section>
  );
}
