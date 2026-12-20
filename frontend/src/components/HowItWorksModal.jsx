import { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

const FAQ_ITEMS = [
  {
    q: 'How are slab risk states calculated?',
    a: 'Projected month-end units are compared against your base slab threshold: <85% is Safe · Base Rate, 85–100% is Near Rate Jump, and >100% is Higher Slab Active (meaning usage crosses into a higher per-unit rate).',
  },
  {
    q: 'How does Amazon Rekognition meter reading work?',
    a: 'Photos upload via presigned S3 URLs to Amazon Rekognition, which extracts LCD digits and filters out dates, voltage, and serial labels. You always review candidates before confirming.',
  },
  {
    q: 'How are winter heater savings calculated?',
    a: '1 kW running for 1 hour consumes 1 unit (1 kWh). Cutting a 2.0 kW room heater by 1.5h/day saves 3.0 units/day across the remaining billing cycle days.',
  },
  {
    q: 'What happens when projected usage crosses into a higher slab?',
    a: 'When your projection hits Higher Slab Active, SlabWatch publishes an alert email via Amazon SNS to subscribed addresses. Use the Budgeter tab to find exact daily cuts to pull your forecast back under the base slab limit.',
  },
  {
    q: 'Which electricity providers are supported?',
    a: 'UPPCL Urban Domestic, UPPCL Rural Metered Domestic, Delhi Domestic (BSES / TPDDL), BESCOM Domestic (Karnataka), and MSEDCL Maharashtra Domestic.',
  },
];

export default function HowItWorksModal({ isOpen, onClose, returnFocusRef }) {
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const [openIndex, setOpenIndex] = useState(0);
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
        aria-labelledby="how-it-works-title"
        className="relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div>
            <h2
              id="how-it-works-title"
              className="text-[15px] font-semibold tracking-tight text-[#111827]"
            >
              How SlabWatch Works
            </h2>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6B7280]">
              &lt;85% Safe · Base Rate &nbsp;|&nbsp; 85–100% Near Rate Jump &nbsp;|&nbsp; &gt;100% Higher Slab Active
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close help modal"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-2">
          <div className="divide-y divide-[#E5E7EB]">
            {FAQ_ITEMS.map((item, idx) => {
              const expanded = openIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenIndex(expanded ? -1 : idx)}
                    className="flex min-h-[46px] w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium text-[#111827]"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      strokeWidth={1.75}
                      className={`h-4 w-4 shrink-0 text-[#6B7280] transition-transform ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expanded && (
                    <p className="pb-3.5 text-xs leading-relaxed text-[#6B7280]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end border-t border-[#E5E7EB] bg-[#F8F9FA] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-full bg-[#111827] px-5 text-xs font-semibold text-white hover:bg-[#1F2937]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
