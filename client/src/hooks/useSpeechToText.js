import { useCallback, useEffect, useRef, useState } from 'react';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Web Speech API (vi-VN) hook with graceful fallback and editable transcript (CF-06).
 */
export function useSpeechToText({ onFinalTranscript }) {
  const [isSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [speechError, setSpeechError] = useState(null);

  const recognitionRef = useRef(null);
  const callbackRef = useRef(onFinalTranscript);

  useEffect(() => {
    callbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop error if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSpeechError(
        'Trình duyệt hiện tại chưa hỗ trợ Web Speech API. Bạn hãy gõ câu trả lời trực tiếp bằng bàn phím nhé.'
      );
      return;
    }

    setSpeechError(null);
    const recognition = new Ctor();
    recognition.lang = 'vi-VN';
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
      if (event.error === 'not-allowed') {
        setSpeechError(
          'Trình duyệt chưa được cấp quyền Micro. Hãy bật quyền Micro trên thanh địa chỉ hoặc nhập bằng bàn phím.'
        );
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setSpeechError(
          'Không thể nhận diện giọng nói lúc này. Bạn có thể tiếp tục gõ trực tiếp.'
        );
      }
      setIsListening(false);
      setInterimText('');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimText('');
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setSpeechError('Không thể khởi động Micro. Vui lòng thử lại.');
    }
  }, []);

  useEffect(() => {
    return () => {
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
    speechError,
    clearSpeechError: () => setSpeechError(null),
    toggleListening,
    stopListening,
  };
}
