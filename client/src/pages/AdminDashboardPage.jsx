import { useEffect, useState } from 'react';
import {
  ArrowsClockwise,
  ChartBar,
  CheckCircle,
  DownloadSimple,
  FileText,
  LockSimple,
  LockSimpleOpen,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash,
  Users,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  createAdminSampleJdApi,
  deleteAdminSampleJdApi,
  getAdminConfigApi,
  getAdminObservabilityApi,
  getAdminSampleJdsApi,
  getAdminUsersApi,
  updateAdminQuotasApi,
  updateAdminRubricsApi,
  updateAdminSampleJdApi,
  updateAdminUserQuotaApi,
  updateAdminUserStatusApi,
} from '../api/admin.api.js';
import { extractApiError } from '../api/axiosClient.js';
import { DashboardSkeleton } from '../components/PageSkeleton.jsx';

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

const CV_CRITERIA_META = [
  { code: 'C1', short: 'C1: Công nghệ' },
  { code: 'C2', short: 'C2: Dự án' },
  { code: 'C3', short: 'C3: Định lượng' },
  { code: 'C4', short: 'C4: Học thuật' },
  { code: 'C5', short: 'C5: ATS' },
];

const DEFAULT_RUBRICS = {
  Intern: {
    cvWeights: { C1: 25, C2: 30, C3: 10, C4: 20, C5: 15 },
    interviewWeights: { technical: 45, structure: 30, practical: 25 },
  },
  Fresher: {
    cvWeights: { C1: 30, C2: 30, C3: 15, C4: 15, C5: 10 },
    interviewWeights: { technical: 45, structure: 25, practical: 30 },
  },
  Junior: {
    cvWeights: { C1: 30, C2: 35, C3: 20, C4: 5, C5: 10 },
    interviewWeights: { technical: 40, structure: 20, practical: 40 },
  },
};

const SAMPLE_CV_BARS = { C1: 3, C2: 4, C3: 2, C4: 4, C5: 4 };

function simulateCvScore(cvWeights) {
  const raw =
    (SAMPLE_CV_BARS.C1 / 5) * (cvWeights.C1 || 0) +
    (SAMPLE_CV_BARS.C2 / 5) * (cvWeights.C2 || 0) +
    (SAMPLE_CV_BARS.C3 / 5) * (cvWeights.C3 || 0) +
    (SAMPLE_CV_BARS.C4 / 5) * (cvWeights.C4 || 0) +
    (SAMPLE_CV_BARS.C5 / 5) * (cvWeights.C5 || 0);
  return Math.round(raw * 10) / 10;
}

function formatSumBadge(sum) {
  if (sum === 100) return { text: '100% (Hợp lệ)', cls: 'text-[#059669]' };
  if (sum < 100) return { text: `${sum}% (Thiếu ${100 - sum}%)`, cls: 'text-[#DC2626]' };
  return { text: `${sum}% (Thừa ${sum - 100}%)`, cls: 'text-[#DC2626]' };
}

function formatNumber(n) {
  return new Intl.NumberFormat('vi-VN').format(n || 0);
}

