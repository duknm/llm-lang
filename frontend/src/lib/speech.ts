// LỊCH SỬ THAY ĐỔI
// 2026-12-28: thêm stopSpeaking
// 2026-12-23: tạo file

import { useEffect, useState } from 'react';

/** Browsers load voices late and some never announce them, so stop waiting after this long. */
const VOICES_TIMEOUT_MS = 2000;

const synth = (): SpeechSynthesis | undefined => window.speechSynthesis;

/**
 * Only a voice of the exact locale ("zh_CN" and "zh-CN-…" count as "zh-CN"). Another region can be another
 * spoken language: a zh-HK voice reads Cantonese.
 */
export function findVoice(voices: SpeechSynthesisVoice[], locale: string): SpeechSynthesisVoice | undefined {
  const wanted = locale.toLowerCase();
  return voices.find((voice) => {
    const lang = voice.lang.replace(/_/g, '-').toLowerCase();
    return lang === wanted || lang.startsWith(`${wanted}-`);
  });
}

/** The voice for a locale: undefined while voices are still loading, null when the device has none. */
export function useVoice(locale: string | undefined): SpeechSynthesisVoice | null | undefined {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null | undefined>(undefined);

  useEffect(() => {
    const speech = synth();
    if (!speech || !locale) {
      setVoice(null);
      return;
    }
    setVoice(undefined);
    const update = () => {
      const voices = speech.getVoices();
      if (voices.length > 0) setVoice(findVoice(voices, locale) ?? null);
    };
    update();
    speech.addEventListener('voiceschanged', update);
    const timeout = window.setTimeout(() => setVoice((current) => current ?? null), VOICES_TIMEOUT_MS);
    return () => {
      speech.removeEventListener('voiceschanged', update);
      window.clearTimeout(timeout);
      speech.cancel();
    };
  }, [locale]);

  return voice;
}

export const stopSpeaking = (): void => synth()?.cancel();

export function speak(text: string, voice: SpeechSynthesisVoice, onError: () => void): void {
  const speech = synth();
  if (!speech) return onError();
  speech.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.onerror = (event) => {
    // Pressing play again or leaving the page also ends up here.
    if (event.error !== 'canceled' && event.error !== 'interrupted') onError();
  };
  speech.speak(utterance);
}
