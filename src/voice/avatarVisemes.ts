export type AvatarViseme = 'aa' | 'E' | 'I' | 'O' | 'U' | 'rest';

/*
 * A small Persian viseme map for the consultation avatar.
 *
 * It is not a linguistic phonetic engine: it groups Persian letters by the
 * mouth shape they need, so a spoken word can move the right blendshape even
 * when the browser's speech engine gives only a character boundary. A browser
 * that gives no boundary falls back to the character clock in useSpeechVoice.
 */
export function visemeForChar(char: string): AvatarViseme {
  const value = char.trim();
  if (!value) return 'rest';
  if ('آا'.includes(value)) return 'aa';
  if ('یيِ'.includes(value)) return 'I';
  if ('وؤُ'.includes(value)) return 'O';
  if ('بپم'.includes(value)) return 'rest';
  if ('ف'.includes(value)) return 'U';
  if ('شژچج'.includes(value)) return 'U';
  if ('سزصضطظذث'.includes(value)) return 'I';
  if ('رلن'.includes(value)) return 'E';
  if ('کگخغقحع'.includes(value)) return 'aa';
  return 'aa';
}

/** The viseme for the character at an index, or rest when there is none. */
export function visemeAt(text: string, index: number): AvatarViseme {
  if (!Number.isFinite(index) || index < 0 || index >= text.length) return 'rest';
  return visemeForChar(text[index]);
}

/**
 * A fallback character clock for a browser whose speech engine fires no
 * boundary event. It is still built from the answer's own letters, at a calm
 * Persian reading pace; it is not a measurement of the audio waveform.
 */
export function visemeAtElapsed(text: string, seconds: number): AvatarViseme {
  if (!Number.isFinite(seconds) || seconds < 0 || text.length === 0) return 'rest';
  const index = Math.min(text.length - 1, Math.floor(seconds * 13));
  return visemeAt(text, index);
}
