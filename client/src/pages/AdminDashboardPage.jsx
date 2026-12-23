import { useEffect, useState } from 'react';
import {
  ArrowsClockwise,
  ChartBar,
  CheckCircle,
  LockSimple,
  LockSimpleOpen,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  getAdminConfigApi,
  getAdminObservabilityApi,
  getAdminUsersApi,
  updateAdminQuotasApi,
  updateAdminRubricsApi,
  updateAdminUserQuotaApi,
  updateAdminUserStatusApi,
} from '../api/admin.api.js';
import { extractApiError } from '../api/axiosClient.js';

const RANGES = [
  { key: '24h', label: '24 giờ qua' },
  { key: '7d', label: '7 ngày qua' },
  { key: '30d', label: '30 ngày qua' },
];

const TASK_LABELS = {
  PDF_PARSE: 'Bóc tách CV (PDF/Text)',
  CV_VALIDATE: 'Kiểm tra CV hợp lệ',
  CV_ANALYZE: 'Chấm điểm CV–JD',
  INTERVIEW_INIT: 'Khởi tạo Phỏng vấn',
  INTERVIEW_TURN: 'Hội thoại từng lượt',
  INTERVIEW_SCORE: 'Chấm Scorecard 3 trục',
};

function formatNumber(n) {
  return new Intl.NumberFormat('vi-VN').format(n || 0);
}

