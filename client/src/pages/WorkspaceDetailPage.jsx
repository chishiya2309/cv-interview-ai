import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowsLeftRight,
  ChatCircleDots,
  FileText,
  LockSimple,
  Plus,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useWorkspaceDetail } from '../hooks/useWorkspaceDetail.js';
import { CvUploadModal } from '../components/CvUploadModal.jsx';
import { AiProcessingOverlay } from '../components/AiProcessingOverlay.jsx';
import {
  listWorkspaceInterviewsApi,
  startInterviewApi,
} from '../api/interview.api.js';
import { useAuth } from '../context/useAuth.js';
import { extractApiError } from '../api/axiosClient.js';

export function WorkspaceDetailPage() {
  const { workspaceId } = useParams();
  const navigate = useNavigate();
  const { workspace, isLoading, error, reload, deleteCv } =
    useWorkspaceDetail(workspaceId);
  const { refreshProfile } = useAuth();

  const [uploadOpen, setUploadOpen] = useState(false);
  const [duplicatePrompt, setDuplicatePrompt] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [interviews, setInterviews] = useState([]);
  const [startingInterview, setStartingInterview] = useState(false);

  useEffect(() => {
    if (!workspaceId) return undefined;
    let active = true;
    listWorkspaceInterviewsApi(workspaceId)
      .then((items) => {
        if (active) setInterviews(items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleStartInterview = async (cvId) => {
    setActionError(null);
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
      setActionError(apiErr.message);
    } finally {
      setStartingInterview(false);
    }
  };

  const analyzedVersions = (workspace?.cvVersions || []).filter(
    (cv) => cv.status === 'ANALYZED'
  );

  const handleParsed = (result) => {
    setUploadOpen(false);
    // EC-PDF-09: Show friendly duplicate prompt if identical to an analyzed version
    if (result.duplicateWarning?.isDuplicate) {
      setDuplicatePrompt({
        newDraftId: result.cv.id,
        existingCvId: result.duplicateWarning.existingCvId,
        existingVersionNumber: result.duplicateWarning.existingVersionNumber,
      });
      return;
    }
    navigate(`/cvs/${result.cv.id}/draft`);
  };

  const handleDeleteCv = async (cv) => {
    const label = cv.versionNumber ? `v${cv.versionNumber}` : 'bản nháp DRAFT';
    if (!window.confirm(`Xóa vĩnh viễn CV ${label}?`)) return;
    setActionError(null);
    try {
      await deleteCv(cv.id, false);
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'ACTIVE_INTERVIEW_EXISTS') {
        if (window.confirm(`${apiErr.message} Tiếp tục xóa?`)) {
          await deleteCv(cv.id, true);
        }
        return;
      }
      setActionError(apiErr.message);
    }
  };

  if (isLoading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="h-7 w-48 animate-pulse bg-[#E4E4E7]" />
        <div className="mt-6 h-40 animate-pulse border border-[#E4E4E7] bg-white" />
      </main>
    );
  }

  if (error || !workspace) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-5 text-sm text-[#DC2626]">
          <p>{error || 'Không tìm thấy Workspace.'}</p>
          <div className="mt-3 flex gap-3">
            <Link to="/workspaces" className="font-semibold underline">
              Quay lại danh sách
            </Link>
            <button type="button" onClick={reload} className="font-semibold underline">
              Thử lại
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link
        to="/workspaces"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
      >
        <ArrowLeft size={14} />
        <span>Tất cả Job Workspaces</span>
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-[2px] bg-[#09090B] px-2 py-0.5 font-mono text-xs font-medium text-white">
              {workspace.targetLevel}
            </span>
            {workspace.isJdLocked && (
              <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#FFFBEB] px-2 py-0.5 font-mono text-xs text-[#92400E]">
                <LockSimple size={12} />
                JD đã khóa (bảo toàn lịch sử so sánh)
              </span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            {workspace.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {analyzedVersions.length >= 2 && (
            <Link
              to={`/workspaces/${workspace.id}/compare`}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#09090B] bg-white px-4 py-2.5 text-sm font-semibold text-[#09090B] hover:bg-[#09090B] hover:text-white whitespace-nowrap"
            >
              <ArrowsLeftRight size={16} />
              <span>So sánh phiên bản</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] active:scale-[0.98] whitespace-nowrap"
          >
            <Plus size={16} weight="bold" />
            <span>Tải CV mới</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mt-4 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
          {actionError}
        </div>
      )}

      {duplicatePrompt && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[2px] border border-[#D97706] bg-[#FFFBEB] p-4 text-sm text-[#92400E]">
          <div className="flex items-start gap-2">
            <WarningCircle size={18} className="mt-0.5 shrink-0" />
            <p>
              Nội dung CV này giống hệt <strong>phiên bản v{duplicatePrompt.existingVersionNumber}</strong> bạn đã phân tích trước đó. Bạn muốn xem lại báo cáo cũ hay vẫn tiếp tục?
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/cvs/${duplicatePrompt.existingCvId}/report`}
              className="rounded-[2px] bg-[#09090B] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Xem báo cáo v{duplicatePrompt.existingVersionNumber}
            </Link>
            <button
              type="button"
              onClick={() => navigate(`/cvs/${duplicatePrompt.newDraftId}/draft`)}
              className="rounded-[2px] border border-[#92400E] px-3 py-1.5 text-xs font-semibold text-[#92400E]"
            >
              Vẫn tiếp tục sửa nháp
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-8">
          <h2 className="text-lg font-bold text-[#09090B]">
            Lịch sử phiên bản CV ({workspace.cvVersions.length})
          </h2>

          {workspace.cvVersions.length === 0 ? (
            <div className="rounded-[2px] border border-dashed border-[#D4D4D8] bg-white px-6 py-12 text-center">
              <FileText size={32} className="mx-auto text-[#52525B]" />
              <p className="mt-3 text-sm font-semibold text-[#09090B]">
                Chưa có CV nào trong Workspace này
              </p>
              <p className="mt-1 text-xs text-[#52525B]">
                Tải tệp PDF (tối đa 5MB, 5 trang) hoặc dán văn bản CV để hệ thống bóc tách và chấm điểm theo JD.
              </p>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
              >
                <Plus size={14} weight="bold" />
                <span>Tải CV đầu tiên</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {workspace.cvVersions.map((cv) => (
                <article
                  key={cv.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-[2px] border border-[#E4E4E7] bg-white p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#09090B]">
                        {cv.status === 'ANALYZED' ? `Phiên bản v${cv.versionNumber}` : 'Bản nháp (DRAFT)'}
                      </span>
                      <span
                        className={`rounded-[2px] px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          cv.status === 'ANALYZED'
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#FFFBEB] text-[#92400E]'
                        }`}
                      >
                        {cv.status}
                      </span>
                      {cv.extractionMethod && (
                        <span className="font-mono text-[11px] text-[#52525B]">
                          [{cv.extractionMethod}]
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#52525B]">
                      {new Date(cv.createdAt).toLocaleString('vi-VN')}
                      {cv.rubricVersion ? ` · Rubric v${cv.rubricVersion}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {cv.totalScore !== null && (
                      <span className="font-mono text-xl font-bold text-[#059669]">
                        {cv.totalScore}
                        <span className="text-xs font-normal text-[#52525B]">/100</span>
                      </span>
                    )}

                    {cv.status === 'ANALYZED' && (
                      <button
                        type="button"
                        onClick={() => handleStartInterview(cv.id)}
                        disabled={startingInterview}
                        className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-3 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
                      >
                        <ChatCircleDots size={14} weight="bold" />
                        <span>Phỏng vấn thử</span>
                      </button>
                    )}

                    <Link
                      to={
                        cv.status === 'ANALYZED'
                          ? `/cvs/${cv.id}/report`
                          : `/cvs/${cv.id}/draft`
                      }
                      className="rounded-[2px] bg-[#09090B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
                    >
                      {cv.status === 'ANALYZED' ? 'Xem báo cáo' : 'Kiểm tra & Chấm điểm'}
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleDeleteCv(cv)}
                      aria-label="Xóa phiên bản CV"
                      className="rounded-[2px] border border-[#E4E4E7] p-2 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Interview History List */}
          <div className="pt-4">
            <h2 className="text-lg font-bold text-[#09090B]">
              Lịch sử phiên phỏng vấn ({interviews.length})
            </h2>
            {interviews.length === 0 ? (
              <div className="mt-3 rounded-[2px] border border-dashed border-[#D4D4D8] bg-white px-5 py-6 text-center text-xs text-[#52525B]">
                Chưa có phiên phỏng vấn nào. Hãy bấm <strong>Phỏng vấn thử</strong> trên một CV đã phân tích để bắt đầu!
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {interviews.map((iv) => (
                  <article
                    key={iv.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#E4E4E7] bg-white p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#09090B]">
                          CV v{iv.cvVersionNumber}
                        </span>
                        <span
                          className={`rounded-[2px] px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            iv.status === 'COMPLETED'
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : iv.isActive
                                ? 'bg-[#FFFBEB] text-[#92400E]'
                                : 'bg-[#F4F4F5] text-[#52525B]'
                          }`}
                        >
                          {iv.status === 'COMPLETED'
                            ? 'HOÀN TẤT'
                            : iv.isActive
                              ? 'ĐANG DIỄN RA'
                              : iv.status === 'ABANDONED'
                                ? 'DỪNG SỚM'
                                : 'HẾT HẠN'}
                        </span>
                        <span className="font-mono text-[11px] text-[#52525B]">
                          {iv.answeredTopicsCount}/{iv.totalTopicsCount} chủ đề
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-[#71717A]">
                        {new Date(iv.createdAt).toLocaleString('vi-VN')}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {iv.totalScore !== null && (
                        <span className="font-mono text-lg font-bold text-[#059669]">
                          {iv.totalScore}
                          <span className="text-xs font-normal text-[#52525B]">/100</span>
                        </span>
                      )}
                      {iv.status === 'COMPLETED' && iv.reportId ? (
                        <Link
                          to={`/interviews/${iv.id}/scorecard`}
                          className="rounded-[2px] bg-[#09090B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#27272A]"
                        >
                          Xem Scorecard
                        </Link>
                      ) : iv.isActive ? (
                        <Link
                          to={`/interviews/${iv.id}`}
                          className="rounded-[2px] bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#047857]"
                        >
                          Tiếp tục →
                        </Link>
                      ) : (
                        <Link
                          to={`/interviews/${iv.id}`}
                          className="rounded-[2px] border border-[#E4E4E7] px-3 py-1.5 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
                        >
                          Xem lại
                        </Link>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        <aside className="lg:col-span-4">
          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
            <h2 className="font-mono text-xs font-bold text-[#09090B] uppercase">
              Mô tả công việc (JD) tham chiếu
            </h2>
            <p className="mt-3 max-h-[420px] overflow-y-auto text-xs leading-relaxed whitespace-pre-line text-[#52525B]">
              {workspace.jdText}
            </p>
          </div>
        </aside>
      </div>

      <AiProcessingOverlay isOpen={startingInterview} mode="interview_init" />

      <CvUploadModal
        isOpen={uploadOpen}
        workspaceId={workspace.id}
        onClose={() => setUploadOpen(false)}
        onParsed={handleParsed}
      />
    </main>
  );
}
