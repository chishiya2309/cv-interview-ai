import { useEffect, useState } from 'react';
import { ShieldCheck } from '@phosphor-icons/react';
import { axiosClient, extractApiError } from '../api/axiosClient.js';

export function AdminPlaceholderPage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    axiosClient
      .get('/admin/health')
      .then((res) => setHealth(res.data.data))
      .catch((err) => setError(extractApiError(err).message));
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="rounded-[2px] border border-[#09090B] bg-white p-6">
        <div className="flex items-center gap-2 text-[#059669]">
          <ShieldCheck size={22} weight="fill" />
          <span className="font-mono text-xs font-bold uppercase">
            ADMIN RBAC VERIFIED (ZERO-PII)
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-[#09090B]">
          Bảng điều khiển Quản trị Hệ thống
        </h1>
        <p className="mt-2 text-sm text-[#52525B]">
          Phân hệ Quản trị Quota, Cấu hình trọng số Rubric động và AI Observability (Zero-PII) sẽ được mở rộng đầy đủ ở Tuần 2–3. Hiện tại middleware phân quyền RBAC đã hoạt động.
        </p>

        {error && (
          <div className="mt-4 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        {health && (
          <pre className="mt-4 overflow-x-auto rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4 font-mono text-xs text-[#09090B]">
            {JSON.stringify(health, null, 2)}
          </pre>
        )}
      </div>
    </main>
  );
}