export function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState('observability');
  const [range, setRange] = useState('7d');
  const [obs, setObs] = useState(null);
  const [usersData, setUsersData] = useState({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } });
  const [userSearch, setUserSearch] = useState('');
  const [config, setConfig] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadObservability = async (selectedRange) => {
    setIsLoading(true);
    try {
      const data = await getAdminObservabilityApi(selectedRange);
      setObs(data);
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    } finally {
      setIsLoading(false);
    }
  };

  const loadUsers = async (search = userSearch) => {
    setIsLoading(true);
    try {
      const data = await getAdminUsersApi({ search, limit: 30 });
      setUsersData(data);
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    } finally {
      setIsLoading(false);
    }
  };

  const loadConfig = async () => {
    setIsLoading(true);
    try {
      const data = await getAdminConfigApi();
      setConfig(data);
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (activeTab === 'observability') {
      getAdminObservabilityApi(range)
        .then((data) => {
          if (active) setObs(data);
        })
        .catch((err) => {
          if (active) setBanner({ type: 'error', text: extractApiError(err).message });
        });
    } else if (activeTab === 'users') {
      getAdminUsersApi({ limit: 30 })
        .then((data) => {
          if (active) setUsersData(data);
        })
        .catch((err) => {
          if (active) setBanner({ type: 'error', text: extractApiError(err).message });
        });
    } else if (activeTab === 'config') {
      getAdminConfigApi()
        .then((data) => {
          if (active) setConfig(data);
        })
        .catch((err) => {
          if (active) setBanner({ type: 'error', text: extractApiError(err).message });
        });
    }
    return () => {
      active = false;
    };
  }, [activeTab, range]);

  const handleToggleLock = async (user) => {
    const nextStatus = user.status === 'locked' ? 'active' : 'locked';
    const reason =
      nextStatus === 'locked'
        ? window.prompt(`Nhập lý do khóa tài khoản ${user.email}:`, 'Vi phạm chính sách sử dụng')
        : null;
    if (nextStatus === 'locked' && reason === null) return;

    try {
      await updateAdminUserStatusApi(user.id, { status: nextStatus, lockReason: reason });
      setBanner({
        type: 'success',
        text:
          nextStatus === 'locked'
            ? `Đã khóa tài khoản ${user.email} và thu hồi phiên đăng nhập.`
            : `Đã mở khóa tài khoản ${user.email}.`,
      });
      await loadUsers(userSearch);
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    }
  };

  const handleEditUserQuota = async (user) => {
    const cvInput = window.prompt(
      `Hạn mức chấm CV/ngày riêng cho ${user.email} (để trống = dùng mặc định):`,
      user.customQuotaOverride?.dailyCvQuota ?? ''
    );
    if (cvInput === null) return;
    const ivInput = window.prompt(
      `Hạn mức Phỏng vấn/ngày riêng cho ${user.email} (để trống = dùng mặc định):`,
      user.customQuotaOverride?.dailyInterviewQuota ?? ''
    );
    if (ivInput === null) return;

    const parseVal = (v) => (v.trim() === '' ? null : Number(v.trim()));
    try {
      await updateAdminUserQuotaApi(user.id, {
        dailyCvQuota: parseVal(cvInput),
        dailyInterviewQuota: parseVal(ivInput),
      });
      setBanner({ type: 'success', text: `Đã cập nhật hạn mức riêng cho ${user.email}.` });
      await loadUsers(userSearch);
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    }
  };

  const handleSaveGlobalQuotas = async (e) => {
    e.preventDefault();
    if (!config) return;
    try {
      const updated = await updateAdminQuotasApi({
        defaultDailyCvQuota: Number(config.quotas.defaultDailyCvQuota),
        defaultDailyInterviewQuota: Number(config.quotas.defaultDailyInterviewQuota),
        defaultDailyParseQuota: Number(config.quotas.defaultDailyParseQuota),
      });
      setConfig(updated);
      setBanner({ type: 'success', text: 'Đã cập nhật hạn mức mặc định toàn hệ thống.' });
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    }
  };

  const handleSaveRubrics = async (e) => {
    e.preventDefault();
    if (!config) return;
    try {
      const updated = await updateAdminRubricsApi(config.rubrics);
      setConfig(updated);
      setBanner({
        type: 'success',
        text: `Đã lưu bảng trọng số mới (Rubric v${updated.rubricVersion}).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    }
  };

  const maxDailyCalls = Math.max(
    1,
    ...(obs?.dailyTrend || []).map((d) => d.calls || 0)
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4E7] pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#059669]">
            <ShieldCheck size={15} weight="fill" />
            <span>ADMIN CONSOLE · ZERO-PII ENFORCED</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#09090B] sm:text-3xl">
            Quản trị hệ thống & Giám sát AI
          </h1>
          <p className="mt-1 text-xs text-[#52525B]">
            Chỉ hiển thị số liệu kỹ thuật (token, chi phí, độ trễ, mã lỗi). Tuyệt đối không truy cập nội dung CV hay hội thoại của ứng viên.
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'observability', label: 'Giám sát AI', icon: ChartBar },
            { id: 'users', label: 'Người dùng & Quota', icon: Users },
            { id: 'config', label: 'Cấu hình Rubric', icon: SlidersHorizontal },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#09090B] bg-[#09090B] text-white'
                    : 'border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#09090B] hover:text-[#09090B]'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          className={`mt-5 flex items-center justify-between rounded-[2px] border px-4 py-3 text-xs font-medium ${
            banner.type === 'error'
              ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
              : 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {banner.type === 'error' ? <WarningCircle size={15} /> : <CheckCircle size={15} />}
            <span>{banner.text}</span>
          </span>
          <button type="button" onClick={() => setBanner(null)} className="font-mono underline">
            Đóng
          </button>
        </div>
      )}

      {/* TAB 1: ZERO-PII OBSERVABILITY */}
      {activeTab === 'observability' && (
        <section className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setRange(r.key)}
                  className={`rounded-[2px] border px-3 py-1.5 font-mono text-xs font-semibold ${
                    range === r.key
                      ? 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
                      : 'border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#09090B]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => loadObservability(range)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
            >
              <ArrowsClockwise size={14} className={isLoading ? 'animate-spin' : ''} />
              <span>Làm mới</span>
            </button>
          </div>

          {obs ? (
            <>
              {/* Overview KPI Grid */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
                  <p className="font-mono text-[11px] text-[#52525B]">TỔNG LƯỢT GỌI LLM</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#09090B]">
                    {formatNumber(obs.overview.totalLlmCalls)}
                  </p>
                  <p className="mt-1 text-xs text-[#059669]">
                    Thành công: <strong>{obs.overview.successRate}%</strong> · Retry:{' '}
                    {obs.overview.totalRetries || 0}
                  </p>
                </div>

                <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
                  <p className="font-mono text-[11px] text-[#52525B]">TỔNG LƯỢNG TOKEN</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#09090B]">
                    {formatNumber(
                      obs.overview.totalPromptTokens + obs.overview.totalCompletionTokens
                    )}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#52525B]">
                    In: {formatNumber(obs.overview.totalPromptTokens)} · Out:{' '}
                    {formatNumber(obs.overview.totalCompletionTokens)}
                  </p>
                </div>

                <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
                  <p className="font-mono text-[11px] text-[#52525B]">CHI PHÍ ƯỚC TÍNH</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#059669]">
                    ${obs.overview.estimatedCostUsd.toFixed(4)}
                  </p>
                  <p className="mt-1 text-xs text-[#52525B]">
                    Cảnh báo Injection: <strong>{obs.securitySignals.promptInjectionFlaggedCount}</strong>
                  </p>
                </div>

                <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
                  <p className="font-mono text-[11px] text-[#52525B]">ĐỘ TRỄ PHẢN HỒI (LATENCY)</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-[#09090B]">
                    {(obs.overview.avgLatencyMs / 1000).toFixed(2)}s
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#52525B]">
                    P95: {(obs.overview.p95LatencyMs / 1000).toFixed(2)}s
                  </p>
                </div>
              </div>

              {/* Error Breakdown + Zod & PDF Reliability */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5 lg:col-span-5">
                  <h2 className="font-mono text-xs font-bold tracking-wider text-[#09090B]">
                    PHÂN LOẠI MÃ LỖI LLM
                  </h2>
                  {obs.errorBreakdown.length === 0 ? (
                    <p className="mt-4 text-xs text-[#059669]">
                      Không ghi nhận lỗi LLM nào trong khoảng thời gian này.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {obs.errorBreakdown.map((item) => (
                        <li
                          key={item.errorCode}
                          className="flex items-center justify-between rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 font-mono text-xs"
                        >
                          <span className="font-semibold text-[#991B1B]">{item.errorCode}</span>
                          <span className="font-bold text-[#DC2626]">{item.count} lần</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-5 border-t border-[#E4E4E7] pt-4">
                    <h3 className="font-mono text-[11px] font-bold text-[#52525B]">
                      ĐỘ TIN CẬY ZOD & BÓC TÁCH PDF
                    </h3>
                    <div className="mt-2.5 grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-[2px] bg-[#FAFAFA] p-3 border border-[#E4E4E7]">
                        <p className="text-[#52525B]">Đậu Zod lần đầu</p>
                        <p className="mt-1 font-mono text-base font-bold text-[#059669]">
                          {obs.zodReliability.firstPassSuccessRate}%
                        </p>
                        <p className="text-[11px] text-[#71717A]">
                          Repair OK: {obs.zodReliability.retriedAndSucceededCount} · Fail:{' '}
                          {obs.zodReliability.failedAfterRetryCount}
                        </p>
                      </div>
                      <div className="rounded-[2px] bg-[#FAFAFA] p-3 border border-[#E4E4E7]">
                        <p className="text-[#52525B]">Nhánh PDF</p>
                        <p className="mt-1 font-mono text-xs text-[#09090B]">
                          Text: <strong>{obs.pdfExtractionBreakdown.text}</strong> · Vision:{' '}
                          <strong>{obs.pdfExtractionBreakdown.vision}</strong>
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#DC2626]">
                          Từ chối: {obs.pdfExtractionBreakdown.rejected}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Task Type Breakdown */}
                <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5 lg:col-span-7">
                  <h2 className="font-mono text-xs font-bold tracking-wider text-[#09090B]">
                    TIÊU THỤ TOKEN & LỖI THEO TÁC VỤ AI
                  </h2>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E4E4E7] font-mono text-[11px] text-[#52525B]">
                          <th className="py-2 pr-3">Tác vụ</th>
                          <th className="py-2 pr-3 text-right">Lượt gọi</th>
                          <th className="py-2 pr-3 text-right">Lỗi</th>
                          <th className="py-2 pr-3 text-right">Token (In/Out)</th>
                          <th className="py-2 text-right">TB độ trễ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F4F4F5]">
                        {(obs.byTaskType || []).map((row) => (
                          <tr key={row.taskType}>
                            <td className="py-2.5 pr-3 font-medium text-[#09090B]">
                              {TASK_LABELS[row.taskType] || row.taskType}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono">{row.calls}</td>
                            <td
                              className={`py-2.5 pr-3 text-right font-mono font-semibold ${
                                row.errors > 0 ? 'text-[#DC2626]' : 'text-[#52525B]'
                              }`}
                            >
                              {row.errors}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-[#52525B]">
                              {formatNumber(row.promptTokens)} / {formatNumber(row.completionTokens)}
                            </td>
                            <td className="py-2.5 text-right font-mono">
                              {(row.avgLatencyMs / 1000).toFixed(2)}s
                            </td>
                          </tr>
                        ))}
                        {(!obs.byTaskType || obs.byTaskType.length === 0) && (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-[#71717A]">
                              Chưa có dữ liệu gọi AI trong khoảng thời gian đã chọn.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Daily Trend */}
              <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-5">
                <h2 className="font-mono text-xs font-bold tracking-wider text-[#09090B]">
                  XU HƯỚNG LƯỢT GỌI & TOKEN THEO NGÀY (GMT+7)
                </h2>
                {obs.dailyTrend.length === 0 ? (
                  <p className="mt-4 text-xs text-[#71717A]">Chưa có dữ liệu theo ngày.</p>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {obs.dailyTrend.map((day) => {
                      const pct = Math.max(4, Math.round((day.calls / maxDailyCalls) * 100));
                      return (
                        <div key={day.dateKey} className="flex items-center gap-3 text-xs">
                          <span className="w-24 shrink-0 font-mono text-[#52525B]">
                            {day.dateKey}
                          </span>
                          <div className="flex-1 h-5 rounded-[2px] bg-[#F4F4F5] overflow-hidden">
                            <div
                              className="h-full bg-[#059669]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-48 shrink-0 text-right font-mono text-[11px] text-[#09090B]">
                            {day.calls} gọi ({day.errors} lỗi) · {formatNumber(day.totalTokens)} tok
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="h-64 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
          )}
        </section>
      )}

      {/* TAB 2: USERS & QUOTA */}
      {activeTab === 'users' && (
        <section className="mt-6 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadUsers(userSearch);
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Tìm theo email hoặc họ tên..."
              className="w-full max-w-sm rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-xs focus:border-[#059669] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-[2px] bg-[#09090B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
            >
              Tìm kiếm
            </button>
          </form>

          <div className="overflow-x-auto rounded-[2px] border border-[#E4E4E7] bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] font-mono text-[11px] text-[#52525B]">
                  <th className="p-3">Tài khoản</th>
                  <th className="p-3">Vai trò / Trạng thái</th>
                  <th className="p-3">Dùng hôm nay (CV / PV / Parse)</th>
                  <th className="p-3">Quota riêng</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F4F5]">
                {usersData.items.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3">
                      <p className="font-semibold text-[#09090B]">{u.fullName}</p>
                      <p className="font-mono text-[11px] text-[#52525B]">{u.email}</p>
                    </td>
                    <td className="p-3">
                      <span className="rounded-[2px] bg-[#F4F4F5] px-2 py-0.5 font-mono text-[11px]">
                        {u.role}
                      </span>{' '}
                      <span
                        className={`rounded-[2px] px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          u.status === 'locked'
                            ? 'bg-[#FEF2F2] text-[#DC2626]'
                            : 'bg-[#ECFDF5] text-[#047857]'
                        }`}
                      >
                        {u.status === 'locked' ? 'ĐÃ KHÓA' : 'HOẠT ĐỘNG'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-[#09090B]">
                      {u.todayUsage.cvAnalyzeUsed} / {u.todayUsage.interviewUsed} /{' '}
                      {u.todayUsage.pdfParseUsed}
                    </td>
                    <td className="p-3 font-mono text-[11px] text-[#52525B]">
                      CV: {u.customQuotaOverride.dailyCvQuota ?? 'Mặc định'} · PV:{' '}
                      {u.customQuotaOverride.dailyInterviewQuota ?? 'Mặc định'}
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditUserQuota(u)}
                          className="rounded-[2px] border border-[#E4E4E7] px-2.5 py-1 text-[11px] font-semibold text-[#09090B] hover:border-[#09090B]"
                        >
                          Sửa Quota
                        </button>
                        {u.role !== 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleToggleLock(u)}
                            className={`inline-flex items-center gap-1 rounded-[2px] border px-2.5 py-1 text-[11px] font-semibold ${
                              u.status === 'locked'
                                ? 'border-[#059669] text-[#047857] hover:bg-[#ECFDF5]'
                                : 'border-[#DC2626] text-[#DC2626] hover:bg-[#FEF2F2]'
                            }`}
                          >
                            {u.status === 'locked' ? (
                              <>
                                <LockSimpleOpen size={12} />
                                <span>Mở khóa</span>
                              </>
                            ) : (
                              <>
                                <LockSimple size={12} />
                                <span>Khóa</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: CONFIG & RUBRICS */}
      {activeTab === 'config' && config && (
        <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveGlobalQuotas}
            className="rounded-[2px] border border-[#E4E4E7] bg-white p-5 lg:col-span-4 space-y-4"
          >
            <h2 className="font-mono text-xs font-bold text-[#09090B]">
              HẠN MỨC MẶC ĐỊNH MỖI NGÀY (GMT+7)
            </h2>
            {[
              { key: 'defaultDailyCvQuota', label: 'Chấm CV–JD / ngày' },
              { key: 'defaultDailyInterviewQuota', label: 'Khởi tạo Phỏng vấn / ngày' },
              { key: 'defaultDailyParseQuota', label: 'Tải & bóc tách PDF / ngày' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-medium text-[#52525B]">
                  {field.label}
                </label>
                <input
                  type="number"
                  min={1}
                  value={config.quotas[field.key]}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      quotas: { ...prev.quotas, [field.key]: Number(e.target.value) },
                    }))
                  }
                  className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-1.5 font-mono text-sm"
                />
              </div>
            ))}
            <button
              type="submit"
              className="w-full rounded-[2px] bg-[#09090B] py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
            >
              Lưu hạn mức mặc định
            </button>
          </form>

          <form
            onSubmit={handleSaveRubrics}
            className="rounded-[2px] border border-[#E4E4E7] bg-white p-5 lg:col-span-8 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-xs font-bold text-[#09090B]">
                BẢNG TRỌNG SỐ RUBRIC (HIỆN HÀNH: v{config.rubricVersion})
              </h2>
              <button
                type="button"
                onClick={loadConfig}
                className="font-mono text-[11px] text-[#52525B] underline"
              >
                Tải lại
              </button>
            </div>

            {(['Intern', 'Fresher', 'Junior']).map((level) => {
              const cvW = config.rubrics[level].cvWeights;
              const ivW = config.rubrics[level].interviewWeights;
              const cvSum = cvW.C1 + cvW.C2 + cvW.C3 + cvW.C4 + cvW.C5;
              const ivSum = ivW.technical + ivW.structure + ivW.practical;

              return (
                <div
                  key={level}
                  className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-[2px] bg-[#09090B] px-2 py-0.5 font-mono text-xs font-semibold text-white">
                      {level}
                    </span>
                    <span className="font-mono text-[11px]">
                      Tổng CV:{' '}
                      <strong className={cvSum === 100 ? 'text-[#059669]' : 'text-[#DC2626]'}>
                        {cvSum}%
                      </strong>{' '}
                      · Tổng PV:{' '}
                      <strong className={ivSum === 100 ? 'text-[#059669]' : 'text-[#DC2626]'}>
                        {ivSum}%
                      </strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-2">
                    {(['C1', 'C2', 'C3', 'C4', 'C5']).map((c) => (
                      <label key={c} className="block text-[11px] font-mono text-[#52525B]">
                        {c} (%)
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={cvW[c]}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              rubrics: {
                                ...prev.rubrics,
                                [level]: {
                                  ...prev.rubrics[level],
                                  cvWeights: {
                                    ...prev.rubrics[level].cvWeights,
                                    [c]: Number(e.target.value),
                                  },
                                },
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs text-[#09090B]"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { k: 'technical', label: 'Kỹ thuật (%)' },
                      { k: 'structure', label: 'Cấu trúc (%)' },
                      { k: 'practical', label: 'Thực tiễn (%)' },
                    ].map((ax) => (
                      <label key={ax.k} className="block text-[11px] font-mono text-[#52525B]">
                        {ax.label}
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={ivW[ax.k]}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              rubrics: {
                                ...prev.rubrics,
                                [level]: {
                                  ...prev.rubrics[level],
                                  interviewWeights: {
                                    ...prev.rubrics[level].interviewWeights,
                                    [ax.k]: Number(e.target.value),
                                  },
                                },
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] bg-white px-2 py-1 text-xs text-[#09090B]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}

            <button
              type="submit"
              className="rounded-[2px] bg-[#059669] px-5 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
            >
              Lưu bảng trọng số & tăng phiên bản Rubric
            </button>
          </form>
        </section>
      )}
    </main>
  );
}
