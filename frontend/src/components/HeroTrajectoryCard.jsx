import { useId, useMemo } from 'react';
import { getTariff } from '../lib/tariffs';

const VB_W = 720;
const VB_H = 240;
const PAD = { top: 34, right: 108, bottom: 34, left: 48 };
const PLOT_W = VB_W - PAD.left - PAD.right;
const PLOT_H = VB_H - PAD.top - PAD.bottom;

const IST_DAY_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
});

function getIstDayOfMonth(timestampIso) {
  const dt = new Date(timestampIso);
  if (Number.isNaN(dt.getTime())) return null;
  const dayPart = IST_DAY_FORMATTER.formatToParts(dt).find((p) => p.type === 'day');
  return dayPart ? Number(dayPart.value) : null;
}

function computeCycleDay(timestampIso, cycleStartDay) {
  const dom = getIstDayOfMonth(timestampIso);
  if (dom === null) return null;
  if (dom >= cycleStartDay) {
    return Math.max(1, Math.min(30, dom - cycleStartDay + 1));
  }
  return Math.max(1, Math.min(30, 30 - cycleStartDay + dom + 1));
}

function niceCeil(val) {
  if (val <= 100) return Math.ceil(val / 25) * 25;
  if (val <= 400) return Math.ceil(val / 50) * 50;
  if (val <= 1000) return Math.ceil(val / 100) * 100;
  return Math.ceil(val / 200) * 200;
}

function xForDay(day) {
  const clamped = Math.max(1, Math.min(30, Number(day) || 1));
  return PAD.left + ((clamped - 1) / 29) * PLOT_W;
}

const HERO_THEME = {
  RED: {
    bg: 'bg-[#C82D12]',
    textMuted: 'text-white',
    pillBg: 'bg-[#111827]/85 text-white border-white/15',
    calloutBg: '#111827',
    calloutText: '#FFFFFF',
    hatchStroke: 'rgba(255,255,255,0.22)',
    gridStroke: 'rgba(255,255,255,0.2)',
    cliffStroke: 'rgba(255,255,255,0.85)',
    paceStroke: 'rgba(255,255,255,0.72)',
    actualStroke: '#FFFFFF',
    cutStroke: '#34D399',
  },
  AMBER: {
    bg: 'bg-[#9A4B06]',
    textMuted: 'text-white',
    pillBg: 'bg-[#111827]/85 text-white border-white/15',
    calloutBg: '#111827',
    calloutText: '#FFFFFF',
    hatchStroke: 'rgba(255,255,255,0.22)',
    gridStroke: 'rgba(255,255,255,0.22)',
    cliffStroke: 'rgba(255,255,255,0.88)',
    paceStroke: 'rgba(255,255,255,0.75)',
    actualStroke: '#FFFFFF',
    cutStroke: '#34D399',
  },
  GREEN: {
    bg: 'bg-[#111827]',
    textMuted: 'text-white',
    pillBg: 'bg-[#111827]/85 text-white border-white/15',
    calloutBg: '#FFFFFF',
    calloutText: '#111827',
    hatchStroke: 'rgba(16,185,129,0.24)',
    gridStroke: 'rgba(255,255,255,0.12)',
    cliffStroke: 'rgba(255,255,255,0.5)',
    paceStroke: 'rgba(255,255,255,0.55)',
    actualStroke: '#FFFFFF',
    cutStroke: '#34D399',
  },
};

