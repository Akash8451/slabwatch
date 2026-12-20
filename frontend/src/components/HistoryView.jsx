import { useState } from 'react';
import { formatInr, TARIFFS } from '../lib/tariffs';
import { formatRiskBadge } from '../lib/riskBadge';

const PIPELINE = [
  'S3 Presigned Upload',
  'Amazon Rekognition',
  'Lambda',
  'DynamoDB',
  'SNS',
];

function formatSource(r) {
  if (r.source === 'MANUAL') return 'Manual';
  const conf = Number(r.confidence || 0).toFixed(1);
  if (r.source === 'REKOGNITION_EDITED') return `Rekognition (edited · ${conf}%)`;
  return `Rekognition ${conf}%`;
}

function formatTs(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HistoryView({
  readings = [],
  supportedDiscoms = [],
  onSelectDiscom,
}) {
  const [showAll, setShowAll] = useState(false);
  const visibleReadings = showAll ? readings : readings.slice(0, 8);
  const latestWithS3 = readings.find((r) => r.s3Key);

  const discoms = supportedDiscoms.length
    ? supportedDiscoms
    : Object.entries(TARIFFS).map(([code, t]) => ({ code, name: t.name, state: t.state }));

  return (
    <div className="space-y-4">
      {/* Recent Readings Card */}
      <section className="rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-[15px] font-semibold tracking-tight text-[#111827]">
              Recent Readings
            </h2>
            {readings.length > 0 && (
              <span className="font-mono text-xs tabular-nums text-[#6B7280]">
                Showing {visibleReadings.length} of {readings.length}
              </span>
            )}
          </div>
          {readings.length > 8 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#111827] hover:bg-[#F8F9FA]"
            >
              {showAll ? 'Show less' : 'Show all'}
            </button>
          )}
        </div>

        {readings.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#6B7280]">
            No readings saved yet. Upload a meter photo or click Try Sample Meter to record your first scan.
          </p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#F8F9FA] text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="rounded-l-lg px-3 py-2.5">Timestamp</th>
                    <th className="px-3 py-2.5">Meter Reading &amp; Delta</th>
                    <th className="px-3 py-2.5">Source &amp; Confidence</th>
                    <th className="px-3 py-2.5 text-right">Projected Bill</th>
                    <th className="rounded-r-lg px-3 py-2.5 text-right">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {visibleReadings.map((r, idx) => {
                    const prev = readings[idx + 1];
                    const delta =
                      prev !== undefined ? Number(r.kwh) - Number(prev.kwh) : null;
                    const badge = formatRiskBadge(r.slabRisk);
                    return (
                      <tr key={r.SK || r.timestamp || idx} className="hover:bg-[#F8F9FA]/70">
                        <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-[#6B7280]">
                          {formatTs(r.timestamp)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-[#111827]">
                          <span className="font-semibold">
                            {Number(r.kwh).toFixed(1)} kWh
                          </span>
                          {delta !== null && delta > 0 && (
                            <span className="ml-2 text-[#6B7280]">
                              +{delta.toFixed(1)} kWh
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-[11px] tabular-nums text-[#4B5563]">
                          {formatSource(r)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-mono tabular-nums text-[#111827]">
                          <span className="font-semibold">
                            ₹{formatInr(r.projectedBill)}
                          </span>
                          <span className="ml-2 text-[#6B7280]">
                            {Number(r.projectedUnits || 0).toFixed(0)} units
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <span
                            title={badge.subtext}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.pillClass}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked rows */}
            <div className="divide-y divide-[#E5E7EB] md:hidden">
              {visibleReadings.map((r, idx) => {
                const prev = readings[idx + 1];
                const delta =
                  prev !== undefined ? Number(r.kwh) - Number(prev.kwh) : null;
                const badge = formatRiskBadge(r.slabRisk);
                return (
                  <div key={r.SK || r.timestamp || idx} className="space-y-1 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-sm font-semibold tabular-nums text-[#111827]">
                        {Number(r.kwh).toFixed(1)} kWh
                        {delta !== null && delta > 0 && (
                          <span className="ml-1.5 text-xs font-normal text-[#6B7280]">
                            +{delta.toFixed(1)} kWh
                          </span>
                        )}
                      </p>
                      <span
                        title={badge.subtext}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.pillClass}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums">
                      <span className="text-[#6B7280]">{formatTs(r.timestamp)}</span>
                      <span className="text-[#111827]">
                        ₹{formatInr(r.projectedBill)}{' '}
                        <span className="text-[#6B7280]">
                          · {Number(r.projectedUnits || 0).toFixed(0)} units
                        </span>
                      </span>
                    </div>
                    <p className="font-mono text-[11px] tabular-nums text-[#6B7280]">
                      {formatSource(r)}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* AWS Serverless Pipeline Trace Card (for hackathon judges) */}
      <section className="rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight text-[#111827]">
            AWS Serverless Pipeline Trace
          </h2>
          <span className="rounded-full bg-[#F8F9FA] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#6B7280]">
            ap-south-1
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
          {PIPELINE.map((step, idx) => (
            <span key={step} className="inline-flex items-center gap-1.5">
              <span className="rounded-full bg-[#F8F9FA] px-3 py-1 font-medium text-[#111827]">
                {step}
              </span>
              {idx < PIPELINE.length - 1 && (
                <span className="text-[#6B7280]" aria-hidden="true">
                  →
                </span>
              )}
            </span>
          ))}
        </div>

        {latestWithS3 && (
          <p className="mt-3 truncate rounded-xl bg-[#F8F9FA] px-3 py-2 font-mono text-xs text-[#4B5563]">
            Latest S3 object: <span className="text-[#111827]">{latestWithS3.s3Key}</span>
          </p>
        )}

        <div className="mt-4 border-t border-[#E5E7EB] pt-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Supported Indian DISCOMs ({discoms.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {discoms.map((d) => (
              <button
                key={d.code}
                type="button"
                onClick={() => onSelectDiscom?.(d.code)}
                className="rounded-full border border-[#E5E7EB] bg-white px-3 py-1 text-xs font-medium text-[#111827] transition hover:bg-[#F8F9FA]"
              >
                {d.state} · {d.name.split('(')[0].trim()}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
