import { useRef, useState } from 'react';
import { Bell, Check, ChevronRight, Edit3, Loader2, ReceiptText } from 'lucide-react';
import { calculateBillBreakdown, formatInr } from '../lib/tariffs';
import { formatRiskBadge } from '../lib/riskBadge';
import BillBreakdownModal from './BillBreakdownModal';

function formatOcrSource(source, confidence) {
  if (source === 'MANUAL') return 'Manual';
  const conf =
    confidence !== undefined && confidence !== null
      ? `${Number(confidence).toFixed(1)}%`
      : '';
  if (source === 'REKOGNITION_EDITED') return conf ? `Edited · ${conf}` : 'Edited';
  return conf ? `Rekognition ${conf}` : 'Rekognition';
}

export default function MetricsOverviewCard({
  projection,
  latestReading,
  ocr,
  alertSent,
  onEditKwh,
  isBusy,
  hasCuts = false,
  adjustedBill = 0,
  adjustedProjectedUnits = 0,
  adjustedRisk = 'GREEN',
  savingsInr = 0,
  cycleStartKwh = 0,
  sanctionedLoadKw = 2,
  discomCode = 'UPPCL_URBAN',
  onOpenBudgeter,
  onOpenProfile,
}) {
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [editError, setEditError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [editSaved, setEditSaved] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const billBtnRef = useRef(null);

  const usedUnits = Math.max(0, Number(projection?.usedUnits) || 0);
  const baseBill = Number(projection?.projectedBill?.totalBill) || 0;
  const displayBill = hasCuts ? adjustedBill : baseBill;
  const displayPace = hasCuts
    ? adjustedProjectedUnits
    : Math.max(0, Number(projection?.projectedUnits) || 0);
  const currentKwh = ocr?.kwh ?? latestReading?.kwh;
  const source = ocr?.source ?? latestReading?.source ?? 'REKOGNITION';
  const confidence = ocr?.confidence ?? latestReading?.confidence;
  const riskBadge = formatRiskBadge(adjustedRisk);
  const displayBreakdown = calculateBillBreakdown(
    displayPace,
    discomCode,
    sanctionedLoadKw
  );
  const roundedTotal = Math.round(displayBill);
  const roundedEnergy = Math.round(displayBreakdown.energyCharge);
  const roundedFixed = Math.round(displayBreakdown.fixedCharge);
  const dutyAmount =
    displayBreakdown.electricityDuty > 0
      ? Math.max(0, roundedTotal - roundedEnergy - roundedFixed)
      : 0;
  const showSubtraction =
    projection &&
    currentKwh !== undefined &&
    Number(currentKwh) >= Number(cycleStartKwh || 0);

  async function handleEditSubmit(e) {
    e.preventDefault();
    setEditError('');
    const num = Number(editValue);
    if (!Number.isFinite(num) || num <= 0) {
      setEditError('Enter > 0 kWh.');
      return;
    }
    setIsUpdating(true);
    try {
      await onEditKwh(num);
      setEditing(false);
      setEditSaved(true);
      setTimeout(() => setEditSaved(false), 2500);
    } catch (err) {
      setEditError(err?.message || 'Update failed.');
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <section
      aria-label="Projected bill and core metrics"
      className="flex h-full flex-col justify-between rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <div>
        {/* Top label + dynamic semantic risk pill */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-[15px] font-semibold tracking-tight text-[#111827]">
            Projected Cycle Bill
          </p>
          <span
            title={riskBadge.subtext}
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${riskBadge.pillClass}`}
          >
            {riskBadge.label}
          </span>
        </div>

        {/* Giant KPI */}
        <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
          <p className="font-mono text-4xl font-semibold leading-none tracking-tight tabular-nums text-[#111827]">
            {projection ? `₹${formatInr(displayBill)}` : '—'}
          </p>
          {hasCuts && savingsInr > 0 && (
            <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-[#047857]">
              −₹{formatInr(savingsInr)} saved
            </span>
          )}
        </div>
        {hasCuts && savingsInr > 0 && (
          <p className="mt-1 font-mono text-xs tabular-nums text-[#6B7280]">
            Without cuts: <span className="line-through">₹{formatInr(baseBill)}</span>
          </p>
        )}

        {/* Transparent additive billing math button */}
        {projection && (
          <button
            ref={billBtnRef}
            type="button"
            onClick={() => setBreakdownOpen(true)}
            className="group mt-2.5 flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#D1D5DB] bg-[#F8F9FA] px-3 py-2 text-left shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition-colors hover:border-[#111827] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827] focus-visible:ring-offset-1"
          >
            <span className="font-mono text-xs tabular-nums text-[#374151]">
              Energy ₹{formatInr(roundedEnergy)} + Fixed ₹{formatInr(roundedFixed)}
              {dutyAmount > 0 ? ` + Duty ₹${formatInr(dutyAmount)}` : ''}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-xs font-semibold text-[#111827] transition-colors group-hover:border-[#111827] group-hover:bg-[#111827] group-hover:text-white">
              <ReceiptText
                className="h-[13px] w-[13px]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Breakdown</span>
              <ChevronRight
                className="h-[13px] w-[13px] transition-transform group-hover:translate-x-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </span>
          </button>
        )}

        {/* 2×2 Inset Metric Grid (FinPoint style with inline 2px colored accent bar) */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
              <span className="inline-block h-3 w-[2px] rounded-full bg-[#111827]" />
              Units Used
            </p>
            <p className="mt-1 font-mono text-lg font-semibold leading-tight tabular-nums text-[#111827]">
              {projection ? usedUnits.toFixed(0) : '—'}
              {projection && (
                <span className="ml-1 font-sans text-[11px] font-normal text-[#6B7280]">
                  units
                </span>
              )}
            </p>
            {showSubtraction && (
              <p className="mt-0.5 truncate font-mono text-[10px] tabular-nums text-[#6B7280]">
                {Number(currentKwh).toFixed(1)} − {Number(cycleStartKwh).toFixed(0)} start
              </p>
            )}
          </div>

          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
              <span
                className={`inline-block h-3 w-[2px] rounded-full ${
                  adjustedRisk === 'RED'
                    ? 'bg-[#EF4423]'
                    : adjustedRisk === 'AMBER'
                    ? 'bg-[#D97706]'
                    : 'bg-[#059669]'
                }`}
              />
              Month-End Pace
            </p>
            <p className="mt-1 font-mono text-lg font-semibold leading-tight tabular-nums text-[#111827]">
              {projection ? Math.round(displayPace) : '—'}
              {projection && (
                <span className="ml-1 font-sans text-[11px] font-normal text-[#6B7280]">
                  units
                </span>
              )}
            </p>
          </div>

          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <div className="flex items-center justify-between gap-1">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
                <span className="inline-block h-3 w-[2px] rounded-full bg-[#3B82F6]" />
                Latest Meter
              </p>
              {projection && !editing && (
                <button
                  type="button"
                  disabled={isBusy || isUpdating}
                  onClick={() => {
                    setEditValue(currentKwh !== undefined ? String(currentKwh) : '');
                    setEditError('');
                    setEditing(true);
                  }}
                  aria-label="Edit latest meter reading"
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#111827] hover:underline disabled:opacity-50"
                >
                  <Edit3 className="h-3 w-3" strokeWidth={1.75} />
                  Edit
                </button>
              )}
            </div>
            <p className="mt-1 font-mono text-lg font-semibold leading-tight tabular-nums text-[#111827]">
              {currentKwh !== undefined ? Number(currentKwh).toFixed(1) : '—'}
              {currentKwh !== undefined && (
                <span className="ml-1 font-sans text-[11px] font-normal text-[#6B7280]">
                  kWh
                </span>
              )}
            </p>
          </div>

          <div className="rounded-xl bg-[#F8F9FA] p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280]">
              <span className="inline-block h-3 w-[2px] rounded-full bg-[#10B981]" />
              OCR Source
            </p>
            <p className="mt-1 truncate font-mono text-[13px] font-semibold leading-tight tabular-nums text-[#111827]">
              {projection ? formatOcrSource(source, confidence) : '—'}
            </p>
          </div>
        </div>

        {/* Inline edit form */}
        {editing && (
          <form onSubmit={handleEditSubmit} className="mt-3 space-y-1.5">
            <div className="flex gap-1.5">
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0.1"
                required
                disabled={isUpdating || isBusy}
                value={editValue}
                onChange={(e) => {
                  setEditValue(e.target.value);
                  setEditError('');
                }}
                placeholder={`e.g. ${(Number(cycleStartKwh || 0) + 150).toFixed(1)}`}
                className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 font-mono text-xs tabular-nums text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
              />
              <button
                type="submit"
                disabled={isUpdating || isBusy}
                className="inline-flex min-h-[38px] items-center rounded-xl bg-[#111827] px-3 text-xs font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
              >
                {isUpdating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  'Save'
                )}
              </button>
              <button
                type="button"
                disabled={isUpdating || isBusy}
                onClick={() => setEditing(false)}
                className="min-h-[38px] rounded-xl border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#6B7280] hover:text-[#111827]"
              >
                Cancel
              </button>
            </div>
            {editError && (
              <p role="alert" className="text-[11px] font-medium text-[#DC2626]">
                {editError}
              </p>
            )}
          </form>
        )}

        {editSaved && (
          <p role="status" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[#047857]">
            <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
            Reading updated.
          </p>
        )}
      </div>

      {alertSent && (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
          <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />
          Risk alert email sent
        </p>
      )}

      <BillBreakdownModal
        isOpen={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        returnFocusRef={billBtnRef}
        projectedUnits={displayPace}
        hasCuts={hasCuts}
        discomCode={discomCode}
        sanctionedLoadKw={sanctionedLoadKw}
        headlineTotal={roundedTotal}
        onOpenBudgeter={onOpenBudgeter}
        onOpenProfile={onOpenProfile}
      />
    </section>
  );
}
