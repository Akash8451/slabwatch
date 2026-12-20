import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw, Sparkles, Upload } from 'lucide-react';
import HeaderProfileDrawer from './components/HeaderProfileDrawer';
import HowItWorksModal from './components/HowItWorksModal';
import MorphingScanBar from './components/MorphingScanBar';
import MetricsOverviewCard from './components/MetricsOverviewCard';
import HeroTrajectoryCard from './components/HeroTrajectoryCard';
import SlabAllocationCard from './components/SlabAllocationCard';
import QuickCutsCard from './components/QuickCutsCard';
import CliffMarginGaugeCard from './components/CliffMarginGaugeCard';

const BudgeterView = lazy(() => import('./components/BudgeterView'));
const HistoryView = lazy(() => import('./components/HistoryView'));
import {
  confirmReading,
  fetchDashboard,
  getUploadUrl,
  isApiConfigured,
  saveProfile,
  scanMeterByS3Key,
  scanMeterManual,
  uploadFileToS3,
} from './lib/api';
import { generateSampleMeterImage } from './lib/sampleMeter';
import {
  APPLIANCE_PRESETS,
  calculateBillBreakdown,
  TARIFFS,
} from './lib/tariffs';

const PRESETS_STORAGE_KEY = 'slabwatch_appliance_presets_v1';

const TAB_TITLES = {
  overview: 'Overview',
  budgeter: 'Budgeter',
  history: 'History',
};

function loadSavedPresets() {
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return APPLIANCE_PRESETS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return APPLIANCE_PRESETS;
    return APPLIANCE_PRESETS.map((def) => {
      const match = parsed.find((p) => p && p.key === def.key);
      if (!match) return def;
      const kw = Number(match.kw);
      const maxHours = Number(match.maxHours);
      return {
        ...def,
        kw: Number.isFinite(kw) && kw > 0 && kw <= 10 ? kw : def.kw,
        maxHours:
          Number.isFinite(maxHours) && maxHours >= 0.5 && maxHours <= 24
            ? maxHours
            : def.maxHours,
      };
    });
  } catch {
    return APPLIANCE_PRESETS;
  }
}

function computeCustomAutoStayCuts({
  presets,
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

  const heaterPreset = presets.find((p) => p.key === 'heater');
  const geyserPreset = presets.find((p) => p.key === 'geyser');
  const heaterTarget = Math.min(2, heaterPreset?.maxHours ?? 0);
  const geyserTarget = Math.min(1, geyserPreset?.maxHours ?? 0);
  const maxTotalSteps = presets.reduce(
    (sum, p) => sum + Math.ceil((Number(p.maxHours) || 0) / (p.step || 0.5)),
    0
  );

  const next = { heater: 0, geyser: 0, kettle: 0 };
  let savedDaily = 0;
  const order = ['heater', 'geyser', 'kettle'];

  let safety = 0;
  while (savedDaily + 1e-6 < neededDailyUnits && safety < maxTotalSteps + 5) {
    safety += 1;
    let progressed = false;
    for (const key of order) {
      const preset = presets.find((p) => p.key === key);
      if (!preset) continue;
      if (next[key] + preset.step <= preset.maxHours + 1e-6) {
        if (key === 'kettle' && (next.heater < heaterTarget || next.geyser < geyserTarget)) {
          continue;
        }
        next[key] = Math.round((next[key] + preset.step) * 10) / 10;
        savedDaily += preset.step * Number(preset.kw || 0);
        progressed = true;
        if (savedDaily + 1e-6 >= neededDailyUnits) break;
      }
    }
    if (!progressed) break;
  }
  return next;
}

function BentoSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-[296px] animate-pulse rounded-2xl bg-white lg:col-span-4" />
        <div className="h-[296px] animate-pulse rounded-2xl bg-[#E5E7EB]/70 lg:col-span-8" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="h-[248px] animate-pulse rounded-2xl bg-white md:col-span-5" />
        <div className="h-[248px] animate-pulse rounded-2xl bg-white md:col-span-4" />
        <div className="h-[248px] animate-pulse rounded-2xl bg-white md:col-span-3" />
      </div>
    </div>
  );
}

