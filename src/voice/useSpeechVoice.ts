import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocaleCode } from '../types/mindsync';
import { speechLocale, voiceProblem, missingVoiceNote, ttsFailureNote, chosenVoice, voicesFor, rankVoicesFor, readVoiceChoice, writeVoiceChoice, splitForSpeech, pauseAfterChunk } from './persianVoice';
import { visemeAtTime, visemeForBoundary, type AvatarViseme } from './avatarVisemes';
import { AudioMouthAnalyser, poseToViseme, SpeechActivityTracker } from './audioLipSync';
import { fetchTtsStatus, synthesizeServerSpeech } from '../api/ttsClient';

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
  /** A speech-generation or playback problem only; never an AI conversation failure. */
  ttsProblem: string | null;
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
  /** True when answers can be read aloud (server voice or a Persian browser voice). */
  canSpeak: boolean;
  /** True when the independent Worker voice is configured and used. */
  usingServerVoice: boolean;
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
  const [ttsProblem, setTtsProblem] = useState<string | null>(null);
  const [serverTts, setServerTts] = useState(false);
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
  /** The independent server voice (Worker TTS) and its playback resources. */
  const serverTtsRef = useRef(false);
  serverTtsRef.current = serverTts;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const mouthRef = useRef<AudioMouthAnalyser | null>(null);
  const mouthTimer = useRef<number | null>(null);
  const ttsAbort = useRef<AbortController | null>(null);
  const chunkTimer = useRef<number | null>(null);

  const clearVisemeTimer = useCallback(() => {
    if (visemeTimer.current !== null) {
      window.clearInterval(visemeTimer.current);
      visemeTimer.current = null;
    }
  }, []);

  const clearChunkTimer = useCallback(() => {
    if (chunkTimer.current !== null) {
      window.clearTimeout(chunkTimer.current);
      chunkTimer.current = null;
    }
  }, []);

  /** Releases the server audio player, real-audio analyser and pending fetch. */
  const releaseServerAudio = useCallback(() => {
    if (mouthTimer.current !== null) {
      window.clearInterval(mouthTimer.current);
      mouthTimer.current = null;
    }
    const mouth = mouthRef.current;
    mouthRef.current = null;
    if (mouth) {
      try {
        mouth.stop();
        mouth.dispose();
      } catch {
        // already closed
      }
    }
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      try {
        audio.onended = null;
        audio.onerror = null;
        audio.onplaying = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // already stopped
      }
    }
    const url = audioUrlRef.current;
    audioUrlRef.current = null;
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    const abort = ttsAbort.current;
    ttsAbort.current = null;
    if (abort) {
      try {
        abort.abort();
      } catch {
        // ignore
      }
    }
  }, []);

  const locale = speechLocale(lang);

  useEffect(() => {
    setRecognitionSupported(recognitionCtor() !== null);
    setSynthesisSupported(synthesisAvailable());
  }, []);

  // Ask the Worker once whether an independent Persian server voice is configured.
  useEffect(() => {
    let cancelled = false;
    void fetchTtsStatus().then((status) => {
      if (cancelled) return;
      setServerTts(status.configured);
      serverTtsRef.current = status.configured;
    });
    return () => {
      cancelled = true;
    };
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

  // Leaving the page closes the microphone and silences speaker, audio and mouth.
  useEffect(
    () => () => {
      speechToken.current += 1;
      speechEnd.current = null;
      if (visemeTimer.current !== null) window.clearInterval(visemeTimer.current);
      visemeTimer.current = null;
      if (chunkTimer.current !== null) window.clearTimeout(chunkTimer.current);
      chunkTimer.current = null;
      releaseServerAudio();
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      if (synthesisAvailable()) window.speechSynthesis.cancel();
    },
    [releaseServerAudio],
  );

  const stopSpeaking = useCallback(() => {
    speechToken.current += 1;
    speechEnd.current = null;
    clearVisemeTimer();
    clearChunkTimer();
    releaseServerAudio();
    if (synthesisAvailable()) window.speechSynthesis.cancel();
    setSpeaking(false);
    setViseme('rest');
  }, [clearVisemeTimer, clearChunkTimer, releaseServerAudio]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setListening(false);
    setInterim('');
  }, []);

  const speak = useCallback(
    (text: string, options?: { onEnd?: () => void }) => {
      const clean = text.trim();
      if (!clean) return;
      if (!synthesisAvailable() && !serverTtsRef.current) return;

      // The answer is not recorded by the microphone it interrupts.
      const recognition = recognitionRef.current;
      if (recognition) recognition.abort();
      recognitionRef.current = null;
      setListening(false);
      setInterim('');

      speechToken.current += 1;
      const token = speechToken.current;
      speechEnd.current = options?.onEnd ?? null;
      clearVisemeTimer();
      clearChunkTimer();
      releaseServerAudio();
      if (synthesisAvailable()) window.speechSynthesis.cancel();
      setTtsProblem(null);

      const chunks = splitForSpeech(clean.slice(0, 6000));
      if (chunks.length === 0) return;

      const finishSpeech = (runEnd: boolean) => {
        clearVisemeTimer();
        clearChunkTimer();
        releaseServerAudio();
        setSpeaking(false);
        setViseme('rest');
        const done = runEnd ? speechEnd.current : null;
        speechEnd.current = null;
        if (done) {
          window.setTimeout(() => {
            if (speechToken.current === token) done();
          }, 180);
        }
      };

      const browserCanRead = (): boolean => {
        if (!synthesisAvailable()) return false;
        const voices = window.speechSynthesis.getVoices();
        if (voices.length === 0) return true;
        return chosenVoice(voices, locale, preferredVoice.current) !== null;
      };

      const startBrowser = (startIndex: number) => {
        if (!synthesisAvailable()) {
          setTtsProblem(ttsFailureNote(lang, 'generation'));
          finishSpeech(false);
          return;
        }
        const synth = window.speechSynthesis;
        synth.cancel();
        /*
         * A device with voices but none for this language does not get its
         * text read in another language's voice: Persian read by a Bulgarian
         * voice was observed on iPhone. The missingVoice flag tells the page;
         * the wrong-language reading does not start.
         */
        const voices = synth.getVoices();
        setVoiceCount(voices.length);
        setVoiceList(rankVoicesFor(voices, locale).map((voice) => ({ name: voice.name, lang: voice.lang })));
        const picked = chosenVoice(voices, locale, preferredVoice.current);
        setVoiceName(picked ? picked.name : null);
        if (!picked && voices.length > 0) {
          finishSpeech(false);
          return;
        }

        /*
         * Actual speech timing: browser speech engines expose no audio samples,
         * so the speech-activity gate follows real boundary/start events and
         * closes the mouth during a pause, buffering gap or silence. When an
         * engine fires no boundaries at all, the weighted text clock takes over.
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
            setTtsProblem(null);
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
              chunkTimer.current = window.setTimeout(() => {
                chunkTimer.current = null;
                if (speechToken.current === token) speakChunk(index + 1);
              }, pauseAfterChunk(spokenText));
              return;
            }
            finishSpeech(true);
          };
          utterance.onerror = (event) => {
            if (speechToken.current !== token) return;
            clearVisemeTimer();
            activity.stop();
            const reason = (event as SpeechSynthesisErrorEvent).error;
            // A cancel is this code interrupting itself, not a device failure.
            if (reason !== 'interrupted' && reason !== 'canceled') {
              setTtsProblem(ttsFailureNote(lang, 'generation'));
            }
            finishSpeech(false);
          };
          synth.speak(utterance);
        };
        speakChunk(startIndex);
      };

      const startServer = (startIndex: number) => {
        const playChunk = (index: number) => {
          if (speechToken.current !== token) return;
          const piece = chunks[index];
          if (piece === undefined) {
            finishSpeech(true);
            return;
          }
          const abort = new AbortController();
          ttsAbort.current = abort;
          void synthesizeServerSpeech(piece, lang, { signal: abort.signal }).then((result) => {
            if (speechToken.current !== token) return;
            ttsAbort.current = null;
            if (!result.ok) {
              if (result.kind === 'cancelled') return;
              if (result.kind === 'not-configured') {
                setServerTts(false);
                serverTtsRef.current = false;
                setTtsProblem(null);
                startBrowser(index);
                return;
              }
              if (browserCanRead()) {
                setTtsProblem(null);
                releaseServerAudio();
                startBrowser(index);
                return;
              }
              setTtsProblem(ttsFailureNote(lang, 'generation'));
              finishSpeech(false);
              return;
            }
            let url = '';
            try {
              url = URL.createObjectURL(result.audio);
            } catch {
              setTtsProblem(ttsFailureNote(lang, 'playback'));
              finishSpeech(false);
              return;
            }
            audioUrlRef.current = url;
            let audio: HTMLAudioElement;
            try {
              audio = new Audio(url);
            } catch {
              setTtsProblem(ttsFailureNote(lang, 'playback'));
              finishSpeech(false);
              return;
            }
            audioRef.current = audio;
            audio.preload = 'auto';
            let analyser: AudioMouthAnalyser | null = null;
            try {
              analyser = new AudioMouthAnalyser(audio);
              mouthRef.current = analyser;
              void analyser.resume();
            } catch {
              analyser = null;
              mouthRef.current = null;
            }
            const stopMouth = () => {
              if (mouthTimer.current !== null) {
                window.clearInterval(mouthTimer.current);
                mouthTimer.current = null;
              }
              try {
                analyser?.stop();
              } catch {
                // ignore
              }
            };
            const startMouth = () => {
              if (mouthTimer.current !== null) return;
              const startedAt = Date.now();
              const estimated = Math.max(0.8, piece.length * 0.092);
              mouthTimer.current = window.setInterval(() => {
                if (speechToken.current !== token) {
                  stopMouth();
                  return;
                }
                if (audio.paused || audio.ended) {
                  setViseme('rest');
                  return;
                }
                if (analyser) {
                  try {
                    // Real audio amplitude drives the mouth when Web Audio is available.
                    setViseme(poseToViseme(analyser.sample()));
                  } catch {
                    setViseme('rest');
                  }
                  return;
                }
                const duration =
                  Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : estimated;
                const ratio = Math.min(1, Math.max(0, audio.currentTime / Math.max(0.05, duration)));
                const elapsed = ratio * estimated || (Date.now() - startedAt) / 1000;
                setViseme(visemeAtTime(piece, elapsed));
              }, 50);
            };
            const fallback = () => {
              stopMouth();
              setViseme('rest');
              if (browserCanRead()) {
                setTtsProblem(null);
                releaseServerAudio();
                startBrowser(index);
              } else {
                setTtsProblem(ttsFailureNote(lang, 'playback'));
                finishSpeech(false);
              }
            };
            audio.onplaying = () => {
              if (speechToken.current !== token) return;
              setSpeaking(true);
              setProblem(null);
              setTtsProblem(null);
              startMouth();
            };
            audio.onended = () => {
              if (speechToken.current !== token) return;
              stopMouth();
              setViseme('rest');
              releaseServerAudio();
              if (index + 1 < chunks.length) {
                chunkTimer.current = window.setTimeout(() => {
                  chunkTimer.current = null;
                  if (speechToken.current === token) playChunk(index + 1);
                }, pauseAfterChunk(piece));
                return;
              }
              finishSpeech(true);
            };
            audio.onerror = () => {
              if (speechToken.current !== token) return;
              fallback();
            };
            try {
              const played = audio.play();
              if (played && typeof played.catch === 'function') {
                void played.catch(() => {
                  if (speechToken.current !== token) return;
                  fallback();
                });
              }
            } catch {
              fallback();
            }
          });
        };
        playChunk(startIndex);
      };

      if (serverTtsRef.current) startServer(0);
      else startBrowser(0);
    },
    [lang, locale, clearVisemeTimer, clearChunkTimer, releaseServerAudio],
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
      setTtsProblem(null);
      speechToken.current += 1;
      speechEnd.current = null;
      clearVisemeTimer();
      clearChunkTimer();
      releaseServerAudio();
      window.speechSynthesis.cancel();
      setSpeaking(false);
      setViseme('rest');
    },
    [lang, locale, clearVisemeTimer, clearChunkTimer, releaseServerAudio],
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
          setTtsProblem(ttsFailureNote(lang, 'generation'));
        }
      };
      try {
        synth.speak(utterance);
      } catch {
        setTtsProblem(ttsFailureNote(lang, 'generation'));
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
      clearChunkTimer();
      releaseServerAudio();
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
    [lang, locale, clearVisemeTimer, clearChunkTimer, releaseServerAudio],
  );

  const browserMissingPersian =
    synthesisSupported && lang === 'fa' && voiceCount > 0 && voiceName === null;
  const missingVoice = !serverTts && browserMissingPersian;
  const canSpeak = serverTts || (synthesisSupported && !browserMissingPersian);

  return {
    recognitionSupported,
    synthesisSupported,
    listening,
    speaking,
    interim,
    problem,
    ttsProblem,
    voiceName,
    voices: voiceList,
    chosenVoiceName: voiceName,
    chooseVoice,
    previewVoice,
    viseme,
    missingVoice,
    canSpeak,
    usingServerVoice: serverTts,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    clearProblem: () => {
      setProblem(null);
      setTtsProblem(null);
    },
  };
}
