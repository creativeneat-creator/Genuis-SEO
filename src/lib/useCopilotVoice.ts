import { useCallback, useEffect, useRef, useState } from 'react';
import { COPILOT_VOICE_ERRORS, getSpeechLocale, normalizeCopilotLang } from '../../shared/copilotLang';
import type { CopilotLang, Lang } from '../../shared/types';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function cleanTextForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/[#_>]/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useCopilotVoice(lang: Lang | CopilotLang, defaultSpeed = 1.0) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string>('');
  const [speed, setSpeed] = useState<number>(defaultSpeed || 1.0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const sttSupported = typeof window !== 'undefined' && getSpeechRecognitionCtor() !== null;
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (defaultSpeed && Math.abs(defaultSpeed - speed) > 0.01) {
      setSpeed(defaultSpeed);
    }
  }, [defaultSpeed]);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setListening(false);
  }, []);

  const clearTranscript = useCallback(() => {
    setTranscript('');
  }, []);

  const startListening = useCallback(
    (onFinalTranscript?: (text: string) => void, langOverride?: string) => {
      const Ctor = getSpeechRecognitionCtor();
      const targetLang = normalizeCopilotLang(langOverride || lang);
      const voiceErrs = COPILOT_VOICE_ERRORS[targetLang] || COPILOT_VOICE_ERRORS.en;
      if (!Ctor) {
        setVoiceError(voiceErrs.unsupported);
        return;
      }
      setVoiceError('');
      setTranscript('');
      try {
        const rec = new Ctor();
        rec.lang = getSpeechLocale(targetLang);
        rec.continuous = false;
        rec.interimResults = true;
        let finalBuffer = '';
        rec.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finalBuffer += res[0].transcript + ' ';
            } else {
              interim += res[0].transcript;
            }
          }
          const combined = (finalBuffer + interim).trim();
          setTranscript(combined);
        };
        rec.onerror = (ev) => {
          setVoiceError(ev.error === 'not-allowed' ? voiceErrs.denied : voiceErrs.micError);
          setListening(false);
        };
        rec.onend = () => {
          setListening(false);
          recognitionRef.current = null;
          const out = finalBuffer.trim();
          if (out && onFinalTranscript) {
            onFinalTranscript(out);
          }
        };
        recognitionRef.current = rec;
        rec.start();
        setListening(true);
      } catch {
        setListening(false);
        setVoiceError(voiceErrs.startFailed);
      }
    },
    [lang]
  );

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    setSpeakingId(null);
  }, [ttsSupported]);

  const speak = useCallback(
    (id: string, text: string, rateOverride?: number, langOverride?: string) => {
      if (!ttsSupported) return;
      const clean = cleanTextForSpeech(text);
      if (!clean) return;
      const targetLang = normalizeCopilotLang(langOverride || lang);
      const locale = getSpeechLocale(targetLang);
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = locale;
        utter.rate = Math.min(1.5, Math.max(0.8, rateOverride ?? speed));
        const voices = window.speechSynthesis.getVoices();
        const prefix = targetLang.toLowerCase();
        const match =
          voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
        if (match) utter.voice = match;
        utter.onend = () => setSpeakingId((cur) => (cur === id ? null : cur));
        utter.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur));
        setSpeakingId(id);
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeakingId(null);
      }
    },
    [lang, speed, ttsSupported]
  );

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    sttSupported,
    ttsSupported,
    listening,
    transcript,
    speakingId,
    voiceError,
    speed,
    setSpeed,
    startListening,
    stopListening,
    clearTranscript,
    speak,
    stopSpeaking,
    clearVoiceError: () => setVoiceError(''),
  };
}
