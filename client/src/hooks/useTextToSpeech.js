import { useCallback, useEffect, useState } from 'react';

function isTtsAvailable() {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Optional Text-to-Speech hook using browser Web Speech Synthesis (default OFF).
 */
export function useTextToSpeech() {
  const [isSupported] = useState(() => isTtsAvailable());
  const [isEnabled, setIsEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (!isTtsAvailable()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text, lang = 'vi-VN') => {
      if (!isTtsAvailable() || !text) return;
      stop();
      try {
        const utterance = new window.SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        utterance.rate = 1.02;
        const voices = window.speechSynthesis.getVoices?.() || [];
        const preferred = voices.find((v) =>
          v.lang?.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase())
        );
        if (preferred) utterance.voice = preferred;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [stop]
  );

  const toggleEnabled = useCallback(() => {
    setIsEnabled((prev) => {
      if (prev) stop();
      return !prev;
    });
  }, [stop]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    isSupported,
    isEnabled,
    isSpeaking,
    toggleEnabled,
    speak,
    stop,
  };
}
