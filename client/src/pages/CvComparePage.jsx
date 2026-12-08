import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, WarningCircle } from '@phosphor-icons/react';
import { getWorkspaceDetailApi } from '../api/workspace.api.js';
import { compareWorkspaceCvsApi } from '../api/cv.api.js';
import { extractApiError } from '../api/axiosClient.js';

export function CvComparePage() {
  const { workspaceId } = useParams();
  const [workspace, setWorkspace] = useState(null);
  const [baseId, setBaseId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [comparison, setComparison] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getWorkspaceDetailApi(workspaceId)
      .then((ws) => {
        if (!active) return;
        setWorkspace(ws);
        const analyzed = (ws.cvVersions || [])
          .filter((cv) => cv.status === 'ANALYZED')
          .sort((a, b) => a.versionNumber - b.versionNumber);
        if (analyzed.length >= 2) {
          setBaseId(analyzed[0].id);
          setTargetId(analyzed[analyzed.length - 1].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err).message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!baseId || !targetId || baseId === targetId) return undefined;
    let active = true;
    compareWorkspaceCvsApi(workspaceId, baseId, targetId)
      .then((res) => {
        if (!active) return;
        setComparison(res);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err).message);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, baseId, targetId]);

  const analyzedVersions = (workspace?.cvVersions || [])
    .filter((cv) => cv.status === 'ANALYZED')
    .sort((a, b) => a.versionNumber - b.versionNumber);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to={`/workspaces/${workspaceId}`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
      >
        <ArrowLeft size={14} />
        <span>Quay lại {workspace?.title || 'Workspace'}</span>
      </Link>

      <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#09090B]">
        So sánh phiên bản CV
      </h1>

      {!isLoading && analyzedVersions.length < 2 && (
        <div className="mt-6 rounded-[2px] border border-[#E4E4E7] bg-white p-6 text-sm text-[#52525B]">
          Cần ít nhất 2 phiên bản CV ở trạng thái <strong>ANALYZED</strong> trong cùng Workspace để đối chiếu.
        </div>
      )}

      {analyzedVersions.length >= 2 && (
        <div className="mt-5 grid grid-cols-1 gap-4 rounded-[2px] border border-[#E4E4E7] bg-white p-4 sm:grid-cols-2">
          <div>
            <label htmlFor="compare-base" className="block text-xs font-semibold text-[#52525B]">
              Phiên bản gốc (Base)
            </label>
            <select
              id="compare-base"
              value={baseId}
              onChange={(e) => setBaseId(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-2 text-sm"
            >
              {analyzedVersions.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  v{cv.versionNumber} — {cv.totalScore}/100
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="compare-target" className="block text-xs font-semibold text-[#52525B]">
              Phiên bản đối chiếu (Target)
            </label>
            <select
              id="compare-target"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-2 text-sm"
            >
              {analyzedVersions.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  v{cv.versionNumber} — {cv.totalScore}/100
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {comparison && (
        <div className="mt-6 space-y-5">
          {comparison.rubricVersionMismatch && (
            <div className="flex items-start gap-2 rounded-[2px] border border-[#D97706] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
              <WarningCircle size={16} className="mt-0.5 shrink-0" />
              <p>{comparison.rubricWarning}</p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="font-mono text-xs text-[#52525B]">v{comparison.base.versionNumber}</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#09090B]">
                {comparison.base.totalScore}/100
              </p>
            </div>
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="font-mono text-xs text-[#52525B]">v{comparison.target.versionNumber}</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#09090B]">
                {comparison.target.totalScore}/100
              </p>
            </div>
            <div className="rounded-[2px] border border-[#09090B] bg-white p-4">
              <p className="font-mono text-xs text-[#52525B]">CHÊNH LỆCH (Δ)</p>
              <p
                className={`mt-1 font-mono text-2xl font-bold ${
                  comparison.totalScoreDelta >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              >
                {comparison.totalScoreDelta >= 0 ? '+' : ''}
                {comparison.totalScoreDelta}
              </p>
            </div>
          </div>

          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
            <h2 className="text-sm font-bold text-[#09090B]">
              Đối chiếu điểm gốc 5 tiêu chí (thang 0–5)
            </h2>
            <div className="mt-3 divide-y divide-[#F4F4F5] font-mono text-xs">
              {comparison.criteriaDiff.map((row) => (
                <div key={row.code} className="flex items-center justify-between py-2.5">
                  <span className="font-bold text-[#09090B]">{row.code}</span>
                  <span>
                    v{comparison.base.versionNumber}: <strong>{row.baseScore}/5</strong> → v{comparison.target.versionNumber}:{' '}
                    <strong>{row.targetScore}/5</strong>
                  </span>
                  <span
                    className={
                      row.delta > 0
                        ? 'font-bold text-[#059669]'
                        : row.delta < 0
                          ? 'font-bold text-[#DC2626]'
                          : 'text-[#52525B]'
                    }
                  >
                    {row.delta > 0 ? `+${row.delta}` : row.delta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="text-xs font-bold text-[#047857]">
                Kỹ năng thiếu đã được khắc phục ({comparison.skillsDiff.resolvedMissingRequired.length})
              </p>
              <p className="mt-2 font-mono text-xs text-[#09090B]">
                {comparison.skillsDiff.resolvedMissingRequired.join(' · ') || 'Chưa có'}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="text-xs font-bold text-[#DC2626]">
                Kỹ năng bắt buộc vẫn còn thiếu ({comparison.skillsDiff.remainingMissingRequired.length})
              </p>
              <p className="mt-2 font-mono text-xs text-[#52525B]">
                {comparison.skillsDiff.remainingMissingRequired.join(' · ') || 'Đã đáp ứng đủ'}
              </p>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
