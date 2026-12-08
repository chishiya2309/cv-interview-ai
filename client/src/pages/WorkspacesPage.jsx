import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Clock,
  CopySimple,
  DotsThreeVertical,
  FileText,
  LockSimple,
  PencilSimple,
  Plus,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import { useWorkspaces } from '../hooks/useWorkspaces.js';
import { useAuth } from '../context/useAuth.js';
import { WorkspaceModal } from '../components/WorkspaceModal.jsx';
import { extractApiError } from '../api/axiosClient.js';

function formatRelativeTime(isoDate) {
  if (!isoDate) return '';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Vừa cập nhật';
  if (diffMin < 60) return `Cập nhật ${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `Cập nhật ${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `Cập nhật ${diffDay} ngày trước`;
  return `Cập nhật ${new Date(isoDate).toLocaleDateString('vi-VN')}`;
}

function getScoreStyle(score) {
  if (score >= 75) {
    return { text: 'text-[#059669]', bar: 'bg-[#059669]', label: 'Khớp tốt' };
  }
  if (score >= 50) {
    return { text: 'text-[#B45309]', bar: 'bg-[#D97706]', label: 'Khá ổn' };
  }
  return { text: 'text-[#DC2626]', bar: 'bg-[#DC2626]', label: 'Cần bổ sung' };
}

export function WorkspacesPage() {
  const { activeInterview } = useAuth();
  const {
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
  } = useWorkspaces();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);

  useEffect(() => {
    if (!openMenuId) return undefined;
    const handleClose = () => setOpenMenuId(null);
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('click', handleClose);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleClose);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const openCreateModal = () => {
    setEditingWorkspace(null);
    setModalOpen(true);
  };

  const openEditModal = (workspace) => {
    setOpenMenuId(null);
    setEditingWorkspace(workspace);
    setModalOpen(true);
  };

  const handleSave = async (payload) => {
    if (editingWorkspace) {
      await updateWorkspace(editingWorkspace.id, payload);
      setActionMessage({ type: 'success', text: 'Đã cập nhật thông tin vị trí ứng tuyển.' });
    } else {
      await createWorkspace(payload);
      setActionMessage({ type: 'success', text: 'Đã thêm vị trí ứng tuyển mới.' });
    }
  };

  const handleClone = async (workspace) => {
    setOpenMenuId(null);
    try {
      await cloneWorkspace(workspace.id);
      setActionMessage({
        type: 'success',
        text: `Đã nhân bản "${workspace.title}" — bạn có thể chỉnh sửa JD ở bản sao mới.`,
      });
    } catch (err) {
      setActionMessage({ type: 'error', text: extractApiError(err).message });
    }
  };

  const handleDelete = async (workspace) => {
    setOpenMenuId(null);
    const confirmed = window.confirm(
      `Xóa vĩnh viễn vị trí "${workspace.title}" cùng toàn bộ CV và lịch sử phỏng vấn liên quan?`
    );
    if (!confirmed) return;

    try {
      await deleteWorkspace(workspace.id, false);
      setActionMessage({ type: 'success', text: 'Đã xóa vĩnh viễn vị trí ứng tuyển.' });
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'ACTIVE_INTERVIEW_EXISTS') {
        const forceConfirm = window.confirm(
          `${apiErr.message} Bạn vẫn muốn tiếp tục xóa toàn bộ dữ liệu liên quan?`
        );
        if (forceConfirm) {
          await deleteWorkspace(workspace.id, true);
          setActionMessage({
            type: 'success',
            text: 'Đã xóa vị trí ứng tuyển và hủy phiên phỏng vấn đang dở.',
          });
        }
        return;
      }
      setActionMessage({ type: 'error', text: apiErr.message });
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-6">
        <div>
          <p className="font-mono text-xs font-medium text-[#52525B]">
            VỊ TRÍ ỨNG TUYỂN · {workspaces.length}/{maxAllowed}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            Không gian ứng tuyển của bạn
          </h1>
          <p className="mt-1 text-sm text-[#52525B]">
            Mỗi vị trí lưu riêng mô tả công việc (JD), các phiên bản CV đã chấm và lịch sử phỏng vấn.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={workspaces.length >= maxAllowed}
          className="inline-flex items-center gap-2 rounded-[2px] bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-[#047857] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
        >
          <Plus size={16} weight="bold" />
          <span>Thêm vị trí mới</span>
        </button>
      </div>

      {activeInterview && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#059669] bg-[#ECFDF5] px-4 py-3 text-sm">
          <div>
            <p className="font-semibold text-[#047857]">
              Bạn đang có phiên phỏng vấn chưa hoàn tất
            </p>
            <p className="text-xs text-[#065F46]">
              Vị trí: <strong>{activeInterview.workspaceTitle || 'Workspace'}</strong> · Lượt hiện tại: #
              {(activeInterview.currentTurnIndex || 0) + 1}
            </p>
          </div>
          <Link
            to={`/interviews/${activeInterview.sessionId}`}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
          >
            <span>Tiếp tục phỏng vấn</span>
            <ArrowRight size={14} weight="bold" />
          </Link>
        </div>
      )}

      {actionMessage && (
        <div
          className={`mt-5 flex items-center justify-between rounded-[2px] border px-4 py-3 text-sm ${
            actionMessage.type === 'error'
              ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
              : 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
          }`}
        >
          <span>{actionMessage.text}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="font-mono text-xs underline"
          >
            Đóng
          </button>
        </div>
      )}

      {error && (
        <div className="mt-5 flex items-center justify-between rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] px-4 py-3 text-sm text-[#DC2626]">
          <span>{error}</span>
          <button
            type="button"
            onClick={reload}
            className="rounded-[2px] border border-[#DC2626] px-3 py-1 text-xs font-semibold"
          >
            Thử lại
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-56 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white p-5"
            >
              <div className="h-4 w-24 bg-[#E4E4E7]" />
              <div className="mt-3 h-6 w-3/4 bg-[#E4E4E7]" />
              <div className="mt-4 h-16 w-full bg-[#F4F4F5]" />
            </div>
          ))}
        </div>
      ) : workspaces.length === 0 ? (
        <section className="mt-8 rounded-[2px] border border-dashed border-[#D4D4D8] bg-white px-6 py-16 text-center">
          <Briefcase size={36} className="mx-auto text-[#52525B]" />
          <h2 className="mt-4 text-lg font-bold text-[#09090B]">
            Chưa có vị trí ứng tuyển nào
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52525B]">
            Tạo một vị trí với mô tả công việc (JD) và cấp độ mong muốn để AI chấm điểm CV và tạo bài phỏng vấn sát thực tế.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-6 inline-flex items-center gap-2 rounded-[2px] bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857]"
          >
            <Plus size={16} weight="bold" />
            <span>Thêm vị trí đầu tiên</span>
          </button>
        </section>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => {
            const hasScore = ws.latestCvScore !== null && ws.latestCvScore !== undefined;
            const hasCv = ws.latestCvVersion > 0;
            const scoreStyle = hasScore ? getScoreStyle(ws.latestCvScore) : null;
            const isMenuOpen = openMenuId === ws.id;

            return (
              <article
                key={ws.id}
                className="relative flex flex-col justify-between rounded-[2px] border border-[#E4E4E7] bg-white p-5 transition-colors hover:border-[#09090B]"
              >
                <div>
                  {/* Top meta bar: Level + Fixed JD info + Overflow menu */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-[2px] bg-[#09090B] px-2 py-0.5 font-mono text-xs font-medium text-white">
                        {ws.targetLevel}
                      </span>
                      {ws.isJdLocked && (
                        <span
                          className="inline-flex items-center gap-1 rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E]"
                          title="JD được giữ cố định sau khi chấm CV đầu tiên để so sánh các phiên bản CV công bằng. Nếu muốn đổi JD, chọn Nhân bản."
                        >
                          <LockSimple size={11} weight="bold" />
                          <span>Đã cố định JD</span>
                        </span>
                      )}
                    </div>

                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`Tùy chọn cho ${ws.title}`}
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(isMenuOpen ? null : ws.id);
                        }}
                        className="rounded-[2px] p-1 text-[#52525B] transition-colors hover:bg-[#F4F4F5] hover:text-[#09090B]"
                      >
                        <DotsThreeVertical size={18} weight="bold" />
                      </button>

                      {isMenuOpen && (
                        <div
                          role="menu"
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-8 z-20 w-52 rounded-[2px] border border-[#E4E4E7] bg-white py-1 shadow-md"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => openEditModal(ws)}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#FAFAFA]"
                          >
                            <PencilSimple size={14} className="text-[#52525B]" />
                            <span>{ws.isJdLocked ? 'Đổi tên vị trí' : 'Sửa tên & nội dung JD'}</span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleClone(ws)}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#FAFAFA]"
                          >
                            <CopySimple size={14} className="text-[#52525B]" />
                            <span>Nhân bản để đổi JD</span>
                          </button>
                          <div className="my-1 border-t border-[#E4E4E7]" />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleDelete(ws)}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                          >
                            <Trash size={14} />
                            <span>Xóa vị trí này</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Title & JD snippet */}
                  <h2 className="mt-3 text-base font-bold leading-snug text-[#09090B]">
                    <Link
                      to={`/workspaces/${ws.id}`}
                      className="hover:text-[#059669] hover:underline"
                    >
                      {ws.title}
                    </Link>
                  </h2>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#52525B]">
                    {ws.jdText}
                  </p>

                  {ws.updatedAt && (
                    <p className="mt-2.5 inline-flex items-center gap-1 text-[11px] text-[#71717A]">
                      <Clock size={12} />
                      <span>{formatRelativeTime(ws.updatedAt)}</span>
                    </p>
                  )}
                </div>

                {/* Status box + Single Primary CTA */}
                <div className="mt-5 border-t border-[#E4E4E7] pt-4">
                  {hasScore ? (
                    <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[#52525B]">
                          <FileText size={14} />
                          <span>{ws.latestCvVersion} phiên bản CV</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono">
                          <span className={`text-sm font-bold ${scoreStyle.text}`}>
                            {ws.latestCvScore}/100
                          </span>
                          <span className="text-[11px] text-[#52525B]">· {scoreStyle.label}</span>
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#E4E4E7]">
                        <div
                          className={`h-full transition-all ${scoreStyle.bar}`}
                          style={{ width: `${Math.min(100, Math.max(0, ws.latestCvScore))}%` }}
                        />
                      </div>
                    </div>
                  ) : hasCv ? (
                    <div className="flex items-center justify-between rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2.5 text-xs text-[#52525B]">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText size={14} />
                        <span>{ws.latestCvVersion} bản nháp CV</span>
                      </span>
                      <span className="font-medium text-[#09090B]">Chưa chấm điểm</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-[2px] border border-dashed border-[#D4D4D8] bg-[#FAFAFA] px-3 py-2.5 text-xs text-[#52525B]">
                      <span className="inline-flex items-center gap-1.5">
                        <UploadSimple size={14} />
                        <span>Chưa có CV nào</span>
                      </span>
                      <span className="text-[11px] text-[#71717A]">Sẵn sàng phân tích</span>
                    </div>
                  )}

                  <Link
                    to={`/workspaces/${ws.id}`}
                    className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-semibold transition-colors ${
                      hasScore
                        ? 'bg-[#059669] text-white hover:bg-[#047857]'
                        : 'border border-[#09090B] bg-[#09090B] text-white hover:bg-[#27272A]'
                    }`}
                  >
                    <span>
                      {hasScore
                        ? 'Xem báo cáo & Tối ưu CV'
                        : hasCv
                          ? 'Tiếp tục chấm điểm CV'
                          : 'Tải CV lên để phân tích'}
                    </span>
                    <ArrowRight size={14} weight="bold" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <WorkspaceModal
          key={editingWorkspace?.id || 'create-workspace'}
          isOpen={modalOpen}
          initialWorkspace={editingWorkspace}
          sampleJds={sampleJds}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSave}
          onCloneRequested={handleClone}
        />
      )}
    </main>
  );
}
