import { useCallback, useEffect, useRef, useState } from 'react';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Safely detaches all event handlers before stopping/aborting SpeechRecognition
 * to prevent closure leaks and post-unmount callbacks.
 */
function teardownRecognition(rec, useAbort = false) {
  if (!rec) return;
  rec.onstart = null;
  rec.onresult = null;
  rec.onerror = null;
  rec.onend = null;
  try {
    if (useAbort && typeof rec.abort === 'function') {
      rec.abort();
    } else {
      rec.stop();
    }
  } catch {
    // Ignore errors when instance is already stopped/aborted
  }
}

/**
 * Memory-safe Bilingual Web Speech API hook (vi-VN / en-US) with:
 * - Explicit handler detachment + abort() on unmount (zero memory leaks)
 * - isMountedRef guard preventing setState after unmount
 * - Auto-pause when switching browser tabs (visibilitychange) for privacy
 * - Auto-resume if Chrome stops recognition during brief thinking pauses
 * - Separate interim transcript & recording elapsed timer
 */
export function useSpeechToText({ lang = 'vi-VN', onFinalTranscript }) {
  const [isSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [speechError, setSpeechError] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const isMountedRef = useRef(true);
  const recognitionRef = useRef(null);
  const shouldStayListeningRef = useRef(false);
  const langRef = useRef(lang);
  const callbackRef = useRef(onFinalTranscript);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    callbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    if (!isListening) return undefined;
    const timer = setInterval(() => {
      if (isMountedRef.current) {
        setElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isListening]);

  const stopListening = useCallback((useAbort = false) => {
    shouldStayListeningRef.current = false;
    const current = recognitionRef.current;
    recognitionRef.current = null;
    teardownRecognition(current, useAbort);
    if (isMountedRef.current) {
      setIsListening(false);
      setInterimText('');
      setElapsedSeconds(0);
    }
  }, []);

  // Auto-stop mic when user switches to another tab (privacy + resource safety)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && shouldStayListeningRef.current) {
        stopListening(false);
        if (isMountedRef.current) {
          setSpeechError(
            'Micro đã tự tạm dừng khi bạn chuyển sang tab khác để bảo vệ quyền riêng tư.'
          );
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [stopListening]);

  const spawnRecognition = useCallback(function launch() {
    if (!isMountedRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'Trình duyệt hiện tại chưa hỗ trợ Web Speech API (khuyên dùng Chrome hoặc Edge). Bạn hãy gõ câu trả lời trực tiếp bằng bàn phím nhé.'
      );
      return;
    }

    // Ensure no previous instance is still alive before spawning a new one
    if (recognitionRef.current) {
      teardownRecognition(recognitionRef.current, true);
      recognitionRef.current = null;
    }

    const recognition = new Ctor();
    recognition.lang = langRef.current;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      if (!isMountedRef.current) return;
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      if (!isMountedRef.current) return;
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalChunk += `${transcript.trim()} `;
        } else {
          interim += transcript;
        }
      }
      setInterimText(interim);
      if (finalChunk.trim() && callbackRef.current) {
        callbackRef.current(finalChunk.trim());
      }
    };

    recognition.onerror = (event) => {
      if (!isMountedRef.current) return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        shouldStayListeningRef.current = false;
        setSpeechError(
          'Trình duyệt chưa được cấp quyền Micro. Hãy bật quyền Micro trên thanh địa chỉ hoặc nhập bằng bàn phím.'
        );
        setIsListening(false);
        setInterimText('');
      } else if (event.error === 'network') {
        shouldStayListeningRef.current = false;
        setSpeechError(
          'Web Speech API cần kết nối Internet ổn định để nhận diện giọng nói. Bạn có thể tiếp tục gõ trực tiếp.'
        );
        setIsListening(false);
        setInterimText('');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        shouldStayListeningRef.current = false;
        setSpeechError(
          'Không thể nhận diện giọng nói lúc này. Bạn có thể tiếp tục gõ trực tiếp.'
        );
        setIsListening(false);
        setInterimText('');
      }
    };

    recognition.onend = () => {
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      if (!isMountedRef.current) return;
      setInterimText('');
      // Auto-restart seamlessly if Chrome ended after a short thinking pause
      if (shouldStayListeningRef.current && document.visibilityState === 'visible') {
        try {
          launch();
          return;
        } catch {
          shouldStayListeningRef.current = false;
        }
      }
      setIsListening(false);
      setElapsedSeconds(0);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      teardownRecognition(recognition, true);
      recognitionRef.current = null;
      shouldStayListeningRef.current = false;
      if (isMountedRef.current) {
        setIsListening(false);
        setSpeechError('Không thể khởi động Micro. Vui lòng thử lại.');
      }
    }
  }, []);

  const startListening = useCallback(() => {
    setSpeechError(null);
    setElapsedSeconds(0);
    shouldStayListeningRef.current = true;
    spawnRecognition();
  }, [spawnRecognition]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      shouldStayListeningRef.current = false;
      const current = recognitionRef.current;
      recognitionRef.current = null;
      teardownRecognition(current, true);
    };
  }, []);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening(false);
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    isSupported,
    isListening,
    interimText,
    elapsedSeconds,
    speechError,
    clearSpeechError: () => setSpeechError(null),
    toggleListening,
    stopListening,
  };
}
