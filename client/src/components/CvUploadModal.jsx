import { useEffect, useRef, useState } from 'react';
import {
  ArrowClockwise,
  FilePdf,
  TextAlignLeft,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { parseCvPdfApi, parseCvTextApi } from '../api/cv.api.js';
import { extractApiError } from '../api/axiosClient.js';
import { AiProcessingOverlay } from './AiProcessingOverlay.jsx';

const MAX_BYTES = 5 * 1024 * 1024; // 5MB (EC-PDF-02)

export function CvUploadModal({ isOpen, workspaceId, onClose, onParsed }) {
  const [tab, setTab] = useState('pdf'); // 'pdf' | 'text'
  const [selectedFile, setSelectedFile] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !isProcessing) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isProcessing, onClose]);

  if (!isOpen) return null;

  const validateAndPickFile = (file) => {
    setError(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError({
        code: 'INVALID_EXTENSION',
        message: 'Chỉ hỗ trợ tệp định dạng .pdf. Bạn có thể xuất lại PDF hoặc chuyển sang tab "Dán văn bản CV".',
      });
      return;
    }
    if (file.size > MAX_BYTES) {
      setError({
        code: 'FILE_TOO_LARGE',
        message: `Tệp "${file.name}" nặng ${(file.size / 1024 / 1024).toFixed(1)}MB, vượt quá giới hạn tối đa 5MB.`,
      });
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    setError(null);

    if (tab === 'pdf' && !selectedFile) {
      setError({ code: 'VALIDATION_ERROR', message: 'Vui lòng chọn tệp PDF CV của bạn.' });
      return;
    }
    if (tab === 'text') {
      const len = pastedText.trim().length;
      if (len < 300 || len > 20000) {
        setError({
          code: 'VALIDATION_ERROR',
          message: 'Nội dung CV dán trực tiếp cần từ 300 đến 20.000 ký tự.',
        });
        return;
      }
    }

    setIsProcessing(true);
    try {
      const result =
        tab === 'pdf'
          ? await parseCvPdfApi(workspaceId, selectedFile)
          : await parseCvTextApi(workspaceId, pastedText.trim());
      onParsed(result);
    } catch (err) {
      // Keep selectedFile & pastedText intact so user can retry in 1 click (EC-PDF-10)
      setError(extractApiError(err));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cv-upload-title"
    >
      {isProcessing ? (
        <AiProcessingOverlay mode="parse" />
      ) : null}
      <div className="w-full max-w-xl rounded-[2px] border border-[#09090B] bg-white">
        <div className="flex items-center justify-between border-b border-[#E4E4E7] px-6 py-4">
          <div>
            <h2 id="cv-upload-title" className="text-lg font-bold text-[#09090B]">
              Tải lên hoặc Dán CV mới
            </h2>
            <p className="text-xs text-[#52525B]">
              Bước 1 (Bóc tách nháp) chưa trừ lượt phân tích CV–JD.
            </p>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-[2px] p-1 text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#09090B] disabled:opacity-40"
          >
            <X size={20} />
          </button>
        </div>

        <div className="border-b border-[#E4E4E7] px-6 pt-3">
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                setTab('pdf');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                tab === 'pdf'
                  ? 'border-[#059669] text-[#09090B]'
                  : 'border-transparent text-[#52525B] hover:text-[#09090B]'
              }`}
            >
              <FilePdf size={16} />
              <span>Tải tệp PDF</span>
            </button>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                setTab('text');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                tab === 'text'
                  ? 'border-[#059669] text-[#09090B]'
                  : 'border-transparent text-[#52525B] hover:text-[#09090B]'
              }`}
            >
              <TextAlignLeft size={16} />
              <span>Dán văn bản CV</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-3.5 text-sm text-[#DC2626]">
              <div className="flex items-start gap-2">
                <WarningCircle size={18} className="mt-0.5 shrink-0" />
                <div className="space-y-1.5">
                  <p>{error.message}</p>
                  {error.details?.reason && (
                    <p className="text-xs text-[#991B1B]">Chi tiết: {error.details.reason}</p>
                  )}
                  {['AI_TIMEOUT', 'AI_PROVIDER_ERROR', 'NETWORK_ERROR'].includes(error.code) && (
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleSubmit()}
                      className="inline-flex items-center gap-1 rounded-[2px] border border-[#DC2626] bg-white px-2.5 py-1 text-xs font-semibold text-[#DC2626] hover:bg-[#DC2626] hover:text-white disabled:opacity-50"
                    >
                      <ArrowClockwise size={13} />
                      <span>Thử lại ngay</span>
                    </button>
                  )}
                  {tab === 'pdf' &&
                    ['INVALID_FILE_SIGNATURE', 'PDF_ENCRYPTED', 'PDF_CORRUPTED'].includes(
                      error.code
                    ) && (
                      <button
                        type="button"
                        onClick={() => {
                          setTab('text');
                          setError(null);
                        }}
                        className="font-semibold underline"
                      >
                        Chuyển sang tab Dán văn bản CV
                      </button>
                    )}
                </div>
              </div>
            </div>
          )}

          {tab === 'pdf' ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!isProcessing) validateAndPickFile(e.dataTransfer.files?.[0]);
              }}
              className="rounded-[2px] border border-dashed border-[#A1A1AA] bg-[#FAFAFA] p-8 text-center"
            >
              <UploadSimple size={30} className="mx-auto text-[#09090B]" />
              <p className="mt-3 text-sm font-semibold text-[#09090B]">
                {selectedFile ? selectedFile.name : 'Kéo thả tệp PDF vào đây hoặc chọn từ máy'}
              </p>
              <p className="mt-1 font-mono text-xs text-[#52525B]">
                PDF tối đa 5MB và 5 trang · Tự động dùng Vision AI cho CV Canva / ảnh scan
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => validateAndPickFile(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 rounded-[2px] border border-[#09090B] bg-white px-4 py-1.5 text-xs font-semibold text-[#09090B] hover:bg-[#09090B] hover:text-white disabled:opacity-50"
              >
                {selectedFile ? 'Chọn tệp khác' : 'Chọn tệp PDF'}
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="cv-pasted-text"
                  className="block text-sm font-medium text-[#09090B]"
                >
                  Nội dung CV dạng văn bản
                </label>
                <span className="font-mono text-xs text-[#52525B]">
                  {pastedText.trim().length} / 20.000 ký tự
                </span>
              </div>
              <textarea
                id="cv-pasted-text"
                rows={9}
                disabled={isProcessing}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Dán toàn bộ nội dung CV của bạn (Mục tiêu, Kỹ năng, Dự án, Kinh nghiệm, Học vấn — tối thiểu 300 ký tự)..."
                className="w-full rounded-[2px] border border-[#D4D4D8] bg-white px-3 py-2 text-sm text-[#09090B] focus:border-[#059669] focus:outline-none"
              />
            </div>
          )}

          {isProcessing && (
            <div className="rounded-[2px] border border-[#059669] bg-[#ECFDF5] p-3 text-xs text-[#047857]">
              <p className="font-semibold">
                Đang kiểm tra tệp và bóc tách cấu trúc CV...
              </p>
              <p className="mt-0.5">
                Nếu phát hiện CV dạng ảnh (Canva) hoặc lỗi font, hệ thống sẽ tự chuyển sang chế độ đọc hình ảnh Vision AI (mất thêm vài giây).
              </p>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E4E4E7] pt-4">
            <button
              type="button"
              disabled={isProcessing}
              onClick={onClose}
              className="rounded-[2px] border border-[#E4E4E7] bg-white px-4 py-2 text-sm font-medium text-[#09090B] hover:border-[#09090B] disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isProcessing}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-5 py-2 text-sm font-semibold text-white hover:bg-[#047857] active:scale-[0.98] disabled:opacity-60"
            >
              {error && <ArrowClockwise size={15} />}
              <span>
                {isProcessing ? 'Đang bóc tách...' : error ? 'Thử lại' : 'Bóc tách CV'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
