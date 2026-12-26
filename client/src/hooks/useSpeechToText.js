import { useCallback, useEffect, useRef, useState } from 'react';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Bilingual Web Speech API hook (vi-VN / en-US) with:
 * - Graceful browser support detection
 * - Auto-resume if Chrome stops recognition during brief thinking pauses
 * - Separate interim transcript so typing/editing cursor never jumps
 * - Recording elapsed timer (seconds)
 */
export function useSpeechToText({ lang = 'vi-VN', onFinalTranscript }) {
  const [isSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [speechError, setSpeechError] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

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
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isListening]);

  const stopListening = useCallback(() => {
    shouldStayListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText('');
    setElapsedSeconds(0);
  }, []);

  const spawnRecognition = useCallback(function launch() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'Trình duyệt hiện tại chưa hỗ trợ Web Speech API (khuyên dùng Chrome hoặc Edge). Bạn hãy gõ câu trả lời trực tiếp bằng bàn phím nhé.'
      );
      return;
    }

    const recognition = new Ctor();
    recognition.lang = langRef.current;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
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
      setInterimText('');
      recognitionRef.current = null;
      // Auto-restart seamlessly if Chrome ended after a short thinking pause
      if (shouldStayListeningRef.current) {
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
      shouldStayListeningRef.current = false;
      setIsListening(false);
      setSpeechError('Không thể khởi động Micro. Vui lòng thử lại.');
    }
  }, []);

  const startListening = useCallback(() => {
    setSpeechError(null);
    setElapsedSeconds(0);
    shouldStayListeningRef.current = true;
    spawnRecognition();
  }, [spawnRecognition]);

  useEffect(() => {
    return () => {
      shouldStayListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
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
