import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocaleCode } from '../types/mindsync';
import { speechLocale, voiceProblem, missingVoiceNote, ttsFailureNote, chosenVoice, voicesFor, rankVoicesFor, readVoiceChoice, writeVoiceChoice, splitForSpeech, speechTextForTts, pauseAfterChunk } from './persianVoice';
import { visemeAtTime, visemeForBoundary, type AvatarViseme } from './avatarVisemes';
import { AudioMouthAnalyser, WebAudioMouth, poseToViseme, SpeechActivityTracker } from './audioLipSync';
import { initialVoiceQaSnapshot, type VoiceQaSnapshot } from './voiceQa';
import { fetchTtsStatus, synthesizeServerSpeech, type ServerTtsOutcome } from '../api/ttsClient';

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

/**
 * A 50 ms silent clip, played once inside a user gesture so iOS Safari unlocks
 * the persistent audio element for the answer spoken later.
 */
function silentClipUrl(): string {
  const sampleRate = 8000;
  const samples = 400;
  const buffer = new ArrayBuffer(44 + samples);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  write(36, 'data');
  view.setUint32(40, samples, true);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < samples; index += 1) bytes[44 + index] = 128;
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

export interface SpeechVoiceApi {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  listening: boolean;
  /** True while the browser's microphone permission prompt is open. */
  requestingPermission: boolean;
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
  /** Unlocks mobile audio playback during a user gesture (safe to call repeatedly). */
  primeVoice: () => void;
  /** Enables the temporary voice QA panel's metrics and engine comparison. */
  qa: VoiceQaSnapshot | null;
  startListening: (onFinal: (text: string) => void) => void;
  stopListening: () => void;
  /** Reads the text aloud; onEnd runs only when the whole answer finished (not on a stop). */
  speak: (
    text: string,
    options?: { onEnd?: () => void; engine?: 'auto' | 'server' | 'browser' },
  ) => void;
  stopSpeaking: () => void;
  clearProblem: () => void;
}

const qaNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

