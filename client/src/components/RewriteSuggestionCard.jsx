import { useMemo, useState } from 'react';
import { Check, CopySimple } from '@phosphor-icons/react';

function extractUniquePlaceholders(text) {
  const matches = String(text || '').match(/\[[^\]]+\]/g) || [];
  return [...new Set(matches)];
}

function buildFinalBullet(text, valuesMap) {
  return String(text || '').replace(/\[[^\]]+\]/g, (token) => {
    const replacement = (valuesMap[token] || '').trim();
    return replacement || token;
  });
}

// Highlights anti-hallucination placeholders like [X%], [N người dùng], [M ms] (FR-C05)
function renderInteractiveBullet(text, valuesMap) {
  const parts = String(text || '').split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      const filled = (valuesMap[part] || '').trim();
      if (filled) {
        return (
          <mark
            key={idx}
            className="mx-0.5 rounded-[2px] bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#047857] ring-1 ring-[#059669]/40"
          >
            {filled}
          </mark>
        );
      }
      return (
        <mark
          key={idx}
          className="mx-0.5 rounded-[2px] bg-[#FFFBEB] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#92400E] ring-1 ring-[#D97706]/40"
        >
          {part}
        </mark>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function RewriteSuggestionCard({ suggestion, index }) {
  const placeholders = useMemo(
    () => extractUniquePlaceholders(suggestion.suggestedBullet),
    [suggestion.suggestedBullet]
  );
  const [valuesMap, setValuesMap] = useState({});
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const finalText = buildFinalBullet(suggestion.suggestedBullet, valuesMap);
    try {
      await navigator.clipboard.writeText(finalText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard permission denied
    }
  };

  return (
    <article className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-[#059669]">
            GỢI Ý #{index + 1}
          </span>
          <span className="font-mono text-xs text-[#52525B]">
            · {suggestion.section}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-xs font-semibold transition-colors ${
            copied
              ? 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
              : 'border-[#E4E4E7] bg-white text-[#09090B] hover:border-[#09090B]'
          }`}
        >
          {copied ? (
            <>
              <Check size={13} weight="bold" />
              <span>Đã sao chép</span>
            </>
          ) : (
            <>
              <CopySimple size={13} />
              <span>Sao chép gợi ý</span>
            </>
          )}
        </button>
      </div>

      <div className="mt-3 space-y-2.5">
        <div className="rounded-[2px] bg-[#FAFAFA] p-3">
          <p className="font-mono text-[11px] font-semibold text-[#52525B] uppercase">
            Trước (Câu gốc trên CV)
          </p>
          <p className="mt-1 text-sm text-[#52525B] line-through">
            {suggestion.originalBullet}
          </p>
        </div>

        <div className="rounded-[2px] border border-[#059669]/30 bg-[#ECFDF5]/40 p-3">
          <p className="font-mono text-[11px] font-semibold text-[#047857] uppercase">
            Sau (Hành động + Phạm vi + Kết quả / XYZ)
          </p>
          <p className="mt-1 text-sm leading-relaxed font-medium text-[#09090B]">
            {renderInteractiveBullet(suggestion.suggestedBullet, valuesMap)}
          </p>
        </div>
      </div>

      {placeholders.length > 0 && (
        <div className="mt-3 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3">
          <p className="font-mono text-[11px] font-semibold text-[#52525B]">
            ĐIỀN NHANH SỐ LIỆU THẬT THAY BIẾN GIỮ CHỖ (TÙY CHỌN):
          </p>
          <p className="mt-0.5 text-[11px] text-[#52525B]">
            Gợi ý định lượng: quy mô bao nhiêu người/API, mất bao lâu, cải thiện bao nhiêu % — chỉ điền số liệu thật bạn tự tin giải thích khi phỏng vấn.
          </p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {placeholders.map((token) => (
              <label key={token} className="flex items-center gap-2 text-xs">
                <span className="shrink-0 rounded-[2px] bg-[#FFFBEB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#92400E] ring-1 ring-[#D97706]/30">
                  {token}
                </span>
                <input
                  type="text"
                  value={valuesMap[token] || ''}
                  onChange={(e) =>
                    setValuesMap((prev) => ({ ...prev, [token]: e.target.value }))
                  }
                  placeholder="Nhập số thật..."
                  className="min-w-0 flex-1 rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs text-[#09090B] focus:border-[#059669] focus:outline-none"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {suggestion.placeholdersNote && (
        <p className="mt-2.5 text-xs text-[#52525B]">
          <strong>Lưu ý trung thực:</strong> {suggestion.placeholdersNote}
        </p>
      )}
    </article>
  );
}
