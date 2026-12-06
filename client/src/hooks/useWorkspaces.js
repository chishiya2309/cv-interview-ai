import { useCallback, useEffect, useState } from 'react';
import {
  cloneWorkspaceApi,
  createWorkspaceApi,
  deleteWorkspaceApi,
  listSampleJdsApi,
  listWorkspacesApi,
  updateWorkspaceApi,
} from '../api/workspace.api.js';
import { extractApiError } from '../api/axiosClient.js';

export function useWorkspaces() {
  const [workspaces, setWorkspaces] = useState([]);
  const [maxAllowed, setMaxAllowed] = useState(20);
  const [sampleJds, setSampleJds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAll = useCallback(async () => {
    const [wsData, jdItems] = await Promise.all([
      listWorkspacesApi(),
      listSampleJdsApi(),
    ]);
    return { wsData, jdItems };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ wsData, jdItems }) => {
        if (!active) return;
        setWorkspaces(wsData.items || []);
        setMaxAllowed(wsData.maxAllowed || 20);
        setSampleJds(jdItems || []);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Không thể tải danh sách Workspace.').message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { wsData, jdItems } = await fetchAll();
      setWorkspaces(wsData.items || []);
      setMaxAllowed(wsData.maxAllowed || 20);
      setSampleJds(jdItems || []);
    } catch (err) {
      setError(extractApiError(err, 'Không thể tải danh sách Workspace.').message);
    } finally {
      setIsLoading(false);
    }
  }, [fetchAll]);

  const createWorkspace = async (payload) => {
    const created = await createWorkspaceApi(payload);
    setWorkspaces((prev) => [created, ...prev]);
    return created;
  };

  const updateWorkspace = async (id, payload) => {
    const updated = await updateWorkspaceApi(id, payload);
    setWorkspaces((prev) => prev.map((w) => (w.id === id ? { ...w, ...updated } : w)));
    return updated;
  };

  const cloneWorkspace = async (id, payload) => {
    const cloned = await cloneWorkspaceApi(id, payload);
    setWorkspaces((prev) => [cloned, ...prev]);
    return cloned;
  };

  const deleteWorkspace = async (id, force = false) => {
    await deleteWorkspaceApi(id, force);
    setWorkspaces((prev) => prev.filter((w) => w.id !== id));
  };

  return {
    workspaces,
    maxAllowed,
    sampleJds,
    isLoading,
    error,
    reload,
    createWorkspace,
    updateWorkspace,
    cloneWorkspace,
    deleteWorkspace,
  };
}
