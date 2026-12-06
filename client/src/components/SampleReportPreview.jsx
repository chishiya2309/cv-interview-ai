import { useState } from 'react';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import {
  STATIC_SAMPLE_CV_REPORT,
  STATIC_SAMPLE_SCORECARD,
} from '../data/staticSampleReport.js';

export function SampleReportPreview() {
  const [activeTab, setActiveTab] = useState('cv');

  return (
    <div className="rounded-[2px] border border-[#09090B] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#059669]" />
          <span className="font-mono text-xs font-medium text-[#09090B]">
            BÁO CÁO MẪU TĨNH (KHÔNG TỐN QUOTA)
          </span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('cv')}
            className={`rounded-[2px] px-3 py-1 font-mono text-xs font-medium transition-colors ${
              activeTab === 'cv'
                ? 'bg-[#09090B] text-white'
                : 'border border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            CV–JD Gap
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('interview')}
            className={`rounded-[2px] px-3 py-1 font-mono text-xs font-medium transition-colors ${
              activeTab === 'interview'
                ? 'bg-[#09090B] text-white'
                : 'border border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#09090B]'
            }`}
          >
            Scorecard 3 trục
          </button>
        </div>
      </div>

      {activeTab === 'cv' ? (
        <div className="p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E4E4E7] pb-4">
            <div>
              <p className="font-mono text-xs text-[#52525B]">
                {STATIC_SAMPLE_CV_REPORT.targetLevel} · v{STATIC_SAMPLE_CV_REPORT.versionNumber} · Rubric v{STATIC_SAMPLE_CV_REPORT.rubricVersion}
              </p>
              <h3 className="mt-1 text-base font-bold text-[#09090B]">
                {STATIC_SAMPLE_CV_REPORT.workspaceTitle}
              </h3>
            </div>
            <div className="text-right">
              <div className="font-mono text-3xl font-bold text-[#059669]">
                {STATIC_SAMPLE_CV_REPORT.totalScore}
                <span className="text-sm font-normal text-[#52525B]">/100</span>
              </div>
              <p className="font-mono text-xs text-[#059669]">
                +{(STATIC_SAMPLE_CV_REPORT.totalScore - STATIC_SAMPLE_CV_REPORT.previousScore).toFixed(1)} so với v1
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {STATIC_SAMPLE_CV_REPORT.criteriaScores.map((c) => (
              <div
                key={c.code}
                className="flex items-start justify-between gap-3 border-b border-[#F4F4F5] pb-2 last:border-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#09090B]">
                      {c.code}
                    </span>
                    <span className="text-sm font-medium text-[#09090B]">
                      {c.label}
                    </span>
                    <span className="font-mono text-xs text-[#52525B]">
                      ({c.weight})
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#52525B]">{c.evidence}</p>
                </div>
                <span className="shrink-0 rounded-[2px] bg-[#ECFDF5] px-2 py-0.5 font-mono text-xs font-semibold text-[#047857]">
                  {c.score}/5
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3.5">
            <p className="font-mono text-xs font-semibold text-[#09090B]">
              GỢI Ý VIẾT LẠI XYZ/STAR (CHỐNG ẢO GIÁC SỐ LIỆU)
            </p>
            <p className="mt-1.5 text-xs text-[#52525B] line-through">
              {STATIC_SAMPLE_CV_REPORT.rewriteSample.before}
            </p>
            <p className="mt-1 text-xs font-medium text-[#09090B]">
              {STATIC_SAMPLE_CV_REPORT.rewriteSample.after}
            </p>
          </div>
        </div>
      ) : (
        <div className="p-5">
          <div className="flex items-baseline justify-between border-b border-[#E4E4E7] pb-4">
            <div>
              <p className="font-mono text-xs text-[#52525B]">
                {STATIC_SAMPLE_SCORECARD.targetLevel} · {STATIC_SAMPLE_SCORECARD.completedTopics}
              </p>
              <h3 className="mt-1 text-base font-bold text-[#09090B]">
                Bảng điểm Phỏng vấn Giả lập
              </h3>
            </div>
            <div className="font-mono text-3xl font-bold text-[#059669]">
              {STATIC_SAMPLE_SCORECARD.totalScore}
              <span className="text-sm font-normal text-[#52525B]">/100</span>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {STATIC_SAMPLE_SCORECARD.axes.map((axis) => (
              <div key={axis.name} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#09090B]">
                    {axis.name}{' '}
                    <span className="font-mono text-xs text-[#52525B]">
                      ({axis.weight})
                    </span>
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#09090B]">
                    {axis.score.toFixed(1)}/5.0
                  </span>
                </div>
                <div className="h-2 w-full bg-[#E4E4E7]">
                  <div
                    className="h-full bg-[#059669]"
                    style={{ width: `${(axis.score / 5) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                <CheckCircle size={15} weight="fill" />
                <span>Kỹ năng khớp JD</span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-[#52525B]">
                {STATIC_SAMPLE_CV_REPORT.matchedSkills.join(' · ')}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FEF2F2] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#DC2626]">
                <WarningCircle size={15} weight="fill" />
                <span>Chủ đề cần ôn thêm</span>
              </div>
              <ul className="mt-1.5 space-y-0.5 font-mono text-xs text-[#52525B]">
                {STATIC_SAMPLE_SCORECARD.weakTopics.map((t) => (
                  <li key={t.tag}>
                    {t.tag}: {t.avg}/100
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
