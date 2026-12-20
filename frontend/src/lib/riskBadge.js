// Display-layer mapping for risk enums.
// Keep GREEN / AMBER / RED intact in application state, logic, and API payloads.

const RISK_BADGE_CONFIG = {
  GREEN: {
    label: 'Safe · Base Rate',
    subtext: 'Under 85% of base slab limit',
    pillClass: 'bg-[#ECFDF5] text-[#047857]',
    accentBarClass: 'bg-[#059669]',
    gaugeStroke: '#059669',
    gaugeTextClass: 'text-[#047857]',
  },
  AMBER: {
    label: 'Near Rate Jump',
    subtext: '85–100% of base slab limit',
    pillClass: 'bg-[#FFFBEB] text-[#B45309]',
    accentBarClass: 'bg-[#D97706]',
    gaugeStroke: '#D97706',
    gaugeTextClass: 'text-[#B45309]',
  },
  RED: {
    label: 'Higher Slab Active',
    subtext: 'Exceeds base slab — higher per-unit rate',
    pillClass: 'bg-[#FEF2F2] text-[#B91C1C]',
    accentBarClass: 'bg-[#EF4423]',
    gaugeStroke: '#EF4423',
    gaugeTextClass: 'text-[#DC2626]',
  },
};

export function formatRiskBadge(risk) {
  return RISK_BADGE_CONFIG[risk] || RISK_BADGE_CONFIG.GREEN;
}
