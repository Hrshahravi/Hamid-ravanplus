import type { LocaleCode } from '../../types/mindsync';
import type { AvatarViseme } from '../../voice/avatarVisemes';
import type { AvatarExpression } from '../../voice/avatarExpression';
import { ConsultantAvatar } from '../consult/ConsultantAvatar';

/*
 * The chat page's 3D companion.
 *
 * It is the same Noor as the consultation page and the eight clinic rooms:
 * the Microsoft Rocketbox Business_Female_01 (MIT) premium rig built by
 * scripts/buildPremiumAvatar.py into public/models/ravanplus-noor-lite.glb
 * (1024 KTX2 maps, then progressively ravanplus-noor-hd.glb on capable
 * devices), with real ARKit and Persian viseme blendshapes. The previous
 * CC0 Grab3D woman is kept only as the fallback. It is an AI assistant, not a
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
