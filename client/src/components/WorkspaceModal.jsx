import { useEffect, useState } from 'react';
import { LockSimple, X } from '@phosphor-icons/react';
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
} from '@cv-ai/shared/schemas/workspace.schema.js';
import { TARGET_LEVELS } from '@cv-ai/shared/schemas/common.schema.js';
import { extractApiError } from '../api/axiosClient.js';

export function WorkspaceModal({
  isOpen,
  initialWorkspace,
  sampleJds,
  onClose,
  onSubmit,
  onCloneRequested,
}) {
  const isEditing = Boolean(initialWorkspace);
  const isLocked = Boolean(initialWorkspace?.isJdLocked);

  const [title, setTitle] = useState(initialWorkspace?.title || '');
  const [targetLevel, setTargetLevel] = useState(
    initialWorkspace?.targetLevel || 'Intern'
  );
  const [jdText, setJdText] = useState(initialWorkspace?.jdText || '');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleApplySampleJd = (sample) => {
    setTitle(sample.title);
    setTargetLevel(sample.targetLevel);
    setJdText(sample.jdText);
    setFieldErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setServerError(null);

    const payload = isEditing
      ? isLocked
        ? { title }
        : { title, targetLevel, jdText }
      : { title, targetLevel, jdText };

    const schema = isEditing ? updateWorkspaceSchema : createWorkspaceSchema;
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] || 'form';
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(parsed.data);
      onClose();
    } catch (err) {
      setServerError(extractApiError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[2px] border border-[#09090B] bg-white">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-6 py-4">
          <h2 id="workspace-modal-title" className="text-lg font-bold text-[#09090B]">
            {isEditing ? 'Chỉnh sửa Job Workspace' : 'Tạo Job Workspace mới'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-[2px] p-1 text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B]"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {!isEditing && sampleJds.length > 0 && (
            <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4">
              <p className="font-mono text-xs font-semibold text-[#09090B]">
                NẠP NHANH TỪ BỘ JD MẪU CNTT
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {sampleJds.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleApplySampleJd(sample)}
                    className="rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-1.5 text-left text-xs font-medium text-[#09090B] transition-colors hover:border-[#059669] hover:text-[#047857]"
                  >
                    {sample.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isLocked && (
            <div className="flex items-start justify-between gap-3 rounded-[2px] border border-[#D97706] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
              <div className="flex items-start gap-2">
                <LockSimple size={16} className="mt-0.5 shrink-0" />
                <p>
                  Workspace này đã có CV được phân tích nên <strong>JD và Cấp độ đã bị khóa</strong> để bảo toàn lịch sử so sánh v1/v2. Bạn chỉ có thể đổi tên hoặc nhân bản sang Workspace mới.
                </p>
              </div>
              {onCloneRequested && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCloneRequested(initialWorkspace);
                  }}
                  className="shrink-0 rounded-[2px] bg-[#09090B] px-3 py-1.5 font-semibold text-white hover:bg-[#27272A]"
                >
                  Nhân bản
                </button>
              )}
            </div>
          )}

          {serverError && (
            <div className="rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
              {serverError.message}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="ws-title"
                className="block text-sm font-medium text-[#09090B]"
              >
                Tên Job Workspace
              </label>
              <input
                id="ws-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Backend Intern Node.js - Shopee"
                className="w-full rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-sm text-[#09090B] focus:border-[#059669] focus:outline-none"
              />
              {fieldErrors.title && (
                <p className="text-xs text-[#DC2626]">{fieldErrors.title}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ws-level"
                className="block text-sm font-medium text-[#09090B]"
              >
                Cấp độ mục tiêu
              </label>
              <select
                id="ws-level"
                value={targetLevel}
                disabled={isLocked}
                onChange={(e) => setTargetLevel(e.target.value)}
                className="w-full rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-sm text-[#09090B] focus:border-[#059669] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F4F4F5] disabled:text-[#71717A]"
              >
                {TARGET_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
              {fieldErrors.targetLevel && (
                <p className="text-xs text-[#DC2626]">{fieldErrors.targetLevel}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="ws-jd"
                className="block text-sm font-medium text-[#09090B]"
              >
                Nội dung Mô tả công việc (JD)
              </label>
              <span className="font-mono text-xs text-[#52525B]">
                {jdText.trim().length} / 15.000 ký tự
              </span>
            </div>
            <textarea
              id="ws-jd"
              rows={7}
              value={jdText}
              disabled={isLocked}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Dán toàn bộ mô tả công việc, yêu cầu công nghệ và quyền lợi (tối thiểu 100 ký tự)..."
              className="w-full rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-sm text-[#09090B] focus:border-[#059669] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F4F4F5] disabled:text-[#71717A]"
            />
            {fieldErrors.jdText && (
              <p className="text-xs text-[#DC2626]">{fieldErrors.jdText}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E4E4E7] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[2px] border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-medium text-[#09090B] hover:border-[#09090B]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-[2px] bg-[#059669] px-5 py-2 text-sm font-semibold text-white transition-transform hover:bg-[#047857] active:scale-[0.98] disabled:opacity-60"
            >
              {isSubmitting
                ? 'Đang lưu...'
                : isEditing
                  ? 'Lưu thay đổi'
                  : 'Tạo Workspace'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
