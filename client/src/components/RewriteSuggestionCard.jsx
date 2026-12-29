import { useMemo, useRef, useState } from 'react';
import { Check, CopySimple, X } from '@phosphor-icons/react';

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

// Highlights anti-hallucination placeholders like [X%], [N users], [M ms] (FR-C05)
function InteractiveBullet({ text, valuesMap, activeToken, onSelectToken }) {
  const parts = String(text || '').split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
      const filled = (valuesMap[part] || '').trim();
      const isActive = activeToken === part;
      if (filled) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectToken(part)}
            title="Nhấn để chỉnh sửa giá trị này"
            className={`mx-0.5 inline cursor-pointer rounded-[2px] bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#047857] transition-shadow ${
              isActive
                ? 'ring-2 ring-[#059669]'
                : 'ring-1 ring-[#059669]/40 hover:ring-[#059669]'
            }`}
          >
            {filled}
          </button>
        );
      }
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onSelectToken(part)}
          title="Nhấn để điền số liệu thật thay biến giữ chỗ"
          className={`mx-0.5 inline cursor-pointer rounded-[2px] bg-[#FFFBEB] px-1.5 py-0.5 font-mono text-xs font-semibold text-[#92400E] transition-shadow ${
            isActive
              ? 'ring-2 ring-[#D97706]'
              : 'ring-1 ring-[#D97706]/40 hover:ring-[#D97706]'
          }`}
        >
          {part}
        </button>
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
  const [activeToken, setActiveToken] = useState(null);
  const [copied, setCopied] = useState(false);
  const inputRefs = useRef({});

  const filledCount = placeholders.filter((token) => (valuesMap[token] || '').trim()).length;

  const handleFocusToken = (token) => {
    const input = inputRefs.current[token];
    if (input) {
      input.focus();
      input.select();
    }
  };

  const handleClearToken = (token) => {
    setValuesMap((prev) => ({ ...prev, [token]: '' }));
    inputRefs.current[token]?.focus();
  };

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
            <InteractiveBullet
              text={suggestion.suggestedBullet}
              valuesMap={valuesMap}
              activeToken={activeToken}
              onSelectToken={handleFocusToken}
            />
          </p>
        </div>
      </div>

      {placeholders.length > 0 && (
        <div className="mt-3 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[11px] font-semibold text-[#52525B]">
              ĐIỀN NHANH SỐ LIỆU THẬT THAY BIẾN GIỮ CHỖ (TÙY CHỌN):
            </p>
            {filledCount > 1 && (
              <button
                type="button"
                onClick={() => setValuesMap({})}
                className="text-[11px] font-medium text-[#52525B] underline hover:text-[#DC2626]"
              >
                Xóa tất cả
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#52525B]">
            Gợi ý định lượng: quy mô bao nhiêu người/API, mất bao lâu, cải thiện bao nhiêu % — chỉ điền số liệu thật bạn tự tin giải thích khi phỏng vấn.
          </p>
          <div className="mt-2.5 space-y-2.5">
            {placeholders.map((token) => {
              const rawValue = valuesMap[token] || '';
              const isFilled = rawValue.trim().length > 0;
              const isActive = activeToken === token;
              return (
                <div
                  key={token}
                  className={`rounded-[2px] border p-2.5 transition-colors ${
                    isActive
                      ? 'border-[#059669] bg-white'
                      : 'border-[#E4E4E7] bg-white/80'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="break-words rounded-[2px] bg-[#FFFBEB] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#92400E] ring-1 ring-[#D97706]/30">
                      {token}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isFilled ? 'text-[#047857]' : 'text-[#71717A]'
                      }`}
                    >
                      {isFilled ? 'Đã thay thế' : 'Chưa điền'}
                    </span>
                  </div>
                  <div className="relative mt-2">
                    <input
                      ref={(el) => {
                        inputRefs.current[token] = el;
                      }}
                      type="text"
                      value={rawValue}
                      onFocus={() => setActiveToken(token)}
                      onBlur={() =>
                        setActiveToken((cur) => (cur === token ? null : cur))
                      }
                      onChange={(e) =>
                        setValuesMap((prev) => ({ ...prev, [token]: e.target.value }))
                      }
                      placeholder="Nhập số liệu thật (VD: 40%, 12 endpoints, 35ms)..."
                      aria-label={`Nhập giá trị thay thế cho ${token}`}
                      className="w-full rounded-[2px] border border-[#D4D4D8] bg-white py-1.5 pr-8 pl-2.5 text-sm text-[#09090B] caret-[#059669] placeholder:text-xs placeholder:text-[#A1A1AA] focus:border-[#059669] focus:ring-1 focus:ring-[#059669]/30 focus:outline-none"
                    />
                    {rawValue.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleClearToken(token)}
                        aria-label={`Xóa giá trị cho ${token}`}
                        title="Xóa"
                        className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-[2px] p-1 text-[#71717A] transition-colors hover:bg-[#F4F4F5] hover:text-[#DC2626]"
                      >
                        <X size={14} weight="bold" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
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
