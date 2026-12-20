import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { buildWhatsAppShareUrl } from '../lib/whatsappShare';

export default function ShareActions({ message, disabled = false }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    if (disabled || !message) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = message;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const shareUrl = buildWhatsAppShareUrl(message || '');
  const baseBtnClass =
    'inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] transition hover:bg-[#F8F9FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {disabled ? (
        <button
          type="button"
          disabled
          className={`${baseBtnClass} cursor-not-allowed opacity-50`}
        >
          <Share2 className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.75} aria-hidden="true" />
          <span>Share to Family WhatsApp</span>
        </button>
      ) : (
        <a
          href={shareUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={baseBtnClass}
        >
          <Share2 className="h-3.5 w-3.5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
          <span>Share to Family WhatsApp</span>
        </a>
      )}

      <button
        type="button"
        disabled={disabled}
        onClick={handleCopy}
        aria-label={copied ? 'Summary copied' : 'Copy WhatsApp summary'}
        className={`${baseBtnClass} ${disabled ? 'cursor-not-allowed opacity-50' : ''} ${
          copied ? 'text-[#047857]' : ''
        }`}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-[#6B7280]" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>

      <span className="sr-only" role="status" aria-live="polite">
        {copied ? 'Electricity summary copied to clipboard.' : ''}
      </span>
    </div>
  );
}