export function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState('observability');
  const [range, setRange] = useState('7d');
  const [obs, setObs] = useState(null);
  const [usersData, setUsersData] = useState({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } });
  const [userSearch, setUserSearch] = useState('');
  const [appliedUserSearch, setAppliedUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [config, setConfig] = useState(null);
  const [sampleJds, setSampleJds] = useState([]);
  const [newJd, setNewJd] = useState({
    title: '',
    roleCategory: 'Backend',
    targetLevel: 'Intern',
    jdText: '',
  });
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

  const loadUsers = async ({
    search = userSearch,
    status = userStatusFilter,
    page = userPage,
  } = {}) => {
    setIsLoading(true);
    try {
      const data = await getAdminUsersApi({ search, status, page, limit: 15 });
      setUsersData(data);
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportObservabilityJson = () => {
    if (!obs) return;
    const blob = new Blob([JSON.stringify(obs, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-observability-${range}.json`;
    a.click();
    URL.revokeObjectURL(url);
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
      getAdminUsersApi({ search: appliedUserSearch, status: userStatusFilter, page: userPage, limit: 15 })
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
    } else if (activeTab === 'sampleJds') {
      getAdminSampleJdsApi()
        .then((items) => {
          if (active) setSampleJds(items);
        })
        .catch((err) => {
          if (active) setBanner({ type: 'error', text: extractApiError(err).message });
        });
    }
    return () => {
      active = false;
    };
  }, [activeTab, range, appliedUserSearch, userStatusFilter, userPage]);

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
      await loadUsers({ search: userSearch, status: userStatusFilter, page: userPage });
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
      await loadUsers({ search: userSearch, status: userStatusFilter, page: userPage });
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
    const confirmed = window.confirm(
      `Lưu bảng trọng số mới (tăng lên Rubric v${config.rubricVersion + 1})? Lưu ý: Chỉ áp dụng cho các lượt chấm mới, KHÔNG làm thay đổi điểm lịch sử đã chấm.`
    );
    if (!confirmed) return;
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

  const handleResetDefaultRubrics = () => {
    setConfig((prev) =>
      prev
        ? {
            ...prev,
            rubrics: JSON.parse(JSON.stringify(DEFAULT_RUBRICS)),
          }
        : prev
    );
    setBanner({
      type: 'success',
      text: 'Đã nạp lại bộ trọng số mặc định chuẩn (chưa lưu lên máy chủ).',
    });
  };

  const handleCreateSampleJd = async (e) => {
    e.preventDefault();
    try {
      const created = await createAdminSampleJdApi(newJd);
      setSampleJds((prev) => [created, ...prev]);
      setNewJd({ title: '', roleCategory: 'Backend', targetLevel: 'Intern', jdText: '' });
      setBanner({ type: 'success', text: `Đã thêm JD mẫu "${created.title}".` });
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    }
  };

  const handleToggleSampleJd = async (jd) => {
    try {
      const updated = await updateAdminSampleJdApi(jd.id, { isActive: !jd.isActive });
      setSampleJds((prev) => prev.map((item) => (item.id === jd.id ? updated : item)));
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    }
  };

  const handleDeleteSampleJd = async (jd) => {
    if (!window.confirm(`Xóa JD mẫu "${jd.title}"?`)) return;
    try {
      await deleteAdminSampleJdApi(jd.id);
      setSampleJds((prev) => prev.filter((item) => item.id !== jd.id));
      setBanner({ type: 'success', text: `Đã xóa JD mẫu "${jd.title}".` });
    } catch (err) {
      setBanner({ type: 'error', text: extractApiError(err).message });
    }
  };

  const allRubricsValid = config
    ? (['Intern', 'Fresher', 'Junior']).every((lvl) => {
        const cv = config.rubrics[lvl].cvWeights;
        const iv = config.rubrics[lvl].interviewWeights;
        return (
          cv.C1 + cv.C2 + cv.C3 + cv.C4 + cv.C5 === 100 &&
          iv.technical + iv.structure + iv.practical === 100
        );
      })
    : false;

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
            { id: 'sampleJds', label: 'JD mẫu CNTT', icon: FileText },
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

            <div className="flex items-center gap-2">
              {obs && (
                <button
                  type="button"
                  onClick={handleExportObservabilityJson}
                  className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
                >
                  <DownloadSimple size={14} />
                  <span>Xuất JSON (Zero-PII)</span>
                </button>
              )}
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
            <DashboardSkeleton />
          )}
        </section>
      )}

      {/* TAB 2: USERS & QUOTA */}
      {activeTab === 'users' && (
        <section className="mt-6 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setUserPage(1);
              setAppliedUserSearch(userSearch);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Tìm theo email hoặc họ tên..."
              className="w-full max-w-sm rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-xs focus:border-[#059669] focus:outline-none"
            />
            <select
              aria-label="Lọc trạng thái tài khoản"
              value={userStatusFilter}
              onChange={(e) => {
                setUserStatusFilter(e.target.value);
                setUserPage(1);
              }}
              className="rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-xs text-[#09090B] focus:border-[#059669] focus:outline-none"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="active">Đang hoạt động</option>
              <option value="locked">Đã khóa</option>
            </select>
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
                {usersData.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-xs text-[#52525B]">
                      <p className="font-semibold text-[#09090B]">
                        Không tìm thấy tài khoản nào khớp bộ lọc.
                      </p>
                      {(appliedUserSearch || userStatusFilter) && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserSearch('');
                            setAppliedUserSearch('');
                            setUserStatusFilter('');
                            setUserPage(1);
                          }}
                          className="mt-2 font-mono text-xs font-semibold text-[#059669] hover:underline"
                        >
                          Xóa bộ lọc để xem tất cả →
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  usersData.items.map((u) => (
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
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
            <span className="font-mono">
              Tổng: <strong>{usersData.pagination?.total || 0}</strong> tài khoản · Trang{' '}
              <strong>{usersData.pagination?.page || 1}</strong>/
              {usersData.pagination?.totalPages || 1}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={userPage <= 1}
                onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                className="rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-1.5 font-semibold text-[#09090B] hover:border-[#09090B] disabled:opacity-40"
              >
                ← Trang trước
              </button>
              <button
                type="button"
                disabled={userPage >= (usersData.pagination?.totalPages || 1)}
                onClick={() => setUserPage((p) => p + 1)}
                className="rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-1.5 font-semibold text-[#09090B] hover:border-[#09090B] disabled:opacity-40"
              >
                Trang sau →
              </button>
            </div>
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-mono text-xs font-bold text-[#09090B]">
                  BẢNG TRỌNG SỐ RUBRIC (HIỆN HÀNH: v{config.rubricVersion})
                </h2>
                <p className="mt-0.5 text-[11px] text-[#52525B]">
                  Quy tắc bất biến (CF-04): Trọng số mới chỉ áp dụng cho lượt chấm tiếp theo, không làm lệch điểm lịch sử.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleResetDefaultRubrics}
                  className="font-mono text-[11px] font-semibold text-[#059669] hover:underline"
                >
                  Khôi phục mặc định
                </button>
                <button
                  type="button"
                  onClick={loadConfig}
                  className="font-mono text-[11px] text-[#52525B] underline"
                >
                  Tải lại
                </button>
              </div>
            </div>

            {(['Intern', 'Fresher', 'Junior']).map((level) => {
              const cvW = config.rubrics[level].cvWeights;
              const ivW = config.rubrics[level].interviewWeights;
              const cvSum = cvW.C1 + cvW.C2 + cvW.C3 + cvW.C4 + cvW.C5;
              const ivSum = ivW.technical + ivW.structure + ivW.practical;
              const cvBadge = formatSumBadge(cvSum);
              const ivBadge = formatSumBadge(ivSum);
              const previewScore = simulateCvScore(cvW);

              return (
                <div
                  key={level}
                  className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-[2px] bg-[#09090B] px-2 py-0.5 font-mono text-xs font-semibold text-white">
                        {level}
                      </span>
                      <span className="rounded-[2px] border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-mono text-[11px] text-[#047857]">
                        Mô phỏng CV mẫu (3/4/2/4/4): <strong>{previewScore}/100</strong>
                      </span>
                    </div>
                    <span className="font-mono text-[11px]">
                      CV: <strong className={cvBadge.cls}>{cvBadge.text}</strong> · PV:{' '}
                      <strong className={ivBadge.cls}>{ivBadge.text}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {CV_CRITERIA_META.map((c) => (
                      <label key={c.code} className="block text-[11px] font-mono text-[#52525B]">
                        {c.short}
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={cvW[c.code]}
                          onChange={(e) =>
                            setConfig((prev) => ({
                              ...prev,
                              rubrics: {
                                ...prev.rubrics,
                                [level]: {
                                  ...prev.rubrics[level],
                                  cvWeights: {
                                    ...prev.rubrics[level].cvWeights,
                                    [c.code]: Number(e.target.value),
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

            <div className="flex flex-wrap items-center justify-between gap-3">
              {!allRubricsValid && (
                <p className="text-xs font-semibold text-[#DC2626]">
                  Tất cả tổng trọng số CV và Phỏng vấn của cả 3 cấp độ phải bằng đúng 100% trước khi lưu.
                </p>
              )}
              <button
                type="submit"
                disabled={!allRubricsValid}
                className="rounded-[2px] bg-[#059669] px-5 py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Lưu bảng trọng số &amp; tăng lên Rubric v{config.rubricVersion + 1}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* TAB 4: SAMPLE JDs CRUD */}
      {activeTab === 'sampleJds' && (
        <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateSampleJd}
            className="space-y-3 rounded-[2px] border border-[#E4E4E7] bg-white p-5 lg:col-span-5"
          >
            <h2 className="font-mono text-xs font-bold text-[#09090B]">
              THÊM JD MẪU CNTT MỚI
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#52525B]">Tiêu đề JD mẫu</label>
              <input
                type="text"
                required
                minLength={5}
                value={newJd.title}
                onChange={(e) => setNewJd((p) => ({ ...p, title: e.target.value }))}
                placeholder="VD: Frontend Intern (React / TypeScript)"
                className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] px-3 py-1.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#52525B]">Mảng CNTT</label>
                <select
                  value={newJd.roleCategory}
                  onChange={(e) => setNewJd((p) => ({ ...p, roleCategory: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {['Backend', 'Frontend', 'Fullstack', 'Mobile', 'QA'].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B]">Cấp độ</label>
                <select
                  value={newJd.targetLevel}
                  onChange={(e) => setNewJd((p) => ({ ...p, targetLevel: e.target.value }))}
                  className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-xs"
                >
                  {['Intern', 'Fresher', 'Junior'].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label className="font-medium text-[#52525B]">Nội dung JD (≥ 100 ký tự)</label>
                <span className="font-mono text-[11px] text-[#71717A]">
                  {newJd.jdText.trim().length}/15000
                </span>
              </div>
              <textarea
                rows={6}
                required
                minLength={100}
                value={newJd.jdText}
                onChange={(e) => setNewJd((p) => ({ ...p, jdText: e.target.value }))}
                placeholder="Mô tả yêu cầu công nghệ, trách nhiệm công việc và điểm cộng..."
                className="mt-1 w-full rounded-[2px] border border-[#D4D4D8] p-2.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={newJd.jdText.trim().length < 100 || newJd.title.trim().length < 5}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[2px] bg-[#059669] py-2 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-45"
            >
              <Plus size={14} weight="bold" />
              <span>Thêm JD mẫu</span>
            </button>
          </form>

          <div className="space-y-3 lg:col-span-7">
            <h2 className="font-mono text-xs font-bold text-[#09090B]">
              DANH SÁCH JD MẪU HIỆN CÓ ({sampleJds.length})
            </h2>
            {sampleJds.length === 0 && (
              <div className="rounded-[2px] border border-dashed border-[#D4D4D8] bg-white px-5 py-10 text-center text-xs text-[#52525B]">
                Chưa có JD mẫu nào. Hãy thêm JD mẫu CNTT đầu tiên ở biểu mẫu bên trái.
              </div>
            )}
            {sampleJds.map((jd) => (
              <article
                key={jd.id}
                className="rounded-[2px] border border-[#E4E4E7] bg-white p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-[2px] bg-[#09090B] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                        {jd.targetLevel}
                      </span>
                      <span className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] px-2 py-0.5 font-mono text-[10px] text-[#52525B]">
                        {jd.roleCategory}
                      </span>
                      <span
                        className={`rounded-[2px] px-2 py-0.5 font-mono text-[10px] font-semibold ${
                          jd.isActive
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#F4F4F5] text-[#71717A]'
                        }`}
                      >
                        {jd.isActive ? 'ĐANG HIỂN THỊ' : 'ĐÃ ẨN'}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-[#09090B]">{jd.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-[#52525B]">{jd.jdText}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleSampleJd(jd)}
                      className="rounded-[2px] border border-[#E4E4E7] px-2.5 py-1 text-[11px] font-semibold text-[#09090B] hover:border-[#09090B]"
                    >
                      {jd.isActive ? 'Ẩn' : 'Hiện'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSampleJd(jd)}
                      aria-label={`Xóa JD mẫu ${jd.title}`}
                      className="rounded-[2px] border border-[#E4E4E7] p-1.5 text-[#52525B] hover:border-[#DC2626] hover:text-[#DC2626]"
                    >
                      <Trash size={13} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
