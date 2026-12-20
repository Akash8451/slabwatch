import { calculateBillBreakdown, formatInr, getTariff } from '../lib/tariffs';

function shortSlabLabel(label) {
  return label.replace(/\s*units/i, '').replace('-', '–');
}

export default function SlabAllocationCard({
  projectedUnits = 0,
  adjustedProjectedUnits = 0,
  discomCode = 'UPPCL_URBAN',
  sanctionedLoadKw = 2,
  hasCuts = false,
}) {
  const tariff = getTariff(discomCode);
  const baseBreakdown = calculateBillBreakdown(
    projectedUnits,
    discomCode,
    sanctionedLoadKw
  );
  const cutBreakdown = calculateBillBreakdown(
    hasCuts ? adjustedProjectedUnits : projectedUnits,
    discomCode,
    sanctionedLoadKw
  );

  // Compute capacity per slab (for open-ended top slab use max of actual or 150)
  const capacities = [];
  let prev = 0;
  tariff.slabs.forEach((slab, idx) => {
    if (slab.upto === null) {
      const topUsed = Math.max(
        baseBreakdown.slabs[idx]?.unitsInSlab || 0,
        cutBreakdown.slabs[idx]?.unitsInSlab || 0,
        100
      );
      capacities.push(Math.ceil(topUsed / 50) * 50);
    } else {
      capacities.push(Math.max(1, slab.upto - prev));
      prev = slab.upto;
    }
  });

  const colCount = tariff.slabs.length;
  const gridColsClass =
    colCount >= 5
      ? 'grid-cols-5'
      : colCount === 4
      ? 'grid-cols-4'
      : 'grid-cols-3';

  return (
    <section
      aria-label="Tariff slab allocation"
      className="flex h-full flex-col rounded-2xl border border-[#E5E7EB]/80 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-tight text-[#111827]">
            Tariff Slab Allocation
          </h2>
          <p className="text-xs text-[#6B7280]">
            Utilization by slab tier ({hasCuts ? 'with cuts' : 'current pace'})
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[#6B7280]">
          units
        </span>
      </div>

      {/* Vertical Hatched Allocation Columns (FinPoint style) */}
      <div className={`grid flex-1 gap-2.5 ${gridColsClass}`}>
        {cutBreakdown.slabs.map((slab, idx) => {
          const baseSlab = baseBreakdown.slabs[idx];
          const cap = capacities[idx];
          const fillPct = Math.min(100, Math.round((slab.unitsInSlab / cap) * 100));
          const avoided = hasCuts && baseSlab.unitsInSlab > 0 && slab.unitsInSlab === 0;
          const isTop = idx === colCount - 1;
          const isWarning = idx === colCount - 2 && colCount >= 3;

          const fillColor = avoided
            ? 'bg-[#059669]'
            : isTop && slab.unitsInSlab > 0
            ? 'bg-[#EF4423]'
            : isWarning && slab.unitsInSlab > 0
            ? 'bg-[#D97706]'
            : slab.unitsInSlab > 0
            ? 'bg-[#111827]'
            : 'bg-transparent';

          return (
            <div key={slab.label} className="flex flex-col items-center">
              {/* Top % label or Avoided pill */}
              <div className="mb-1.5 flex h-5 items-center justify-center">
                {avoided ? (
                  <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                    Avoided
                  </span>
                ) : (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[#111827]">
                    {fillPct}%
                  </span>
                )}
              </div>

              {/* Hatched vertical column container */}
              <div className="bento-hatch relative flex h-28 w-full flex-col justify-end overflow-hidden rounded-xl">
                {fillPct > 0 && (
                  <div
                    className={`w-full rounded-b-xl transition-all duration-200 ${
                      fillPct >= 95 ? 'rounded-t-xl' : 'rounded-t-md'
                    } ${fillColor}`}
                    style={{ height: `${fillPct}%` }}
                  />
                )}
              </div>

              {/* Bottom tier label + rate + cost + units */}
              <div className="mt-2 text-center">
                <p className="font-mono text-[11px] font-semibold leading-tight tabular-nums text-[#111827]">
                  {shortSlabLabel(slab.label)} · ₹{Number(slab.ratePerUnit).toFixed(2)}/u
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6B7280]">
                  ₹{formatInr(slab.cost)}
                </p>
                <p className="font-mono text-[11px] tabular-nums text-[#6B7280]">
                  {slab.unitsInSlab.toFixed(0)} units
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
