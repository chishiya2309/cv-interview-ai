import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CaretDown,
  CaretUp,
  CheckCircle,
  Lightbulb,
  WarningCircle,
} from '@phosphor-icons/react';
import { getInterviewScorecardApi } from '../api/interview.api.js';
import { extractApiError } from '../api/axiosClient.js';

const AXIS_LABELS = {
  technical: 'Độ chính xác Kỹ thuật',
  structure: 'Cấu trúc & Mạch lạc',
  practical: 'Thực tiễn & Dự án',
};

export function InterviewScorecardPage() {
  const { sessionId } = useParams();
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expandedTopics, setExpandedTopics] = useState({ 0: true });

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

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link
        to={`/workspaces/${report.workspaceId}`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
      >
        <ArrowLeft size={14} />
        <span>Quay lại {report.workspaceTitle || 'Workspace'}</span>
      </Link>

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

      {/* 3-Axis BARS Summary */}
      <section className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        {(['technical', 'structure', 'practical']).map((axisKey) => {
          const avgScore = sc.axisAverages?.[axisKey] ?? 0;
          const pct = Math.min(100, Math.round((avgScore / 5) * 100));
          return (
            <div
              key={axisKey}
              className="rounded-[2px] border border-[#E4E4E7] bg-white p-4"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#09090B]">
                  {AXIS_LABELS[axisKey]}
                </span>
                <span className="font-mono text-[#52525B]">
                  Trọng số {weights[axisKey]}%
                </span>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-[#09090B]">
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
          );
        })}
      </section>

      {/* Overall Feedback */}
      <section className="mt-6 rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5]/60 p-5">
        <p className="font-mono text-xs font-semibold tracking-wider text-[#047857]">
          NHẬN XÉT TỔNG QUAN & ĐỊNH HƯỚNG ÔN TẬP
        </p>
        <p className="mt-2 text-sm leading-relaxed text-[#09090B]">
          {sc.overallFeedback}
        </p>
      </section>

      {/* Per-Topic Evaluations */}
      <section className="mt-8">
        <h2 className="text-lg font-bold text-[#09090B]">
          Đánh giá chi tiết từng chủ đề ({sc.topicEvaluations?.length || 0})
        </h2>

        <div className="mt-4 space-y-4">
          {(sc.topicEvaluations || []).map((topic) => {
            const isExpanded = Boolean(expandedTopics[topic.topicIndex]);
            return (
              <article
                key={topic.topicIndex}
                className="rounded-[2px] border border-[#E4E4E7] bg-white"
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
                    {isExpanded ? <CaretUp size={18} /> : <CaretDown size={18} />}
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

                    {/* Ideal Answer Outline */}
                    <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4">
                      <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#09090B]">
                        <Lightbulb size={14} weight="fill" className="text-[#059669]" />
                        <span>DÀN Ý CÂU TRẢ LỜI CHUẨN (BÁM SÁT CV)</span>
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#27272A]">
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

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E4E7] pt-6">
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
