import { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, Settings2, Sparkles } from 'lucide-react';
import {
  APPLIANCE_PRESETS,
  calculateBillBreakdown,
  formatInr,
} from '../lib/tariffs';
import { formatRiskBadge } from '../lib/riskBadge';
import { buildFamilyShareMessage } from '../lib/whatsappShare';
import HeroTrajectoryCard from './HeroTrajectoryCard';
import ShareActions from './ShareActions';

function buildDrafts(presets) {
  const out = {};
  for (const p of presets) {
    out[p.key] = { kw: String(p.kw), maxHours: String(p.maxHours) };
  }
  return out;
}

export default function BudgeterView({
  projection,
  readings,
  elapsedDays,
  usedUnits,
  projectedUnits,
  adjustedProjectedUnits,
  cliffThreshold,
  cycleStartKwh,
  cycleStartDay,
  sanctionedLoadKw,
  discomCode,
  discomName = '',
  latestKwh = null,
  baselineRisk = null,
  appliancePresets,
  onUpdateAppliancePreset,
  onResetAppliancePresets,
  applianceCuts,
  onApplianceCutChange,
  onResetCuts,
  onAutoStayUnderCliff,
  adjustedRisk,
  hasCuts,
  daysRemaining,
}) {
  const [editingDefaults, setEditingDefaults] = useState(false);
  const [drafts, setDrafts] = useState(() => buildDrafts(appliancePresets));
  const [draftErrors, setDraftErrors] = useState({});

  useEffect(() => {
    if (editingDefaults) {
      setDrafts(buildDrafts(appliancePresets));
      setDraftErrors({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingDefaults]);

  if (!projection) {
    return (
      <section className="rounded-2xl border border-[#E5E7EB]/80 bg-white p-8 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <p className="text-[15px] font-semibold text-[#111827]">No forecast to budget yet</p>
        <p className="mt-1 text-xs text-[#6B7280]">
          Scan a meter photo or click Try Sample Meter above to unlock the 3-appliance winter load budgeter.
        </p>
      </section>
    );
  }

  const isCycleComplete = Number(daysRemaining) <= 0;
  const baselineBreakdown = calculateBillBreakdown(
    projectedUnits,
    discomCode,
    sanctionedLoadKw
  );
  const cutBreakdown = calculateBillBreakdown(
    adjustedProjectedUnits,
    discomCode,
    sanctionedLoadKw
  );
  const savingsInr = Math.max(
    0,
    Math.round(baselineBreakdown.totalBill - cutBreakdown.totalBill)
  );
  const aboveCliff = Boolean(cliffThreshold && projectedUnits > cliffThreshold);
  const riskBadge = formatRiskBadge(adjustedRisk);
  const shareMessage = buildFamilyShareMessage({
    discomCode,
    discomName,
    elapsedDays,
    usedUnits,
    projectedUnits,
    baselineBill: baselineBreakdown.totalBill,
    baselineRisk,
    cliffThreshold,
    appliancePresets,
    applianceCuts,
    adjustedProjectedUnits,
    adjustedBill: cutBreakdown.totalBill,
    savingsInr,
    latestKwh,
    cycleStartKwh,
    recommendation: projection?.recommendation || '',
  });

  const hasCustomDefaults = appliancePresets.some((p) => {
    const def = APPLIANCE_PRESETS.find((d) => d.key === p.key);
    return def && (Number(p.kw) !== def.kw || Number(p.maxHours) !== def.maxHours);
  });

  function handleDraftChange(key, field, rawValue) {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: rawValue },
    }));
    const trimmed = rawValue.trim();
    const errKey = `${key}.${field}`;
    if (trimmed === '') {
      setDraftErrors((prev) => ({
        ...prev,
        [errKey]: field === 'kw' ? '0.1–10 kW' : '0.5–24 hrs',
      }));
      return;
    }
    const num = Number(trimmed);
    if (field === 'kw') {
      if (!Number.isFinite(num) || num <= 0 || num > 10) {
        setDraftErrors((prev) => ({ ...prev, [errKey]: '0.1–10 kW' }));
        return;
      }
      setDraftErrors((prev) => {
        const next = { ...prev };
        delete next[errKey];
        return next;
      });
      onUpdateAppliancePreset(key, { kw: Math.round(num * 100) / 100 });
    } else {
      if (!Number.isFinite(num) || num < 0.5 || num > 24) {
        setDraftErrors((prev) => ({ ...prev, [errKey]: '0.5–24 hrs' }));
        return;
      }
      setDraftErrors((prev) => {
        const next = { ...prev };
        delete next[errKey];
        return next;
      });
      onUpdateAppliancePreset(key, { maxHours: Math.round(num * 2) / 2 });
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
      {/* Left (col-span-5): All 3 appliance controls + New Bill vs Savings strip */}
      <section className="rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight text-[#111827]">
            Winter Appliances
          </h2>
          <div className="flex items-center gap-1.5">
            {aboveCliff && !isCycleComplete && (
              <button
                type="button"
                onClick={onAutoStayUnderCliff}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#111827] px-3 text-[11px] font-semibold text-white hover:bg-[#1F2937]"
              >
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                Avoid rate jump
              </button>
            )}
            {hasCuts && (
              <button
                type="button"
                onClick={onResetCuts}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#E5E7EB] bg-white px-3 text-[11px] font-medium text-[#6B7280] hover:text-[#111827]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Live New Bill vs Savings Strip */}
        <div
          aria-live="polite"
          className="mt-4 rounded-xl bg-[#F8F9FA] p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-5">
              <div>
                <p className="text-[11px] font-medium text-[#6B7280]">New Bill</p>
                <p className="font-mono text-xl font-semibold tabular-nums text-[#111827]">
                  ₹{formatInr(cutBreakdown.totalBill)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-[#6B7280]">Savings</p>
                <p
                  className={`font-mono text-xl font-semibold tabular-nums ${
                    savingsInr > 0 ? 'text-[#047857]' : 'text-[#6B7280]'
                  }`}
                >
                  {savingsInr > 0 ? `−₹${formatInr(savingsInr)}` : '₹0'}
                </p>
              </div>
            </div>
            <span
              title={riskBadge.subtext}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${riskBadge.pillClass}`}
            >
              {riskBadge.label}
            </span>
          </div>

          <div className="mt-3 border-t border-[#E5E7EB]/80 pt-3">
            <ShareActions message={shareMessage} />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <p className="text-xs text-[#6B7280]">
            {isCycleComplete ? 'Cycle complete' : 'Adjust daily hours reduced'}
          </p>
          <button
            type="button"
            onClick={() => setEditingDefaults((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#111827] hover:underline"
          >
            <Settings2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            {editingDefaults ? 'Done' : 'Edit defaults'}
          </button>
        </div>

        {editingDefaults && (
          <div className="mt-2 space-y-2 rounded-xl bg-[#F8F9FA] p-3">
            <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
              <span className="font-semibold text-[#111827]">Power (kW) &amp; Max hrs</span>
              {hasCustomDefaults && (
                <button
                  type="button"
                  onClick={() => {
                    onResetAppliancePresets();
                    setDrafts(buildDrafts(APPLIANCE_PRESETS));
                    setDraftErrors({});
                  }}
                  className="font-medium text-[#111827] underline"
                >
                  Reset defaults
                </button>
              )}
            </div>
            {appliancePresets.map((preset) => (
              <div key={preset.key} className="grid grid-cols-[minmax(0,1fr)_76px_76px] items-start gap-2">
                <span className="self-center text-xs font-medium text-[#111827]">
                  {preset.label}
                </span>
                <div>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    aria-label={`${preset.label} kW`}
                    value={drafts[preset.key]?.kw ?? String(preset.kw)}
                    onChange={(e) => handleDraftChange(preset.key, 'kw', e.target.value)}
                    className={`w-full rounded-lg border bg-white px-2 py-1 font-mono text-xs tabular-nums ${
                      draftErrors[`${preset.key}.kw`] ? 'border-[#DC2626]' : 'border-[#E5E7EB]'
                    }`}
                  />
                  {draftErrors[`${preset.key}.kw`] && (
                    <p className="mt-0.5 text-[10px] text-[#DC2626]">
                      {draftErrors[`${preset.key}.kw`]}
                    </p>
                  )}
                </div>
                <div>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    aria-label={`${preset.label} max hours`}
                    value={drafts[preset.key]?.maxHours ?? String(preset.maxHours)}
                    onChange={(e) =>
                      handleDraftChange(preset.key, 'maxHours', e.target.value)
                    }
                    className={`w-full rounded-lg border bg-white px-2 py-1 font-mono text-xs tabular-nums ${
                      draftErrors[`${preset.key}.maxHours`] ? 'border-[#DC2626]' : 'border-[#E5E7EB]'
                    }`}
                  />
                  {draftErrors[`${preset.key}.maxHours`] && (
                    <p className="mt-0.5 text-[10px] text-[#DC2626]">
                      {draftErrors[`${preset.key}.maxHours`]}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className={`mt-2 divide-y divide-[#E5E7EB] ${isCycleComplete ? 'opacity-60' : ''}`}>
          {appliancePresets.map((preset) => {
            const val = Math.min(preset.maxHours, Number(applianceCuts?.[preset.key]) || 0);
            const pct = preset.maxHours > 0 ? (val / preset.maxHours) * 100 : 0;
            const dailyUnits = val * Number(preset.kw || 0);

            return (
              <div key={preset.key} className="py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label
                      htmlFor={`bgt-${preset.key}`}
                      className="text-sm font-semibold text-[#111827]"
                    >
                      {preset.label}
                    </label>
                    <span className="ml-2 font-mono text-[11px] tabular-nums text-[#6B7280]">
                      {Number(preset.kw).toFixed(1)} kW
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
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
                    <span
                      aria-live="polite"
                      className="w-14 text-center font-mono text-xs font-semibold tabular-nums text-[#111827]"
                    >
                      {val.toFixed(1)}h/d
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

                <div className="mt-2.5 flex items-center gap-3">
                  <input
                    id={`bgt-${preset.key}`}
                    type="range"
                    disabled={isCycleComplete}
                    min="0"
                    max={preset.maxHours}
                    step={preset.step}
                    value={val}
                    aria-valuetext={`${val.toFixed(1)} hours per day, saving ${dailyUnits.toFixed(1)} units per day`}
                    onChange={(e) =>
                      onApplianceCutChange(preset.key, Number(e.target.value))
                    }
                    className="heater-slider flex-1 cursor-pointer"
                    style={{
                      background: `linear-gradient(to right, #111827 0%, #111827 ${pct}%, #E5E7EB ${pct}%, #E5E7EB 100%)`,
                    }}
                  />
                  <span
                    className={`w-24 shrink-0 text-right font-mono text-[11px] tabular-nums ${
                      dailyUnits > 0 ? 'font-semibold text-[#047857]' : 'text-[#6B7280]'
                    }`}
                  >
                    {dailyUnits > 0 ? `−${dailyUnits.toFixed(1)} units/d` : '0.0 units/d'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Right (col-span-7): Slab-by-Slab ₹ Breakdown stacked above synced HeroTrajectoryCard */}
      <div className="space-y-4 lg:col-span-7">
        <section className="rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold tracking-tight text-[#111827]">
              Slab-by-Slab ₹ Bill Breakdown
            </h2>
            {hasCuts && savingsInr > 0 && (
              <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[#047857]">
                −₹{formatInr(savingsInr)} saved
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                  <th className="rounded-l-lg px-3 py-2">Tariff Slab</th>
                  <th className="px-3 py-2 text-right">Without cuts</th>
                  <th className="rounded-r-lg px-3 py-2 text-right">With Cuts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]">
                {baselineBreakdown.slabs.map((baseSlab, idx) => {
                  const cutSlab = cutBreakdown.slabs[idx];
                  const avoided =
                    hasCuts && baseSlab.unitsInSlab > 0 && cutSlab.unitsInSlab === 0;
                  return (
                    <tr key={baseSlab.label} className={avoided ? 'bg-[#ECFDF5]/60' : ''}>
                      <td className="px-3 py-2.5 text-[#111827]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{baseSlab.label}</span>
                          <span className="font-mono text-[11px] tabular-nums text-[#6B7280]">
                            ₹{baseSlab.ratePerUnit.toFixed(2)}/unit
                          </span>
                          {avoided && (
                            <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                              Avoided
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#6B7280]">
                        <div>₹{formatInr(baseSlab.cost)}</div>
                        <div className="text-[11px]">{baseSlab.unitsInSlab.toFixed(0)} units</div>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums ${
                          avoided ? 'font-semibold text-[#047857]' : 'font-medium text-[#111827]'
                        }`}
                      >
                        <div>₹{formatInr(cutSlab.cost)}</div>
                        <div className="text-[11px] text-[#6B7280]">
                          {cutSlab.unitsInSlab.toFixed(0)} units
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {(baselineBreakdown.electricityDuty > 0 || cutBreakdown.electricityDuty > 0) && (
                  <tr className="text-[#6B7280]">
                    <td className="px-3 py-2">
                      Electricity Duty{' '}
                      <span className="font-mono text-[11px] tabular-nums">
                        ({baselineBreakdown.dutyPercent}%)
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      ₹{formatInr(baselineBreakdown.electricityDuty)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#111827]">
                      ₹{formatInr(cutBreakdown.electricityDuty)}
                    </td>
                  </tr>
                )}

                <tr className="text-[#6B7280]">
                  <td className="px-3 py-2">
                    Fixed Load Charge{' '}
                    <span className="font-mono text-[11px] tabular-nums">
                      ({sanctionedLoadKw} kW)
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    ₹{formatInr(baselineBreakdown.fixedCharge)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-[#111827]">
                    ₹{formatInr(cutBreakdown.fixedCharge)}
                  </td>
                </tr>
              </tbody>
              <tfoot>
                <tr className="border-t border-[#E5E7EB] font-semibold text-[#111827]">
                  <td className="px-3 py-3 text-sm">Estimated Total</td>
                  <td className="px-3 py-3 text-right font-mono text-sm tabular-nums">
                    ₹{formatInr(baselineBreakdown.totalBill)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono text-sm tabular-nums ${
                      hasCuts && savingsInr > 0 ? 'text-[#047857]' : 'text-[#111827]'
                    }`}
                  >
                    ₹{formatInr(cutBreakdown.totalBill)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        <HeroTrajectoryCard
          readings={readings}
          elapsedDays={elapsedDays || 1}
          usedUnits={usedUnits}
          projectedUnits={projectedUnits}
          adjustedProjectedUnits={adjustedProjectedUnits}
          cliffThreshold={cliffThreshold}
          cycleStartKwh={cycleStartKwh}
          cycleStartDay={cycleStartDay}
          hasCuts={hasCuts}
          activeRisk={adjustedRisk}
          discomCode={discomCode}
        />
      </div>
    </div>
  );
}
