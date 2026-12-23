import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChartLineUp,
  WarningCircle,
} from '@phosphor-icons/react';
import { getCandidateDashboardApi } from '../api/dashboard.api.js';
import { extractApiError } from '../api/axiosClient.js';

function ScoreLineChart({
  points,
  emptyTitle,
  emptyHint,
  onPointClick,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!points || points.length === 0) {
    return (
      <div className="flex h-52 flex-col items-center justify-center rounded-[2px] border border-dashed border-[#D4D4D8] bg-[#FAFAFA] px-4 text-center">
        <p className="text-xs font-semibold text-[#09090B]">{emptyTitle}</p>
        <p className="mt-1 max-w-xs text-xs text-[#52525B]">{emptyHint}</p>
      </div>
    );
  }

  const width = 560;
  const height = 210;
  const padL = 36;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padL + plotW / 2
        : padL + (idx / (points.length - 1)) * plotW;
    const clamped = Math.min(100, Math.max(0, Number(pt.score) || 0));
    const y = padT + plotH - (clamped / 100) * plotH;
    return { ...pt, x, y, score: clamped };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const activePoint = hoveredIdx !== null ? coords[hoveredIdx] : null;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Biểu đồ diễn biến điểm"
      >
        {/* Horizontal Grid Lines (0, 25, 50, 75, 100) */}
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padT + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#E4E4E7"
                strokeDasharray={tick === 0 ? undefined : '4 4'}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="#71717A"
                fontFamily="monospace"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Connecting Line */}
        {coords.length >= 2 && (
          <polyline
            fill="none"
            stroke="#059669"
            strokeWidth="2.5"
            points={polyline}
          />
        )}

        {/* Data Points */}
        {coords.map((pt, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={pt.key}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onPointClick?.(pt)}
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 7 : 5}
                fill={pt.isPartial ? '#FFFFFF' : '#059669'}
                stroke={pt.isPartial ? '#D97706' : '#09090B'}
                strokeWidth="2"
              />
              <text
                x={pt.x}
                y={pt.y - 10}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#09090B"
                fontFamily="monospace"
              >
                {pt.score}
              </text>
              <text
                x={pt.x}
                y={height - 10}
                textAnchor="middle"
                fontSize="10"
                fill="#52525B"
                fontFamily="monospace"
              >
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>

      {activePoint && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 text-xs">
          <span className="font-medium text-[#09090B]">{activePoint.tooltip}</span>
          <span className="font-mono text-[11px] text-[#059669]">
            Bấm vào điểm để xem chi tiết →
          </span>
        </div>
      )}
    </div>
  );
}

