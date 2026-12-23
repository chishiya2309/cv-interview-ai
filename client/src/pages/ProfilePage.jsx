import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle,
  Key,
  Trash,
  UserCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAuth } from '../context/useAuth.js';
import { changePasswordApi, deleteAccountApi } from '../api/user.api.js';
import { extractApiError } from '../api/axiosClient.js';

export function ProfilePage() {
  const { user, quota, logout } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState(null);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdMsg(null);

    if (newPassword.length < 8) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu mới cần tối thiểu 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu xác nhận chưa khớp.' });
      return;
    }

    setPwdSaving(true);
    try {
      const res = await changePasswordApi({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdMsg({
        type: 'success',
        text:
          res?.message ||
          'Đổi mật khẩu thành công. Các thiết bị khác đã được đăng xuất.',
      });
    } catch (err) {
      setPwdMsg({ type: 'error', text: extractApiError(err).message });
    } finally {
      setPwdSaving(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteErr(null);
    if (!deletePassword) {
      setDeleteErr('Vui lòng nhập mật khẩu hiện tại để xác nhận xóa tài khoản.');
      return;
    }

    const firstConfirm = window.confirm(
      'Xóa vĩnh viễn tài khoản và toàn bộ Job Workspaces, CV, lịch sử phỏng vấn & báo cáo? Hành động này không thể hoàn tác.'
    );
    if (!firstConfirm) return;

    setDeleting(true);
    try {
      await deleteAccountApi({ password: deletePassword, force: false });
      await logout();
      navigate('/', { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'ACTIVE_INTERVIEW_EXISTS') {
        const forceConfirm = window.confirm(
          `${apiErr.message} Bạn vẫn muốn hủy phiên phỏng vấn đang dở và xóa vĩnh viễn tài khoản?`
        );
        if (forceConfirm) {
          try {
            await deleteAccountApi({ password: deletePassword, force: true });
            await logout();
            navigate('/', { replace: true });
            return;
          } catch (forceErr) {
            setDeleteErr(extractApiError(forceErr).message);
          }
        }
      } else {
        setDeleteErr(apiErr.message);
      }
    } finally {
      setDeleting(false);
    }
  };

  const quotaRows = quota
    ? [
        {
          label: 'Phân tích CV–JD',
          used: quota.cvAnalyze.used,
          limit: quota.cvAnalyze.limit,
          remaining: quota.cvAnalyze.remaining,
        },
        {
          label: 'Khởi tạo Phỏng vấn thử',
          used: quota.interview.used,
          limit: quota.interview.limit,
          remaining: quota.interview.remaining,
        },
        {
          label: 'Tải & Bóc tách PDF',
          used: quota.pdfParse.used,
          limit: quota.pdfParse.limit,
          remaining: quota.pdfParse.remaining,
        },
      ]
    : [];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="border-b border-[#E4E4E7] pb-5">
        <p className="font-mono text-xs font-semibold text-[#059669]">
          TÀI KHOẢN & BẢO MẬT
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
          Hồ sơ cá nhân
        </h1>
      </div>

      {/* Account Info & Daily Quota */}
      <section className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5 md:col-span-5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-[2px] bg-[#09090B] text-white">
              <UserCircle size={24} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-[#09090B]">
                {user?.fullName}
              </p>
              <p className="truncate font-mono text-xs text-[#52525B]">
                {user?.email}
              </p>
            </div>
          </div>

          <dl className="mt-4 space-y-2 border-t border-[#E4E4E7] pt-4 text-xs">
            <div className="flex justify-between">
              <dt className="text-[#52525B]">Vai trò</dt>
              <dd className="font-mono font-semibold text-[#09090B]">
                {user?.role === 'admin' ? 'Quản trị viên' : 'Ứng viên CNTT'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#52525B]">Trạng thái</dt>
              <dd className="font-mono font-semibold text-[#059669]">
                Đang hoạt động
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5 md:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-xs font-bold text-[#09090B]">
              HẠN MỨC SỬ DỤNG HÔM NAY
            </h2>
            <span className="font-mono text-[11px] text-[#52525B]">
              Làm mới lúc 00:00 (GMT+7)
            </span>
          </div>

          {quotaRows.length === 0 ? (
            <p className="mt-4 text-xs text-[#52525B]">
              Tài khoản Quản trị viên không bị giới hạn hạn mức ứng viên.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {quotaRows.map((row) => {
                const pct = row.limit
                  ? Math.min(100, Math.round((row.used / row.limit) * 100))
                  : 0;
                return (
                  <div key={row.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#09090B]">{row.label}</span>
                      <span className="font-mono text-[#52525B]">
                        Còn <strong className="text-[#059669]">{row.remaining}</strong>/{row.limit} lượt
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#E4E4E7]">
                      <div
                        className={`h-full ${pct >= 100 ? 'bg-[#DC2626]' : 'bg-[#059669]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Change Password */}
      <section className="mt-6 rounded-[2px] border border-[#E4E4E7] bg-white p-6">
        <div className="flex items-center gap-2">
          <Key size={18} className="text-[#09090B]" />
          <h2 className="text-base font-bold text-[#09090B]">Đổi mật khẩu</h2>
        </div>
        <p className="mt-1 text-xs text-[#52525B]">
          Sau khi đổi mật khẩu thành công, hệ thống sẽ tự động đăng xuất toàn bộ phiên đăng nhập trên các thiết bị khác.
        </p>

        {pwdMsg && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-[2px] border px-4 py-3 text-xs font-medium ${
              pwdMsg.type === 'error'
                ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                : 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            {pwdMsg.type === 'error' ? <WarningCircle size={15} /> : <CheckCircle size={15} />}
            <span>{pwdMsg.text}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="cur-pwd" className="block text-xs font-medium text-[#52525B]">
              Mật khẩu hiện tại
            </label>
            <input
              id="cur-pwd"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-2 text-sm focus:border-[#059669] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-pwd" className="block text-xs font-medium text-[#52525B]">
              Mật khẩu mới (≥ 8 ký tự)
            </label>
            <input
              id="new-pwd"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-2 text-sm focus:border-[#059669] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="confirm-pwd" className="block text-xs font-medium text-[#52525B]">
              Xác nhận mật khẩu mới
            </label>
            <input
              id="confirm-pwd"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-2 text-sm focus:border-[#059669] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={pwdSaving}
              className="rounded-[2px] bg-[#09090B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-50"
            >
              {pwdSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
            </button>
          </div>
        </form>
      </section>

      {/* Danger Zone: Delete Account */}
      {user?.role === 'candidate' && (
        <section className="mt-6 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2]/50 p-6">
          <div className="flex items-center gap-2 text-[#DC2626]">
            <Trash size={18} />
            <h2 className="text-base font-bold">Xóa tài khoản vĩnh viễn</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D]">
            Toàn bộ Không gian ứng tuyển, các phiên bản CV, lịch sử phỏng vấn và Scorecard của bạn sẽ bị xóa vĩnh viễn khỏi hệ thống và không thể khôi phục.
          </p>

          {deleteErr && (
            <p className="mt-3 text-xs font-semibold text-[#DC2626]">{deleteErr}</p>
          )}

          <form onSubmit={handleDeleteAccount} className="mt-4 flex flex-wrap items-end gap-3">
            <div className="w-full max-w-xs">
              <label htmlFor="del-pwd" className="block text-xs font-medium text-[#7F1D1D]">
                Nhập mật khẩu để xác nhận
              </label>
              <input
                id="del-pwd"
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Mật khẩu hiện tại..."
                className="mt-1 w-full rounded-[2px] border border-[#FCA5A5] bg-white px-3 py-2 text-sm focus:border-[#DC2626] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={deleting}
              className="rounded-[2px] bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
            >
              {deleting ? 'Đang xóa...' : 'Xóa tài khoản của tôi'}
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
