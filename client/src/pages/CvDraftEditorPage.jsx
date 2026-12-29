import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowClockwise,
  ArrowLeft,
  Code,
  FloppyDisk,
  ListBullets,
  Plus,
  Sparkle,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { useCvDraft } from '../hooks/useCvDraft.js';
import { useAuth } from '../context/useAuth.js';
import { useToast } from '../context/useToast.js';
import { extractApiError } from '../api/axiosClient.js';
import { validateCvDraftJson } from '../utils/jsonDraftValidator.js';
import { AiProcessingOverlay } from '../components/AiProcessingOverlay.jsx';
import { NotFoundState } from '../components/NotFoundState.jsx';

export function CvDraftEditorPage() {
  const { cvId } = useParams();
  const navigate = useNavigate();
  const { quota, refreshProfile } = useAuth();
  const { toast } = useToast();
  const {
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
  } = useCvDraft(cvId);

  const [newSkill, setNewSkill] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState(null);
  const [editorMode, setEditorMode] = useState('form'); // 'form' | 'json'
  const [rawJsonText, setRawJsonText] = useState('');

  const jsonValidation = useMemo(
    () => (editorMode === 'json' ? validateCvDraftJson(rawJsonText) : null),
    [editorMode, rawJsonText]
  );
  const activeJsonError =
    editorMode === 'json' && jsonValidation && !jsonValidation.valid
      ? jsonValidation.message
      : null;
  const hasJsonError = Boolean(activeJsonError);

  if (isLoading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="h-8 w-64 animate-pulse bg-[#E4E4E7]" />
        <div className="mt-6 h-96 animate-pulse border border-[#E4E4E7] bg-white" />
      </main>
    );
  }

  if (error || !cv || !parsedData) {
    return (
      <NotFoundState
        code="404"
        badge="CV DRAFT 404 · KHÔNG TÌM THẤY"
        title="Bit không tìm thấy bản nháp CV này"
        description="Bản nháp CV có thể đã bị xóa hoặc bạn không có quyền truy cập vào dữ liệu này."
        detail={error}
        primaryAction={{ label: 'Về danh sách Workspaces', to: '/workspaces' }}
      />
    );
  }

  if (cv.status === 'ANALYZED') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-[2px] border border-[#09090B] bg-white p-6">
          <p className="text-base font-bold text-[#09090B]">
            Phiên bản CV v{cv.versionNumber} đã được chốt và phân tích.
          </p>
          <Link
            to={`/cvs/${cv.id}/report`}
            className="mt-4 inline-block rounded-[2px] bg-[#059669] px-4 py-2 text-sm font-semibold text-white"
          >
            Xem báo cáo phân tích
          </Link>
        </div>
      </main>
    );
  }

  const remainingCvQuota = quota?.cvAnalyze?.remaining ?? 5;
  const limitCvQuota = quota?.cvAnalyze?.limit ?? 5;

  const handleAddSkill = () => {
    const trimmed = newSkill.trim();
    if (!trimmed) return;
    if (!parsedData.skills.includes(trimmed)) {
      updateLocalData((prev) => ({ ...prev, skills: [...prev.skills, trimmed] }));
    }
    setNewSkill('');
  };

  const handleSwitchToJson = () => {
    setRawJsonText(JSON.stringify(parsedData, null, 2));
    setEditorMode('json');
  };

  const handleApplyRawJson = (switchBackToForm = false) => {
    const result = jsonValidation ?? validateCvDraftJson(rawJsonText);
    if (!result.valid) {
      return null;
    }
    updateLocalData(() => result.data);
    setRawJsonText(JSON.stringify(result.data, null, 2));
    toast.success('Đã áp dụng JSON hợp lệ vào bản nháp.');
    if (switchBackToForm) {
      setEditorMode('form');
    }
    return result.data;
  };

  const handleSaveDraft = async () => {
    let payloadToSave;
    if (editorMode === 'json') {
      payloadToSave = handleApplyRawJson(false);
      if (!payloadToSave) return;
    }
    setIsSaving(true);
    try {
      await saveDraftToServer(payloadToSave);
      toast.success('Đã lưu bản nháp lên máy chủ (không tốn Quota).');
    } catch (err) {
      toast.error(extractApiError(err).message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmAnalyze = async () => {
    let payloadToAnalyze;
    if (editorMode === 'json') {
      payloadToAnalyze = handleApplyRawJson(false);
      if (!payloadToAnalyze) return;
    }
    setAnalyzeError(null);
    setIsAnalyzing(true);
    try {
      await confirmAndAnalyze(payloadToAnalyze);
      await refreshProfile();
      toast.success('Đã hoàn tất phân tích CV–JD.');
      navigate(`/cvs/${cv.id}/report`, { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err);
      setAnalyzeError(apiErr);
      toast.error(apiErr.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to={`/workspaces/${cv.workspaceId}`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
      >
        <ArrowLeft size={14} />
        <span>Quay lại {workspace?.title || 'Workspace'}</span>
      </Link>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        {isAnalyzing && <AiProcessingOverlay mode="analyze" />}
        <div>
          <p className="font-mono text-xs font-semibold text-[#059669]">
            BƯỚC 1.5 — HUMAN-IN-THE-LOOP · PHƯƠNG THỨC: {cv.extractionMeta.method.toUpperCase()}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B]">
            Kiểm tra &amp; Hiệu chỉnh dữ liệu CV trước khi chấm
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isSaving || isAnalyzing || hasJsonError}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#09090B] bg-white px-4 py-2 text-sm font-semibold text-[#09090B] hover:bg-[#F4F4F5] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FloppyDisk size={16} />
            <span>{isSaving ? 'Đang lưu...' : 'Lưu nháp'}</span>
          </button>

          <button
            type="button"
            disabled={isAnalyzing || remainingCvQuota <= 0 || hasJsonError}
            onClick={handleConfirmAnalyze}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-5 py-2 text-sm font-semibold text-white hover:bg-[#047857] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkle size={16} weight="bold" />
            <span>
              {isAnalyzing
                ? 'Đang phân tích CV–JD...'
                : `Xác nhận & Phân tích (Còn ${remainingCvQuota}/${limitCvQuota})`}
            </span>
          </button>
        </div>
      </div>

      {analyzeError && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] px-4 py-3 text-xs text-[#DC2626]"
        >
          <div className="flex items-start gap-2">
            <WarningCircle size={16} className="mt-0.5 shrink-0" />
            <span>{analyzeError.message}</span>
          </div>
          <button
            type="button"
            disabled={isAnalyzing || remainingCvQuota <= 0 || hasJsonError}
            onClick={handleConfirmAnalyze}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[2px] border border-[#DC2626] bg-white px-3 py-1.5 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ArrowClockwise size={14} />
            <span>Thử lại phân tích ngay</span>
          </button>
        </div>
      )}

      {restoredFromLocal && (
        <div className="mt-4 flex items-center justify-between rounded-[2px] border border-[#059669] bg-[#ECFDF5] px-4 py-2.5 text-xs text-[#047857]">
          <span>Đã tự động khôi phục các chỉnh sửa chưa lưu của bạn từ trình duyệt.</span>
          <button type="button" onClick={discardLocalDraft} className="font-semibold underline">
            Khôi phục bản gốc
          </button>
        </div>
      )}

      {cv.extractionMeta.warnings?.length > 0 && (
        <div className="mt-4 flex items-start gap-2 rounded-[2px] border border-[#D97706] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
          <WarningCircle size={16} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Lưu ý từ đường ống bóc tách:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {cv.extractionMeta.warnings.map((w, idx) => {
                let text = w;
                if (w === 'IMAGE_BASED_PDF_VISION_FALLBACK') {
                  text =
                    'Phát hiện CV dạng ảnh hoặc lỗi font — đã dùng Vision AI đọc trực tiếp. Vui lòng rà lại tên dự án, kỹ năng và GPA trước khi chấm.';
                } else if (w === 'MULTI_COLUMN_LAYOUT' || w === 'MULTI_COLUMN_SUSPECTED') {
                  text =
                    'Phát hiện bố cục nhiều cột — vui lòng kiểm tra lại các gạch đầu dòng dự án đã xếp đúng mục chưa.';
                } else if (w === 'PII_MASKED_BEFORE_LLM') {
                  text =
                    'Thông tin nhạy cảm (Email, SĐT, địa chỉ) đã được che mờ tự động trước khi gửi AI để bảo vệ quyền riêng tư.';
                }
                return <li key={`${w}-${idx}`}>{text}</li>;
              })}
            </ul>
          </div>
        </div>
      )}

      {/* Mode Switcher: Visual Form vs Quick JSON */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[2px] border border-[#E4E4E7] bg-white p-0.5">
          <button
            type="button"
            onClick={() => {
              if (editorMode === 'json') {
                handleApplyRawJson(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-semibold transition-colors ${
              editorMode === 'form'
                ? 'bg-[#09090B] text-white'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <ListBullets size={14} />
            <span>Biểu mẫu trực quan</span>
          </button>
          <button
            type="button"
            onClick={handleSwitchToJson}
            className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-semibold transition-colors ${
              editorMode === 'json'
                ? 'bg-[#09090B] text-white'
                : 'text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            <Code size={14} />
            <span>JSON nhanh (Dev)</span>
          </button>
        </div>

        <p className="font-mono text-[11px] text-[#52525B]">
          Tự động lưu nháp trên trình duyệt · Không tốn lượt chấm
        </p>
      </div>

      {editorMode === 'json' ? (
        <section className="mt-4 rounded-[2px] border border-[#E4E4E7] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#09090B]">
                Hiệu chỉnh nhanh JSON sau khi bóc tách
              </h2>
              <p className="text-xs text-[#52525B]">
                Kiểm tra cú pháp và lược đồ Zod (<code>summary</code>, <code>skills</code>, <code>projects</code>, <code>experiences</code>, <code>education</code>) trước khi áp dụng.
              </p>
            </div>
            <button
              type="button"
              disabled={hasJsonError}
              onClick={() => handleApplyRawJson(false)}
              className="rounded-[2px] bg-[#059669] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Kiểm tra &amp; Áp dụng JSON
            </button>
          </div>

          {activeJsonError && (
            <div
              role="alert"
              className="mt-3 flex items-center gap-2 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] px-3 py-2 text-xs text-[#DC2626]"
            >
              <WarningCircle size={15} className="shrink-0" />
              <span>{activeJsonError}</span>
            </div>
          )}

          <textarea
            rows={22}
            spellCheck={false}
            aria-invalid={hasJsonError}
            value={rawJsonText}
            onChange={(e) => setRawJsonText(e.target.value)}
            className={`mt-3 w-full rounded-[2px] border bg-[#FAFAFA] p-3 font-mono text-xs leading-relaxed text-[#09090B] focus:bg-white focus:outline-none ${
              hasJsonError
                ? 'border-[#DC2626] focus:border-[#DC2626]'
                : 'border-[#D4D4D8] focus:border-[#059669]'
            }`}
          />
        </section>
      ) : (
      <div className="mt-4 space-y-6">
        {/* Block 1: Summary */}
        <section className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
          <label htmlFor="draft-summary" className="block text-sm font-bold text-[#09090B]">
            1. Mục tiêu nghề nghiệp / Tóm tắt
          </label>
          <textarea
            id="draft-summary"
            rows={3}
            value={parsedData.summary}
            onChange={(e) =>
              updateLocalData((prev) => ({ ...prev, summary: e.target.value }))
            }
            className="mt-2 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-2 text-sm text-[#09090B] focus:border-[#059669] focus:outline-none"
          />
        </section>

        {/* Block 2: Skills */}
        <section className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
          <h2 className="text-sm font-bold text-[#09090B]">
            2. Kỹ năng kỹ thuật ({parsedData.skills.length})
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {parsedData.skills.map((skill, idx) => (
              <span
                key={`${skill}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-1 font-mono text-xs text-[#09090B]"
              >
                {skill}
                <button
                  type="button"
                  onClick={() =>
                    updateLocalData((prev) => ({
                      ...prev,
                      skills: prev.skills.filter((_, i) => i !== idx),
                    }))
                  }
                  className="text-[#52525B] hover:text-[#DC2626]"
                  aria-label={`Xóa kỹ năng ${skill}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSkill();
                }
              }}
              placeholder="Thêm kỹ năng (VD: Redis, Jest, Docker...)"
              className="flex-1 rounded-[2px] border border-[#D4D4D8] px-3 py-1.5 text-sm focus:border-[#059669] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddSkill}
              className="inline-flex items-center gap-1 rounded-[2px] border border-[#09090B] px-3 py-1.5 text-xs font-semibold text-[#09090B] hover:bg-[#09090B] hover:text-white"
            >
              <Plus size={14} />
              <span>Thêm</span>
            </button>
          </div>
        </section>

        {/* Block 3: Projects */}
        <section className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#09090B]">
              3. Dự án / Đồ án ({parsedData.projects.length})
            </h2>
            <button
              type="button"
              onClick={() =>
                updateLocalData((prev) => ({
                  ...prev,
                  projects: [
                    ...prev.projects,
                    { name: 'Dự án mới', role: '', techStack: [], highlights: [''] },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-[2px] border border-[#E4E4E7] px-2.5 py-1 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
            >
              <Plus size={13} />
              <span>Thêm dự án</span>
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {parsedData.projects.map((proj, pIdx) => (
              <div
                key={pIdx}
                className="space-y-3 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={proj.name}
                      onChange={(e) =>
                        updateLocalData((prev) => ({
                          ...prev,
                          projects: prev.projects.map((item, i) =>
                            i === pIdx ? { ...item, name: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Tên dự án"
                      className="rounded-[2px] border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-sm font-semibold"
                    />
                    <input
                      type="text"
                      value={proj.role}
                      onChange={(e) =>
                        updateLocalData((prev) => ({
                          ...prev,
                          projects: prev.projects.map((item, i) =>
                            i === pIdx ? { ...item, role: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Vai trò (VD: Backend Developer)"
                      className="rounded-[2px] border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateLocalData((prev) => ({
                        ...prev,
                        projects: prev.projects.filter((_, i) => i !== pIdx),
                      }))
                    }
                    className="p-1.5 text-[#52525B] hover:text-[#DC2626]"
                    aria-label="Xóa dự án"
                  >
                    <Trash size={15} />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#52525B]">
                    Mô tả đóng góp (mỗi dòng 1 gạch đầu dòng)
                  </label>
                  <textarea
                    rows={3}
                    value={(proj.highlights || []).join('\n')}
                    onChange={(e) =>
                      updateLocalData((prev) => ({
                        ...prev,
                        projects: prev.projects.map((item, i) =>
                          i === pIdx
                            ? {
                                ...item,
                                highlights: e.target.value
                                  .split('\n')
                                  .filter((line) => line.trim().length > 0),
                              }
                            : item
                        ),
                      }))
                    }
                    className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Block 4 & 5: Editable Experiences & Education */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#09090B]">
                4. Kinh nghiệm làm việc ({parsedData.experiences.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  updateLocalData((prev) => ({
                    ...prev,
                    experiences: [
                      ...prev.experiences,
                      { company: 'Tên công ty / tổ chức', title: 'Intern / Developer', duration: '', highlights: [] },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#E4E4E7] px-2.5 py-1 text-xs font-medium text-[#09090B] hover:border-[#09090B]"
              >
                <Plus size={12} />
                <span>Thêm</span>
              </button>
            </div>
            {parsedData.experiences.length === 0 ? (
              <p className="mt-2 text-xs text-[#52525B]">
                Chưa có kinh nghiệm công ty (hoàn toàn bình thường với cấp độ Intern).
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {parsedData.experiences.map((exp, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={exp.company || ''}
                        onChange={(e) =>
                          updateLocalData((prev) => ({
                            ...prev,
                            experiences: prev.experiences.map((item, i) =>
                              i === idx ? { ...item, company: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Tên công ty / tổ chức"
                        className="flex-1 rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs font-semibold text-[#09090B]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateLocalData((prev) => {
                            const target = prev.experiences[idx];
                            const alreadyInProjects = prev.projects.some(
                              (p) =>
                                p.name.trim().toLowerCase() ===
                                (target.company || '').trim().toLowerCase()
                            );
                            return {
                              ...prev,
                              experiences: prev.experiences.filter((_, i) => i !== idx),
                              projects: alreadyInProjects
                                ? prev.projects
                                : [
                                    ...prev.projects,
                                    {
                                      name: target.company || 'Dự án mới',
                                      role: target.title || '',
                                      techStack: [],
                                      highlights: target.highlights || [],
                                    },
                                  ],
                            };
                          })
                        }
                        title="Chuyển mục này sang phần Dự án / Đồ án"
                        className="rounded-[2px] border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-medium text-[#52525B] hover:border-[#059669] hover:text-[#047857]"
                      >
                        Sang Dự án
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateLocalData((prev) => ({
                            ...prev,
                            experiences: prev.experiences.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`Xóa kinh nghiệm ${exp.company}`}
                        className="rounded-[2px] border border-[#E4E4E7] bg-white p-1 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={exp.title || ''}
                        onChange={(e) =>
                          updateLocalData((prev) => ({
                            ...prev,
                            experiences: prev.experiences.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Chức danh (VD: Backend Intern)"
                        className="rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={exp.duration || ''}
                        onChange={(e) =>
                          updateLocalData((prev) => ({
                            ...prev,
                            experiences: prev.experiences.map((item, i) =>
                              i === idx ? { ...item, duration: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Thời gian (VD: 06/2025 - 09/2025)"
                        className="rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#09090B]">
                5. Học vấn ({parsedData.education.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  updateLocalData((prev) => ({
                    ...prev,
                    education: [
                      ...prev.education,
                      { school: 'Tên trường đại học', major: 'Công nghệ Thông tin', gpa: '', period: '' },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#E4E4E7] px-2.5 py-1 text-xs font-medium text-[#09090B] hover:border-[#09090B]"
              >
                <Plus size={12} />
                <span>Thêm</span>
              </button>
            </div>
            {parsedData.education.length === 0 ? (
              <p className="mt-2 text-xs text-[#52525B]">Chưa trích xuất được thông tin học vấn.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {parsedData.education.map((ed, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={ed.school || ''}
                        onChange={(e) =>
                          updateLocalData((prev) => ({
                            ...prev,
                            education: prev.education.map((item, i) =>
                              i === idx ? { ...item, school: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Tên trường"
                        className="flex-1 rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs font-semibold text-[#09090B]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateLocalData((prev) => ({
                            ...prev,
                            education: prev.education.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={`Xóa học vấn ${ed.school}`}
                        className="rounded-[2px] border border-[#E4E4E7] bg-white p-1 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={ed.major || ''}
                      onChange={(e) =>
                        updateLocalData((prev) => ({
                          ...prev,
                          education: prev.education.map((item, i) =>
                            i === idx ? { ...item, major: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Chuyên ngành"
                      className="w-full rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={ed.gpa || ''}
                        onChange={(e) =>
                          updateLocalData((prev) => ({
                            ...prev,
                            education: prev.education.map((item, i) =>
                              i === idx ? { ...item, gpa: e.target.value || null } : item
                            ),
                          }))
                        }
                        placeholder="GPA (VD: 3.57/4.0)"
                        className="rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs"
                      />
                      <input
                        type="text"
                        value={ed.period || ''}
                        onChange={(e) =>
                          updateLocalData((prev) => ({
                            ...prev,
                            education: prev.education.map((item, i) =>
                              i === idx ? { ...item, period: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="Niên khóa (VD: 2023-2027)"
                        className="rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
      )}
    </main>
  );
}
