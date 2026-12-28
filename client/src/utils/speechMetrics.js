const FILLER_ENTRIES = [
  { label: 'kiểu như', pattern: /(?<![\p{L}\p{N}_])kiểu\s+như(?![\p{L}\p{N}_])/giu },
  { label: 'thì là', pattern: /(?<![\p{L}\p{N}_])thì\s+là(?![\p{L}\p{N}_])/giu },
  { label: 'nói chung là', pattern: /(?<![\p{L}\p{N}_])nói\s+chung\s+là(?![\p{L}\p{N}_])/giu },
  { label: 'you know', pattern: /(?<![\p{L}\p{N}_])you\s+know(?![\p{L}\p{N}_])/giu },
  { label: 'ừm', pattern: /(?<![\p{L}\p{N}_])ừm+(?![\p{L}\p{N}_])/giu },
  { label: 'ờm', pattern: /(?<![\p{L}\p{N}_])ờm+(?![\p{L}\p{N}_])/giu },
  { label: 'ừ', pattern: /(?<![\p{L}\p{N}_])ừ(?![\p{L}\p{N}_])/giu },
  { label: 'ờ', pattern: /(?<![\p{L}\p{N}_])ờ(?![\p{L}\p{N}_])/giu },
  { label: 'à', pattern: /(?<![\p{L}\p{N}_])à(?![\p{L}\p{N}_])/giu },
  { label: 'um', pattern: /(?<![\p{L}\p{N}_])um+(?![\p{L}\p{N}_])/giu },
  { label: 'uh', pattern: /(?<![\p{L}\p{N}_])uhm?(?![\p{L}\p{N}_])/giu },
  { label: 'like', pattern: /(?<![\p{L}\p{N}_])like(?![\p{L}\p{N}_])/giu },
];

export const PACE_THRESHOLDS = {
  MIN_SECONDS: 5,
  MIN_WORDS: 10,
  SLOW_MAX_WPM: 95,
  OPTIMAL_MAX_WPM: 165,
};

export function analyzeSpeechDelivery(text, elapsedSeconds = 0) {
  const cleaned = typeof text === 'string' ? text.trim() : '';
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  let wpm = null;
  let paceStatus = 'collecting';
  let paceLabel = 'Đang ghi nhận nhịp độ...';

  if (
    elapsedSeconds >= PACE_THRESHOLDS.MIN_SECONDS &&
    wordCount >= PACE_THRESHOLDS.MIN_WORDS
  ) {
    wpm = Math.round((wordCount / elapsedSeconds) * 60);
    if (wpm < PACE_THRESHOLDS.SLOW_MAX_WPM) {
      paceStatus = 'slow';
      paceLabel = 'Hơi chậm — có thể tăng nhịp nhẹ để tự tin hơn';
    } else if (wpm <= PACE_THRESHOLDS.OPTIMAL_MAX_WPM) {
      paceStatus = 'optimal';
      paceLabel = 'Nhịp độ bình tĩnh, dễ theo dõi';
    } else {
      paceStatus = 'fast';
      paceLabel = 'Hơi nhanh — hít thở sâu và chậm lại để tránh vội vàng';
    }
  }

  const fillerBreakdown = [];
  let fillerCount = 0;

  if (cleaned) {
    for (const entry of FILLER_ENTRIES) {
      const matches = cleaned.match(entry.pattern);
      if (matches && matches.length > 0) {
        fillerCount += matches.length;
        fillerBreakdown.push({ word: entry.label, count: matches.length });
      }
    }
    fillerBreakdown.sort((a, b) => b.count - a.count);
  }

  return {
    wordCount,
    wpm,
    paceStatus,
    paceLabel,
    fillerCount,
    fillerBreakdown,
  };
}
