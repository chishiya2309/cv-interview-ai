// Layout-matched Loading Skeletons adhering to DESIGN.md (sharp 2px radius, #E4E4E7 / #F4F4F5)

export function InterviewRoomSkeleton() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6" aria-busy="true" aria-label="Đang tải phòng phỏng vấn">
      <div className="border-b border-[#E4E4E7] pb-4">
        <div className="h-3.5 w-36 animate-pulse rounded-[2px] bg-[#E4E4E7]" />
        <div className="mt-2 h-7 w-72 animate-pulse rounded-[2px] bg-[#E4E4E7]" />
      </div>
      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 rounded-[2px] border border-[#E4E4E7] bg-white p-4 lg:col-span-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-[2px] bg-[#F4F4F5]" />
          ))}
        </div>
        <div className="flex flex-col justify-between rounded-[2px] border border-[#E4E4E7] bg-white p-5 lg:col-span-8">
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-[2px] bg-[#F4F4F5]" />
            <div className="ml-10 h-20 animate-pulse rounded-[2px] bg-[#E4E4E7]" />
          </div>
          <div className="mt-8 h-28 animate-pulse rounded-[2px] bg-[#F4F4F5]" />
        </div>
      </div>
    </main>
  );
}

export function ScorecardSkeleton() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6" aria-busy="true" aria-label="Đang tải Scorecard">
      <div className="flex items-start justify-between border-b border-[#E4E4E7] pb-6">
        <div className="space-y-2">
          <div className="h-3.5 w-48 animate-pulse rounded-[2px] bg-[#E4E4E7]" />
          <div className="h-8 w-80 animate-pulse rounded-[2px] bg-[#E4E4E7]" />
        </div>
        <div className="h-20 w-36 animate-pulse rounded-[2px] bg-[#E4E4E7]" />
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-52 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white lg:col-span-4" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-8">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
          ))}
        </div>
      </div>
      <div className="mt-6 space-y-3">
        {[1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
        ))}
      </div>
    </main>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="mt-6 space-y-6" aria-busy="true" aria-label="Đang tải bảng thống kê">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white p-4">
            <div className="h-3 w-24 rounded-[2px] bg-[#E4E4E7]" />
            <div className="mt-3 h-7 w-16 rounded-[2px] bg-[#F4F4F5]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
        <div className="h-64 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
      </div>
      <div className="h-44 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white" />
    </div>
  );
}
