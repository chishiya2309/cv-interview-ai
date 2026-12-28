import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CaretDown,
  CaretUp,
  CheckCircle,
  Circle,
  FastForward,
  Lightbulb,
  ListBullets,
  Microphone,
  MicrophoneSlash,
  PaperPlaneTilt,
  SignOut,
  SpeakerHigh,
  SpeakerSlash,
  WarningCircle,
  WifiSlash,
} from '@phosphor-icons/react';
import {
  readInterviewDraft,
  useInterviewSession,
  writeInterviewDraft,
} from '../hooks/useInterviewSession.js';
import { useSpeechToText } from '../hooks/useSpeechToText.js';
import { useTextToSpeech } from '../hooks/useTextToSpeech.js';
import { analyzeSpeechDelivery } from '../utils/speechMetrics.js';
import {
  AiProcessingOverlay,
  BitThinkingBubble,
} from '../components/AiProcessingOverlay.jsx';
import { InterviewRoomSkeleton } from '../components/PageSkeleton.jsx';
import { useAuth } from '../context/useAuth.js';

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function TypewriterQuestion({ text, shouldAnimate }) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const activeAnim = shouldAnimate && !prefersReduced;
  const [visibleLen, setVisibleLen] = useState(() => (activeAnim ? 0 : text.length));

  useEffect(() => {
    if (!activeAnim) return undefined;
    const timer = setInterval(() => {
      setVisibleLen((prev) => {
        if (prev >= text.length) {
          clearInterval(timer);
          return text.length;
        }
        return Math.min(text.length, prev + 3);
      });
    }, 18);
    return () => clearInterval(timer);
  }, [activeAnim, text]);

  const isStreaming = activeAnim && visibleLen < text.length;

  return (
    <div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#09090B]">
        {activeAnim ? text.slice(0, visibleLen) : text}
        {isStreaming && (
          <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-[#059669] align-middle" />
        )}
      </p>
      {isStreaming && (
        <button
          type="button"
          onClick={() => setVisibleLen(text.length)}
          className="mt-1 font-mono text-[11px] font-semibold text-[#059669] hover:underline"
        >
          Hiện toàn bộ câu hỏi →
        </button>
      )}
    </div>
  );
}

