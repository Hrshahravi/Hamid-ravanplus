import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocaleCode } from '../types/mindsync';
import { speechLocale, voiceProblem, missingVoiceNote, chosenVoice, voicesFor, rankVoicesFor, readVoiceChoice, writeVoiceChoice, splitForSpeech, pauseAfterChunk } from './persianVoice';
import { visemeAtTime, visemeForBoundary, type AvatarViseme } from './avatarVisemes';
import { SpeechActivityTracker } from './audioLipSync';

/*
 * The visitor's voice, on the device alone.
 *
 * Speech recognition turns speech into text and hands it to the same send as a
 * typed message, so both modes share one conversation; speech synthesis reads
 * the companion's answer back. A new answer interrupts whatever was said, and a
 * new question closes the microphone while the answer is spoken, so the
 * speaker is never recorded by its own microphone.
 *
 * The browser engines are not everywhere: a browser without recognition gets a
 * sentence saying so, and a device without a Persian voice gets a note that the
 * answer is read with its default voice. Nothing is uploaded by this hook.
 */

interface RecognitionAlternative {
  transcript: string;
}
interface RecognitionResult {
  isFinal: boolean;
  readonly length: number;
  [index: number]: RecognitionAlternative;
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface RecognitionErrorEvent {
  error?: string;
}
interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
interface RecognitionCtor {
  new (): RecognitionLike;
}

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

function synthesisAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export interface SpeechVoiceApi {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  listening: boolean;
  speaking: boolean;
  /** What has been heard so far, before the engine marks it final. */
  interim: string;
  /** A sentence the visitor can read when an engine failed. */
  problem: string | null;
  /** The voice the browser reads with, or null when it has none for this language. */
  voiceName: string | null;
  /** The voices this device offers for the reading language. */
  voices: { name: string; lang: string }[];
  /** The visitor's remembered choice, when the device still has it. */
  chosenVoiceName: string | null;
  chooseVoice: (name: string) => void;
  previewVoice: (name: string) => void;
  /** The mouth shape for the character being spoken; rest when silent. */
  viseme: AvatarViseme;
  /** True once the browser has listed its voices and none matches Persian. */
  missingVoice: boolean;
  startListening: (onFinal: (text: string) => void) => void;
  stopListening: () => void;
  /** Reads the text aloud; onEnd runs only when the whole answer finished (not on a stop). */
  speak: (text: string, options?: { onEnd?: () => void }) => void;
  stopSpeaking: () => void;
  clearProblem: () => void;
}

export function useSpeechVoice(lang: LocaleCode): SpeechVoiceApi {
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [synthesisSupported, setSynthesisSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interim, setInterim] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [voiceName, setVoiceName] = useState<string | null>(null);
  const [voiceList, setVoiceList] = useState<{ name: string; lang: string }[]>([]);
  const [voiceCount, setVoiceCount] = useState(0);
  const [viseme, setViseme] = useState<AvatarViseme>('rest');

  const recognitionRef = useRef<RecognitionLike | null>(null);
  const onFinalRef = useRef<((text: string) => void) | null>(null);
  const visemeTimer = useRef<number | null>(null);
  const speechToken = useRef(0);
  /** Called once when all spoken pieces finished; cleared on any cancel or stop. */
  const speechEnd = useRef<(() => void) | null>(null);
  /** The visitor's stored voice name for this language, read from this device only. */
  const preferredVoice = useRef<string | null>(readVoiceChoice(lang));

  const clearVisemeTimer = useCallback(() => {
    if (visemeTimer.current !== null) {
      window.clearInterval(visemeTimer.current);
      visemeTimer.current = null;
    }
  }, []);

  const locale = speechLocale(lang);

  useEffect(() => {
    setRecognitionSupported(recognitionCtor() !== null);
    setSynthesisSupported(synthesisAvailable());
  }, []);

  useEffect(() => {
    preferredVoice.current = readVoiceChoice(lang);
  }, [lang]);

  // Read the browser's voice list, and again when it finishes loading.
  useEffect(() => {
    if (!synthesisAvailable()) return;
    const synth = window.speechSynthesis;
    const read = () => {
      const voices = synth.getVoices();
      setVoiceCount(voices.length);
      setVoiceList(rankVoicesFor(voices, locale).map((voice) => ({ name: voice.name, lang: voice.lang })));
      setVoiceName(chosenVoice(voices, locale, preferredVoice.current)?.name ?? null);
    };
    read();
    synth.addEventListener('voiceschanged', read);
    /*
     * iOS fills the voice list a moment after the page loads and does not
     * always fire `voiceschanged` for a page that mounted late, so the list is
     * read again when the page is shown and a few times more until it exists.
     * Without this the chat believed the device had no voices at all and let
     * iOS read Persian with whatever fallback voice it had (a Bulgarian one
     * was observed), instead of saying there is no Persian voice.
     */
    const onVisible = () => {
      if (document.visibilityState === 'visible') read();
    };
    window.addEventListener('focus', read);
    document.addEventListener('visibilitychange', onVisible);
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      read();
      if (attempts >= 8 || synth.getVoices().length > 0) window.clearInterval(timer);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', read);
      document.removeEventListener('visibilitychange', onVisible);
      synth.removeEventListener('voiceschanged', read);
    };
  }, [locale]);

