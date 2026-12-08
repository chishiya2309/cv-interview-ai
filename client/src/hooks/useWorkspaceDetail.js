import { useCallback, useEffect, useState } from 'react';
import { getWorkspaceDetailApi } from '../api/workspace.api.js';
import { deleteCvApi } from '../api/cv.api.js';
import { extractApiError } from '../api/axiosClient.js';

export function useWorkspaceDetail(workspaceId) {
  const [workspace, setWorkspace] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    getWorkspaceDetailApi(workspaceId)
      .then((data) => {
        if (!active) return;
        setWorkspace(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Không thể tải thông tin Workspace.').message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getWorkspaceDetailApi(workspaceId);
      setWorkspace(data);
    } catch (err) {
      setError(extractApiError(err, 'Không thể tải thông tin Workspace.').message);
    } finally {
      setIsLoading(false);
    }
  }, [workspaceId]);

  const deleteCv = async (cvId, force = false) => {
    await deleteCvApi(cvId, force);
    setWorkspace((prev) =>
      prev
        ? { ...prev, cvVersions: prev.cvVersions.filter((cv) => cv.id !== cvId) }
        : prev
    );
  };

  return { workspace, isLoading, error, reload, deleteCv };
}
