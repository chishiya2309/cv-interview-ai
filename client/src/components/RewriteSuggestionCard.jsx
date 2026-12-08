// Highlights anti-hallucination placeholders like [X%], [N người dùng], [M ms] (FR-C05)
function renderWithHighlightedPlaceholders(text) {
  const parts = String(text || '').split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    if (part.startsWith('[') && part.endsWith(']')) {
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
  return (
    <article className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-bold text-[#059669]">
          GỢI Ý #{index + 1}
        </span>
        <span className="font-mono text-xs text-[#52525B]">
          {suggestion.section}
        </span>
      </div>

      <div className="mt-3 space-y-2.5">
        <div className="rounded-[2px] bg-[#FAFAFA] p-3">
          <p className="font-mono text-[11px] font-semibold text-[#52525B] uppercase">
            Bản gốc trên CV
          </p>
          <p className="mt-1 text-sm text-[#52525B] line-through">
            {suggestion.originalBullet}
          </p>
        </div>

        <div className="rounded-[2px] border border-[#059669]/30 bg-[#ECFDF5]/40 p-3">
          <p className="font-mono text-[11px] font-semibold text-[#047857] uppercase">
            Gợi ý chuẩn XYZ / STAR
          </p>
          <p className="mt-1 text-sm leading-relaxed font-medium text-[#09090B]">
            {renderWithHighlightedPlaceholders(suggestion.suggestedBullet)}
          </p>
        </div>
      </div>

      {suggestion.placeholdersNote && (
        <p className="mt-2.5 text-xs text-[#52525B]">
          <strong>Lưu ý trung thực:</strong> {suggestion.placeholdersNote}
        </p>
      )}
    </article>
  );
}
