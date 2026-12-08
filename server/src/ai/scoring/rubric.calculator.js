// Deterministic backend scoring engine (RUBRIC_CONFIG.md §2.C, NFR-04)
// Formula: S_total = sum( (w_i / 100) * (s_i / 5) * 100 ) = sum( w_i * s_i / 5 )

export function calculateDeterministicCvScore(criteriaScores, cvWeights) {
  let rawSum = 0;
  for (const item of criteriaScores) {
    const weight = Number(cvWeights[item.code] ?? 0);
    const score = Math.max(0, Math.min(5, Number(item.score ?? 0)));
    rawSum += (weight * score) / 5;
  }
  return Math.round(rawSum * 10) / 10;
}

export function calculateDeterministicTopicScore(axes, interviewWeights) {
  const keys = ['technical', 'structure', 'practical'];
  let rawSum = 0;
  for (const key of keys) {
    const weight = Number(interviewWeights[key] ?? 0);
    const score = Math.max(0, Math.min(5, Number(axes[key]?.score ?? 0)));
    rawSum += (weight * score) / 5;
  }
  return Math.round(rawSum * 10) / 10;
}