export function useSpeechVoice(
  lang: LocaleCode,
  options?: { qa?: boolean },
): SpeechVoiceApi {
  const [recognitionSupported, setRecognitionSupported] = useState(false);
  const [synthesisSupported, setSynthesisSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);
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
  /** True once this page has been granted the microphone; later taps skip the prompt. */
  const permissionGrantedRef = useRef(false);
  const permissionPendingRef = useRef(false);
  /** Invalidates an async permission wait when listening is stopped or restarted. */
  const listenSession = useRef(0);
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
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioUnlockedRef = useRef(false);
  const mouthRef = useRef<AudioMouthAnalyser | null>(null);
  const webMouthRef = useRef<WebAudioMouth | null>(null);
  const webSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const mouthTimer = useRef<number | null>(null);
  const ttsAbort = useRef<AbortController | null>(null);
  const prefetchRef = useRef<{
    index: number;
    controller: AbortController;
    promise: Promise<{ outcome: ServerTtsOutcome; buffer: AudioBuffer | null }>;
  } | null>(null);
  const chunkTimer = useRef<number | null>(null);
  const lastVisemeRef = useRef<AvatarViseme>('rest');
  const speakActiveRef = useRef(false);
  const qaEnabledRef = useRef(Boolean(options?.qa));
  qaEnabledRef.current = Boolean(options?.qa);
  const qaRef = useRef<VoiceQaSnapshot>(initialVoiceQaSnapshot());
  const [qa, setQa] = useState<VoiceQaSnapshot | null>(options?.qa ? qaRef.current : null);

  const emitQa = useCallback((patch: Partial<VoiceQaSnapshot>) => {
    if (!qaEnabledRef.current) return;
    const next = { ...qaRef.current, ...patch };
    qaRef.current = next;
    setQa(next);
  }, []);

  const resetQa = useCallback((engine: 'server' | 'browser') => {
    if (!qaEnabledRef.current) return;
    const next: VoiceQaSnapshot = { ...initialVoiceQaSnapshot(), engine, requestedAt: qaNow() };
    qaRef.current = next;
    setQa(next);
  }, []);

  const markQaEnd = useCallback((reason: 'ended' | 'stopped' | 'error') => {
    if (!qaEnabledRef.current) return;
    const current = qaRef.current;
    if (current.requestedAt === null || current.audioEndAt !== null) return;
    const end = qaNow();
    const next: VoiceQaSnapshot = {
      ...current,
      audioEndAt: end,
      audioDurationMs: current.audioStartAt !== null ? Math.round(end - current.audioStartAt) : null,
      totalMs: Math.round(end - current.requestedAt),
      speaking: false,
      rms: 0,
      viseme: 'rest',
      mouthActive: false,
      endReason: current.error ? 'error' : reason,
    };
    qaRef.current = next;
    setQa(next);
  }, []);

  useEffect(() => {
    if (options?.qa) setQa(qaRef.current);
    else setQa(null);
  }, [options?.qa]);

  const clearVisemeTimer = useCallback(() => {
    if (visemeTimer.current !== null) {
      window.clearInterval(visemeTimer.current);
      visemeTimer.current = null;
    }
  }, []);

  const setMouth = useCallback((next: AvatarViseme) => {
    if (qaEnabledRef.current) {
      const current = qaRef.current;
      if (next !== 'rest' && current.audioStartAt !== null && current.firstLipMoveAt === null) {
        const at = qaNow();
        qaRef.current = {
          ...current,
          firstLipMoveAt: at,
          lipLatencyMs: Math.round(at - current.audioStartAt),
          viseme: next,
          mouthActive: true,
        };
        setQa(qaRef.current);
      } else if (lastVisemeRef.current !== next) {
        qaRef.current = { ...qaRef.current, viseme: next, mouthActive: next !== 'rest' };
        setQa(qaRef.current);
      }
    }
    if (lastVisemeRef.current === next) return;
    lastVisemeRef.current = next;
    setViseme(next);
  }, []);

  const forceRest = useCallback(() => {
    lastVisemeRef.current = 'rest';
    setViseme('rest');
    if (qaEnabledRef.current && (qaRef.current.viseme !== 'rest' || qaRef.current.mouthActive)) {
      qaRef.current = { ...qaRef.current, viseme: 'rest', mouthActive: false };
      setQa(qaRef.current);
    }
  }, []);

  const clearChunkTimer = useCallback(() => {
    if (chunkTimer.current !== null) {
      window.clearTimeout(chunkTimer.current);
      chunkTimer.current = null;
    }
  }, []);

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (audioRef.current) return audioRef.current;
    if (typeof Audio === 'undefined') return null;
    try {
      const element = new Audio();
      element.preload = 'auto';
      element.setAttribute('playsinline', '');
      audioRef.current = element;
      return element;
    } catch {
      return null;
    }
  }, []);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (audioContextRef.current) return audioContextRef.current;
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioContextRef.current = new Ctor();
      return audioContextRef.current;
    } catch {
      return null;
    }
  }, []);

  /** One analyser per audio element/context, reused across sentences to save CPU. */
  const ensureMouthAnalyser = useCallback(
    (audio: HTMLAudioElement): AudioMouthAnalyser | null => {
      if (mouthRef.current) return mouthRef.current;
      const context = ensureAudioContext();
      if (!context) return null;
      try {
        const analyser = new AudioMouthAnalyser(audio, context);
        mouthRef.current = analyser;
        void analyser.resume();
        return analyser;
      } catch {
        mouthRef.current = null;
        return null;
      }
    },
    [ensureAudioContext],
  );

  /** One real-PCM mouth for decoded audio buffers, reused across sentences. */
  const ensureWebMouth = useCallback(
    (context: AudioContext): WebAudioMouth | null => {
      if (webMouthRef.current) return webMouthRef.current;
      try {
        webMouthRef.current = new WebAudioMouth(context);
        return webMouthRef.current;
      } catch {
        webMouthRef.current = null;
        return null;
      }
    },
    [],
  );

  /** Decodes one MP3 chunk to PCM for low-latency playback and real lip sync. */
  const decodeChunk = useCallback(
    async (blob: Blob): Promise<AudioBuffer | null> => {
      const context = ensureAudioContext();
      if (!context || typeof context.decodeAudioData !== 'function') return null;
      try {
        const bytes = await blob.arrayBuffer();
        return await context.decodeAudioData(bytes);
      } catch {
        return null;
      }
    },
    [ensureAudioContext],
  );

  /** Stops the current Web Audio source immediately (instant interruption). */
  const stopWebSource = useCallback(() => {
    const source = webSourceRef.current;
    webSourceRef.current = null;
    if (source) {
      try {
        source.onended = null;
      } catch {
        // ignore
      }
      try {
        source.stop();
      } catch {
        // already stopped
      }
      try {
        source.disconnect();
      } catch {
        // already disconnected
      }
    }
    try {
      webMouthRef.current?.stop();
    } catch {
      // already stopped
    }
  }, []);

  /** Stops the current clip and releases its URL, keeping the shared player for the next piece. */
  const releaseAudioSource = useCallback(() => {
    if (mouthTimer.current !== null) {
      window.clearInterval(mouthTimer.current);
      mouthTimer.current = null;
    }
    stopWebSource();
    try {
      mouthRef.current?.stop();
    } catch {
      // already stopped
    }
    const audio = audioRef.current;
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
  }, [stopWebSource]);

  /** Releases the player, analyser and any prefetched audio request. */
  const releaseServerAudio = useCallback(() => {
    releaseAudioSource();
    const prefetched = prefetchRef.current;
    prefetchRef.current = null;
    if (prefetched) {
      try {
        prefetched.controller.abort();
      } catch {
        // ignore
      }
    }
  }, [releaseAudioSource]);

  /** Frees the persistent audio resources when the page closes. */
  const disposeServerAudio = useCallback(() => {
    releaseServerAudio();
    const webMouth = webMouthRef.current;
    webMouthRef.current = null;
    if (webMouth) {
      try {
        webMouth.dispose();
      } catch {
        // already closed
      }
    }
    const mouth = mouthRef.current;
    mouthRef.current = null;
    if (mouth) {
      try {
        mouth.dispose();
      } catch {
        // already closed
      }
    }
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // ignore
      }
    }
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context) {
      try {
        void context.close().catch(() => undefined);
      } catch {
        // ignore
      }
    }
  }, [releaseServerAudio]);

  /** Must run inside a tap/keypress handler on iOS so later playback is allowed. */
  const primeVoice = useCallback(() => {
    if (typeof window === 'undefined') return;
    // Only the server voice uses Web Audio / the persistent audio element.
    // A device without a configured server voice pays nothing for priming;
    // the QA panel primes explicitly so its samples can always be compared.
    if (!serverTtsRef.current && !qaEnabledRef.current) return;
    const context = ensureAudioContext();
    if (context && context.state === 'suspended') {
      void context.resume().catch(() => undefined);
    }
    if (audioUnlockedRef.current || speakActiveRef.current) return;
    const audio = ensureAudioElement();
    if (!audio || !audio.paused) return;
    if (typeof URL === 'undefined' || typeof Blob === 'undefined') return;
    try {
      const url = silentClipUrl();
      audio.src = url;
      const cleanup = (unlocked: boolean) => {
        if (unlocked) audioUnlockedRef.current = true;
        try {
          if (audioRef.current === audio && !speakActiveRef.current && audio.src === url) {
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
          }
        } catch {
          // ignore
        }
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      };
      const played = audio.play();
      if (played && typeof played.then === 'function') {
        void played.then(
          () => cleanup(true),
          () => cleanup(false),
        );
      } else {
        window.setTimeout(() => cleanup(true), 80);
      }
    } catch {
      // Playback priming is best-effort; the answer is still written.
    }
  }, [ensureAudioContext, ensureAudioElement]);

  const locale = speechLocale(lang);

  useEffect(() => {
    setRecognitionSupported(recognitionCtor() !== null);
    setSynthesisSupported(synthesisAvailable());
  }, []);

  // Ask the Worker once whether an independent Persian server voice is configured,
  // and ask again after a short failure or when the connection comes back.
  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;
    const check = (attempt: number) => {
      void fetchTtsStatus().then((status) => {
        if (cancelled) return;
        setServerTts(status.configured);
        serverTtsRef.current = status.configured;
        if (!status.configured && attempt < 1) {
          retryTimer = window.setTimeout(() => {
            retryTimer = null;
            if (!cancelled) check(attempt + 1);
          }, 2500);
        }
      });
    };
    check(0);
    const onOnline = () => {
      if (!cancelled) check(1);
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      window.removeEventListener('online', onOnline);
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
      speakActiveRef.current = false;
      listenSession.current += 1;
      permissionPendingRef.current = false;
      clearVisemeTimer();
      clearChunkTimer();
      disposeServerAudio();
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      if (synthesisAvailable()) window.speechSynthesis.cancel();
    },
    [clearVisemeTimer, clearChunkTimer, disposeServerAudio],
  );

  const stopSpeaking = useCallback(() => {
    markQaEnd('stopped');
    speechToken.current += 1;
    speechEnd.current = null;
    speakActiveRef.current = false;
    clearVisemeTimer();
    clearChunkTimer();
    releaseServerAudio();
    if (synthesisAvailable()) window.speechSynthesis.cancel();
    setSpeaking(false);
    forceRest();
  }, [markQaEnd, clearVisemeTimer, clearChunkTimer, releaseServerAudio, forceRest]);

  const stopListening = useCallback(() => {
    listenSession.current += 1;
    permissionPendingRef.current = false;
    setRequestingPermission(false);
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setListening(false);
    setInterim('');
  }, []);

  const speak = useCallback(
    (text: string, speakOptions?: { onEnd?: () => void; engine?: 'auto' | 'server' | 'browser' }) => {
      const clean = text.trim();
      if (!clean) return;
      const browserForced = speakOptions?.engine === 'browser';
      const useServer = browserForced
        ? false
        : serverTtsRef.current || speakOptions?.engine === 'server';
      if (!synthesisAvailable() && !useServer) return;

      // The answer is not recorded by the microphone it interrupts.
      const recognition = recognitionRef.current;
      if (recognition) recognition.abort();
      recognitionRef.current = null;
      setListening(false);
      setInterim('');
      if (!browserForced) primeVoice();

      speechToken.current += 1;
      const token = speechToken.current;
      speechEnd.current = speakOptions?.onEnd ?? null;
      clearVisemeTimer();
      clearChunkTimer();
      releaseServerAudio();
      if (synthesisAvailable()) window.speechSynthesis.cancel();
      setTtsProblem(null);

      const spoken = speechTextForTts(clean.slice(0, 6000), lang);
      // Shorter server chunks start the first sentence sooner; prefetch hides
      // the fetch time of the following chunks behind the current playback.
      const chunks = splitForSpeech(spoken, useServer ? 120 : 220);
      if (chunks.length === 0) {
        speakActiveRef.current = false;
        return;
      }
      if (qaEnabledRef.current) resetQa(useServer ? 'server' : 'browser');
      speakActiveRef.current = true;

      const finishSpeech = (runEnd: boolean) => {
        markQaEnd(qaRef.current.error ? 'error' : runEnd ? 'ended' : 'stopped');
        speakActiveRef.current = false;
        clearVisemeTimer();
        clearChunkTimer();
        releaseServerAudio();
        setSpeaking(false);
        forceRest();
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
        if (qaEnabledRef.current && qaRef.current.engine !== 'browser') emitQa({ engine: 'browser' });
        if (!synthesisAvailable()) {
          setTtsProblem(ttsFailureNote(lang, 'generation'));
          if (qaEnabledRef.current) emitQa({ error: ttsFailureNote(lang, 'generation') });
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
            setMouth(visemeForBoundary(spokenText, event.charIndex));
          };
          utterance.onstart = () => {
            if (speechToken.current !== token) return;
            setSpeaking(true);
            setProblem(null);
            setTtsProblem(null);
            activity.onSpeech(Date.now());
            if (qaEnabledRef.current) {
              const current = qaRef.current;
              if (current.audioStartAt === null && current.requestedAt !== null) {
                const started = qaNow();
                emitQa({
                  speaking: true,
                  audioStartAt: started,
                  startLatencyMs: Math.round(started - current.requestedAt),
                });
              } else {
                emitQa({ speaking: true });
              }
            }
            setMouth(visemeForBoundary(spokenText, 0));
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
                setMouth('rest');
                return;
              }
              if (!sawBoundary) {
                setMouth(visemeAtTime(spokenText, (now - startedAt) / 1000));
              }
            }, 60);
          };
          utterance.onend = () => {
            if (speechToken.current !== token) return;
            clearVisemeTimer();
            activity.onEnd();
            setMouth('rest');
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
              if (qaEnabledRef.current) emitQa({ error: ttsFailureNote(lang, 'generation') });
            }
            finishSpeech(false);
          };
          synth.speak(utterance);
        };
        speakChunk(startIndex);
      };

      const startServer = (startIndex: number) => {
        const playbackFallback = (index: number) => {
          // A failed play may mean iOS released the element; the next gesture re-primes it.
          audioUnlockedRef.current = false;
          releaseServerAudio();
          if (browserCanRead()) {
            setTtsProblem(null);
            startBrowser(index);
            return;
          }
          setTtsProblem(ttsFailureNote(lang, 'playback'));
          if (qaEnabledRef.current) emitQa({ error: ttsFailureNote(lang, 'playback') });
          finishSpeech(false);
        };
        const createJob = (index: number) => {
          const controller = new AbortController();
          return {
            index,
            controller,
            promise: synthesizeServerSpeech(chunks[index], lang, { signal: controller.signal }).then(
              async (outcome) => ({
                outcome,
                buffer: outcome.ok ? await decodeChunk(outcome.audio) : null,
              }),
            ),
          };
        };
        const takeJob = (index: number) => {
          const existing = prefetchRef.current;
          if (existing && existing.index === index) {
            prefetchRef.current = null;
            return existing;
          }
          if (existing) {
            prefetchRef.current = null;
            try {
              existing.controller.abort();
            } catch {
              // ignore
            }
          }
          return createJob(index);
        };
        const prefetchNext = (fromIndex: number) => {
          const next = fromIndex + 1;
          if (speechToken.current !== token || next >= chunks.length) return;
          if (prefetchRef.current && prefetchRef.current.index === next) return;
          const previous = prefetchRef.current;
          prefetchRef.current = null;
          if (previous) {
            try {
              previous.controller.abort();
            } catch {
              // ignore
            }
          }
          prefetchRef.current = createJob(next);
        };

        const playBuffer = (buffer: AudioBuffer, piece: string, index: number): boolean => {
          const context = ensureAudioContext();
          if (!context) return false;
          const mouth = ensureWebMouth(context);
          if (!mouth) return false;
          if (context.state === 'suspended') {
            void context.resume().catch(() => undefined);
          }
          let source: AudioBufferSourceNode;
          try {
            source = context.createBufferSource();
            source.buffer = buffer;
            source.connect(mouth.input);
          } catch {
            return false;
          }
          const stopMouth = () => {
            if (mouthTimer.current !== null) {
              window.clearInterval(mouthTimer.current);
              mouthTimer.current = null;
            }
            try {
              mouth.stop();
            } catch {
              // ignore
            }
          };
          stopMouth();
          webSourceRef.current = source;
          const startMouth = () => {
            if (mouthTimer.current !== null) return;
            mouthTimer.current = window.setInterval(() => {
              if (speechToken.current !== token || webSourceRef.current !== source) {
                stopMouth();
                return;
              }
              try {
                // Real PCM amplitude drives the mouth on every browser, including iOS Safari.
                const sample = mouth.sampleWithRms();
                setMouth(poseToViseme(sample.pose));
                if (qaEnabledRef.current) {
                  const peak = Math.max(qaRef.current.peakRms, sample.rms);
                  emitQa({ rms: sample.rms, peakRms: peak });
                }
              } catch {
                setMouth('rest');
              }
            }, 50);
          };
          source.onended = () => {
            if (webSourceRef.current === source) webSourceRef.current = null;
            try {
              source.disconnect();
            } catch {
              // ignore
            }
            if (speechToken.current !== token) return;
            stopMouth();
            setMouth('rest');
            if (index + 1 < chunks.length) {
              chunkTimer.current = window.setTimeout(() => {
                chunkTimer.current = null;
                if (speechToken.current === token) playChunk(index + 1);
              }, pauseAfterChunk(piece));
              return;
            }
            finishSpeech(true);
          };
          try {
            source.start();
          } catch {
            if (webSourceRef.current === source) webSourceRef.current = null;
            try {
              source.disconnect();
            } catch {
              // ignore
            }
            return false;
          }
          if (qaEnabledRef.current) {
            const requested = qaRef.current.requestedAt;
            const started = qaNow();
            emitQa({
              engine: 'server',
              speaking: true,
              audioStartAt: started,
              startLatencyMs: requested !== null ? Math.round(started - requested) : null,
            });
          }
          setSpeaking(true);
          setProblem(null);
          setTtsProblem(null);
          startMouth();
          prefetchNext(index);
          return true;
        };

        const playElement = (blob: Blob, piece: string, index: number) => {
          const audio = ensureAudioElement();
          if (!audio) {
            playbackFallback(index);
            return;
          }
          let url = '';
          try {
            url = URL.createObjectURL(blob);
          } catch {
            playbackFallback(index);
            return;
          }
          audioUrlRef.current = url;
          const analyser = ensureMouthAnalyser(audio);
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
                setMouth('rest');
                return;
              }
              if (analyser) {
                try {
                  const sample = analyser.sampleWithRms();
                  setMouth(poseToViseme(sample.pose));
                  if (qaEnabledRef.current) {
                    const peak = Math.max(qaRef.current.peakRms, sample.rms);
                    emitQa({ rms: sample.rms, peakRms: peak });
                  }
                } catch {
                  setMouth('rest');
                }
                return;
              }
              const duration =
                Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : estimated;
              const ratio = Math.min(1, Math.max(0, audio.currentTime / Math.max(0.05, duration)));
              const elapsed = ratio * estimated || (Date.now() - startedAt) / 1000;
              setMouth(visemeAtTime(piece, elapsed));
            }, 50);
          };
          const detachClip = () => {
            try {
              audio.onplaying = null;
              audio.onended = null;
              audio.onerror = null;
              audio.pause();
              audio.removeAttribute('src');
              audio.load();
            } catch {
              // ignore
            }
            if (audioUrlRef.current === url) {
              audioUrlRef.current = null;
              try {
                URL.revokeObjectURL(url);
              } catch {
                // ignore
              }
            }
          };
          const fallback = () => {
            stopMouth();
            setMouth('rest');
            playbackFallback(index);
          };
          audio.onplaying = () => {
            if (speechToken.current !== token) return;
            if (qaEnabledRef.current) {
              const requested = qaRef.current.requestedAt;
              const started = qaNow();
              emitQa({
                engine: 'server',
                speaking: true,
                audioStartAt: qaRef.current.audioStartAt ?? started,
                startLatencyMs:
                  qaRef.current.startLatencyMs ?? (requested !== null ? Math.round(started - requested) : null),
              });
            }
            setSpeaking(true);
            setProblem(null);
            setTtsProblem(null);
            startMouth();
            prefetchNext(index);
          };
          audio.onended = () => {
            if (speechToken.current !== token) return;
            stopMouth();
            setMouth('rest');
            detachClip();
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
            audio.src = url;
            audio.load();
            const played = audio.play();
            if (played && typeof played.then === 'function') {
              void played.catch(() => {
                if (speechToken.current !== token) return;
                fallback();
              });
            }
          } catch {
            fallback();
          }
        };

        const playChunk = (index: number) => {
          if (speechToken.current !== token) return;
          const piece = chunks[index];
          if (piece === undefined) {
            finishSpeech(true);
            return;
          }
          const job = takeJob(index);
          ttsAbort.current = job.controller;
          void job.promise.then(({ outcome: result, buffer }) => {
            if (speechToken.current !== token) return;
            if (ttsAbort.current === job.controller) ttsAbort.current = null;
            if (!result.ok) {
              if (result.kind === 'cancelled') return;
              if (result.kind === 'not-configured') {
                setServerTts(false);
                serverTtsRef.current = false;
                setTtsProblem(null);
                releaseServerAudio();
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
              if (qaEnabledRef.current) emitQa({ error: ttsFailureNote(lang, 'generation') });
              finishSpeech(false);
              return;
            }
            if (buffer && playBuffer(buffer, piece, index)) return;
            playElement(result.audio, piece, index);
          });
        };
        playChunk(startIndex);
      };

      if (useServer) startServer(0);
      else startBrowser(0);
    },
    [lang, locale, primeVoice, setMouth, forceRest, clearVisemeTimer, clearChunkTimer, releaseServerAudio, ensureAudioElement, ensureMouthAnalyser, ensureWebMouth, ensureAudioContext, decodeChunk, emitQa, resetQa, markQaEnd],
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
      speakActiveRef.current = false;
      clearVisemeTimer();
      clearChunkTimer();
      releaseServerAudio();
      window.speechSynthesis.cancel();
      setSpeaking(false);
      forceRest();
    },
    [lang, locale, clearVisemeTimer, clearChunkTimer, releaseServerAudio, forceRest],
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
      speakActiveRef.current = false;
      clearVisemeTimer();
      releaseServerAudio();
      setSpeaking(false);
      forceRest();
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
    [lang, locale, clearVisemeTimer, releaseServerAudio, forceRest],
  );

  /**
   * Asks for the microphone permission once, inside the visitor's tap, and
   * releases the temporary stream before speech recognition starts. That
   * removes the second tap the browser otherwise needed after its permission
   * prompt interrupted the first recognition attempt.
   */
  const ensureMicrophonePermission = useCallback(async (): Promise<{
    ok: boolean;
    code?: string;
  }> => {
    if (permissionGrantedRef.current) return { ok: true };
    if (typeof navigator === 'undefined') return { ok: true };
    const media = navigator.mediaDevices;
    if (!media || typeof media.getUserMedia !== 'function') {
      // Older browsers let the speech engine ask for the microphone itself.
      return { ok: true };
    }
    try {
      const stream = await media.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      permissionGrantedRef.current = true;
      return { ok: true };
    } catch (error) {
      const name =
        error && typeof error === 'object' && 'name' in error
          ? String((error as { name?: string }).name ?? '')
          : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        permissionGrantedRef.current = false;
      }
      return { ok: false, code: name || 'not-allowed' };
    }
  }, []);

  const startListening = useCallback(
    (onFinal: (text: string) => void) => {
      const Ctor = recognitionCtor();
      if (!Ctor) {
        setProblem(voiceProblem('unsupported', lang));
        return;
      }
      if (permissionPendingRef.current) return;
      const session = ++listenSession.current;

      // Talking over the answer: the speaker stops first, so the microphone
      // hears the visitor and not the hologram.
      primeVoice();
      speechToken.current += 1;
      speechEnd.current = null;
      speakActiveRef.current = false;
      clearVisemeTimer();
      clearChunkTimer();
      releaseServerAudio();
      if (synthesisAvailable()) window.speechSynthesis.cancel();
      setSpeaking(false);
      forceRest();

      const previous = recognitionRef.current;
      if (previous) previous.abort();
      recognitionRef.current = null;
      setListening(false);
      setInterim('');

      const begin = () => {
        if (session !== listenSession.current) return;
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
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            permissionGrantedRef.current = false;
          }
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
      };

      const needsExplicitPermission =
        !permissionGrantedRef.current &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia);
      if (!needsExplicitPermission) {
        setProblem(null);
        begin();
        return;
      }

      permissionPendingRef.current = true;
      setRequestingPermission(true);
      setProblem(null);
      void (async () => {
        const result = await ensureMicrophonePermission();
        if (session !== listenSession.current) return;
        permissionPendingRef.current = false;
        setRequestingPermission(false);
        if (!result.ok) {
          setProblem(voiceProblem(result.code, lang));
          return;
        }
        begin();
      })();
    },
    [
      lang,
      locale,
      primeVoice,
      clearVisemeTimer,
      clearChunkTimer,
      releaseServerAudio,
      forceRest,
      ensureMicrophonePermission,
    ],
  );

  const browserMissingPersian =
    synthesisSupported && lang === 'fa' && voiceCount > 0 && voiceName === null;
  const missingVoice = !serverTts && browserMissingPersian;
  const canSpeak = serverTts || (synthesisSupported && !browserMissingPersian);

  return {
    recognitionSupported,
    synthesisSupported,
    listening,
    requestingPermission,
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
    primeVoice,
    qa,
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