export default function HeroTrajectoryCard({
  readings = [],
  elapsedDays = 1,
  usedUnits = 0,
  projectedUnits = 0,
  adjustedProjectedUnits = 0,
  cliffThreshold = null,
  cycleStartKwh = 0,
  cycleStartDay = 1,
  hasCuts = false,
  activeRisk = 'GREEN',
  discomCode = 'UPPCL_URBAN',
}) {
  const patternId = useId().replace(/:/g, '');
  const theme = HERO_THEME[activeRisk] || HERO_THEME.GREEN;

  const safeElapsed = Math.max(1, Math.min(30, Number(elapsedDays) || 1));
  const safeUsed = Math.max(0, Number(usedUnits) || 0);
  const safeProjected = Math.max(safeUsed, Number(projectedUnits) || 0);
  const safeAdjusted = Math.max(safeUsed, Number(adjustedProjectedUnits) || 0);
  const displayEndUnits = hasCuts ? safeAdjusted : safeProjected;
  const isCycleComplete = safeElapsed >= 30;
  const savedUnits = Math.max(0, Math.round(safeProjected - safeAdjusted));

  const yMax = useMemo(() => {
    const peak = Math.max(
      safeProjected,
      safeAdjusted,
      cliffThreshold ? cliffThreshold * 1.18 : 0,
      safeUsed,
      100
    );
    return niceCeil(peak * 1.08);
  }, [safeProjected, safeAdjusted, cliffThreshold, safeUsed]);

  const yForUnits = (val) => {
    const ratio = Math.max(0, Math.min(1, (Number(val) || 0) / yMax));
    return PAD.top + PLOT_H - ratio * PLOT_H;
  };

  const actualPoints = useMemo(() => {
    const pts = [{ day: 1, units: 0, isScan: false }];
    const base = Number(cycleStartKwh) || 0;

    const sorted = [...readings]
      .filter((r) => r && r.timestamp)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    for (const r of sorted) {
      const day = computeCycleDay(r.timestamp, cycleStartDay);
      if (day === null || day > safeElapsed) continue;
      const units = Math.max(0, Number(r.kwh) - base);
      if (units <= 0 && day === 1) continue;
      const last = pts[pts.length - 1];
      if (day === last.day) {
        last.units = Math.max(last.units, units);
        last.isScan = true;
      } else {
        pts.push({ day, units, isScan: true });
      }
    }

    const last = pts[pts.length - 1];
    if (safeElapsed === last.day) {
      last.units = safeUsed;
      last.isScan = true;
    } else if (safeElapsed > last.day) {
      pts.push({ day: safeElapsed, units: safeUsed, isScan: true });
    }

    return pts;
  }, [readings, cycleStartKwh, cycleStartDay, safeElapsed, safeUsed]);

  const nowX = xForDay(safeElapsed);
  const nowY = yForUnits(safeUsed);
  const endX = xForDay(30);
  const projEndY = yForUnits(safeProjected);
  const adjEndY = yForUnits(safeAdjusted);
  const baseLineY = PAD.top + PLOT_H;

  const actualPath = actualPoints
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xForDay(p.day).toFixed(1)} ${yForUnits(p.units).toFixed(1)}`
    )
    .join(' ');

  // Area path under active curve (Actual + Projected or Actual + With Cuts)
  const areaPath = isCycleComplete
    ? `${actualPath} L ${nowX.toFixed(1)} ${baseLineY.toFixed(1)} L ${xForDay(1).toFixed(1)} ${baseLineY.toFixed(1)} Z`
    : `${actualPath} L ${endX.toFixed(1)} ${(hasCuts ? adjEndY : projEndY).toFixed(1)} L ${endX.toFixed(1)} ${baseLineY.toFixed(1)} L ${xForDay(1).toFixed(1)} ${baseLineY.toFixed(1)} Z`;

  const alreadyPastCliff = Boolean(cliffThreshold && safeUsed >= cliffThreshold);
  const crossingDay = useMemo(() => {
    if (!cliffThreshold || safeProjected <= cliffThreshold) return null;
    if (safeUsed >= cliffThreshold) {
      const hit = actualPoints.find((p) => p.units >= cliffThreshold);
      return hit ? hit.day : safeElapsed;
    }
    if (isCycleComplete) return null;
    const slope = (safeProjected - safeUsed) / Math.max(1, 30 - safeElapsed);
    if (slope <= 0) return null;
    return Math.max(
      safeElapsed,
      Math.min(30, safeElapsed + (cliffThreshold - safeUsed) / slope)
    );
  }, [cliffThreshold, safeProjected, safeUsed, safeElapsed, isCycleComplete, actualPoints]);

  const rateJumpLabel = useMemo(() => {
    if (!cliffThreshold) return '';
    const tariff = getTariff(discomCode);
    const slabs = tariff?.slabs || [];
    const idx = slabs.findIndex((s) => s.upto === cliffThreshold);
    if (idx >= 0 && slabs[idx + 1]) {
      const fromRate = Number(slabs[idx].rate).toFixed(2);
      const toRate = Number(slabs[idx + 1].rate).toFixed(2);
      return `Rate jump: ${cliffThreshold} units (₹${fromRate} → ₹${toRate}/u)`;
    }
    return `Rate jump: ${cliffThreshold} units`;
  }, [cliffThreshold, discomCode]);

  const cliffY = cliffThreshold ? yForUnits(cliffThreshold) : null;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * yMax));
  const xTicks = [1, 5, 10, 15, 20, 25, 30];

  const cutPillW = 92;
  const cutPillH = savedUnits > 0 ? 34 : 22;
  let adjPillY = Math.max(4, Math.min(VB_H - cutPillH - 4, adjEndY - cutPillH / 2));
  let projLabelY = projEndY + 4;
  if (hasCuts && !isCycleComplete) {
    const overlapsPill = projLabelY >= adjPillY - 8 && projLabelY <= adjPillY + cutPillH + 10;
    if (overlapsPill) {
      if (projEndY <= adjEndY && adjPillY - 10 >= 16) {
        projLabelY = adjPillY - 8;
      } else if (projEndY <= adjEndY) {
        projLabelY = 16;
        adjPillY = Math.min(VB_H - cutPillH - 4, projLabelY + 10);
      } else {
        projLabelY = Math.min(VB_H - 6, adjPillY + cutPillH + 14);
      }
    }
  }

  const crossX = crossingDay !== null ? xForDay(crossingDay) : null;
  const pillText =
    crossingDay !== null
      ? alreadyPastCliff
        ? `Crossed ~Day ${Math.round(crossingDay)}`
        : `Breaches ~Day ${Math.round(crossingDay)}`
      : '';
  const pillW = 122;
  const pillX =
    crossX !== null
      ? Math.max(PAD.left + 4, Math.min(VB_W - PAD.right - pillW - 4, crossX - pillW / 2))
      : 0;
  const pillY = cliffY !== null ? Math.max(4, cliffY - 27) : 0;

  return (
    <section
      aria-label="30-day usage forecast"
      className={`flex h-full flex-col justify-between rounded-2xl p-5 text-white shadow-[0_1px_2px_rgba(16,24,40,0.06)] transition-colors duration-200 ${theme.bg}`}
    >
      {/* Card Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold tracking-tight text-white">
          30-Day Usage Forecast
        </h2>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-3 text-xs text-white">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-3.5 rounded bg-white" />
              Actual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0 w-3.5 border-t-2 border-dashed border-white/70" />
              Current Pace
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0 w-3.5 border-t-2 border-dashed border-[#34D399]" />
              With Cuts
            </span>
          </div>

          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${theme.pillBg}`}
          >
            Day 30: {Math.round(displayEndUnits)} units
          </span>
        </div>
      </div>

      {/* Responsive Inline SVG (viewBox="0 0 720 240") with 45° diagonal hatch */}
      <div className="w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          role="img"
          aria-label={`Cumulative electricity units forecast. Day ${safeElapsed}: ${safeUsed.toFixed(1)} units used.${!isCycleComplete ? ` Current pace projects ${safeProjected.toFixed(0)} units.` : ''}${hasCuts && !isCycleComplete ? ` With cuts: ${safeAdjusted.toFixed(0)} units.` : ''}${cliffThreshold ? ` ${rateJumpLabel}.` : ''}`}
          className="h-auto w-full select-none"
        >
          <title>
            30-Day Usage Forecast: {safeUsed.toFixed(1)} units used by Day {safeElapsed}
            {!isCycleComplete ? `, ${safeProjected.toFixed(0)} units projected` : ''}
            {hasCuts && !isCycleComplete ? `, ${safeAdjusted.toFixed(0)} units with cuts` : ''}.
          </title>

          <defs>
            <pattern
              id={patternId}
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke={theme.hatchStroke}
                strokeWidth="2"
              />
            </pattern>
          </defs>

          {/* Horizontal gridlines & Y-axis ticks */}
          {yTicks.map((tick) => {
            const y = yForUnits(tick);
            return (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={VB_W - PAD.right}
                  y2={y}
                  stroke={theme.gridStroke}
                  strokeDasharray="3 5"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="rgba(255,255,255,0.8)"
                  className="font-mono tabular-nums"
                  style={{ fontSize: '12px' }}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Diagonal-hatched area under active curve */}
          <path d={areaPath} fill={`url(#${patternId})`} />

          {/* X-axis ticks */}
          <line
            x1={PAD.left}
            y1={baseLineY}
            x2={VB_W - PAD.right}
            y2={baseLineY}
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1"
          />
          {xTicks.map((day) => (
            <text
              key={day}
              x={xForDay(day)}
              y={baseLineY + 20}
              textAnchor="middle"
              fill="rgba(255,255,255,0.8)"
              className="font-mono tabular-nums"
              style={{ fontSize: '12px' }}
            >
              D{day}
            </text>
          ))}

          {/* Horizontal dotted cliff threshold line */}
          {cliffY !== null && (
            <g>
              <line
                x1={PAD.left}
                y1={cliffY}
                x2={VB_W - PAD.right}
                y2={cliffY}
                stroke={theme.cliffStroke}
                strokeWidth="1.5"
                strokeDasharray="2 5"
              />
              <text
                x={PAD.left + 6}
                y={cliffY + 15}
                fill="#FFFFFF"
                className="font-mono tabular-nums"
                style={{ fontSize: '11.5px', fontWeight: 600 }}
              >
                {rateJumpLabel}
              </text>
            </g>
          )}

          {/* Current Pace dashed line */}
          {!isCycleComplete && (
            <g>
              <line
                x1={nowX}
                y1={nowY}
                x2={endX}
                y2={projEndY}
                stroke={theme.paceStroke}
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <circle cx={endX} cy={projEndY} r="3.5" fill="#FFFFFF" fillOpacity="0.85" />
              <text
                x={endX + 8}
                y={projLabelY}
                fill="rgba(255,255,255,0.9)"
                className="font-mono tabular-nums"
                style={{ fontSize: '12px', fontWeight: 600 }}
              >
                {Math.round(safeProjected)} units
              </text>
            </g>
          )}

          {/* Vivid bright emerald (#34D399) With Cuts dashed curve */}
          {hasCuts && !isCycleComplete && (
            <g>
              <line
                x1={nowX}
                y1={nowY}
                x2={endX}
                y2={adjEndY}
                stroke={theme.cutStroke}
                strokeWidth="2.75"
                strokeDasharray="7 4"
                style={{ transition: 'y2 160ms ease-out' }}
              />
              <circle
                cx={endX}
                cy={adjEndY}
                r="4.5"
                fill={theme.cutStroke}
                stroke="#FFFFFF"
                strokeWidth="1.5"
                style={{ transition: 'cy 160ms ease-out' }}
              />
              <g
                style={{
                  transform: `translate(${endX + 8}px, ${adjPillY}px)`,
                  transition: 'transform 160ms ease-out',
                }}
              >
                <rect
                  x="0"
                  y="0"
                  width={cutPillW}
                  height={cutPillH}
                  rx="6"
                  fill="rgba(17,24,39,0.85)"
                />
                <text
                  x={cutPillW / 2}
                  y={savedUnits > 0 ? 14 : 14.5}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  className="font-mono tabular-nums"
                  style={{ fontSize: '11.5px', fontWeight: 600 }}
                >
                  {Math.round(safeAdjusted)} units
                </text>
                {savedUnits > 0 && (
                  <text
                    x={cutPillW / 2}
                    y="27"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fillOpacity="0.9"
                    className="font-mono tabular-nums"
                    style={{ fontSize: '10.5px', fontWeight: 500 }}
                  >
                    −{savedUnits} units
                  </text>
                )}
              </g>
            </g>
          )}

          {/* Solid white Actual path */}
          <path
            d={actualPath}
            fill="none"
            stroke={theme.actualStroke}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {actualPoints.map((p, idx) =>
            p.isScan ? (
              <circle
                key={`${p.day}-${idx}`}
                cx={xForDay(p.day)}
                cy={yForUnits(p.units)}
                r={idx === actualPoints.length - 1 ? 4.5 : 3}
                fill="#FFFFFF"
              />
            ) : null
          )}

          {/* Floating breach callout pill */}
          {crossingDay !== null && crossX !== null && cliffY !== null && (
            <g>
              {!alreadyPastCliff && (
                <circle
                  cx={crossX}
                  cy={cliffY}
                  r="4.5"
                  fill={theme.calloutBg}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              )}
              <rect
                x={pillX}
                y={pillY}
                width={pillW}
                height={20}
                rx={10}
                fill={theme.calloutBg}
              />
              <text
                x={pillX + pillW / 2}
                y={pillY + 13.5}
                textAnchor="middle"
                fill={theme.calloutText}
                className="font-mono tabular-nums"
                style={{ fontSize: '11px', fontWeight: 600 }}
              >
                {pillText}
              </text>
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}
