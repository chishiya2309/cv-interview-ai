import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CaretDown,
  CaretUp,
  Check,
  CheckCircle,
  CopySimple,
  Lightbulb,
  Printer,
  WarningCircle,
} from '@phosphor-icons/react';
import { getInterviewScorecardApi } from '../api/interview.api.js';
import { extractApiError } from '../api/axiosClient.js';

const AXIS_LABELS = {
  technical: 'Độ chính xác Kỹ thuật',
  structure: 'Cấu trúc & Mạch lạc',
  practical: 'Thực tiễn & Dự án',
};

function AxisRadarChart({ axisAverages }) {
  const cx = 130;
  const cy = 112;
  const maxR = 72;

  // 3 vertices: Technical (top -90°), Structure (bottom-right 30°), Practical (bottom-left 150°)
  const angles = [
    { key: 'technical', label: 'Kỹ thuật', deg: -90, dx: 0, dy: -12, anchor: 'middle' },
    { key: 'structure', label: 'Cấu trúc', deg: 30, dx: 10, dy: 12, anchor: 'start' },
    { key: 'practical', label: 'Thực tiễn', deg: 150, dx: -10, dy: 12, anchor: 'end' },
  ];

  const pointAt = (deg, ratio) => {
    const rad = (deg * Math.PI) / 180;
    return [cx + Math.cos(rad) * maxR * ratio, cy + Math.sin(rad) * maxR * ratio];
  };

  const dataPoints = angles
    .map((a) => {
      const val = Math.min(5, Math.max(0, Number(axisAverages?.[a.key]) || 0));
      return pointAt(a.deg, val / 5);
    })
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox="0 0 260 210"
      className="mx-auto w-full max-w-[260px]"
      role="img"
      aria-label="Biểu đồ Radar 3 trục đánh giá phỏng vấn"
    >
      {/* Concentric guide triangles (1..5) */}
      {[0.2, 0.4, 0.6, 0.8, 1].map((r) => {
        const pts = angles
          .map((a) => pointAt(a.deg, r))
          .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
          .join(' ');
        return (
          <polygon
            key={r}
            points={pts}
            fill="none"
            stroke="#E4E4E7"
            strokeWidth="1"
          />
        );
      })}

      {/* Axis spokes */}
      {angles.map((a) => {
        const [x, y] = pointAt(a.deg, 1);
        return (
          <line
            key={a.key}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="#D4D4D8"
            strokeWidth="1"
          />
        );
      })}

      {/* Data polygon */}
      <polygon
        points={dataPoints}
        fill="#059669"
        fillOpacity="0.22"
        stroke="#059669"
        strokeWidth="2.2"
      />

      {/* Vertices & labels */}
      {angles.map((a) => {
        const val = Math.min(5, Math.max(0, Number(axisAverages?.[a.key]) || 0));
        const [vx, vy] = pointAt(a.deg, val / 5);
        const [lx, ly] = pointAt(a.deg, 1);
        return (
          <g key={a.key}>
            <circle cx={vx} cy={vy} r="4" fill="#059669" stroke="#09090B" strokeWidth="1.5" />
            <text
              x={lx + a.dx}
              y={ly + a.dy}
              textAnchor={a.anchor}
              fontSize="11"
              fontWeight="700"
              fill="#09090B"
            >
              {a.label} ({val}/5)
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function InterviewScorecardPage() {
  const { sessionId } = useParams();
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedTopics, setExpandedTopics] = useState({ 0: true });
  const [copiedTopicIdx, setCopiedTopicIdx] = useState(null);

  useEffect(() => {
    let active = true;
    getInterviewScorecardApi(sessionId)
      .then((data) => {
        if (active) {
          setReport(data);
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

  const toggleTopic = (idx) => {
    setExpandedTopics((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const handleExpandAll = (expand) => {
    const topics = report?.interviewScorecard?.topicEvaluations || [];
    const next = {};
    topics.forEach((t) => {
      next[t.topicIndex] = expand;
    });
    setExpandedTopics(next);
  };

  const handleCopyOutline = async (topicIndex, outline) => {
    try {
      await navigator.clipboard.writeText(outline || '');
      setCopiedTopicIdx(topicIndex);
      setTimeout(() => setCopiedTopicIdx(null), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handlePrintPdf = () => {
    handleExpandAll(true);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  if (isLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-96 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white p-6" />
      </main>
    );
  }

  if (error || !report) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-6 text-sm text-[#DC2626]">
          <p className="font-semibold">{error || 'Không tìm thấy Scorecard.'}</p>
          <Link
            to="/workspaces"
            className="mt-4 inline-block rounded-[2px] bg-[#09090B] px-4 py-2 text-xs font-semibold text-white"
          >
            Quay lại danh sách vị trí
          </Link>
        </div>
      </main>
    );
  }

  const sc = report.interviewScorecard;
  const weights = report.rubricSnapshot?.appliedWeights || {
    technical: 45,
    structure: 30,
    practical: 25,
  };
  const allExpanded =
    (sc.topicEvaluations || []).length > 0 &&
    (sc.topicEvaluations || []).every((t) => Boolean(expandedTopics[t.topicIndex]));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          to={`/workspaces/${report.workspaceId}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
        >
          <ArrowLeft size={14} />
          <span>Quay lại {report.workspaceTitle || 'Workspace'}</span>
        </Link>

        <button
          type="button"
          onClick={handlePrintPdf}
          className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#09090B] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#09090B] hover:bg-[#09090B] hover:text-white"
        >
          <Printer size={14} />
          <span>In / Lưu PDF Scorecard</span>
        </button>
      </div>

      {/* Header & Deterministic Total Score */}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E7] pb-6">
        <div>
          <p className="font-mono text-xs font-semibold tracking-wider text-[#059669]">
            SCORECARD PHỎNG VẤN 3 TRỤC · CV v{report.cvVersionNumber} · {report.targetLevel} · RUBRIC v
            {report.rubricSnapshot?.rubricVersion || 1}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            {report.workspaceTitle || 'Kết quả Phỏng vấn Kỹ thuật'}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-[2px] border border-[#E4E4E7] bg-white px-2.5 py-0.5 font-mono text-[#52525B]">
              Hoàn thành {sc.answeredTopicsCount}/{sc.totalTopicsCount} chủ đề
            </span>
            {sc.isPartial && (
              <span className="rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 font-mono text-[#92400E]">
                Kết thúc sớm ({Math.round((sc.completionRatio || 0) * 100)}%)
                {!sc.includeInDefaultAvg ? ' · Không tính vào TB mặc định' : ''}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-[2px] border border-[#09090B] bg-white px-6 py-4 text-center">
          <p className="font-mono text-[11px] font-medium text-[#52525B]">
            ĐIỂM TỔNG XÁC ĐỊNH
          </p>
          <p className="mt-1 font-mono text-4xl font-bold text-[#059669]">
            {report.totalScore}
            <span className="text-lg font-normal text-[#71717A]">/100</span>
          </p>
        </div>
      </div>

      {/* 3-Axis Radar + BARS Summary */}
      <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col items-center justify-center rounded-[2px] border border-[#E4E4E7] bg-white p-4 lg:col-span-4">
          <p className="font-mono text-[11px] font-semibold tracking-wider text-[#52525B]">
            BIỂU ĐỒ CÂN BẰNG 3 TRỤC
          </p>
          <AxisRadarChart axisAverages={sc.axisAverages} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-8">
          {(['technical', 'structure', 'practical']).map((axisKey) => {
            const avgScore = sc.axisAverages?.[axisKey] ?? 0;
            const pct = Math.min(100, Math.round((avgScore / 5) * 100));
            return (
              <div
                key={axisKey}
                className="flex flex-col justify-between rounded-[2px] border border-[#E4E4E7] bg-white p-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#09090B]">
                      {AXIS_LABELS[axisKey]}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-[#52525B]">
                    Trọng số {weights[axisKey]}%
                  </p>
                </div>

                <div className="mt-4">
                  <p className="font-mono text-3xl font-bold text-[#09090B]">
                    {avgScore}
                    <span className="text-sm font-normal text-[#71717A]">/5</span>
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#E4E4E7]">
                    <div
                      className="h-full bg-[#059669]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Overall Feedback */}
      <section className="mt-6 rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5]/60 p-5">
        <p className="font-mono text-xs font-semibold tracking-wider text-[#047857]">
          NHẬN XÉT TỔNG QUAN &amp; ĐỊNH HƯỚNG ÔN TẬP
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#09090B]">
          {sc.overallFeedback}
        </p>
      </section>

      {/* Per-Topic Evaluations */}
      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#09090B]">
            Đánh giá chi tiết từng chủ đề ({sc.topicEvaluations?.length || 0})
          </h2>
          <button
            type="button"
            onClick={() => handleExpandAll(!allExpanded)}
            className="font-mono text-xs font-semibold text-[#059669] hover:underline print:hidden"
          >
            {allExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {(sc.topicEvaluations || []).map((topic) => {
            const isExpanded = Boolean(expandedTopics[topic.topicIndex]);
            const isCopied = copiedTopicIdx === topic.topicIndex;
            return (
              <article
                key={topic.topicIndex}
                className="break-inside-avoid rounded-[2px] border border-[#E4E4E7] bg-white"
              >
                <button
                  type="button"
                  onClick={() => toggleTopic(topic.topicIndex)}
                  className="flex w-full items-center justify-between gap-4 p-5 text-left hover:bg-[#FAFAFA]"
                >
                  <div className="min-w-0">
                    <span className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[11px] text-[#52525B]">
                      {topic.topicTag}
                    </span>
                    <h3 className="mt-1.5 text-base font-bold text-[#09090B]">
                      Chủ đề {topic.topicIndex + 1}: {topic.topicName}
                    </h3>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="rounded-[2px] bg-[#09090B] px-3 py-1 font-mono text-sm font-bold text-white">
                      {topic.topicScore}/100
                    </span>
                    <span className="print:hidden">
                      {isExpanded ? <CaretUp size={18} /> : <CaretDown size={18} />}
                    </span>
                  </div>
                </button>

                {isExpanded && (
                  <div className="space-y-5 border-t border-[#E4E4E7] p-5">
                    {/* 3 Axes Evidence */}
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      {(['technical', 'structure', 'practical']).map((k) => {
                        const axis = topic.axes?.[k];
                        return (
                          <div
                            key={k}
                            className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#09090B]">
                                {AXIS_LABELS[k]}
                              </span>
                              <span className="font-mono font-bold text-[#059669]">
                                {axis?.score ?? 0}/5
                              </span>
                            </div>
                            <p className="mt-2 text-xs leading-relaxed text-[#52525B]">
                              {axis?.evidence}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Strengths & Improvements */}
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857]">
                          <CheckCircle size={15} weight="fill" />
                          <span>Điểm làm tốt</span>
                        </p>
                        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#09090B]">
                          {(topic.strengths || []).map((s, i) => (
                            <li key={i}>• {s}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B45309]">
                          <WarningCircle size={15} weight="fill" />
                          <span>Điểm cần cải thiện</span>
                        </p>
                        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#09090B]">
                          {(topic.improvements || []).map((imp, i) => (
                            <li key={i}>• {imp}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Ideal Answer Outline + 1-click Copy */}
                    <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#09090B]">
                          <Lightbulb size={14} weight="fill" className="text-[#059669]" />
                          <span>DÀN Ý CÂU TRẢ LỜI CHUẨN (BÁM SÁT CV)</span>
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyOutline(topic.topicIndex, topic.idealAnswerOutline)
                          }
                          className={`inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-1 text-[11px] font-semibold print:hidden ${
                            isCopied
                              ? 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
                              : 'border-[#E4E4E7] bg-white text-[#09090B] hover:border-[#09090B]'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check size={12} weight="bold" />
                              <span>Đã sao chép</span>
                            </>
                          ) : (
                            <>
                              <CopySimple size={12} />
                              <span>Sao chép dàn ý</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[#27272A]">
                        {topic.idealAnswerOutline}
                      </p>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-6 print:hidden">
        <Link
          to={`/interviews/${sessionId}`}
          className="rounded-[2px] border border-[#E4E4E7] bg-white px-4 py-2 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
        >
          Xem lại lịch sử hội thoại
        </Link>
        <Link
          to={`/workspaces/${report.workspaceId}`}
          className="rounded-[2px] bg-[#059669] px-5 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
        >
          Quay lại Workspace →
        </Link>
      </div>
    </main>
  );
}
