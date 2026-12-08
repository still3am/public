import MelodyMark from "./MelodyMark";
import { useMelodyPanel } from "./MelodyPanelProvider";

export default function MelodyLauncher() {
  const panel = useMelodyPanel();
  return <button type="button" className="melody-launch" aria-label="Open MELODY" title="MELODY"
    aria-haspopup="dialog" aria-expanded={panel?.expanded ?? false} onClick={event => panel?.toggle(event.currentTarget)}>
    <MelodyMark />
  </button>;
}