  // Leaving the page closes the microphone and silences the speaker.
  useEffect(
    () => () => {
      speechToken.current += 1;
      speechEnd.current = null;
      if (visemeTimer.current !== null) window.clearInterval(visemeTimer.current);
      visemeTimer.current = null;
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      if (synthesisAvailable()) window.speechSynthesis.cancel();
    },
    [],
  );

  const stopSpeaking = useCallback(() => {
    speechToken.current += 1;
    speechEnd.current = null;
    clearVisemeTimer();
    if (synthesisAvailable()) window.speechSynthesis.cancel();
    setSpeaking(false);
    setViseme('rest');
  }, [clearVisemeTimer]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setListening(false);
    setInterim('');
  }, []);

  const speak = useCallback(
    (text: string, options?: { onEnd?: () => void }) => {
      if (!synthesisAvailable()) return;
      const clean = text.trim();
      if (!clean) return;

      // The answer is not recorded by the microphone it interrupts.
      const recognition = recognitionRef.current;
      if (recognition) recognition.abort();
      recognitionRef.current = null;
      setListening(false);
      setInterim('');

      const synth = window.speechSynthesis;
      synth.cancel();
      clearVisemeTimer();
      speechToken.current += 1;
      const token = speechToken.current;
      speechEnd.current = options?.onEnd ?? null;

      /*
       * A device with voices but none for this language does not get its
       * text read in another language's voice: Persian read by a Bulgarian
       * voice was observed on iPhone. The page says there is no Persian voice
       * and the wrong-language reading does not start.
       */
      const voices = synth.getVoices();
      setVoiceCount(voices.length);
      setVoiceList(rankVoicesFor(voices, locale).map((voice) => ({ name: voice.name, lang: voice.lang })));
      const picked = chosenVoice(voices, locale, preferredVoice.current);
      setVoiceName(picked ? picked.name : null);
      if (!picked && voices.length > 0) {
        setSpeaking(false);
        setViseme('rest');
        speechEnd.current = null;
        setProblem(missingVoiceNote(lang));
        return;
      }

      // Long answers are spoken sentence by sentence, so no engine cuts them off.
      const chunks = splitForSpeech(clean.slice(0, 6000));
      if (chunks.length === 0) return;

      /*
       * Actual speech timing: browser speech engines expose no audio samples, so
       * the speech-activity gate follows real boundary/start events and closes
       * the mouth during a pause, buffering gap or silence instead of running a
       * blind animation. When an engine fires no boundaries at all, the weighted
       * text clock takes over for that utterance only.
       */
      const activity = new SpeechActivityTracker(850);

      const speakChunk = (index: number) => {
        if (speechToken.current !== token) return;
        const spokenText = chunks[index];
        if (spokenText === undefined) return;
        activity.stop();
        const utterance = new window.SpeechSynthesisUtterance(spokenText);
        utterance.lang = locale;
        if (picked) utterance.voice = picked;
        utterance.rate = 0.95;
        let sawBoundary = false;
        utterance.onboundary = (event) => {
          if (speechToken.current !== token) return;
          sawBoundary = true;
          activity.onSpeech(Date.now());
          setViseme(visemeForBoundary(spokenText, event.charIndex));
        };
        utterance.onstart = () => {
          if (speechToken.current !== token) return;
          setSpeaking(true);
          setProblem(null);
          activity.onSpeech(Date.now());
          setViseme(visemeForBoundary(spokenText, 0));
          clearVisemeTimer();
          const startedAt = Date.now();
          visemeTimer.current = window.setInterval(() => {
            if (speechToken.current !== token) {
              clearVisemeTimer();
              return;
            }
            const now = Date.now();
            if (!activity.isSpeaking(now)) {
              // Silence, pause or engine buffering: the mouth closes.
              setViseme('rest');
              return;
            }
            if (!sawBoundary) {
              setViseme(visemeAtTime(spokenText, (now - startedAt) / 1000));
            }
          }, 60);
        };
        utterance.onend = () => {
          if (speechToken.current !== token) return;
          clearVisemeTimer();
          activity.onEnd();
          setViseme('rest');
          if (index + 1 < chunks.length) {
            // A short natural pause between spoken sentences.
            window.setTimeout(() => {
              if (speechToken.current === token) speakChunk(index + 1);
            }, pauseAfterChunk(spokenText));
            return;
          }
          setSpeaking(false);
          const done = speechEnd.current;
          speechEnd.current = null;
          if (done) {
            window.setTimeout(() => {
              if (speechToken.current === token) done();
            }, 180);
          }
        };
        utterance.onerror = (event) => {
          if (speechToken.current !== token) return;
          clearVisemeTimer();
          activity.stop();
          speechEnd.current = null;
          setSpeaking(false);
          setViseme('rest');
          const reason = (event as SpeechSynthesisErrorEvent).error;
          // A cancel is this code interrupting itself, not a device failure.
          if (reason !== 'interrupted' && reason !== 'canceled') {
            setProblem(voiceProblem('synthesis', lang));
          }
        };
        synth.speak(utterance);
      };
      speakChunk(0);
    },
    [lang, locale, clearVisemeTimer],
  );

  const chooseVoice = useCallback(
    (name: string) => {
      if (!synthesisAvailable()) return;
      preferredVoice.current = name;
      writeVoiceChoice(lang, name);
      const voices = window.speechSynthesis.getVoices();
      const picked = chosenVoice(voices, locale, preferredVoice.current);
      setVoiceName(picked ? picked.name : null);
      setProblem(null);
      speechToken.current += 1;
      speechEnd.current = null;
      clearVisemeTimer();
      window.speechSynthesis.cancel();
      setSpeaking(false);
      setViseme('rest');
    },
    [lang, locale, clearVisemeTimer],
  );

  /** Reads one short sentence with the named voice, without changing the choice. */
  const previewVoice = useCallback(
    (name: string) => {
      if (!synthesisAvailable()) return;
      const synth = window.speechSynthesis;
      const voice = voicesFor(synth.getVoices(), locale).find((entry) => entry.name === name);
      if (!voice) return;
      synth.cancel();
      speechToken.current += 1;
      const token = speechToken.current;
      speechEnd.current = null;
      clearVisemeTimer();
      setSpeaking(false);
      setViseme('rest');
      const sample =
        lang === 'fa'
          ? 'سلام، این صدای خواندن پاسخ‌هاست.'
          : 'Hello, this is the voice that reads answers.';
      const utterance = new window.SpeechSynthesisUtterance(sample);
      utterance.lang = locale;
      utterance.voice = voice;
      utterance.rate = 0.95;
      utterance.onerror = (event) => {
        if (speechToken.current !== token) return;
        const reason = (event as SpeechSynthesisErrorEvent).error;
        if (reason !== 'interrupted' && reason !== 'canceled') {
          setProblem(voiceProblem('synthesis', lang));
        }
      };
      try {
        synth.speak(utterance);
      } catch {
        setProblem(voiceProblem('synthesis', lang));
      }
    },
    [lang, locale, clearVisemeTimer],
  );

  const startListening = useCallback(
    (onFinal: (text: string) => void) => {
      const Ctor = recognitionCtor();
      if (!Ctor) {
        setProblem(voiceProblem('unsupported', lang));
        return;
      }

      // Talking over the answer: the speaker stops first, so the microphone
      // hears the visitor and not the hologram.
      speechToken.current += 1;
      clearVisemeTimer();
      if (synthesisAvailable()) window.speechSynthesis.cancel();
      setSpeaking(false);
      setViseme('rest');

      const previous = recognitionRef.current;
      if (previous) previous.abort();

      const recognition = new Ctor();
      recognition.lang = locale;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      onFinalRef.current = onFinal;
      /** One final transcript per microphone session; never submit a sentence twice. */
      let delivered = false;

      recognition.onstart = () => {
        if (recognitionRef.current !== recognition) return;
        setListening(true);
        setProblem(null);
        setInterim('');
      };
      recognition.onresult = (event) => {
        if (recognitionRef.current !== recognition) return;
        const finals: string[] = [];
        let heard = '';
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const transcript = result?.[0]?.transcript ?? '';
          if (!transcript) continue;
          if (result.isFinal) finals.push(transcript);
          else heard += transcript;
        }
        if (heard) setInterim(heard);
        const text = finals.join(' ').trim();
        if (text && !delivered) {
          delivered = true;
          setInterim('');
          onFinalRef.current?.(text);
        }
      };
      recognition.onerror = (event) => {
        if (recognitionRef.current !== recognition) return;
        setListening(false);
        setInterim('');
        // An abort is this code closing the microphone, not a failure.
        if (event.error !== 'aborted') setProblem(voiceProblem(event.error, lang));
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setListening(false);
        setInterim('');
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        setListening(false);
        setProblem(voiceProblem('start-failed', lang));
      }
    },
    [lang, locale, clearVisemeTimer],
  );

  return {
    recognitionSupported,
    synthesisSupported,
    listening,
    speaking,
    interim,
    problem,
    voiceName,
    voices: voiceList,
    chosenVoiceName: voiceName,
    chooseVoice,
    previewVoice,
    viseme,
    missingVoice: synthesisSupported && lang === 'fa' && voiceCount > 0 && voiceName === null,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    clearProblem: () => setProblem(null),
  };
}
