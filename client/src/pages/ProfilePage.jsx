import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Broom,
  CheckCircle,
  Key,
  ShieldCheck,
  Trash,
  UserCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import { useAuth } from '../context/useAuth.js';
import {
  changePasswordApi,
  clearAllClientCvDrafts,
  deleteAccountApi,
  getUserDataSummaryApi,
  purgePrivacyDataApi,
} from '../api/user.api.js';
import { extractApiError } from '../api/axiosClient.js';

export function ProfilePage() {
  const { user, quota, logout, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState(null);

  const [dataSummary, setDataSummary] = useState(null);
  const [purgePassword, setPurgePassword] = useState('');
  const [purging, setPurging] = useState(false);
  const [purgeMsg, setPurgeMsg] = useState(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState(null);

  useEffect(() => {
    if (user?.role !== 'candidate') return undefined;
    let active = true;
    getUserDataSummaryApi()
      .then((res) => {
        if (active) setDataSummary(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.role]);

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

  const handlePurgePrivacyData = async (e) => {
    e.preventDefault();
    setPurgeMsg(null);
    if (!purgePassword) {
      setPurgeMsg({ type: 'error', text: 'Vui lòng nhập mật khẩu hiện tại để xác nhận.' });
      return;
    }

    const ok = window.confirm(
      'Xóa vĩnh viễn toàn bộ Không gian ứng tuyển, CV, lịch sử phỏng vấn & báo cáo? Tài khoản đăng nhập của bạn vẫn được giữ nguyên.'
    );
    if (!ok) return;

    setPurging(true);
    try {
      const res = await purgePrivacyDataApi({ password: purgePassword, force: false });
      const clearedLocal = clearAllClientCvDrafts();
      setPurgePassword('');
      await refreshProfile();
      const freshSummary = await getUserDataSummaryApi().catch(() => null);
      if (freshSummary) setDataSummary(freshSummary);
      setPurgeMsg({
        type: 'success',
        text: `${res.message}${clearedLocal > 0 ? ` (Đã dọn thêm ${clearedLocal} bản nháp trên trình duyệt.)` : ''}`,
      });
    } catch (err) {
      const apiErr = extractApiError(err);
      if (apiErr.code === 'ACTIVE_INTERVIEW_EXISTS') {
        const forceOk = window.confirm(
          `${apiErr.message} Bạn vẫn muốn hủy phiên phỏng vấn đang dở và xóa sạch dữ liệu?`
        );
        if (forceOk) {
          try {
            const res = await purgePrivacyDataApi({ password: purgePassword, force: true });
            clearAllClientCvDrafts();
            setPurgePassword('');
            await refreshProfile();
            const freshSummary = await getUserDataSummaryApi().catch(() => null);
            if (freshSummary) setDataSummary(freshSummary);
            setPurgeMsg({ type: 'success', text: res.message });
          } catch (forceErr) {
            setPurgeMsg({ type: 'error', text: extractApiError(forceErr).message });
          }
        }
      } else {
        setPurgeMsg({ type: 'error', text: apiErr.message });
      }
    } finally {
      setPurging(false);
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
      clearAllClientCvDrafts();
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
            clearAllClientCvDrafts();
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
          TÀI KHOẢN &amp; QUYỀN RIÊNG TƯ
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

      {/* Privacy & Selective Data Erasure Center (Candidate only) */}
      {user?.role === 'candidate' && (
        <>
          <section className="mt-6 rounded-[2px] border border-[#E4E4E7] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} weight="fill" className="text-[#059669]" />
                <h2 className="text-base font-bold text-[#09090B]">
                  Trung tâm Quyền riêng tư &amp; Dữ liệu của bạn
                </h2>
              </div>
              <span className="rounded-[2px] bg-[#ECFDF5] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#047857]">
                PDF xử lý trên RAM · 0 tệp gốc lưu đĩa
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
              Hệ thống không lưu tệp PDF gốc lên ổ đĩa (tự động hủy ngay sau khi bóc tách). Bạn có thể xóa toàn bộ dữ liệu CV, Không gian ứng tuyển, lịch sử phỏng vấn và bản nháp trình duyệt mà vẫn giữ nguyên tài khoản đăng nhập.
            </p>

            {dataSummary && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3">
                  <p className="font-mono text-[10px] text-[#52525B]">VỊ TRÍ ỨNG TUYỂN</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#09090B]">
                    {dataSummary.workspacesCount}
                  </p>
                </div>
                <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3">
                  <p className="font-mono text-[10px] text-[#52525B]">PHIÊN BẢN CV</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#09090B]">
                    {dataSummary.cvVersionsCount}
                  </p>
                </div>
                <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3">
                  <p className="font-mono text-[10px] text-[#52525B]">PHIÊN PHỎNG VẤN</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#09090B]">
                    {dataSummary.interviewSessionsCount}
                  </p>
                </div>
                <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3">
                  <p className="font-mono text-[10px] text-[#52525B]">BÁO CÁO &amp; SCORECARD</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#09090B]">
                    {dataSummary.evaluationReportsCount}
                  </p>
                </div>
              </div>
            )}

            {purgeMsg && (
              <div
                className={`mt-4 flex items-center gap-2 rounded-[2px] border px-4 py-3 text-xs font-medium ${
                  purgeMsg.type === 'error'
                    ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                    : 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
                }`}
              >
                {purgeMsg.type === 'error' ? <WarningCircle size={15} /> : <CheckCircle size={15} />}
                <span>{purgeMsg.text}</span>
              </div>
            )}

            <form onSubmit={handlePurgePrivacyData} className="mt-4 flex flex-wrap items-end gap-3">
              <div className="w-full max-w-xs">
                <label htmlFor="purge-pwd" className="block text-xs font-medium text-[#52525B]">
                  Mật khẩu xác nhận xóa dữ liệu riêng tư
                </label>
                <input
                  id="purge-pwd"
                  type="password"
                  required
                  value={purgePassword}
                  onChange={(e) => setPurgePassword(e.target.value)}
                  placeholder="Nhập mật khẩu hiện tại..."
                  className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-2 text-sm focus:border-[#09090B] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={purging}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#09090B] bg-white px-4 py-2 text-xs font-semibold text-[#09090B] hover:bg-[#09090B] hover:text-white disabled:opacity-50"
              >
                <Broom size={15} />
                <span>{purging ? 'Đang dọn sạch...' : 'Xóa sạch dữ liệu riêng tư (Giữ tài khoản)'}</span>
              </button>
            </form>
          </section>

          {/* Danger Zone: Delete Account */}
          <section className="mt-6 rounded-[2px] border border-[#FECACA] bg-[#FEF2F2]/50 p-6">
            <div className="flex items-center gap-2 text-[#DC2626]">
              <Trash size={18} />
              <h2 className="text-base font-bold">Xóa tài khoản vĩnh viễn</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D]">
              Xóa sạch tài khoản, toàn bộ Không gian ứng tuyển, CV, lịch sử phỏng vấn, bản nháp trình duyệt và ẩn danh hóa hoàn toàn nhật ký kỹ thuật. Hành động này không thể khôi phục.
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
                {deleting ? 'Đang xóa...' : 'Xóa vĩnh viễn tài khoản'}
              </button>
            </form>
          </section>
        </>
      )}
    </main>
  );
}
