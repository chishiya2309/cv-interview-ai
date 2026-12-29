import { useCallback, useEffect, useState } from 'react';
import { analyzeCvApi, getCvDetailApi, updateCvDraftApi } from '../api/cv.api.js';
import { extractApiError } from '../api/axiosClient.js';

const getStorageKey = (cvId) => `cv_draft_autosave_${cvId}`;

export function useCvDraft(cvId) {
  const [cv, setCv] = useState(null);
  const [workspace, setWorkspace] = useState(null);
  const [parsedData, setParsedData] = useState(null);
  const [restoredFromLocal, setRestoredFromLocal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    getCvDetailApi(cvId)
      .then((data) => {
        if (!active) return;
        setCv(data.cv);
        setWorkspace(data.workspace);

        // Restore unsaved localStorage edits if available for DRAFT (FR-C04)
        if (data.cv.status === 'DRAFT') {
          try {
            const cached = window.localStorage.getItem(getStorageKey(cvId));
            if (cached) {
              setParsedData(JSON.parse(cached));
              setRestoredFromLocal(true);
              return;
            }
          } catch {
            // Ignore corrupted localStorage cache
          }
        }
        setParsedData(data.cv.parsedData);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Không thể tải dữ liệu CV.').message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cvId]);

  const updateLocalData = useCallback(
    (updater) => {
      setParsedData((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        try {
          window.localStorage.setItem(getStorageKey(cvId), JSON.stringify(next));
        } catch {
          // Storage quota exceeded — ignore silently
        }
        return next;
      });
    },
    [cvId]
  );

  const saveDraftToServer = async (overrideData) => {
    const payload = overrideData ?? parsedData;
    const res = await updateCvDraftApi(cvId, payload);
    setCv(res.cv);
    try {
      window.localStorage.removeItem(getStorageKey(cvId));
    } catch {
      // ignore
    }
    setRestoredFromLocal(false);
    return res.cv;
  };

  const confirmAndAnalyze = async (overrideData) => {
    const payload = overrideData ?? parsedData;
    const res = await analyzeCvApi(cvId, payload);
    try {
      window.localStorage.removeItem(getStorageKey(cvId));
    } catch {
      // ignore
    }
    return res;
  };

  const discardLocalDraft = () => {
    try {
      window.localStorage.removeItem(getStorageKey(cvId));
    } catch {
      // ignore
    }
    if (cv) {
      setParsedData(cv.parsedData);
      setRestoredFromLocal(false);
    }
  };

  return {
    cv,
    workspace,
    parsedData,
    restoredFromLocal,
    isLoading,
    error,
    updateLocalData,
    saveDraftToServer,
    confirmAndAnalyze,
    discardLocalDraft,
  };
}
