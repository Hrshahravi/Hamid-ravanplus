import './mindverse.css';
import MindverseApp from './MindverseApp';

/*
 * شبکه همدلی — the MINDVERSE module from pedrammokarrami/Hamid-ravanplus-social
 * (commit 41d488984edde1d29b903c53d5cafe5f427f9f4c), mounted inside RavanPlus.
 *
 * The reference UI is English and was laid out left-to-right, so the module
 * carries `dir="ltr"` and `lang="en"` on its own root: its layout, typography
 * and navigation render exactly as in the reference even while RavanPlus is in
 * Persian RTL around it. RavanPlus's header, page chrome and other screens
 * stay RTL and unchanged.
 */
export function HamdeliNetwork() {
  return (
    <div
      className="hamdeli-embed min-h-screen"
      dir="ltr"
      lang="en"
      data-testid="hamdeli-network"
    >
      <MindverseApp />
    </div>
  );
}

export default HamdeliNetwork;