export function CandidateDashboardPage() {
  const navigate = useNavigate();
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [includePartial, setIncludePartial] = useState(false);
  const [activeCvWsId, setActiveCvWsId] = useState('');
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    getCandidateDashboardApi({
      workspaceId: selectedWorkspaceId,
      includePartial,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
        if (res.cvProgression?.length > 0) {
          setActiveCvWsId((prev) =>
            res.cvProgression.some((w) => w.workspaceId === prev)
              ? prev
              : res.cvProgression[0].workspaceId
          );
        } else {
          setActiveCvWsId('');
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
  }, [selectedWorkspaceId, includePartial]);

  const selectedCvGroup =
    data?.cvProgression?.find((g) => g.workspaceId === activeCvWsId) ||
    data?.cvProgression?.[0] ||
    null;

  const cvChartPoints = (selectedCvGroup?.versions || []).map((v) => ({
    key: v.cvVersionId,
    cvVersionId: v.cvVersionId,
    label: `v${v.versionNumber}`,
    score: v.totalScore,
    isPartial: false,
    tooltip: `${selectedCvGroup.workspaceTitle} · CV v${v.versionNumber}: ${v.totalScore}/100 (Rubric v${v.rubricVersion || 1})`,
  }));

  const cvDelta =
    cvChartPoints.length >= 2
      ? Math.round(
          (cvChartPoints[cvChartPoints.length - 1].score - cvChartPoints[0].score) * 10
        ) / 10
      : null;

  const interviewChartPoints = (data?.interviewProgression || []).map((iv, idx) => ({
    key: iv.sessionId || `iv-${idx}`,
    sessionId: iv.sessionId,
    label: new Date(iv.createdAt).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    }),
    score: iv.totalScore,
    isPartial: Boolean(iv.isPartial),
    tooltip: `${iv.workspaceTitle} · ${iv.totalScore}/100${
      iv.isPartial ? ` (Dừng sớm ${Math.round((iv.completionRatio || 0) * 100)}%)` : ' (Hoàn tất)'
    }`,
  }));

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#059669]">
            <ChartLineUp size={15} weight="bold" />
            <span>THỐNG KÊ TIẾN ĐỘ CÁ NHÂN · FR-C11</span>
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            Bảng theo dõi tiến bộ của bạn
          </h1>
          <p className="mt-1 text-xs text-[#52525B]">
            Tổng hợp diễn biến điểm CV qua từng phiên bản, tiến độ phỏng vấn và các chủ đề kỹ thuật cần ôn tập ưu tiên.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Lọc theo vị trí ứng tuyển"
            value={selectedWorkspaceId}
            onChange={(e) => setSelectedWorkspaceId(e.target.value)}
            className="rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-xs font-medium text-[#09090B] focus:border-[#059669] focus:outline-none"
          >
            <option value="">Tất cả vị trí ứng tuyển</option>
            {(data?.workspaces || []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.title} ({w.targetLevel})
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-[#09090B]">
            <input
              type="checkbox"
              checked={includePartial}
              onChange={(e) => setIncludePartial(e.target.checked)}
              className="accent-[#059669]"
            />
            <span>Gồm phiên dừng sớm (&lt; 50%)</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="mt-5 flex items-center gap-2 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] px-4 py-3 text-xs text-[#DC2626]">
          <WarningCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {isLoading || !data ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="h-64 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
          <div className="h-64 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
        </div>
      ) : (
        <>
          {/* 4 Summary KPIs */}
          <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="font-mono text-[11px] text-[#52525B]">VỊ TRÍ ỨNG TUYỂN</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#09090B]">
                {data.summary.totalWorkspaces}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="font-mono text-[11px] text-[#52525B]">PHIÊN BẢN CV ĐÃ CHẤM</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#09090B]">
                {data.summary.totalCvAnalyzed}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="font-mono text-[11px] text-[#52525B]">PHIÊN PHỎNG VẤN ĐÃ CHẤM</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#09090B]">
                {data.summary.totalInterviewsCompleted}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
              <p className="font-mono text-[11px] text-[#52525B]">ĐIỂM PHỎNG VẤN TRUNG BÌNH</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#059669]">
                {data.summary.avgInterviewScore !== null
                  ? `${data.summary.avgInterviewScore}/100`
                  : 'Chưa có'}
              </p>
            </div>
          </section>

          {/* Charts 1 & 2: CV Progression + Interview Progression */}
          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Chart 1: CV Progression */}
            <article className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#09090B]">
                    1. Diễn biến điểm CV theo phiên bản (v1, v2…)
                  </h2>
                  <p className="text-xs text-[#52525B]">
                    Theo dõi mức cải thiện sau mỗi lần bạn tối ưu CV theo gợi ý XYZ/STAR.
                  </p>
                </div>
                {cvDelta !== null && (
                  <span
                    className={`rounded-[2px] px-2 py-0.5 font-mono text-xs font-bold ${
                      cvDelta >= 0
                        ? 'bg-[#ECFDF5] text-[#047857]'
                        : 'bg-[#FEF2F2] text-[#DC2626]'
                    }`}
                  >
                    {cvDelta >= 0 ? `+${cvDelta}` : cvDelta} điểm
                  </span>
                )}
              </div>

              {data.cvProgression.length > 1 && !selectedWorkspaceId && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {data.cvProgression.map((g) => (
                    <button
                      key={g.workspaceId}
                      type="button"
                      onClick={() => setActiveCvWsId(g.workspaceId)}
                      className={`rounded-[2px] border px-2.5 py-1 text-[11px] font-medium ${
                        selectedCvGroup?.workspaceId === g.workspaceId
                          ? 'border-[#09090B] bg-[#09090B] text-white'
                          : 'border-[#E4E4E7] bg-[#FAFAFA] text-[#52525B] hover:border-[#09090B]'
                      }`}
                    >
                      {g.workspaceTitle}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4">
                <ScoreLineChart
                  points={cvChartPoints}
                  emptyTitle="Chưa có dữ liệu điểm CV"
                  emptyHint="Hãy mở một Không gian ứng tuyển và phân tích phiên bản CV v1 đầu tiên."
                  onPointClick={(pt) => navigate(`/cvs/${pt.cvVersionId}/report`)}
                />
              </div>
            </article>

            {/* Chart 2: Interview Progression */}
            <article className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#09090B]">
                    2. Tiến độ điểm phỏng vấn theo thời gian
                  </h2>
                  <p className="text-xs text-[#52525B]">
                    Chấm xanh đặc: phiên hoàn tất · Chấm viền vàng: phiên kết thúc sớm.
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <ScoreLineChart
                  points={interviewChartPoints}
                  emptyTitle="Chưa có Scorecard phỏng vấn nào"
                  emptyHint="Hoàn thành ít nhất 2 chủ đề trong một phiên phỏng vấn để xem biểu đồ tiến độ."
                  onPointClick={(pt) => navigate(`/interviews/${pt.sessionId}/scorecard`)}
                />
              </div>
            </article>
          </section>

          {/* Chart 3: Top 5 Weakest Technical Topics */}
          <section className="mt-6 rounded-[2px] border border-[#E4E4E7] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#09090B]">
                  3. Top 5 chủ đề kỹ thuật thường bị trừ điểm nhất
                </h2>
                <p className="text-xs text-[#52525B]">
                  Tổng hợp từ 12 nhóm kiến thức CNTT chuẩn hóa — sắp xếp từ điểm trung bình thấp nhất lên cao để bạn ưu tiên ôn tập.
                </p>
              </div>
              <Link
                to="/workspaces"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] hover:underline"
              >
                <span>Luyện phỏng vấn thêm</span>
                <ArrowRight size={13} />
              </Link>
            </div>

            {data.weakTopics.length === 0 ? (
              <div className="mt-4 rounded-[2px] border border-dashed border-[#D4D4D8] bg-[#FAFAFA] px-4 py-10 text-center text-xs text-[#52525B]">
                Chưa có dữ liệu chủ đề phỏng vấn. Sau khi hoàn tất 1 phiên phỏng vấn có Scorecard, hệ thống sẽ tự động xếp hạng các mảng kiến thức bạn cần củng cố nhất.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {data.weakTopics.map((topic, idx) => {
                  const pct = Math.min(100, Math.max(4, Math.round(topic.avgScore)));
                  const barColor =
                    topic.avgScore < 50
                      ? 'bg-[#DC2626]'
                      : topic.avgScore < 75
                        ? 'bg-[#D97706]'
                        : 'bg-[#059669]';
                  const scoreTextColor =
                    topic.avgScore < 50
                      ? 'text-[#DC2626]'
                      : topic.avgScore < 75
                        ? 'text-[#B45309]'
                        : 'text-[#059669]';

                  return (
                    <div
                      key={topic.topicTag}
                      className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-[2px] bg-[#09090B] font-mono text-[11px] font-bold text-white">
                            #{idx + 1}
                          </span>
                          <span className="font-bold text-[#09090B]">{topic.topicTag}</span>
                          <span className="font-mono text-[11px] text-[#52525B]">
                            ({topic.appearances} lần kiểm tra · gần nhất{' '}
                            {new Date(topic.lastTestedAt).toLocaleDateString('vi-VN')})
                          </span>
                        </div>
                        <span className={`font-mono text-sm font-bold ${scoreTextColor}`}>
                          {topic.avgScore}/100
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-[2px] bg-[#E4E4E7]">
                        <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
