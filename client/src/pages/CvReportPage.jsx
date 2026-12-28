import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChatCircleDots,
  CheckCircle,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import { getCvDetailApi } from '../api/cv.api.js';
import { startInterviewApi } from '../api/interview.api.js';
import { extractApiError } from '../api/axiosClient.js';
import { useAuth } from '../context/useAuth.js';
import { RewriteSuggestionCard } from '../components/RewriteSuggestionCard.jsx';
import { AiProcessingOverlay } from '../components/AiProcessingOverlay.jsx';
import { NotFoundState } from '../components/NotFoundState.jsx';
import { CvUploadModal } from '../components/CvUploadModal.jsx';

const CRITERIA_LABELS = {
  C1: 'Độ khớp công nghệ cốt lõi (Core Stack & JD Alignment)',
  C2: 'Chiều sâu dự án & Kinh nghiệm thực tiễn',
  C3: 'Tính định lượng & Tác động kết quả (Hành động – Phạm vi – Kết quả)',
  C4: 'Nền tảng học thuật & Tín hiệu tự học',
  C5: 'Cấu trúc trình bày & Khả năng đọc ATS (Quét 6 giây)',
};

const RECOMMENDED_SECTION_ORDER = {
  Intern: 'Tiêu đề → Học vấn (GPA/Môn lõi) → Dự án nổi bật → Kỹ năng → Hoạt động/CLB',
  Fresher: 'Tiêu đề → Kỹ năng cốt lõi → Dự án thực tế → Kinh nghiệm/Thực tập → Học vấn',
  Junior: 'Tiêu đề → Tóm tắt chuyên môn → Kinh nghiệm làm việc → Kỹ năng → Dự án → Học vấn',
};