export function InterviewRoomPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const {
    session,
    isLoading,
    isSubmitting,
    isScoring,
    error,
    notice,
    wasResumed,
    isOnline,
    dismissResumeBanner,
    clearError,
    reload,
    submitAction,
    endSession,
  } = useInterviewSession(sessionId);

  const [answerText, setAnswerText] = useState(() =>
    sessionId ? readInterviewDraft(sessionId, 0) : ''
  );
  const [speechLang, setSpeechLang] = useState('vi-VN');
  const [usedVoice, setUsedVoice] = useState(false);
  const [recordedVoiceSeconds, setRecordedVoiceSeconds] = useState(0);
  const [starGuideOpen, setStarGuideOpen] = useState(true);
  const [endModalOpen, setEndModalOpen] = useState(false);
  const [abandonedMessage, setAbandonedMessage] = useState(null);
  const [streamedTurnIndex, setStreamedTurnIndex] = useState(null);

  const feedEndRef = useRef(null);
  const lastLoadedTurnRef = useRef(null);

  const tts = useTextToSpeech();

  const {
    isSupported: speechSupported,
    isListening,
    interimText,
    elapsedSeconds,
    speechError,
    clearSpeechError,
    toggleListening,
    stopListening,
  } = useSpeechToText({
    lang: speechLang,
    onFinalTranscript: (chunk) => {
      setUsedVoice(true);
      setAnswerText((prev) => {
        const merged = prev ? `${prev.trim()} ${chunk}` : chunk;
        if (session) {
          writeInterviewDraft(sessionId, session.currentTurnIndex, merged);
        }
        return merged;
      });
    },
  });

  const currentTurnIdx = session?.currentTurnIndex ?? 0;

  // Restore saved localStorage draft when session loads or advances to a new turn
  useEffect(() => {
    if (!session || lastLoadedTurnRef.current === currentTurnIdx) return;
    lastLoadedTurnRef.current = currentTurnIdx;
    const saved = readInterviewDraft(sessionId, currentTurnIdx);
    if (saved) {
      queueMicrotask(() => setAnswerText(saved));
    }
  }, [session, sessionId, currentTurnIdx]);

  // Warn before accidentally closing tab if user has unsent answer text
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (answerText.trim().length > 0 && session?.isActive) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [answerText, session?.isActive]);

  // Auto-scroll to latest turn
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [session?.turns?.length, isSubmitting]);

  const handleAnswerChange = (nextVal) => {
    setAnswerText(nextVal);
    if (session) {
      writeInterviewDraft(sessionId, session.currentTurnIndex, nextVal);
    }
  };

  const handleToggleMic = () => {
    if (!isListening) {
      tts.stop(); // Never talk over the candidate while recording
    } else {
      setRecordedVoiceSeconds((prev) => prev + elapsedSeconds);
    }
    toggleListening();
  };

  const handleInsertStarTemplate = () => {
    const template = [
      'S (Tình huống): ',
      'T (Nhiệm vụ của tôi): ',
      'A (Hành động cụ thể tôi đã làm): ',
      'R (Kết quả đo lường được): ',
    ].join('\n');
    const nextVal = answerText.trim()
      ? `${answerText.trim()}\n\n${template}`
      : template;
    handleAnswerChange(nextVal);
  };

  const handleSendAnswer = async () => {
    const trimmed = answerText.trim();
    if (trimmed.length < 10) return;
    if (isListening) stopListening();
    tts.stop();

    const result = await submitAction({
      action: 'ANSWER',
      answerText: trimmed,
      inputMode: usedVoice ? 'voice_edited' : 'text',
    });

    if (result) {
      setAnswerText('');
      setUsedVoice(false);
      setRecordedVoiceSeconds(0);
      if (result.nextTurn) {
        setStreamedTurnIndex(result.nextTurn.turnIndex);
        if (tts.isEnabled && result.nextTurn.questionText) {
          tts.speak(result.nextTurn.questionText, 'vi-VN');
        }
      }
      if (result.sessionStatus === 'COMPLETED' && result.reportId) {
        await refreshProfile();
        navigate(`/interviews/${sessionId}/scorecard`, { replace: true });
      } else if (result.sessionStatus === 'ABANDONED') {
        await refreshProfile();
        setAbandonedMessage(result.abandonedSummary);
      }
    }
  };

  const handleRequestHint = async () => {
    if (isListening) stopListening();
    await submitAction({ action: 'HINT' });
  };

  const handleSkipQuestion = async () => {
    if (isListening) stopListening();
    tts.stop();
    const result = await submitAction({ action: 'SKIP' });
    if (result) {
      setAnswerText('');
      setUsedVoice(false);
      setRecordedVoiceSeconds(0);
      if (result.nextTurn) {
        setStreamedTurnIndex(result.nextTurn.turnIndex);
        if (tts.isEnabled && result.nextTurn.questionText) {
          tts.speak(result.nextTurn.questionText, 'vi-VN');
        }
      }
      if (result.sessionStatus === 'COMPLETED' && result.reportId) {
        await refreshProfile();
        navigate(`/interviews/${sessionId}/scorecard`, { replace: true });
      } else if (result.sessionStatus === 'ABANDONED') {
        await refreshProfile();
        setAbandonedMessage(result.abandonedSummary);
      }
    }
  };

  const handleConfirmEnd = async () => {
    setEndModalOpen(false);
    if (isListening) stopListening();
    tts.stop();
    const result = await endSession('USER_EARLY_EXIT');
    if (result) {
      await refreshProfile();
      if (result.sessionStatus === 'COMPLETED' && result.reportId) {
        navigate(`/interviews/${sessionId}/scorecard`, { replace: true });
      } else {
        setAbandonedMessage(result.abandonedSummary);
      }
    }
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSendAnswer();
    }
  };

  if (isLoading) {
    return <InterviewRoomSkeleton />;
  }

  if (!session) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] p-6 text-sm text-[#DC2626]">
          <p className="font-semibold">{error || 'Không tìm thấy phiên phỏng vấn.'}</p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={reload}
              className="rounded-[2px] border border-[#DC2626] px-3 py-1.5 text-xs font-semibold"
            >
              Thử lại
            </button>
            <Link
              to="/workspaces"
              className="rounded-[2px] bg-[#09090B] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Về danh sách vị trí
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const isActive = session.status === 'IN_PROGRESS' || session.status === 'PROCESSING_TURN';
  const canRequestHint = Boolean(session.topicControls?.canRequestHint);
  const remainingFollowUps = session.topicControls?.remainingFollowUps ?? 0;
  const answeredTopicsCount = session.answeredTopicsCount || 0;
  const totalVoiceSeconds = recordedVoiceSeconds + (isListening ? elapsedSeconds : 0);
  const speechMetrics =
    usedVoice || isListening
      ? analyzeSpeechDelivery(answerText, totalVoiceSeconds)
      : null;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <AiProcessingOverlay isOpen={isScoring} mode="interview_score" />

      {/* Top breadcrumb & header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4">
        <div>
          <Link
            to={`/workspaces/${session.workspaceId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#09090B]"
          >
            <ArrowLeft size={14} />
            <span>Quay lại {session.workspaceTitle || 'Workspace'}</span>
          </Link>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-[#09090B] sm:text-2xl">
            Phòng Phỏng vấn Kỹ thuật · {session.targetLevel}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tts.isSupported && (
            <button
              type="button"
              onClick={tts.toggleEnabled}
              title="Bật/tắt tự động đọc câu hỏi của AI bằng giọng nói"
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                tts.isEnabled
                  ? 'border-[#059669] bg-[#ECFDF5] text-[#047857]'
                  : 'border-[#E4E4E7] bg-white text-[#52525B] hover:border-[#09090B]'
              }`}
            >
              {tts.isEnabled ? <SpeakerHigh size={14} weight="fill" /> : <SpeakerSlash size={14} />}
              <span>{tts.isEnabled ? 'Đọc câu hỏi: Bật' : 'Đọc câu hỏi: Tắt'}</span>
            </button>
          )}

          <span className="rounded-[2px] border border-[#E4E4E7] bg-white px-2.5 py-1 font-mono text-xs text-[#52525B]">
            Lượt {session.turns?.length || 1}/{session.maxTurns || 15}
          </span>

          {session.status === 'COMPLETED' && session.reportId ? (
            <Link
              to={`/interviews/${sessionId}/scorecard`}
              className="rounded-[2px] bg-[#059669] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#047857]"
            >
              Xem Scorecard →
            </Link>
          ) : isActive ? (
            <button
              type="button"
              onClick={() => setEndModalOpen(true)}
              disabled={isSubmitting || isScoring}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-[#09090B] hover:border-[#DC2626] hover:text-[#DC2626] disabled:opacity-50"
            >
              <SignOut size={14} />
              <span>Kết thúc sớm</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="mt-4 flex items-center gap-2 rounded-[2px] border border-[#D97706] bg-[#FFFBEB] px-4 py-2.5 text-xs font-medium text-[#92400E]">
          <WifiSlash size={16} weight="bold" />
          <span>
            Thiết bị đang mất kết nối Internet. Bản nháp câu trả lời của bạn được tự động lưu trên trình duyệt — bạn có thể gửi lại ngay khi có mạng.
          </span>
        </div>
      )}

      {/* Auto-Resume Confirmation Banner */}
      {wasResumed && isActive && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[2px] border border-[#059669] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#047857]">
          <span>
            Đã tự động khôi phục phiên phỏng vấn tại <strong>Chủ đề {(session.currentTopicIndex || 0) + 1}</strong> ·{' '}
            <strong>Lượt {(session.currentTurnIndex || 0) + 1}</strong>
            {answerText.trim() ? ' (kèm bản nháp câu trả lời đang soạn dở).' : '.'}
          </span>
          <button
            type="button"
            onClick={dismissResumeBanner}
            className="font-mono text-[11px] underline"
          >
            Đã hiểu
          </button>
        </div>
      )}

      {/* Notices & errors */}
      {notice && (
        <div className="mt-4 rounded-[2px] border border-[#059669] bg-[#ECFDF5] px-4 py-2.5 text-xs font-medium text-[#047857]">
          {notice}
        </div>
      )}

      {error && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[2px] border border-[#DC2626] bg-[#FEF2F2] px-4 py-3 text-xs text-[#DC2626]">
          <span className="inline-flex items-center gap-2">
            <WarningCircle size={16} weight="bold" />
            <span>{error}</span>
          </span>
          <button type="button" onClick={clearError} className="font-mono underline">
            Đóng
          </button>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: 5-Topic Interview Plan & Controls */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] font-semibold tracking-wider text-[#52525B]">
                LỘ TRÌNH 5 CHỦ ĐỀ
              </p>
              <span className="font-mono text-xs font-semibold text-[#059669]">
                Đã trả lời: {answeredTopicsCount}/{session.totalTopicsCount}
              </span>
            </div>

            <ol className="mt-3 space-y-2">
              {(session.interviewPlan || []).map((topic) => {
                const isCurrent =
                  isActive && topic.topicIndex === session.currentTopicIndex;
                const isDone = topic.status === 'COMPLETED';
                const isSkipped = topic.status === 'SKIPPED';

                return (
                  <li
                    key={topic.topicIndex}
                    className={`rounded-[2px] border p-2.5 text-xs ${
                      isCurrent
                        ? 'border-[#059669] bg-[#ECFDF5]/60'
                        : 'border-[#E4E4E7] bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {isDone ? (
                        <CheckCircle
                          size={15}
                          weight="fill"
                          className="mt-0.5 shrink-0 text-[#059669]"
                        />
                      ) : (
                        <Circle
                          size={15}
                          weight={isCurrent ? 'fill' : 'regular'}
                          className={`mt-0.5 shrink-0 ${
                            isCurrent ? 'text-[#059669]' : 'text-[#A1A1AA]'
                          }`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`font-semibold leading-snug ${
                            isSkipped ? 'text-[#71717A] line-through' : 'text-[#09090B]'
                          }`}
                        >
                          {topic.topicIndex + 1}. {topic.topicName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-[2px] border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#52525B]">
                            {topic.topicTag}
                          </span>
                          {isCurrent && (
                            <span className="font-mono text-[10px] text-[#047857]">
                              Đào sâu còn: {remainingFollowUps}/2
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>

          {/* Collapsible STAR Quick Guide */}
          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4 text-xs">
            <button
              type="button"
              onClick={() => setStarGuideOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="font-mono text-[11px] font-semibold tracking-wider text-[#09090B]">
                KHUNG GỢI NHỚ STAR (TRÁNH LAN MAN)
              </span>
              {starGuideOpen ? (
                <CaretUp size={14} className="text-[#52525B]" />
              ) : (
                <CaretDown size={14} className="text-[#52525B]" />
              )}
            </button>

            {starGuideOpen && (
              <div className="mt-3 space-y-2 text-[#52525B]">
                {[
                  {
                    code: 'S',
                    title: 'Tình huống',
                    desc: 'Bối cảnh dự án/sự cố ngắn gọn (1–2 câu).',
                  },
                  {
                    code: 'T',
                    title: 'Nhiệm vụ',
                    desc: 'Mục tiêu & trách nhiệm trực tiếp của bạn.',
                  },
                  {
                    code: 'A',
                    title: 'Hành động',
                    desc: 'Bạn đã làm gì (dùng động từ mạnh: thiết kế, tối ưu, phối hợp, giải quyết).',
                  },
                  {
                    code: 'R',
                    title: 'Kết quả',
                    desc: 'Định lượng bằng số liệu, % cải thiện hoặc quy mô thực tế.',
                  },
                ].map((item) => (
                  <div key={item.code} className="flex items-start gap-2">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] bg-[#ECFDF5] font-mono text-[11px] font-bold text-[#059669]">
                      {item.code}
                    </span>
                    <p className="leading-relaxed">
                      <strong className="text-[#09090B]">{item.title}:</strong> {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[2px] border border-[#E4E4E7] bg-white p-4 text-xs text-[#52525B]">
            <p className="font-mono text-[11px] font-semibold tracking-wider text-[#09090B]">
              MẸO PHỎNG VẤN &amp; GIỌNG NÓI
            </p>
            <ul className="mt-2 space-y-1.5 leading-relaxed">
              <li>• Có thể chuyển nhanh <strong>vi-VN / en-US</strong> khi nói nhiều thuật ngữ tiếng Anh, rồi sửa lại chữ trong ô trước khi gửi.</li>
              <li>• Bản nháp câu trả lời được <strong>tự động lưu</strong> — lỡ bấm F5 sẽ tự khôi phục đúng vị trí đang làm.</li>
              <li>• Trả lời tối thiểu <strong>2 chủ đề</strong> để xuất Scorecard 3 trục.</li>
            </ul>
          </div>
        </aside>

        {/* Right: Chat Transcript & Composer */}
        <section className="flex flex-col rounded-[2px] border border-[#E4E4E7] bg-white lg:col-span-8">
          {/* Chat stream */}
          <div
            aria-live="polite"
            className="flex-1 space-y-4 overflow-y-auto p-5"
            style={{ maxHeight: '58vh', minHeight: '360px' }}
          >
            {(session.turns || []).map((turn) => {
              const topic = session.interviewPlan?.[turn.topicIndex];
              const animateThis = streamedTurnIndex === turn.turnIndex;
              return (
                <div key={turn.turnIndex} className="space-y-3">
                  {/* Interviewer Question */}
                  <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#09090B]">
                        NGƯỜI PHỎNG VẤN · CHỦ ĐỀ {turn.topicIndex + 1}
                        {turn.turnType === 'FOLLOW_UP' ? ' (ĐÀO SÂU)' : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {tts.isSupported && (
                          <button
                            type="button"
                            onClick={() => tts.speak(turn.questionText, 'vi-VN')}
                            title="Nghe đọc câu hỏi này"
                            className="inline-flex items-center gap-1 rounded-[2px] border border-[#E4E4E7] bg-white px-2 py-0.5 text-[10px] font-medium text-[#52525B] hover:border-[#09090B] hover:text-[#09090B]"
                          >
                            <SpeakerHigh size={12} />
                            <span>Nghe</span>
                          </button>
                        )}
                        {topic?.topicTag && (
                          <span className="rounded-[2px] border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[10px] text-[#52525B]">
                            {topic.topicTag}
                          </span>
                        )}
                      </div>
                    </div>

                    <TypewriterQuestion
                      key={`${turn.turnIndex}-${animateThis}`}
                      text={turn.questionText}
                      shouldAnimate={animateThis}
                    />
                  </div>

                  {/* Any Hints Requested on this turn */}
                  {(turn.hints || []).map((hint, hIdx) => (
                    <div
                      key={`${turn.turnIndex}-hint-${hIdx}`}
                      className="ml-4 rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]"
                    >
                      <p className="inline-flex items-center gap-1.5 font-mono font-semibold">
                        <Lightbulb size={14} weight="fill" />
                        <span>GỢI Ý MỞ HƯỚNG (1/1 CHO CHỦ ĐỀ NÀY)</span>
                      </p>
                      <p className="mt-1.5 leading-relaxed text-[#78350F]">{hint.text}</p>
                    </div>
                  ))}

                  {/* Candidate Answer or Skip */}
                  {(turn.answerText || turn.isSkipped) && (
                    <div className="ml-8 rounded-[2px] border border-[#09090B] bg-[#09090B] p-4 text-white">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[#A1A1AA]">
                        <span>BẠN TRẢ LỜI</span>
                        {turn.inputMode === 'voice_edited' && (
                          <span>NHẬP BẰNG GIỌNG NÓI (ĐÃ KIỂM TRA)</span>
                        )}
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">
                        {turn.isSkipped ? '(Đã chọn bỏ qua câu hỏi này)' : turn.answerText}
                      </p>
                    </div>
                  )}

                  {/* Brief Feedback from Interviewer */}
                  {turn.briefFeedback && (
                    <div className="rounded-[2px] border-l-2 border-[#059669] bg-[#ECFDF5]/50 px-3.5 py-2.5 text-xs leading-relaxed text-[#065F46]">
                      <strong>Nhận xét nhanh:</strong> {turn.briefFeedback}
                    </div>
                  )}
                </div>
              );
            })}

            {isSubmitting && !isScoring && <BitThinkingBubble />}

            {/* Abandoned or Expired summary */}
            {(session.status === 'ABANDONED' || abandonedMessage) && (
              <div className="rounded-[2px] border border-[#E4E4E7] bg-[#FAFAFA] p-5 text-sm text-[#09090B]">
                <p className="font-bold">Phiên phỏng vấn đã dừng sớm</p>
                <p className="mt-1 text-xs leading-relaxed text-[#52525B]">
                  {abandonedMessage ||
                    'Phiên phỏng vấn kết thúc với ít hơn 2 chủ đề được trả lời nên không xuất Scorecard chính thức.'}
                </p>
                <Link
                  to={`/workspaces/${session.workspaceId}`}
                  className="mt-4 inline-flex items-center rounded-[2px] bg-[#09090B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#27272A]"
                >
                  Quay lại Workspace
                </Link>
              </div>
            )}

            {session.status === 'EXPIRED' && (
              <div className="rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] p-5 text-sm text-[#92400E]">
                <p className="font-bold">Phiên phỏng vấn đã quá hạn 24 giờ không hoạt động</p>
                <p className="mt-1 text-xs leading-relaxed">
                  {answeredTopicsCount >= 2
                    ? `Bạn đã trả lời ${answeredTopicsCount}/${session.totalTopicsCount} chủ đề và vẫn có thể chốt chấm điểm Scorecard ngay.`
                    : 'Bạn chưa trả lời đủ 2 chủ đề nên không thể xuất Scorecard. Bạn có thể quay lại Workspace để tạo phiên mới.'}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {answeredTopicsCount >= 2 && (
                    <button
                      type="button"
                      onClick={handleConfirmEnd}
                      className="rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
                    >
                      Chốt &amp; Chấm Scorecard ngay
                    </button>
                  )}
                  <Link
                    to={`/workspaces/${session.workspaceId}`}
                    className="rounded-[2px] border border-[#92400E] px-4 py-2 text-xs font-semibold"
                  >
                    Quay lại Workspace
                  </Link>
                </div>
              </div>
            )}

            <div ref={feedEndRef} />
          </div>

          {/* Composer Footer */}
          {isActive && (
            <div className="border-t border-[#E4E4E7] bg-[#FAFAFA] p-4">
              {speechError && (
                <div className="mb-3 flex items-center justify-between rounded-[2px] border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                  <span>{speechError}</span>
                  <button
                    type="button"
                    onClick={clearSpeechError}
                    className="font-mono underline"
                  >
                    Đóng
                  </button>
                </div>
              )}

              {/* Separate live interim voice preview so editing cursor never jumps */}
              {isListening && (
                <div className="mb-2.5 rounded-[2px] border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2 font-mono font-semibold text-[#DC2626]">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#DC2626]" />
                      <span>
                        ĐANG NGHE ({speechLang === 'vi-VN' ? 'Tiếng Việt' : 'English'}) ·{' '}
                        {formatTimer(elapsedSeconds)}
                      </span>
                    </span>
                    <span className="text-[10px] font-normal text-[#991B1B]">
                      Tự nối tiếp khi ngắt nhịp · Chỉnh sửa thoải mái bên dưới
                    </span>
                  </div>
                  {interimText && (
                    <p className="mt-1 italic text-[#7F1D1D]">“{interimText}”</p>
                  )}
                </div>
              )}

              {/* Client-side Voice Delivery Metrics (WPM & Filler Words) */}
              {speechMetrics && (
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#09090B]">
                      NHỊP ĐỘ NÓI:
                    </span>
                    <span
                      className={`font-mono font-semibold ${
                        speechMetrics.paceStatus === 'optimal'
                          ? 'text-[#047857]'
                          : speechMetrics.paceStatus === 'collecting'
                            ? 'text-[#52525B]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {speechMetrics.wpm !== null
                        ? `${speechMetrics.wpm} từ/phút`
                        : `${speechMetrics.wordCount} từ`}
                    </span>
                    <span className="text-[#52525B]">· {speechMetrics.paceLabel}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-semibold text-[#09090B]">TỪ ĐỆM:</span>
                    {speechMetrics.fillerCount === 0 ? (
                      <span className="font-mono font-semibold text-[#047857]">
                        0 (tự nhiên)
                      </span>
                    ) : (
                      <span className="font-mono font-semibold text-[#B45309]">
                        {speechMetrics.fillerCount} (
                        {speechMetrics.fillerBreakdown
                          .slice(0, 3)
                          .map((f) => `"${f.word}" ×${f.count}`)
                          .join(', ')}
                        )
                      </span>
                    )}
                  </div>
                </div>
              )}

              <textarea
                rows={4}
                value={answerText}
                onChange={(e) => handleAnswerChange(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isSubmitting || isScoring}
                placeholder="Nhập câu trả lời của bạn (tối thiểu 10 ký tự) hoặc bật Micro để nói tiếng Việt / tiếng Anh rồi chỉnh sửa trước khi gửi... (Ctrl + Enter để gửi)"
                className="w-full rounded-[2px] border border-[#D4D4D8] bg-white p-3 text-sm text-[#09090B] placeholder:text-[#A1A1AA] focus:border-[#059669] focus:outline-none disabled:bg-[#F4F4F5]"
              />

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Bilingual Speech Language Switcher + Mic Toggle */}
                  <div className="inline-flex items-center rounded-[2px] border border-[#E4E4E7] bg-white">
                    <select
                      aria-label="Ngôn ngữ nhận diện giọng nói"
                      value={speechLang}
                      disabled={isListening || !speechSupported}
                      onChange={(e) => setSpeechLang(e.target.value)}
                      className="border-r border-[#E4E4E7] bg-transparent px-2 py-2 font-mono text-[11px] font-semibold text-[#52525B] focus:outline-none disabled:opacity-50"
                    >
                      <option value="vi-VN">vi-VN</option>
                      <option value="en-US">en-US</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleToggleMic}
                      disabled={isSubmitting || isScoring || !speechSupported}
                      title={
                        speechSupported
                          ? 'Bật/tắt nhập bằng giọng nói (Web Speech API)'
                          : 'Trình duyệt không hỗ trợ Web Speech API'
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        isListening
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'text-[#09090B] hover:bg-[#FAFAFA]'
                      }`}
                    >
                      {isListening ? (
                        <>
                          <MicrophoneSlash size={15} weight="bold" />
                          <span>Dừng nói</span>
                        </>
                      ) : (
                        <>
                          <Microphone size={15} weight="bold" />
                          <span>Nói</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleInsertStarTemplate}
                    disabled={isSubmitting || isScoring}
                    title="Chèn nhanh khung S - T - A - R vào ô câu trả lời"
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#059669] hover:text-[#047857] disabled:opacity-45"
                  >
                    <ListBullets size={15} />
                    <span>Chèn khung STAR</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRequestHint}
                    disabled={isSubmitting || isScoring || !canRequestHint || !isOnline}
                    title={
                      canRequestHint
                        ? 'Xin 1 gợi ý nhỏ mở hướng tư duy (tối đa 1 lần/chủ đề)'
                        : 'Bạn đã dùng hết lượt gợi ý cho chủ đề này'
                    }
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-semibold text-[#09090B] hover:border-[#D97706] hover:text-[#B45309] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Lightbulb size={15} />
                    <span>{canRequestHint ? 'Xin gợi ý' : 'Đã dùng gợi ý'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSkipQuestion}
                    disabled={isSubmitting || isScoring || !isOnline}
                    className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#E4E4E7] bg-white px-3 py-2 text-xs font-medium text-[#52525B] hover:border-[#09090B] hover:text-[#09090B] disabled:opacity-45"
                  >
                    <FastForward size={14} />
                    <span>Bỏ qua câu này</span>
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] text-[#71717A]">
                    {answerText.trim().length}/3000
                  </span>
                  <button
                    type="button"
                    onClick={handleSendAnswer}
                    disabled={
                      isSubmitting ||
                      isScoring ||
                      !isOnline ||
                      answerText.trim().length < 10
                    }
                    className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#059669] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#047857] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <PaperPlaneTilt size={14} weight="bold" />
                    <span>Gửi câu trả lời</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Early End Confirmation Modal (CF-05) */}
      {endModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/55 p-4"
        >
          <div className="w-full max-w-md rounded-[2px] border border-[#09090B] bg-white p-6">
            <h2 className="text-base font-bold text-[#09090B]">
              Kết thúc phiên phỏng vấn sớm?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#52525B]">
              {answeredTopicsCount >= 2 ? (
                <>
                  Bạn đã trả lời{' '}
                  <strong className="text-[#09090B]">
                    {answeredTopicsCount}/{session.totalTopicsCount} chủ đề
                  </strong>
                  . Hệ thống sẽ chấm và xuất{' '}
                  <strong className="text-[#059669]">Scorecard 3 trục</strong> cho các chủ đề bạn đã làm.
                </>
              ) : (
                <>
                  Bạn mới trả lời{' '}
                  <strong className="text-[#09090B]">{answeredTopicsCount} chủ đề</strong> (dưới mức tối thiểu 2 chủ đề). Nếu dừng ngay bây giờ, phiên sẽ đóng ở trạng thái{' '}
                  <strong>Dừng sớm</strong> và <strong>không tạo Scorecard</strong>.
                </>
              )}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEndModalOpen(false)}
                className="rounded-[2px] border border-[#E4E4E7] px-4 py-2 text-xs font-semibold text-[#09090B] hover:border-[#09090B]"
              >
                Tiếp tục phỏng vấn
              </button>
              <button
                type="button"
                onClick={handleConfirmEnd}
                className={`rounded-[2px] px-4 py-2 text-xs font-semibold text-white ${
                  answeredTopicsCount >= 2
                    ? 'bg-[#059669] hover:bg-[#047857]'
                    : 'bg-[#DC2626] hover:bg-[#B91C1C]'
                }`}
              >
                {answeredTopicsCount >= 2 ? 'Chốt & Chấm điểm' : 'Xác nhận dừng phiên'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
