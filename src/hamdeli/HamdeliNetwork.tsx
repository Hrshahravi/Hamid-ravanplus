import './mindverse.css';
import MindverseApp from './MindverseApp';

/*
 * شبکه همدلی — the MINDVERSE module from pedrammokarrami/Hamid-ravanplus-social
 * (commit 41d488984edde1d29b903c53d5cafe5f427f9f4c), mounted inside RavanPlus.
 *
 * MINDVERSE is Persian-first now: its root carries `dir="rtl"` and
 * `lang="fa-IR"` and uses Vazirmatn, so the whole module — portal, navigation,
 * Connect, Clubs, Meditate, Academy and Wellness — renders right to left inside
 * RavanPlus, whether RavanPlus itself is in Persian or English.
 */
export function HamdeliNetwork() {
  return (
    <div
      className="hamdeli-embed min-h-screen"
      dir="rtl"
      lang="fa-IR"
      data-testid="hamdeli-network"
    >
      <MindverseApp />
    </div>
  );
}

export default HamdeliNetwork;