export function CvReportPage() {
  const { cvId } = useParams();
  const navigate = useNavigate();
  const { refreshProfile, activeInterview } = useAuth();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [startingInterview, setStartingInterview] = useState(false);
  const [interviewError, setInterviewError] = useState(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const handleStartInterview = async () => {
    setInterviewError(null);
    setStartingInterview(true);
    try {
      const res = await startInterviewApi(cvId);
      await refreshProfile();
      navigate(`/interviews/${res.session.id}`);
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'ACTIVE_INTERVIEW_EXISTS' && apiErr.details?.activeSessionId) {
        navigate(`/interviews/${apiErr.details.activeSessionId}`);
        return;
      }
      setInterviewError(apiErr.message);
    } finally {
      setStartingInterview(false);
    }
  };

  useEffect(() => {
    let active = true;
    getCvDetailApi(cvId)
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(extractApiError(err, 'Không thể tải báo cáo phân tích CV.').message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cvId]);

  if (isLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="h-8 w-56 animate-pulse bg-[#E4E4E7]" />
        <div className="mt-6 h-80 animate-pulse border border-[#E4E4E7] bg-white" />
      </main>
    );
  }

  if (error || !data?.report) {
    return (
      <NotFoundState
        code="404"
        badge="CV REPORT 404 · KHÔNG TÌM THẤY"
        title="Bit không tìm thấy báo cáo phân tích CV"
        description="Phiên bản CV này có thể chưa được phân tích, đã bị xóa hoặc liên kết không hợp lệ."
        detail={error}
        primaryAction={{ label: 'Về danh sách Workspaces', to: '/workspaces' }}
      />
    );
  }

  const { cv, workspace, report } = data;
  const { cvAnalysis, rubricSnapshot } = report;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <AiProcessingOverlay isOpen={startingInterview} mode="interview_init" />

      <Link
        to={`/workspaces/${cv.workspaceId}`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
      >
        <ArrowLeft size={14} />
        <span>Quay lại {workspace?.title || 'Workspace'}</span>
      </Link>

      <header className="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E4E7] pb-6">
        <div>
          <p className="font-mono text-xs font-semibold text-[#059669]">
            BÁO CÁO PHÂN TÍCH CV–JD · v{cv.versionNumber} · {report.targetLevel} · RUBRIC v{rubricSnapshot.rubricVersion}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            {workspace?.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            {activeInterview ? (
              <Link
                to={`/interviews/${activeInterview.sessionId}`}
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
              >
                <ChatCircleDots size={15} weight="bold" />
                <span>Tiếp tục phiên phỏng vấn đang dở →</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleStartInterview}
                disabled={startingInterview}
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                <ChatCircleDots size={15} weight="bold" />
                <span>Luyện phỏng vấn từ CV này →</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#09090B] bg-white px-3.5 py-2 text-xs font-semibold text-[#09090B] hover:bg-[#09090B] hover:text-white"
            >
              <UploadSimple size={14} weight="bold" />
              <span>Tải CV phiên bản mới (v{cv.versionNumber + 1})</span>
            </button>
          </div>
          {interviewError && (
            <p className="mt-2 text-xs font-medium text-[#DC2626]">{interviewError}</p>
          )}
        </div>

        <div className="rounded-[2px] border border-[#09090B] bg-white px-6 py-3 text-right">
          <p className="font-mono text-[11px] text-[#52525B]">ĐIỂM TỔNG XÁC ĐỊNH</p>
          <p className="font-mono text-4xl font-bold text-[#059669]">
            {report.totalScore}
            <span className="text-base font-normal text-[#52525B]">/100</span>
          </p>
        </div>
      </header>

      {/* 6-Second Recruiter Scan & Top Highlights Panel */}
      <section className="mt-6 rounded-[2px] border border-[#E4E4E7] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-mono text-[11px] font-bold tracking-wider text-[#059669] uppercase">
              QUY TẮC QUÉT 6 GIÂY (F-PATTERN) · CẤP ĐỘ {report.targetLevel.toUpperCase()}
            </p>
            <h2 className="mt-0.5 text-base font-bold text-[#09090B]">
              Góc nhìn nhà tuyển dụng &amp; Điểm sáng cần đẩy lên 1/3 đầu trang
            </h2>
          </div>
          {cv.extractionMeta?.pageCount > 0 && (
            <span
              className={`rounded-[2px] border px-2.5 py-1 font-mono text-xs font-semibold ${
                cv.extractionMeta.pageCount > 1 && report.targetLevel !== 'Junior'
                  ? 'border-[#D97706] bg-[#FFFBEB] text-[#92400E]'
                  : 'border-[#059669]/30 bg-[#ECFDF5] text-[#047857]'
              }`}
            >
              Độ dài CV: {cv.extractionMeta.pageCount} trang
              {cv.extractionMeta.pageCount > 1 && report.targetLevel !== 'Junior'
                ? ' (Nên rút gọn còn 1 trang)'
                : ' (Đạt chuẩn quét nhanh)'}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {Array.isArray(cvAnalysis.topHighlights) && cvAnalysis.topHighlights.length > 0 && (
            <div className="rounded-[2px] border border-[#059669]/25 bg-[#ECFDF5]/35 p-3.5 lg:col-span-7">
              <p className="font-mono text-[11px] font-bold text-[#047857] uppercase">
                Top điểm sáng khớp JD nhất (ưu tiên đặt đầu CV)
              </p>
              <ul className="mt-2 space-y-1.5 text-sm text-[#09090B]">
                {cvAnalysis.topHighlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle size={15} weight="fill" className="mt-0.5 shrink-0 text-[#059669]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div
            className={`space-y-2.5 rounded-[2px] bg-[#FAFAFA] p-3.5 ${
              Array.isArray(cvAnalysis.topHighlights) && cvAnalysis.topHighlights.length > 0
                ? 'lg:col-span-5'
                : 'lg:col-span-12'
            }`}
          >
            {cvAnalysis.sixSecondScanTip && (
              <div>
                <p className="font-mono text-[11px] font-bold text-[#09090B] uppercase">
                  Lời khuyên tối ưu 6 giây đầu
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  {cvAnalysis.sixSecondScanTip}
                </p>
              </div>
            )}
            <div className={cvAnalysis.sixSecondScanTip ? 'border-t border-[#E4E4E7] pt-2.5' : ''}>
              <p className="font-mono text-[11px] font-bold text-[#09090B] uppercase">
                Thứ tự mục CV đề xuất cho {report.targetLevel}
              </p>
              <p className="mt-1 font-mono text-xs text-[#52525B]">
                {RECOMMENDED_SECTION_ORDER[report.targetLevel] || RECOMMENDED_SECTION_ORDER.Intern}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 5 BARS Criteria */}
        <section className="space-y-4 lg:col-span-7">
          <h2 className="text-lg font-bold text-[#09090B]">
            Đánh giá chi tiết 5 tiêu chí (BARS 0–5)
          </h2>

          {cvAnalysis.criteriaScores.map((c) => {
            const weight = rubricSnapshot.appliedWeights?.[c.code] ?? 0;
            return (
              <article
                key={c.code}
                className="rounded-[2px] border border-[#E4E4E7] bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#059669]">
                      {c.code} ({weight}%)
                    </span>
                    <h3 className="text-sm font-bold text-[#09090B]">
                      {CRITERIA_LABELS[c.code] || c.code}
                    </h3>
                  </div>
                  <span className="rounded-[2px] bg-[#09090B] px-2.5 py-1 font-mono text-xs font-bold text-white">
                    {c.score}/5
                  </span>
                </div>

                <p className="mt-2.5 rounded-[2px] bg-[#FAFAFA] p-2.5 text-xs text-[#52525B]">
                  <strong className="text-[#09090B]">Dẫn chứng từ CV:</strong> {c.evidence}
                </p>
                <p className="mt-2 text-sm text-[#09090B]">{c.feedback}</p>
              </article>
            );
          })}
        </section>

        {/* Right: Skills Gap Map */}
        <aside className="space-y-4 lg:col-span-5">
          <h2 className="text-lg font-bold text-[#09090B]">Bản đồ Khoảng trống Kỹ năng</h2>

          {(() => {
            const matchedCount = cvAnalysis.matchedSkills.length;
            const missingReqCount = cvAnalysis.missingSkills.required.length;
            const totalCore = matchedCount + missingReqCount;
            const matchPct = totalCore > 0 ? Math.round((matchedCount / totalCore) * 100) : 0;
            return (
              <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#09090B]">
                    Tỷ lệ khớp kỹ năng cốt lõi
                  </span>
                  <span className="font-mono font-bold text-[#059669]">
                    {matchedCount}/{totalCore} ({matchPct}%)
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-[2px] bg-[#E4E4E7]">
                  <div
                    className={`h-full ${matchPct >= 75 ? 'bg-[#059669]' : matchPct >= 50 ? 'bg-[#D97706]' : 'bg-[#DC2626]'}`}
                    style={{ width: `${matchPct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#047857]">
              <CheckCircle size={16} weight="fill" />
              <span>Kỹ năng đã khớp JD ({cvAnalysis.matchedSkills.length})</span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {cvAnalysis.matchedSkills.map((skill) => (
                <span
                  key={skill}
                  className="rounded-[2px] bg-[#ECFDF5] px-2 py-0.5 font-mono text-xs text-[#047857]"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-[2px] border border-[#DC2626]/40 bg-[#FEF2F2]/40 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#DC2626]">
              <WarningCircle size={16} weight="fill" />
              <span>
                Kỹ năng BẮT BUỘC còn thiếu ({cvAnalysis.missingSkills.required.length})
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {cvAnalysis.missingSkills.required.length === 0 ? (
                <span className="text-xs text-[#047857]">Không thiếu kỹ năng bắt buộc nào.</span>
              ) : (
                cvAnalysis.missingSkills.required.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-[2px] border border-[#DC2626]/30 bg-white px-2 py-0.5 font-mono text-xs text-[#DC2626]"
                  >
                    {skill}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
            <p className="text-xs font-bold text-[#09090B]">
              Kỹ năng điểm cộng (Nice-to-have) ({cvAnalysis.missingSkills.niceToHave.length})
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {cvAnalysis.missingSkills.niceToHave.map((skill) => (
                <span
                  key={skill}
                  className="rounded-[2px] bg-[#F4F4F5] px-2 py-0.5 font-mono text-xs text-[#52525B]"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Rewrite Suggestions */}
      {cvAnalysis.rewriteSuggestions.length > 0 && (
        <section className="mt-8 border-t border-[#E4E4E7] pt-6">
          <h2 className="text-lg font-bold text-[#09090B]">
            Gợi ý viết lại theo công thức Hành động – Phạm vi – Kết quả (Action–Scope–Result / XYZ)
          </h2>
          <p className="mt-1 text-xs text-[#52525B]">
            Các ô màu vàng như <code className="font-mono">[X%]</code> là biến giữ chỗ chống ảo giác — hãy thay bằng con số thật từ dự án mà bạn tự tin bảo vệ trong vòng phỏng vấn.
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {cvAnalysis.rewriteSuggestions.map((s, idx) => (
              <RewriteSuggestionCard key={idx} suggestion={s} index={idx} />
            ))}
          </div>
        </section>
      )}
      <CvUploadModal
        isOpen={uploadOpen}
        workspaceId={cv.workspaceId}
        onClose={() => setUploadOpen(false)}
        onParsed={(result) => {
          setUploadOpen(false);
          navigate(`/cvs/${result.cv.id}/draft`);
        }}
      />
    </main>
  );
}
