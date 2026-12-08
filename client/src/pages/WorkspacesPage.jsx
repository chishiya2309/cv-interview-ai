import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CopySimple,
  LockSimple,
  PencilSimple,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import { useWorkspaces } from '../hooks/useWorkspaces.js';
import { WorkspaceModal } from '../components/WorkspaceModal.jsx';
import { extractApiError } from '../api/axiosClient.js';

export function WorkspacesPage() {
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

  const openCreateModal = () => {
    setEditingWorkspace(null);
    setModalOpen(true);
  };

  const openEditModal = (workspace) => {
    setEditingWorkspace(workspace);
    setModalOpen(true);
  };

  const handleSave = async (payload) => {
    if (editingWorkspace) {
      await updateWorkspace(editingWorkspace.id, payload);
      setActionMessage({ type: 'success', text: 'Đã cập nhật Job Workspace.' });
    } else {
      await createWorkspace(payload);
      setActionMessage({ type: 'success', text: 'Đã tạo Job Workspace mới.' });
    }
  };

  const handleClone = async (workspace) => {
    try {
      await cloneWorkspace(workspace.id);
      setActionMessage({
        type: 'success',
        text: `Đã nhân bản "${workspace.title}" sang Workspace mới.`,
      });
    } catch (err) {
      setActionMessage({ type: 'error', text: extractApiError(err).message });
    }
  };

  const handleDelete = async (workspace) => {
    const confirmed = window.confirm(
      `Xóa vĩnh viễn Workspace "${workspace.title}" cùng toàn bộ CV và lịch sử liên quan?`
    );
    if (!confirmed) return;

    try {
      await deleteWorkspace(workspace.id, false);
      setActionMessage({ type: 'success', text: 'Đã xóa vĩnh viễn Workspace.' });
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'ACTIVE_INTERVIEW_EXISTS') {
        const forceConfirm = window.confirm(
          `${apiErr.message} Bạn vẫn muốn tiếp tục xóa dây chuyền?`
        );
        if (forceConfirm) {
          await deleteWorkspace(workspace.id, true);
          setActionMessage({ type: 'success', text: 'Đã xóa Workspace và hủy phiên phỏng vấn đang dở.' });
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
            KHÔNG GIAN ỨNG TUYỂN ({workspaces.length}/{maxAllowed})
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            Job Workspaces của bạn
          </h1>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={workspaces.length >= maxAllowed}
          className="inline-flex items-center gap-2 rounded-[2px] bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-[#047857] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
        >
          <Plus size={16} weight="bold" />
          <span>Tạo Workspace</span>
        </button>
      </div>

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
              className="h-52 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white p-5"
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
            Chưa có Job Workspace nào
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#52525B]">
            Mỗi Workspace cô lập riêng 1 JD và cấp độ ứng tuyển (Intern / Fresher / Junior) để bạn lưu và so sánh nhiều phiên bản CV v1, v2.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-6 inline-flex items-center gap-2 rounded-[2px] bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857]"
          >
            <Plus size={16} weight="bold" />
            <span>Tạo Workspace đầu tiên</span>
          </button>
        </section>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((ws) => (
            <article
              key={ws.id}
              className="flex flex-col justify-between rounded-[2px] border border-[#E4E4E7] bg-white p-5 transition-colors hover:border-[#09090B]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-[2px] bg-[#09090B] px-2 py-0.5 font-mono text-xs font-medium text-white">
                    {ws.targetLevel}
                  </span>
                  {ws.isJdLocked && (
                    <span
                      className="inline-flex items-center gap-1 rounded-[2px] bg-[#FFFBEB] px-2 py-0.5 font-mono text-xs text-[#92400E]"
                      title="JD đã khóa sau khi chấm CV đầu tiên"
                    >
                      <LockSimple size={12} />
                      JD Locked
                    </span>
                  )}
                </div>

                <h2 className="mt-3 text-base font-bold text-[#09090B]">
                  <Link
                    to={`/workspaces/${ws.id}`}
                    className="hover:text-[#059669] hover:underline"
                  >
                    {ws.title}
                  </Link>
                </h2>
                <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#52525B]">
                  {ws.jdText}
                </p>
              </div>

              <div className="mt-5 border-t border-[#E4E4E7] pt-4">
                <div className="flex items-center justify-between font-mono text-xs text-[#52525B]">
                  <span>CV: v{ws.latestCvVersion}</span>
                  <span>
                    Điểm:{' '}
                    <strong className="text-[#09090B]">
                      {ws.latestCvScore !== null ? `${ws.latestCvScore}/100` : 'Chưa chấm'}
                    </strong>
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Link
                      to={`/workspaces/${ws.id}`}
                      className="inline-flex items-center gap-1 rounded-[2px] bg-[#059669] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#047857]"
                    >
                      <span>Mở</span>
                      <ArrowRight size={13} weight="bold" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => openEditModal(ws)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[#E4E4E7] px-2.5 py-1.5 text-xs font-medium text-[#09090B] hover:border-[#09090B]"
                    >
                      <PencilSimple size={14} />
                      <span>Sửa</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClone(ws)}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[#E4E4E7] px-2.5 py-1.5 text-xs font-medium text-[#09090B] hover:border-[#09090B]"
                      title="Nhân bản sang Workspace mới"
                    >
                      <CopySimple size={14} />
                      <span>Nhân bản</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(ws)}
                    aria-label={`Xóa ${ws.title}`}
                    className="rounded-[2px] border border-[#E4E4E7] p-1.5 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </div>
            </article>
          ))}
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