function formatNumber(n) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(
    Number(n) || 0
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [scanBarOpen, setScanBarOpen] = useState(false);
  const [profile, setProfile] = useState({
    discom: 'UPPCL_URBAN',
    sanctionedLoadKw: 2,
    cycleStartDay: 1,
    cycleStartKwh: 4000,
    alertEmail: '',
  });
  const [supportedDiscoms, setSupportedDiscoms] = useState([]);
  const [readings, setReadings] = useState([]);
  const [projection, setProjection] = useState(null);
  const [latestOcr, setLatestOcr] = useState(null);
  const [alertSent, setAlertSent] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [preselectDiscom, setPreselectDiscom] = useState(null);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(true);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [scanError, setScanError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [pendingScan, setPendingScan] = useState(null);
  const [appliancePresets, setAppliancePresets] = useState(loadSavedPresets);
  const [applianceCuts, setApplianceCuts] = useState({
    heater: 0,
    geyser: 0,
    kettle: 0,
  });
  const [canRetryScan, setCanRetryScan] = useState(false);

  const objectUrlRef = useRef(null);
  const lastScanRef = useRef(null);
  const fileInputRef = useRef(null);
  const howItWorksBtnRef = useRef(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        PRESETS_STORAGE_KEY,
        JSON.stringify(appliancePresets)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [appliancePresets]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!isApiConfigured()) {
      setLoadError(
        'Set VITE_API_BASE_URL in frontend/.env to your deployed API endpoint.'
      );
      setIsLoadingDashboard(false);
      return;
    }

    if (!silent) setIsLoadingDashboard(true);
    try {
      setLoadError('');
      const data = await fetchDashboard();
      if (data.profile) setProfile(data.profile);
      if (Array.isArray(data.supportedDiscoms)) setSupportedDiscoms(data.supportedDiscoms);
      if (Array.isArray(data.readings)) setReadings(data.readings);
      if (data.latestProjection) setProjection(data.latestProjection);
    } catch (err) {
      setLoadError(err.message || 'Failed to load dashboard.');
    } finally {
      if (!silent) setIsLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleSaveProfile(payload) {
    setIsSavingProfile(true);
    try {
      const res = await saveProfile(payload);
      if (res.profile) setProfile(res.profile);
      await loadDashboard({ silent: true });
    } finally {
      setIsSavingProfile(false);
    }
  }

  function applyScanResult(res) {
    if (res.projection) {
      setProjection(res.projection);
      setApplianceCuts({ heater: 0, geyser: 0, kettle: 0 });
    }
    if (res.ocr) setLatestOcr(res.ocr);
    setAlertSent(Boolean(res.alertSent));
    if (res.reading) {
      setReadings((prev) => [res.reading, ...prev.slice(0, 29)]);
    }
    setCanRetryScan(false);
    setScanBarOpen(false);
  }

  async function processImageUpload(file, localPreviewUrl) {
    setScanBarOpen(true);
    setScanError('');
    setPendingScan(null);
    setCanRetryScan(false);
    setIsScanning(true);

    if (objectUrlRef.current && objectUrlRef.current !== localPreviewUrl) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    let resolvedPreviewUrl = localPreviewUrl;
    if (!resolvedPreviewUrl) {
      resolvedPreviewUrl = URL.createObjectURL(file);
      objectUrlRef.current = resolvedPreviewUrl;
    }
    setPreviewUrl(resolvedPreviewUrl);
    lastScanRef.current = { file, localPreviewUrl: resolvedPreviewUrl };

    try {
      const contentType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      setScanStatus('Requesting upload URL...');
      const { uploadUrl, s3Key } = await getUploadUrl(contentType);

      setScanStatus('Uploading meter photo...');
      await uploadFileToS3(uploadUrl, file, contentType);

      setScanStatus('Reading digits with Amazon Rekognition...');
      const scanRes = await scanMeterByS3Key(s3Key, { previewOnly: true });
      setPendingScan({
        s3Key,
        ocr: scanRes.ocr || { kwh: null, confidence: 0, candidates: [] },
        previewUrl: resolvedPreviewUrl,
      });
    } catch (err) {
      if (err.data?.ocr) setLatestOcr(err.data.ocr);
      setCanRetryScan(true);
      setScanError(
        err.message || 'Could not scan meter photo. Retry or enter reading manually.'
      );
    } finally {
      setIsScanning(false);
      setScanStatus('');
    }
  }

  function handleRetryScan() {
    if (lastScanRef.current?.file) {
      processImageUpload(lastScanRef.current.file, lastScanRef.current.localPreviewUrl);
    }
  }

  async function handleConfirmScan(editedKwh) {
    if (!pendingScan) return;
    setScanError('');
    setIsScanning(true);
    setScanStatus('Saving reading...');
    try {
      const ocrKwh = pendingScan.ocr?.kwh;
      const numericKwh = Number(editedKwh);
      const res = await confirmReading({
        manualKwh: numericKwh,
        s3Key: pendingScan.s3Key,
        ocrConfidence: pendingScan.ocr?.confidence,
        ocrSource:
          numericKwh === Number(ocrKwh)
            ? 'REKOGNITION_VERIFIED'
            : 'REKOGNITION_EDITED',
      });
      applyScanResult(res);
      setPendingScan(null);
    } catch (err) {
      setScanError(err.message || 'Could not save reading.');
      throw err;
    } finally {
      setIsScanning(false);
      setScanStatus('');
    }
  }

  function handleCancelPendingScan() {
    setPendingScan(null);
    setScanError('');
    setCanRetryScan(false);
  }

  async function handleTrySampleMeter() {
    setScanBarOpen(true);
    setScanError('');
    const base = Number(profile?.cycleStartKwh) || 0;
    const sampleReading = base > 0 ? Math.round((base + 218.5) * 10) / 10 : 4218.5;
    try {
      const { file, previewUrl: sampleUrl } = await generateSampleMeterImage(sampleReading);
      await processImageUpload(file, sampleUrl);
    } catch (err) {
      setScanError(err.message || 'Failed to generate sample meter.');
    }
  }

  async function handleManualSubmit(manualKwh) {
    setScanError('');
    setIsScanning(true);
    setScanStatus('Saving reading...');
    try {
      const scanRes = await scanMeterManual(manualKwh);
      applyScanResult(scanRes);
    } finally {
      setIsScanning(false);
      setScanStatus('');
    }
  }

  function handleUpdateAppliancePreset(key, patch) {
    setAppliancePresets((prev) =>
      prev.map((p) => (p.key === key ? { ...p, ...patch } : p))
    );
    if (patch.maxHours !== undefined) {
      setApplianceCuts((prev) => ({
        ...prev,
        [key]: Math.min(prev[key] || 0, patch.maxHours),
      }));
    }
  }

  function handleResetAppliancePresets() {
    setAppliancePresets(APPLIANCE_PRESETS);
    setApplianceCuts((prev) => {
      const clamped = {};
      for (const p of APPLIANCE_PRESETS) {
        clamped[p.key] = Math.min(prev[p.key] || 0, p.maxHours);
      }
      return clamped;
    });
  }

  const latestReading = readings[0] || null;
  const discomCode = profile?.discom || 'UPPCL_URBAN';
  const discomName =
    supportedDiscoms.find((d) => d.code === discomCode)?.name ||
    TARIFFS[discomCode]?.name ||
    'UPPCL Urban Domestic';
  const sanctionedLoadKw = profile?.sanctionedLoadKw ?? 2;

  const usedUnits = Math.max(0, Number(projection?.usedUnits) || 0);
  const projectedUnits = Math.max(usedUnits, Number(projection?.projectedUnits) || 0);
  const elapsedDays = projection ? Math.max(1, Number(projection.daysElapsed) || 1) : null;
  const remainingDays = Math.max(
    0,
    Number(projection?.daysRemaining ?? (elapsedDays ? 30 - elapsedDays : 0))
  );
  const isCycleComplete = Boolean(projection && remainingDays <= 0);

  const dailyCutUnits = appliancePresets.reduce(
    (sum, p) => sum + (Number(applianceCuts[p.key]) || 0) * (Number(p.kw) || 0),
    0
  );
  const cycleCutUnits = dailyCutUnits * remainingDays;
  const adjustedProjectedUnits = Math.max(usedUnits, projectedUnits - cycleCutUnits);
  const hasCuts = dailyCutUnits > 0 && remainingDays > 0;

  const baselineBreakdown = calculateBillBreakdown(
    projectedUnits,
    discomCode,
    sanctionedLoadKw
  );
  const adjustedBreakdown = calculateBillBreakdown(
    adjustedProjectedUnits,
    discomCode,
    sanctionedLoadKw
  );
  const savingsInr = Math.max(
    0,
    Math.round(baselineBreakdown.totalBill - adjustedBreakdown.totalBill)
  );
  const cliffThreshold =
    projection?.targetSlabThreshold ?? baselineBreakdown.cliffThreshold;
  const aboveCliff = Boolean(cliffThreshold && projectedUnits > cliffThreshold);

  let baselineRisk = projection?.slabRisk || 'GREEN';
  if (projection && cliffThreshold !== null && cliffThreshold !== undefined) {
    if (projectedUnits > cliffThreshold) {
      baselineRisk = 'RED';
    } else if (projectedUnits >= cliffThreshold * 0.85) {
      baselineRisk = 'AMBER';
    } else {
      baselineRisk = 'GREEN';
    }
  }

  let activeRisk = baselineRisk;
  if (projection && cliffThreshold !== null && cliffThreshold !== undefined) {
    const compareUnits = hasCuts ? adjustedProjectedUnits : projectedUnits;
    if (compareUnits > cliffThreshold) {
      activeRisk = 'RED';
    } else if (compareUnits >= cliffThreshold * 0.85) {
      activeRisk = 'AMBER';
    } else {
      activeRisk = 'GREEN';
    }
  }
  const latestKwhValue = latestReading?.kwh ?? latestOcr?.kwh ?? null;

  function handleApplianceCutChange(key, value) {
    setApplianceCuts((prev) => ({ ...prev, [key]: value }));
  }

  function handleResetCuts() {
    setApplianceCuts({ heater: 0, geyser: 0, kettle: 0 });
  }

  function handleAutoStayUnderCliff() {
    setApplianceCuts(
      computeCustomAutoStayCuts({
        presets: appliancePresets,
        projectedUnits,
        usedUnits,
        daysRemaining: remainingDays,
        cliffThreshold,
      })
    );
  }

  const handleSelectDiscom = useCallback((code) => {
    setPreselectDiscom(code);
    setDrawerOpen(true);
  }, []);

  const scanDisabled = Boolean(loadError && !projection);
  const shortDiscomName = discomName.split('(')[0].trim();

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F3F4F6] text-[#111827]">
      <HeaderProfileDrawer
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onScanClick={() => {
          setScanBarOpen(true);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        profile={profile}
        supportedDiscoms={supportedDiscoms}
        latestReadingKwh={latestReading?.kwh}
        onSave={handleSaveProfile}
        isSaving={isSavingProfile}
        isOpen={drawerOpen}
        onOpenChange={setDrawerOpen}
        preselectDiscom={preselectDiscom}
        onClearPreselect={() => setPreselectDiscom(null)}
        onOpenHowItWorks={() => setHowItWorksOpen(true)}
        howItWorksBtnRef={howItWorksBtnRef}
      />

      <HowItWorksModal
        isOpen={howItWorksOpen}
        onClose={() => setHowItWorksOpen(false)}
        returnFocusRef={howItWorksBtnRef}
      />

      <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 pb-8 sm:px-6">
        {/* Sub-Header Context Strip (compact 1-row bar above Bento grid) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 pt-1">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h1 className="text-lg font-semibold tracking-tight text-[#111827]">
                {TAB_TITLES[activeTab]}
              </h1>
              <p className="truncate font-mono text-xs tabular-nums text-[#4B5563]">
                {shortDiscomName} · Cycle Start: {formatNumber(profile?.cycleStartKwh ?? 0)} kWh
                {elapsedDays !== null ? ` · Day ${elapsedDays} of 30` : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={isScanning || scanDisabled}
              onClick={handleTrySampleMeter}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:bg-[#F8F9FA] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#059669]" strokeWidth={1.75} />
              Try Sample Meter
            </button>
            <button
              type="button"
              disabled={isScanning || scanDisabled}
              onClick={() => {
                setScanBarOpen(true);
                fileInputRef.current?.click();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:bg-[#F8F9FA] disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.75} />
              Upload Photo
            </button>
          </div>
        </div>

        {/* Load Error Banner */}
        {loadError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => loadDashboard()}
              className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-white px-3 py-1 font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={1.75} />
              Retry
            </button>
          </div>
        )}

        {/* Morphing Scan / Rekognition Review Strip */}
        <MorphingScanBar
          isOpen={scanBarOpen}
          isEmptyState={!isLoadingDashboard && !projection}
          onClose={() => setScanBarOpen(false)}
          onUploadFile={(file) => processImageUpload(file)}
          onTrySampleMeter={handleTrySampleMeter}
          onRetryScan={handleRetryScan}
          canRetryScan={canRetryScan}
          onManualSubmit={handleManualSubmit}
          pendingScan={pendingScan}
          onConfirmScan={handleConfirmScan}
          onCancelScan={handleCancelPendingScan}
          isBusy={isScanning}
          statusText={scanStatus}
          previewUrl={previewUrl}
          scanError={scanError}
          cycleStartKwh={profile?.cycleStartKwh ?? 0}
          disabled={scanDisabled}
          fileInputRef={fileInputRef}
        />

        {/* Tab Views */}
        {isLoadingDashboard ? (
          <BentoSkeleton />
        ) : activeTab === 'overview' ? (
          <div className="space-y-4">
            {/* Row 1 — Primary Focus Split (4 / 8) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <MetricsOverviewCard
                  projection={projection}
                  latestReading={latestReading}
                  ocr={latestOcr}
                  alertSent={alertSent}
                  onEditKwh={handleManualSubmit}
                  isBusy={isScanning}
                  hasCuts={hasCuts}
                  adjustedBill={adjustedBreakdown.totalBill}
                  adjustedProjectedUnits={adjustedProjectedUnits}
                  adjustedRisk={activeRisk}
                  savingsInr={savingsInr}
                  cycleStartKwh={profile?.cycleStartKwh ?? 0}
                  sanctionedLoadKw={sanctionedLoadKw}
                  discomCode={discomCode}
                  onOpenBudgeter={() => setActiveTab('budgeter')}
                  onOpenProfile={() => setDrawerOpen(true)}
                />
              </div>

              <div className="lg:col-span-8">
                <HeroTrajectoryCard
                  readings={readings}
                  elapsedDays={elapsedDays || 1}
                  usedUnits={usedUnits}
                  projectedUnits={projectedUnits}
                  adjustedProjectedUnits={adjustedProjectedUnits}
                  cliffThreshold={cliffThreshold}
                  cycleStartKwh={profile?.cycleStartKwh ?? 0}
                  cycleStartDay={profile?.cycleStartDay ?? 1}
                  hasCuts={hasCuts}
                  activeRisk={activeRisk}
                  discomCode={discomCode}
                />
              </div>
            </div>

            {/* Row 2 — 3-Card Bento Bottom Row (2-up tablet, 5 / 4 / 3 desktop) */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <SlabAllocationCard
                  projectedUnits={projectedUnits}
                  adjustedProjectedUnits={adjustedProjectedUnits}
                  discomCode={discomCode}
                  sanctionedLoadKw={sanctionedLoadKw}
                  hasCuts={hasCuts}
                />
              </div>

              <div className="lg:col-span-4">
                <QuickCutsCard
                  appliancePresets={appliancePresets}
                  applianceCuts={applianceCuts}
                  onApplianceCutChange={handleApplianceCutChange}
                  onAutoStayUnderCliff={handleAutoStayUnderCliff}
                  onResetCuts={handleResetCuts}
                  onOpenBudgeter={() => setActiveTab('budgeter')}
                  aboveCliff={aboveCliff}
                  hasCuts={hasCuts}
                  isCycleComplete={isCycleComplete}
                  hasProjection={Boolean(projection)}
                  discomCode={discomCode}
                  discomName={shortDiscomName}
                  elapsedDays={elapsedDays || 1}
                  usedUnits={usedUnits}
                  projectedUnits={projectedUnits}
                  baselineBill={baselineBreakdown.totalBill}
                  baselineRisk={baselineRisk}
                  adjustedProjectedUnits={adjustedProjectedUnits}
                  adjustedBill={adjustedBreakdown.totalBill}
                  savingsInr={savingsInr}
                  cliffThreshold={cliffThreshold}
                  latestKwh={latestKwhValue}
                  cycleStartKwh={profile?.cycleStartKwh ?? 0}
                  recommendation={projection?.recommendation || ''}
                />
              </div>

              <div className="md:col-span-2 lg:col-span-3">
                <CliffMarginGaugeCard
                  projectedUnits={hasCuts ? adjustedProjectedUnits : projectedUnits}
                  cliffThreshold={cliffThreshold}
                  activeRisk={activeRisk}
                  hasCuts={hasCuts}
                  savingsInr={savingsInr}
                  dailyCutUnits={dailyCutUnits}
                  recommendation={projection?.recommendation || ''}
                />
              </div>
            </div>
          </div>
        ) : activeTab === 'budgeter' ? (
          <Suspense
            fallback={
              <div
                aria-busy="true"
                className="rounded-2xl border border-[#E5E7EB]/80 bg-white p-8 text-center text-xs font-medium text-[#6B7280] shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
              >
                Loading Budgeter...
              </div>
            }
          >
            <BudgeterView
              projection={projection}
              readings={readings}
              elapsedDays={elapsedDays || 1}
              usedUnits={usedUnits}
              projectedUnits={projectedUnits}
              adjustedProjectedUnits={adjustedProjectedUnits}
              cliffThreshold={cliffThreshold}
              cycleStartKwh={profile?.cycleStartKwh ?? 0}
              cycleStartDay={profile?.cycleStartDay ?? 1}
              sanctionedLoadKw={sanctionedLoadKw}
              discomCode={discomCode}
              discomName={shortDiscomName}
              latestKwh={latestKwhValue}
              baselineRisk={baselineRisk}
              appliancePresets={appliancePresets}
              onUpdateAppliancePreset={handleUpdateAppliancePreset}
              onResetAppliancePresets={handleResetAppliancePresets}
              applianceCuts={applianceCuts}
              onApplianceCutChange={handleApplianceCutChange}
              onResetCuts={handleResetCuts}
              onAutoStayUnderCliff={handleAutoStayUnderCliff}
              adjustedRisk={activeRisk}
              hasCuts={hasCuts}
              daysRemaining={remainingDays}
            />
          </Suspense>
        ) : (
          <Suspense
            fallback={
              <div
                aria-busy="true"
                className="rounded-2xl border border-[#E5E7EB]/80 bg-white p-8 text-center text-xs font-medium text-[#6B7280] shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
              >
                Loading History...
              </div>
            }
          >
            <HistoryView
              readings={readings}
              supportedDiscoms={supportedDiscoms}
              onSelectDiscom={handleSelectDiscom}
            />
          </Suspense>
        )}
      </main>

      {/* Single-line minimal footer */}
      <footer className="border-t border-[#E5E7EB]/80 bg-white">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-2 px-4 py-3 font-mono text-[11px] text-[#6B7280] sm:px-6">
          <p>SlabWatch · AWS S3 · Rekognition · Lambda · DynamoDB · SNS (ap-south-1)</p>
          <p className="font-sans">Estimates for household planning only</p>
        </div>
      </footer>
    </div>
  );
}
