import { useCallback, useEffect, useRef, useState } from 'react';
import {
  endInterviewApi,
  generateUuidV4,
  getInterviewSessionApi,
  submitInterviewTurnApi,
} from '../api/interview.api.js';
import { extractApiError } from '../api/axiosClient.js';

export function useInterviewSession(sessionId) {
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScoring, setIsScoring] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Keep a stable Idempotency-Key per turn attempt so retries reuse the same key (EC-INT-02)
  const pendingKeyRef = useRef({ turnIndex: null, action: null, key: null });

  const loadSession = useCallback(async () => {
    if (!sessionId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await getInterviewSessionApi(sessionId);
      setSession(data);
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setIsLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId) return undefined;
    let active = true;
    getInterviewSessionApi(sessionId)
      .then((data) => {
        if (active) {
          setSession(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(extractApiError(err).message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const getOrCreateKey = (turnIndex, action) => {
    if (
      pendingKeyRef.current.turnIndex === turnIndex &&
      pendingKeyRef.current.action === action &&
      pendingKeyRef.current.key
    ) {
      return pendingKeyRef.current.key;
    }
    const newKey = generateUuidV4();
    pendingKeyRef.current = { turnIndex, action, key: newKey };
    return newKey;
  };

  const resetPendingKey = () => {
    pendingKeyRef.current = { turnIndex: null, action: null, key: null };
  };

  const submitAction = useCallback(
    async ({ action, answerText = '', inputMode = 'text' }) => {
      if (!session || isSubmitting || isScoring) return null;
      setError(null);
      setNotice(null);

      const expectedTurnIndex = session.currentTurnIndex;
      const idempotencyKey = getOrCreateKey(expectedTurnIndex, action);

      // Show full scoring overlay if this might finalize the last topic or 15th turn
      const isPotentialFinalTurn =
        action !== 'HINT' &&
        (session.turns.length >= (session.maxTurns || 15) ||
          (session.currentTopicIndex >= session.totalTopicsCount - 1 &&
            (action === 'SKIP' || (session.topicControls?.remainingFollowUps ?? 0) === 0)));

      setIsSubmitting(true);
      if (isPotentialFinalTurn) {
        setIsScoring(true);
      }

      try {
        const result = await submitInterviewTurnApi(
          sessionId,
          {
            expectedTurnIndex,
            action,
            answerText: action === 'ANSWER' ? answerText : undefined,
            inputMode,
          },
          idempotencyKey
        );

        resetPendingKey();

        // Refresh full session state cleanly from server
        const updatedSession = await getInterviewSessionApi(sessionId);
        setSession(updatedSession);
        return result;
      } catch (err) {
        const apiErr = extractApiError(err);
        if (apiErr.code === 'STALE_SESSION_STATE' && apiErr.details?.latestSession) {
          resetPendingKey();
          setSession(apiErr.details.latestSession);
          setNotice(
            'Phiên phỏng vấn vừa được cập nhật ở tab khác. Giao diện đã tự động đồng bộ lại.'
          );
          return null;
        }
        setError(apiErr.message);
        return null;
      } finally {
        setIsSubmitting(false);
        setIsScoring(false);
      }
    },
    [session, isSubmitting, isScoring, sessionId]
  );

  const endSession = useCallback(
    async (reason = 'USER_EARLY_EXIT') => {
      if (!session || isSubmitting || isScoring) return null;
      setError(null);
      setNotice(null);
      const willScore = (session.answeredTopicsCount || 0) >= 2;
      if (willScore) {
        setIsScoring(true);
      } else {
        setIsSubmitting(true);
      }

      try {
        const result = await endInterviewApi(sessionId, reason);
        const updatedSession = await getInterviewSessionApi(sessionId);
        setSession(updatedSession);
        return result;
      } catch (err) {
        setError(extractApiError(err).message);
        return null;
      } finally {
        setIsSubmitting(false);
        setIsScoring(false);
      }
    },
    [session, isSubmitting, isScoring, sessionId]
  );

  return {
    session,
    isLoading,
    isSubmitting,
    isScoring,
    error,
    notice,
    clearError: () => setError(null),
    reload: loadSession,
    submitAction,
    endSession,
  };
}
