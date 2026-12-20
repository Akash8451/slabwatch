import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  HelpCircle,
  Loader2,
  Plus,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import { formatInr, getTariff, TARIFFS } from '../lib/tariffs';

const FALLBACK_DISCOMS = Object.entries(TARIFFS).map(([code, t]) => ({
  code,
  name: t.name,
  state: t.state,
}));

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'budgeter', label: 'Budgeter' },
  { id: 'history', label: 'History' },
];

function formatRateRange(code) {
  const tariff = getTariff(code);
  const rates = tariff.slabs.map((s) => s.rate);
  if (!rates.length) return '';
  return `₹${Math.min(...rates).toFixed(2)}–₹${Math.max(...rates).toFixed(2)}/unit`;
}

function shortProviderPill(discomCode, loadKw) {
  const short = (discomCode || 'UPPCL_URBAN').split('_')[0];
  return `Tariff · ${short} ${loadKw ?? 2} kW`;
}

export default function HeaderProfileDrawer({
  activeTab,
  onTabChange,
  onScanClick,
  profile,
  supportedDiscoms,
  latestReadingKwh,
  onSave,
  isSaving,
  isOpen,
  onOpenChange,
  preselectDiscom = null,
  onClearPreselect,
  onOpenHowItWorks,
  howItWorksBtnRef,
}) {
  const discoms = supportedDiscoms?.length ? supportedDiscoms : FALLBACK_DISCOMS;
  const triggerRef = useRef(null);
  const drawerRef = useRef(null);
  const firstFieldRef = useRef(null);
  const dropdownRef = useRef(null);
  const closeTimerRef = useRef(null);
  const wasOpenRef = useRef(false);

  const [form, setForm] = useState({
    discom: 'UPPCL_URBAN',
    sanctionedLoadKw: 2,
    cycleStartDay: 1,
    cycleStartKwh: 4000,
    alertEmail: '',
  });
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [savedToast, setSavedToast] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!isOpen) {
      setDropdownOpen(false);
      setSavedToast(false);
      setError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (profile) {
      setForm({
        discom: preselectDiscom || profile.discom || 'UPPCL_URBAN',
        sanctionedLoadKw: profile.sanctionedLoadKw ?? 2,
        cycleStartDay: profile.cycleStartDay ?? 1,
        cycleStartKwh: profile.cycleStartKwh ?? 0,
        alertEmail: profile.alertEmail || '',
      });
    }
    if (preselectDiscom && isOpen) {
      onClearPreselect?.();
    }
  }, [profile, isOpen, preselectDiscom, onClearPreselect]);

  useEffect(() => {
    if (dropdownOpen) {
      const idx = discoms.findIndex((d) => d.code === form.discom);
      setHighlightedIndex(idx >= 0 ? idx : 0);
    }
  }, [dropdownOpen, discoms, form.discom]);

  useEffect(() => {
    if (!dropdownOpen) return;
    function handleOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [dropdownOpen]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const raf = requestAnimationFrame(() => firstFieldRef.current?.focus());

      function onKeyDown(e) {
        if (e.key === 'Escape') {
          if (dropdownOpen) {
            e.stopPropagation();
            setDropdownOpen(false);
            firstFieldRef.current?.focus();
            return;
          }
          if (!isSaving) onOpenChange(false);
          return;
        }
        if (e.key === 'Tab' && drawerRef.current) {
          const focusables = drawerRef.current.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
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
      triggerRef.current?.focus();
    }
  }, [isOpen, isSaving, dropdownOpen, onOpenChange]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const selectedFormDiscom =
    discoms.find((d) => d.code === form.discom) || discoms[0];
  const previewTariff = getTariff(form.discom);
  const parsedLoad = Number(form.sanctionedLoadKw);
  const safePreviewLoad = Number.isFinite(parsedLoad) && parsedLoad > 0 ? parsedLoad : 0;
  const fixedRatePerKw = Number(previewTariff.fixed_charge_per_kw) || 0;
  const fixedMonthlyTotal = Math.round(fixedRatePerKw * safePreviewLoad * 100) / 100;
  const baselineHigherThanLatest =
    latestReadingKwh !== null &&
    latestReadingKwh !== undefined &&
    Number(form.cycleStartKwh) > Number(latestReadingKwh);
  const emailTrimmed = form.alertEmail.trim();
  const emailLooksInvalid =
    emailTrimmed.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed);

  function handleSafeClose() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (!isSaving) {
      setDropdownOpen(false);
      onOpenChange(false);
    }
  }

  function handleDropdownKeyDown(e) {
    if (!dropdownOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setDropdownOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((i) => (i + 1) % discoms.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((i) => (i - 1 + discoms.length) % discoms.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHighlightedIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setHighlightedIndex(discoms.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const chosen = discoms[highlightedIndex];
      if (chosen) setForm((f) => ({ ...f, discom: chosen.code }));
      setDropdownOpen(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const day = Number(form.cycleStartDay);
    if (!Number.isFinite(day) || day < 1 || day > 28) {
      setError('Billing cycle start day must be between 1 and 28.');
      return;
    }
    const load = Number(form.sanctionedLoadKw);
    if (!Number.isFinite(load) || load <= 0) {
      setError('Sanctioned load must be greater than 0 kW.');
      return;
    }
    const startKwh = Number(form.cycleStartKwh);
    if (!Number.isFinite(startKwh) || startKwh < 0) {
      setError('Starting meter reading must be 0 or higher.');
      return;
    }
    if (emailLooksInvalid) {
      setError('Enter a valid email address or leave Alert email blank.');
      return;
    }

    try {
      await onSave({
        discom: form.discom,
        sanctionedLoadKw: load,
        cycleStartDay: day,
        cycleStartKwh: startKwh,
        alertEmail: emailTrimmed,
      });
      setSavedToast(true);
      closeTimerRef.current = setTimeout(() => {
        setSavedToast(false);
        onOpenChange(false);
      }, 650);
    } catch (err) {
      setError(err.message || 'Could not save your meter profile.');
    }
  }

  return (
    <>
      {/* Non-overlapping Top Bar (h-16) */}
      <header className="w-full">
        <div className="mx-auto flex h-16 max-w-[1380px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Left: SlabWatch geometric mark + wordmark */}
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#111827] text-white">
              <Zap className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <span className="text-[15px] font-bold tracking-tight text-[#111827]">
              SlabWatch
            </span>
          </div>

          {/* Center (Desktop): Floating pill navigation track */}
          <nav
            aria-label="Dashboard tabs"
            className="hidden items-center gap-1 rounded-full border border-[#E5E7EB] bg-white p-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:inline-flex"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onTabChange(tab.id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827] ${
                    isActive
                      ? 'bg-[#111827] text-white'
                      : 'text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right: 3 compact pill/icon actions */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onScanClick}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-[#111827] px-3.5 text-xs font-semibold text-white transition hover:bg-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827] focus-visible:ring-offset-1"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Scan Meter</span>
            </button>

            <button
              ref={howItWorksBtnRef}
              type="button"
              onClick={onOpenHowItWorks}
              aria-label="How it works and FAQs"
              className="flex h-[38px] w-[38px] items-center justify-center rounded-full border border-[#E5E7EB] bg-white text-[#111827] transition hover:bg-[#F8F9FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
            >
              <HelpCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              ref={triggerRef}
              type="button"
              onClick={() => onOpenChange(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:bg-[#F8F9FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden font-mono tabular-nums sm:inline">
                {shortProviderPill(profile?.discom, profile?.sanctionedLoadKw)}
              </span>
              <span className="sr-only sm:hidden">Profile</span>
            </button>
          </div>
        </div>

        {/* Mobile compact pill bar */}
        <div className="mx-auto max-w-[1380px] px-4 pb-2 md:hidden">
          <nav
            aria-label="Mobile dashboard tabs"
            className="grid grid-cols-3 gap-1 rounded-full border border-[#E5E7EB] bg-white p-1"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onTabChange(tab.id)}
                  className={`min-h-[34px] rounded-full text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#111827] text-white'
                      : 'text-[#6B7280] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Slide-over Profile Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#111827]/40 transition-opacity"
            onClick={handleSafeClose}
            aria-hidden="true"
          />
          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-drawer-title"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E5E7EB] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h2
                  id="profile-drawer-title"
                  className="text-[15px] font-semibold tracking-tight text-[#111827]"
                >
                  Meter &amp; Tariff Profile
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Set your electricity provider, load, and Day-1 meter reading
                </p>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSafeClose}
                aria-label="Close profile drawer"
                className="flex h-10 w-10 items-center justify-center rounded-full text-[#6B7280] transition hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-50"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col overflow-y-auto px-5 py-5"
            >
              <div className="space-y-5">
                <div className="space-y-4">
                  <div ref={dropdownRef} className="relative">
                    <span
                      id="discom-label"
                      className="mb-1.5 block text-xs font-medium text-[#4B5563]"
                    >
                      Electricity provider
                    </span>

                    <button
                      ref={firstFieldRef}
                      type="button"
                      id="discom-trigger"
                      role="combobox"
                      aria-haspopup="listbox"
                      aria-expanded={dropdownOpen}
                      aria-controls="discom-listbox"
                      aria-activedescendant={
                        dropdownOpen
                          ? `discom-opt-${discoms[highlightedIndex]?.code}`
                          : undefined
                      }
                      aria-labelledby="discom-label discom-trigger"
                      onClick={() => setDropdownOpen((v) => !v)}
                      onKeyDown={handleDropdownKeyDown}
                      className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl border bg-white px-3.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827] ${
                        dropdownOpen ? 'border-[#111827]' : 'border-[#E5E7EB] hover:border-[#D1D5DB]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#111827]">
                          {selectedFormDiscom?.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6B7280]">
                          {selectedFormDiscom?.state} · {formatRateRange(selectedFormDiscom?.code)}
                        </p>
                      </div>
                      <ChevronDown
                        strokeWidth={1.75}
                        className={`h-4 w-4 shrink-0 text-[#6B7280] transition-transform ${
                          dropdownOpen ? 'rotate-180 text-[#111827]' : ''
                        }`}
                      />
                    </button>

                    {dropdownOpen && (
                      <ul
                        id="discom-listbox"
                        role="listbox"
                        aria-labelledby="discom-label"
                        className="mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-lg"
                      >
                        {discoms.map((d, idx) => {
                          const isSelected = d.code === form.discom;
                          const isActive = idx === highlightedIndex;
                          return (
                            <li
                              key={d.code}
                              id={`discom-opt-${d.code}`}
                              role="option"
                              aria-selected={isSelected}
                              onMouseEnter={() => setHighlightedIndex(idx)}
                              onClick={() => {
                                setForm((f) => ({ ...f, discom: d.code }));
                                setDropdownOpen(false);
                                firstFieldRef.current?.focus();
                              }}
                              className={`flex cursor-pointer items-start justify-between gap-2 rounded-lg px-3 py-2 text-left transition ${
                                isActive || isSelected ? 'bg-[#F8F9FA]' : 'hover:bg-[#F8F9FA]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-[#111827]">{d.name}</p>
                                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6B7280]">
                                  {d.state} · {formatRateRange(d.code)}
                                </p>
                              </div>
                              {isSelected && (
                                <Check
                                  strokeWidth={1.75}
                                  className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
                                />
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="sanctionedLoadKw"
                        className="mb-1.5 block text-xs font-medium text-[#4B5563]"
                      >
                        Sanctioned load (kW)
                      </label>
                      <input
                        id="sanctionedLoadKw"
                        type="number"
                        inputMode="decimal"
                        step="0.5"
                        min="0.5"
                        required
                        value={form.sanctionedLoadKw}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, sanctionedLoadKw: e.target.value }))
                        }
                        className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3 font-mono text-sm tabular-nums text-[#111827] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="cycleStartDay"
                        className="mb-1.5 block text-xs font-medium text-[#4B5563]"
                      >
                        Cycle start day (1–28)
                      </label>
                      <input
                        id="cycleStartDay"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="28"
                        required
                        value={form.cycleStartDay}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, cycleStartDay: e.target.value }))
                        }
                        className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3 font-mono text-sm tabular-nums text-[#111827] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="cycleStartKwh"
                      className="mb-1.5 block text-xs font-medium text-[#4B5563]"
                    >
                      Starting meter reading (kWh)
                    </label>
                    <input
                      id="cycleStartKwh"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0"
                      required
                      value={form.cycleStartKwh}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, cycleStartKwh: e.target.value }))
                      }
                      className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3 font-mono text-sm tabular-nums text-[#111827] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
                    />
                    <p className="mt-1 text-xs text-[#6B7280]">
                      Your meter&apos;s odometer reading on Day 1 of this billing cycle.
                    </p>
                    {baselineHigherThanLatest && (
                      <p className="mt-1.5 rounded-xl bg-[#FFFBEB] px-3 py-2 text-xs text-[#B45309]">
                        Higher than latest reading ({Number(latestReadingKwh).toFixed(1)} kWh). Used units will show as 0.
                      </p>
                    )}
                  </div>
                </div>

                <div className="border-t border-[#E5E7EB] pt-4">
                  <label
                    htmlFor="alertEmail"
                    className="mb-1.5 block text-xs font-medium text-[#4B5563]"
                  >
                    Alert email <span className="font-normal text-[#6B7280]">(optional)</span>
                  </label>
                  <input
                    id="alertEmail"
                    type="email"
                    inputMode="email"
                    placeholder="you@example.com"
                    value={form.alertEmail}
                    onChange={(e) => setForm((f) => ({ ...f, alertEmail: e.target.value }))}
                    className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3 text-sm text-[#111827] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]"
                  />
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Higher-slab alerts publish via Amazon SNS to subscribed addresses.
                  </p>
                  {emailLooksInvalid && (
                    <p className="mt-1 text-xs font-medium text-[#B45309]">
                      Enter a complete email address.
                    </p>
                  )}
                </div>

                {/* Live Tariff Transparency Card */}
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#111827]">
                      How Your Bill Is Calculated
                    </h3>
                    <span className="text-[11px] font-medium text-[#6B7280]">
                      {previewTariff.state}
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {previewTariff.slabs.map((slab) => (
                      <div
                        key={slab.label}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#4B5563]">{slab.label}</span>
                        <span className="font-mono font-medium tabular-nums text-[#111827]">
                          ₹{Number(slab.rate).toFixed(2)}/unit
                        </span>
                      </div>
                    ))}

                    <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] pt-1.5 text-xs">
                      <span className="text-[#4B5563]">Fixed Load Charge</span>
                      <span className="font-mono font-medium tabular-nums text-[#111827]">
                        ₹{formatInr(fixedRatePerKw)}/kW × {safePreviewLoad} kW = ₹{formatInr(fixedMonthlyTotal)}/mo
                      </span>
                    </div>
                  </div>

                  <p className="mt-2.5 text-[11px] leading-snug text-[#4B5563]">
                    Monthly estimate = Tiered energy charges + Fixed load charge.
                    {previewTariff.duty_percent > 0
                      ? ` (+ ${previewTariff.duty_percent}% electricity duty)`
                      : ''}
                  </p>
                  <p className="mt-1.5 border-t border-[#E5E7EB] pt-2 font-mono text-[10.5px] leading-snug text-[#6B7280]">
                    &lt;85% Safe · 85–100% Near Rate Jump · &gt;100% Higher Slab
                  </p>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                    {error}
                  </p>
                )}
              </div>

              <div className="mt-auto pt-6">
                <div role="status" aria-live="polite" className="sr-only">
                  {savedToast ? 'Profile saved.' : ''}
                </div>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#111827] px-4 text-sm font-semibold text-white transition hover:bg-[#1F2937] disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                      Saving...
                    </>
                  ) : savedToast ? (
                    <>
                      <Check className="h-4 w-4 text-[#34D399]" strokeWidth={1.75} />
                      Saved
                    </>
                  ) : (
                    'Save profile'
                  )}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
