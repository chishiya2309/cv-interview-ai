import { describe, expect, it } from 'vitest';
import {
  calculateInterviewScorecard,
  computeAllowedActions,
  resolveNextAction,
} from '../ai/scoring/interview.calculator.js';

describe('Interview Calculator & Hard DB Guardrails — Unit Tests', () => {
  it('enforces max 2 follow-ups per topic and 15-turn hard ceiling', () => {
    expect(
      computeAllowedActions({
        candidateAction: 'ANSWER',
        currentTopicIndex: 0,
        totalTopicsCount: 5,
        followUpCount: 0,
        hintCount: 0,
        totalTurnsCount: 1,
      })
    ).toEqual(['FOLLOW_UP', 'NEXT_TOPIC']);

    expect(
      computeAllowedActions({
        candidateAction: 'ANSWER',
        currentTopicIndex: 0,
        totalTopicsCount: 5,
        followUpCount: 2,
        hintCount: 0,
        totalTurnsCount: 3,
      })
    ).toEqual(['NEXT_TOPIC']);

    expect(
      computeAllowedActions({
        candidateAction: 'ANSWER',
        currentTopicIndex: 2,
        totalTopicsCount: 5,
        followUpCount: 0,
        hintCount: 0,
        totalTurnsCount: 15,
      })
    ).toEqual(['COMPLETE']);
  });

  it('enforces max 1 hint per topic and deterministically overrides disallowed LLM actions', () => {
    expect(
      computeAllowedActions({
        candidateAction: 'HINT',
        currentTopicIndex: 1,
        totalTopicsCount: 5,
        followUpCount: 0,
        hintCount: 0,
        totalTurnsCount: 2,
      })
    ).toEqual(['HINT']);

    expect(
      computeAllowedActions({
        candidateAction: 'HINT',
        currentTopicIndex: 1,
        totalTopicsCount: 5,
        followUpCount: 0,
        hintCount: 1,
        totalTurnsCount: 2,
      })
    ).toEqual(['NEXT_TOPIC']);

    // LLM illegally tries FOLLOW_UP when only NEXT_TOPIC is allowed
    expect(resolveNextAction('FOLLOW_UP', ['NEXT_TOPIC'])).toBe('NEXT_TOPIC');
    expect(resolveNextAction('FOLLOW_UP', ['COMPLETE'])).toBe('COMPLETE');
  });

  it('calculates deterministic 3-axis weighted scores and CF-05 partial flags accurately', () => {
    const plan = [0, 1, 2, 3, 4].map((i) => ({
      topicIndex: i,
      topicName: `Topic ${i + 1}`,
      topicTag: 'REST API',
    }));

    const llmScorecard = {
      topicEvaluations: [
        {
          topicIndex: 0,
          axes: {
            technical: { score: 4, evidence: 'Good explanation of JWT flow.' },
            structure: { score: 5, evidence: 'Clear step-by-step structure.' },
            practical: { score: 3, evidence: 'Mentioned project usage briefly.' },
          },
          strengths: ['Clear structure'],
          improvements: ['Add edge cases'],
          idealAnswerOutline: 'Explain token lifecycle and revocation.',
        },
        {
          topicIndex: 1,
          axes: {
            technical: { score: 3, evidence: 'Basic indexing understanding.' },
            structure: { score: 4, evidence: 'Logical flow.' },
            practical: { score: 4, evidence: 'Applied compound index in project.' },
          },
          strengths: ['Practical DB example'],
          improvements: ['Discuss cardinality'],
          idealAnswerOutline: 'Explain B-Tree and ESR rule.',
        },
      ],
      overallFeedback: 'Solid Intern fundamentals.',
    };

    // Intern weights: technical 45, structure 30, practical 25
    // Topic 0: (4/5)*45 + (5/5)*30 + (3/5)*25 = 36 + 30 + 15 = 81.0
    // Topic 1: (3/5)*45 + (4/5)*30 + (4/5)*25 = 27 + 24 + 20 = 71.0
    // Avg = 76.0; K=2/5 -> isPartial=true, includeInDefaultAvg=false (0.4 < 0.5)
    const result = calculateInterviewScorecard({
      llmScorecard,
      interviewPlan: plan,
      answeredTopicIndices: [0, 1],
      interviewWeights: { technical: 45, structure: 30, practical: 25 },
    });

    expect(result.totalScore).toBe(76);
    expect(result.interviewScorecard.isPartial).toBe(true);
    expect(result.interviewScorecard.includeInDefaultAvg).toBe(false);
    expect(result.interviewScorecard.completionRatio).toBe(0.4);
    expect(result.interviewScorecard.topicEvaluations[0].topicScore).toBe(81);
    expect(result.interviewScorecard.topicEvaluations[1].topicScore).toBe(71);
    expect(result.interviewScorecard.axisAverages).toEqual({
      technical: 3.5,
      structure: 4.5,
      practical: 3.5,
    });
  });
});
