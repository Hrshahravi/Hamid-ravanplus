import type { LocaleCode } from '../../types/mindsync';
import type { AvatarViseme } from '../../voice/avatarVisemes';
import type { AvatarExpression } from '../../voice/avatarExpression';
import { ConsultantAvatar } from '../consult/ConsultantAvatar';

/*
 * The chat page's 3D companion.
 *
 * It is the same Noor as the consultation page and the eight clinic rooms, now
 * rendered as a luminous cyan digital-woman hologram on the CC0 HumanForge rig
 * (with the older Rocketbox and Grab3D GLBs as fallbacks). The real ARKit and
 * Persian vowel lip-sync targets stay live. It is an AI assistant, not a
 * licensed psychologist. The chat page keeps its own `doctor-hologram` test
 * ids and its compact stage; the state still follows the conversation: idle,
 * listening, thinking or speaking.
 */

export type HologramState = 'idle' | 'listening' | 'thinking' | 'speaking';

export function DoctorHologram({
  lang,
  state,
  accentHex,
  name,
  viseme = 'rest',
  expression = 'neutral',
}: {
  lang: LocaleCode;
  state: HologramState;
  accentHex: string;
  name: string;
  viseme?: AvatarViseme;
  expression?: AvatarExpression;
}) {
  return (
    <ConsultantAvatar
      lang={lang}
      state={state}
      viseme={viseme}
      expression={expression}
      variant="chat"
      accentHex={accentHex}
      name={name}
    />
  );
}
