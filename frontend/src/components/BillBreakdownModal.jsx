import { useEffect, useRef } from 'react';
import { ArrowRight, SlidersHorizontal, X } from 'lucide-react';
import { formatRiskBadge } from '../lib/riskBadge';
import { calculateBillBreakdown, formatInr, getTariff } from '../lib/tariffs';

function formatRange(label) {
  return label.replace('-', '–');
}

const THRESHOLDS = [
  { range: '<85%', risk: 'GREEN' },
  { range: '85–100%', risk: 'AMBER' },
  { range: '>100%', risk: 'RED' },
];

export default function BillBreakdownModal({
  isOpen,
  onClose,
  returnFocusRef,
  projectedUnits = 0,
  hasCuts = false,
  discomCode = 'UPPCL_URBAN',
  sanctionedLoadKw = 2,
  headlineTotal = null,
  onOpenBudgeter,
  onOpenProfile,
}) {
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const raf = requestAnimationFrame(() => closeBtnRef.current?.focus());

      function onKeyDown(e) {
        if (e.key === 'Escape') {
          onClose();
          return;
        }
        if (e.key === 'Tab' && dialogRef.current) {
          const focusables = dialogRef.current.querySelectorAll(
            'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          );
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }

      window.addEventListener('keydown', onKeyDown);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [isOpen, onClose, returnFocusRef]);

  if (!isOpen) return null;

  const tariff = getTariff(discomCode);
  const breakdown = calculateBillBreakdown(
    projectedUnits,
    discomCode,
    sanctionedLoadKw
  );
  const roundedTotal =
    headlineTotal !== null && headlineTotal !== undefined
      ? Math.round(Number(headlineTotal) || 0)
      : Math.round(breakdown.totalBill);
  const roundedEnergy = Math.round(breakdown.energyCharge);
  const roundedFixed = Math.round(breakdown.fixedCharge);
  const dutyDisplay =
    breakdown.electricityDuty > 0
      ? Math.max(0, roundedTotal - roundedEnergy - roundedFixed)
      : 0;
  const activeSlabs = breakdown.slabs.filter((s) => s.unitsInSlab > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#111827]/40 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-breakdown-title"
        className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="bill-breakdown-title"
                className="text-[15px] font-semibold tracking-tight text-[#111827]"
              >
                Bill Breakdown
              </h2>
              <span className="rounded-full bg-[#F8F9FA] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[#4B5563]">
                {hasCuts ? 'With cuts' : 'Current pace'} · {Math.round(projectedUnits)} units
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6B7280]">
              {tariff.name} · {tariff.state} ·{' '}
              <span className="font-mono tabular-nums">{sanctionedLoadKw} kW</span> load
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close bill breakdown"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Line-by-line receipt */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-4">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Itemized Forecast Receipt
            </p>

            <div className="space-y-2 text-xs">
              {activeSlabs.length > 0 ? (
                activeSlabs.map((slab) => (
                  <div
                    key={slab.label}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="font-mono tabular-nums text-[#374151]">
                      {formatRange(slab.label)} ({slab.unitsInSlab.toFixed(0)} × ₹
                      {Number(slab.ratePerUnit).toFixed(2)})
                    </span>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-[#111827]">
                      ₹{formatInr(slab.cost)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="flex items-baseline justify-between gap-3 text-[#6B7280]">
                  <span>Energy charges (0 units)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#111827]">
                    ₹0
                  </span>
                </div>
              )}

              <div className="flex items-baseline justify-between gap-3 border-t border-[#E5E7EB] pt-2">
                <span className="text-[#374151]">
                  Fixed Load Charge{' '}
                  <span className="font-mono tabular-nums text-[#6B7280]">
                    ({sanctionedLoadKw} kW × ₹{formatInr(breakdown.fixedChargePerKw)})
                  </span>
                </span>
                <span className="shrink-0 font-mono font-semibold tabular-nums text-[#111827]">
                  ₹{formatInr(roundedFixed)}
                </span>
              </div>

              {dutyDisplay > 0 && (
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[#374151]">
                    Electricity Duty{' '}
                    <span className="font-mono tabular-nums text-[#6B7280]">
                      ({breakdown.dutyPercent}%)
                    </span>
                  </span>
                  <span className="shrink-0 font-mono font-semibold tabular-nums text-[#111827]">
                    ₹{formatInr(dutyDisplay)}
                  </span>
                </div>
              )}

              <div className="flex items-baseline justify-between gap-3 border-t border-[#D1D5DB] pt-2.5 text-sm">
                <span className="font-semibold text-[#111827]">Estimated Total</span>
                <span className="font-mono font-semibold tabular-nums text-[#111827]">
                  ₹{formatInr(roundedTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Full DISCOM tariff table */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              {tariff.state} Tariff Tiers
            </p>
            <div className="overflow-hidden rounded-xl border border-[#E5E7EB]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="px-3 py-2">Slab Range</th>
                    <th className="px-3 py-2 text-right">Rate / Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {tariff.slabs.map((slab) => (
                    <tr key={slab.label}>
                      <td className="px-3 py-2 font-mono tabular-nums text-[#111827]">
                        {formatRange(slab.label)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-[#111827]">
                        ₹{Number(slab.rate).toFixed(2)}/unit
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Status thresholds */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Status Badge Thresholds (vs. Base Slab Limit)
            </p>
            <div className="flex flex-wrap gap-2">
              {THRESHOLDS.map(({ range, risk }) => {
                const badge = formatRiskBadge(risk);
                return (
                  <span
                    key={risk}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${badge.pillClass}`}
                  >
                    <span className="font-mono tabular-nums">{range}</span>
                    <span>{badge.label}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F8F9FA] px-5 py-3">
          {onOpenProfile && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.75} />
              Change DISCOM in Profile
            </button>
          )}
          {onOpenBudgeter && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenBudgeter();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#111827] px-4 text-xs font-semibold text-white hover:bg-[#1F2937]"
            >
              Open Budgeter tab
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
