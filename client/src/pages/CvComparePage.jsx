import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsLeftRight,
  CheckCircle,
  Sparkle,
  WarningCircle,
} from '@phosphor-icons/react';
import { getWorkspaceDetailApi } from '../api/workspace.api.js';
import { compareWorkspaceCvsApi } from '../api/cv.api.js';
import { extractApiError } from '../api/axiosClient.js';

const CRITERIA_LABELS = {
  C1: 'Độ khớp công nghệ cốt lõi',
  C2: 'Chiều sâu dự án & Thực tiễn',
  C3: 'Tính định lượng & Tác động (XYZ)',
  C4: 'Nền tảng học thuật & Tự học',
  C5: 'Cấu trúc trình bày & ATS',
};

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

  const isSameSelection = Boolean(baseId && targetId && baseId === targetId);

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

  const handleSwap = () => {
    setBaseId(targetId);
    setTargetId(baseId);
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to={`/workspaces/${workspaceId}`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
      >
        <ArrowLeft size={14} />
        <span>Quay lại {workspace?.title || 'Workspace'}</span>
      </Link>

      <div className="mt-3 border-b border-[#E4E4E7] pb-5">
        <p className="font-mono text-xs font-semibold text-[#059669]">
          ĐỐI CHIẾU TIẾN BỘ CV · CÙNG MỘT JOB WORKSPACE
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
          So sánh phiên bản CV
        </h1>
      </div>

      {!isLoading && analyzedVersions.length < 2 && (
        <div className="mt-6 rounded-[2px] border border-dashed border-[#D4D4D8] bg-white p-8 text-center text-sm text-[#52525B]">
          <p className="font-semibold text-[#09090B]">
            Cần ít nhất 2 phiên bản CV đã phân tích trong cùng Workspace để đối chiếu.
          </p>
          <p className="mt-1 text-xs">
            Hãy tối ưu CV theo gợi ý XYZ/STAR từ báo cáo v1, tải lên bản v2 rồi quay lại đây xem mức tăng điểm!
          </p>
          <Link
            to={`/workspaces/${workspaceId}`}
            className="mt-4 inline-block rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
          >
            Quay lại Workspace để tải bản mới
          </Link>
        </div>
      )}

      {analyzedVersions.length >= 2 && (
        <div className="mt-5 flex flex-col gap-3 rounded-[2px] border border-[#E4E4E7] bg-white p-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="compare-base" className="block text-xs font-semibold text-[#52525B]">
              Phiên bản gốc (Base)
            </label>
            <select
              id="compare-base"
              value={baseId}
              onChange={(e) => setBaseId(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-sm focus:border-[#059669] focus:outline-none"
            >
              {analyzedVersions.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  Phiên bản v{cv.versionNumber} — {cv.totalScore}/100
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            title="Đảo chiều so sánh Base ⇄ Target"
            className="inline-flex items-center justify-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
          >
            <ArrowsLeftRight size={15} />
            <span className="sm:hidden">Đảo chiều</span>
          </button>

          <div className="flex-1">
            <label htmlFor="compare-target" className="block text-xs font-semibold text-[#52525B]">
              Phiên bản đối chiếu (Target)
            </label>
            <select
              id="compare-target"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-sm focus:border-[#059669] focus:outline-none"
            >
              {analyzedVersions.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  Phiên bản v{cv.versionNumber} — {cv.totalScore}/100
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {isSameSelection && (
        <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[#D97706] bg-[#FFFBEB] px-4 py-3 text-xs font-medium text-[#92400E]">
          <WarningCircle size={16} />
          <span>
            Bạn đang chọn cùng một phiên bản CV. Hãy chọn 2 phiên bản khác nhau ở mục Base và Target để xem chênh lệch.
          </span>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {comparison && !isSameSelection && (
        <div className="mt-6 space-y-5">
          {comparison.rubricVersionMismatch && (
            <div className="flex items-start gap-2 rounded-[2px] border border-[#D97706] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
              <WarningCircle size={16} className="mt-0.5 shrink-0" />
              <p>{comparison.rubricWarning}</p>
            </div>
          )}

          {/* Top 3 Score Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="font-mono text-xs text-[#52525B]">
                  BẢN GỐC · v{comparison.base.versionNumber}
                </p>
                <Link
                  to={`/cvs/${baseId}/report`}
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#059669] hover:underline"
                >
                  <span>Xem báo cáo</span>
                  <ArrowRight size={11} />
                </Link>
              </div>
              <p className="mt-1.5 font-mono text-3xl font-bold text-[#09090B]">
                {comparison.base.totalScore}
                <span className="text-sm font-normal text-[#71717A]">/100</span>
              </p>
            </div>

            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <div className="flex items-center justify-between">
                <p className="font-mono text-xs text-[#52525B]">
                  ĐỐI CHIẾU · v{comparison.target.versionNumber}
                </p>
                <Link
                  to={`/cvs/${targetId}/report`}
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#059669] hover:underline"
                >
                  <span>Xem báo cáo</span>
                  <ArrowRight size={11} />
                </Link>
              </div>
              <p className="mt-1.5 font-mono text-3xl font-bold text-[#09090B]">
                {comparison.target.totalScore}
                <span className="text-sm font-normal text-[#71717A]">/100</span>
              </p>
            </div>

            <div className="rounded-[2px] border border-[#09090B] bg-white p-4">
              <p className="font-mono text-xs text-[#52525B]">CHÊNH LỆCH TỔNG (Δ)</p>
              <p
                className={`mt-1.5 font-mono text-3xl font-bold ${
                  comparison.totalScoreDelta >= 0 ? 'text-[#059669]' : 'text-[#DC2626]'
                }`}
              >
                {comparison.totalScoreDelta >= 0 ? '+' : ''}
                {comparison.totalScoreDelta} điểm
              </p>
            </div>
          </div>

          {/* 5 Criteria Visual Diff */}
          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#09090B]">
                Đối chiếu 5 tiêu chí BARS (thang 0–5)
              </h2>
              <div className="flex items-center gap-3 font-mono text-[11px] text-[#52525B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[1px] bg-[#A1A1AA]" />
                  v{comparison.base.versionNumber}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-[1px] bg-[#059669]" />
                  v{comparison.target.versionNumber}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {comparison.criteriaDiff.map((row) => {
                const basePct = Math.round((row.baseScore / 5) * 100);
                const targetPct = Math.round((row.targetScore / 5) * 100);
                return (
                  <div
                    key={row.code}
                    className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#09090B]">
                        <span className="font-mono text-[#059669]">{row.code}</span> ·{' '}
                        {CRITERIA_LABELS[row.code] || row.code}
                      </span>
                      <div className="flex items-center gap-3 font-mono">
                        <span className="text-[#52525B]">
                          {row.baseScore}/5 → <strong className="text-[#09090B]">{row.targetScore}/5</strong>
                        </span>
                        <span
                          className={`rounded-[2px] px-2 py-0.5 font-bold ${
                            row.delta > 0
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : row.delta < 0
                                ? 'bg-[#FEF2F2] text-[#DC2626]'
                                : 'bg-[#F4F4F5] text-[#52525B]'
                          }`}
                        >
                          {row.delta > 0 ? `+${row.delta}` : row.delta}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#E4E4E7]">
                        <div className="h-full bg-[#A1A1AA]" style={{ width: `${basePct}%` }} />
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#E4E4E7]">
                        <div
                          className={`h-full ${row.delta < 0 ? 'bg-[#DC2626]' : 'bg-[#059669]'}`}
                          style={{ width: `${targetPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Skills Diff Badges */}
          {(() => {
            const resolvedMissing = comparison.skillsDiff?.resolvedMissingRequired || [];
            const newlyMatched =
              comparison.skillsDiff?.newlyMatchedSkills ||
              comparison.skillsDiff?.newlyMatched ||
              [];
            return (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5]/40 p-4">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857]">
                    <CheckCircle size={15} weight="fill" />
                    <span>
                      Kỹ năng bắt buộc đã khắc phục ({resolvedMissing.length})
                    </span>
                  </p>
                  {resolvedMissing.length === 0 ? (
                    <p className="mt-2 text-xs text-[#52525B]">Chưa có kỹ năng thiếu nào được bổ sung mới.</p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {resolvedMissing.map((s) => (
                        <span
                          key={s}
                          className="rounded-[2px] border border-[#059669]/40 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-[#047857]"
                        >
                          + {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#09090B]">
                    <Sparkle size={15} weight="fill" className="text-[#059669]" />
                    <span>
                      Kỹ năng mới khớp thêm ({newlyMatched.length})
                    </span>
                  </p>
                  {newlyMatched.length === 0 ? (
                    <p className="mt-2 text-xs text-[#52525B]">Không có kỹ năng khớp mới.</p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {newlyMatched.map((s) => (
                        <span
                          key={s}
                          className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-0.5 font-mono text-xs text-[#09090B]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </main>
  );
}
