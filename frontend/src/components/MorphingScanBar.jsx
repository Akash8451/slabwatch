import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  Check,
  Edit3,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';

const ALLOWED_TYPES = ['image/jpeg', 'image/png'];

function isValidMeterImage(file) {
  if (!file) return false;
  if (ALLOWED_TYPES.includes(file.type)) return true;
  const lower = (file.name || '').toLowerCase();
  return lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
}

export default function MorphingScanBar({
  isOpen,
  isEmptyState,
  onClose,
  onUploadFile,
  onTrySampleMeter,
  onRetryScan,
  canRetryScan,
  onManualSubmit,
  pendingScan,
  onConfirmScan,
  onCancelScan,
  isBusy,
  statusText,
  previewUrl,
  scanError,
  cycleStartKwh = 0,
  disabled = false,
  fileInputRef,
}) {
  const reviewInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const [manualError, setManualError] = useState('');
  const [dropError, setDropError] = useState('');
  const [reviewValue, setReviewValue] = useState('');
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    if (pendingScan) {
      setReviewValue(
        pendingScan.ocr?.kwh !== null && pendingScan.ocr?.kwh !== undefined
          ? String(pendingScan.ocr.kwh)
          : ''
      );
      setReviewError('');
      setDropError('');
      setShowManual(false);
      requestAnimationFrame(() => reviewInputRef.current?.focus());
    }
  }, [pendingScan]);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (file) {
      if (!isValidMeterImage(file)) {
        setDropError('Unsupported file type. Upload a JPG or PNG meter photo.');
      } else {
        setDropError('');
        onUploadFile(file);
      }
    }
    e.target.value = '';
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || isBusy) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!isValidMeterImage(file)) {
      setDropError('Unsupported file type. Drop a JPG or PNG meter photo.');
      return;
    }
    setDropError('');
    onUploadFile(file);
  }

  async function handleManual(e) {
    e.preventDefault();
    setManualError('');
    const num = Number(manualValue);
    if (!Number.isFinite(num) || num <= 0) {
      setManualError('Enter a valid reading greater than 0 kWh.');
      return;
    }
    try {
      await onManualSubmit(num);
      setManualValue('');
      setShowManual(false);
    } catch (err) {
      setManualError(err.message || 'Could not save reading.');
    }
  }

  async function handleConfirmSubmit(e) {
    e.preventDefault();
    setReviewError('');
    const num = Number(reviewValue);
    if (!Number.isFinite(num) || num <= 0) {
      setReviewError('Enter a valid reading greater than 0 kWh.');
      return;
    }
    try {
      await onConfirmScan(num);
    } catch (err) {
      setReviewError(err.message || 'Could not save reading.');
    }
  }

  // Always mount hidden file input so Sub-Header "Upload Photo" button works instantly
  const fileInputNode = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/jpeg,image/png"
      disabled={disabled}
      className="hidden"
      onChange={handleFileChange}
    />
  );

  const visible = isOpen || isEmptyState || Boolean(pendingScan) || isBusy || Boolean(scanError) || Boolean(dropError);
  if (!visible) {
    return fileInputNode;
  }

  const pendingConfidence = Number(pendingScan?.ocr?.confidence ?? 0);
  const pendingNeedsReview =
    Boolean(pendingScan?.ocr?.needsManualReview) || pendingConfidence < 85;
  const pendingCandidates = Array.isArray(pendingScan?.ocr?.candidates)
    ? pendingScan.ocr.candidates
    : [];

  const baseline = Number(cycleStartKwh || 0);
  const dynamicPlaceholder =
    baseline > 0 ? `e.g. ${(baseline + 150).toFixed(1)}` : 'e.g. 4218.5';

  const reviewNum = Number(reviewValue);
  const reviewBelowBaseline =
    reviewValue !== '' && Number.isFinite(reviewNum) && reviewNum > 0 && reviewNum < baseline;

  return (
    <>
      {fileInputNode}
      <section
        aria-label="Meter capture and verification bar"
        className="mb-4 rounded-2xl border border-[#E5E7EB]/80 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
      >
        {/* 2-Step Rekognition Review Strip */}
        {pendingScan ? (
          <form onSubmit={handleConfirmSubmit} className="space-y-3">
            <div role="status" aria-live="polite" className="sr-only">
              Meter reading extracted: {pendingScan.ocr?.kwh ?? 'none'} kWh at{' '}
              {pendingConfidence.toFixed(1)} percent confidence.
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-[15px] font-semibold tracking-tight text-[#111827]">
                  Review Extracted Reading
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    pendingNeedsReview
                      ? 'bg-[#FFFBEB] text-[#B45309]'
                      : 'bg-[#ECFDF5] text-[#047857]'
                  }`}
                >
                  {pendingNeedsReview ? (
                    <AlertTriangle className="h-3 w-3" strokeWidth={1.75} />
                  ) : (
                    <ShieldCheck className="h-3 w-3" strokeWidth={1.75} />
                  )}
                  Rekognition {pendingConfidence.toFixed(1)}%
                </span>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={onCancelScan}
                aria-label="Cancel review"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
              {(pendingScan.previewUrl || previewUrl) && (
                <div className="md:col-span-3">
                  <img
                    src={pendingScan.previewUrl || previewUrl}
                    alt="Cropped meter photo preview"
                    className="h-24 w-full rounded-xl bg-[#F8F9FA] object-contain"
                  />
                </div>
              )}

              <div className={`${pendingScan.previewUrl || previewUrl ? 'md:col-span-5' : 'md:col-span-8'} space-y-2`}>
                <label htmlFor="reviewKwh" className="sr-only">
                  Editable meter reading in kWh
                </label>
                <input
                  ref={reviewInputRef}
                  id="reviewKwh"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0.1"
                  required
                  placeholder={dynamicPlaceholder}
                  value={reviewValue}
                  onChange={(e) => {
                    setReviewValue(e.target.value);
                    setReviewError('');
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3.5 font-mono text-xl font-semibold tabular-nums text-[#111827] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
                />
                {reviewBelowBaseline && (
                  <p className="text-xs font-medium text-[#B45309]">
                    Lower than starting reading ({baseline.toFixed(1)} kWh). Used units will show as 0.
                  </p>
                )}
                {pendingCandidates.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#6B7280]">Candidates:</span>
                    {pendingCandidates.map((cand, idx) => {
                      const candKwh = typeof cand === 'object' ? cand.kwh : cand;
                      const isSelected =
                        reviewValue !== '' && Number(reviewValue) === Number(candKwh);
                      return (
                        <button
                          key={`${candKwh}-${idx}`}
                          type="button"
                          onClick={() => {
                            setReviewValue(String(candKwh));
                            setReviewError('');
                          }}
                          className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums transition ${
                            isSelected
                              ? 'bg-[#111827] text-white'
                              : 'bg-[#F3F4F6] text-[#111827] hover:bg-[#E5E7EB]'
                          }`}
                        >
                          {candKwh} kWh
                        </button>
                      );
                    })}
                  </div>
                )}
                {reviewError && (
                  <p role="alert" className="text-xs font-medium text-[#DC2626]">
                    {reviewError}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row md:col-span-4 md:justify-end">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#111827] px-4 text-xs font-semibold text-white transition hover:bg-[#1F2937] disabled:opacity-60 md:flex-none"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Confirm &amp; Save
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onCancelScan}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-[#E5E7EB] bg-white px-4 text-xs font-medium text-[#111827] transition hover:bg-[#F8F9FA] disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* Capture / Dropzone Strip */
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!disabled) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => !isBusy && !disabled && fileInputRef.current?.click()}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-label="Drop or choose a JPG or PNG meter photo"
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !isBusy && !disabled) {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-dashed px-4 py-3 transition ${
                  disabled
                    ? 'cursor-not-allowed border-[#E5E7EB] opacity-60'
                    : isDragging
                    ? 'cursor-pointer border-[#111827] bg-[#F3F4F6]'
                    : 'cursor-pointer border-[#D1D5DB] hover:border-[#111827]'
                }`}
              >
                {isBusy ? (
                  <div aria-live="polite" className="flex items-center gap-2.5 text-xs font-semibold text-[#111827]">
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                    <span>{statusText || 'Reading meter photo...'}</span>
                  </div>
                ) : (
                  <>
                    <Camera className="h-4 w-4 shrink-0 text-[#111827]" strokeWidth={1.75} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111827]">
                        Drop your meter photo or click to upload
                      </p>
                      <p className="text-[11px] text-[#6B7280]">
                        JPG or PNG only &middot; Amazon Rekognition extracts digits for review
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isBusy || disabled}
                  onClick={() => {
                    setDropError('');
                    onTrySampleMeter();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#111827] px-4 text-xs font-semibold text-white transition hover:bg-[#1F2937] disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Try Sample Meter
                </button>
                <button
                  type="button"
                  disabled={isBusy || disabled}
                  onClick={() => setShowManual((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-xs font-medium text-[#111827] transition hover:bg-[#F8F9FA] disabled:opacity-60"
                >
                  <Edit3 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {showManual ? 'Hide manual' : 'Enter manually'}
                </button>
                {!isEmptyState && !isBusy && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close scan bar"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>
            </div>

            {showManual && (
              <form onSubmit={handleManual} className="flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-3">
                <label htmlFor="manualKwh" className="text-xs font-medium text-[#6B7280]">
                  Manual reading (kWh):
                </label>
                <input
                  id="manualKwh"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0.1"
                  required
                  placeholder={dynamicPlaceholder}
                  value={manualValue}
                  onChange={(e) => {
                    setManualValue(e.target.value);
                    setManualError('');
                  }}
                  className="min-h-[38px] w-44 rounded-full border border-[#E5E7EB] bg-[#F8F9FA] px-3 font-mono text-xs tabular-nums text-[#111827] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
                />
                <button
                  type="submit"
                  disabled={isBusy}
                  className="min-h-[38px] rounded-full bg-[#111827] px-4 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
                >
                  Save Reading
                </button>
                {manualError && (
                  <span role="alert" className="text-xs font-medium text-[#DC2626]">
                    {manualError}
                  </span>
                )}
              </form>
            )}
          </div>
        )}

        {dropError && (
          <div role="alert" className="mt-2.5 flex items-center gap-2 rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>{dropError}</span>
          </div>
        )}

        {scanError && (
          <div role="alert" className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#B45309]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{scanError}</span>
            </div>
            <div className="flex items-center gap-2">
              {canRetryScan && !isBusy && (
                <button
                  type="button"
                  onClick={onRetryScan}
                  className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#B45309] hover:bg-[#FFFBEB]"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
                  Retry
                </button>
              )}
              {!showManual && !pendingScan && (
                <button
                  type="button"
                  onClick={() => setShowManual(true)}
                  className="underline"
                >
                  Enter manually
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
