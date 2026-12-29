import MelodyMark from "./MelodyMark";
import NovaAdminMark from "./NovaAdminMark";
import { useMelodyPanel } from "./MelodyPanelProvider";

export default function MelodyLauncher() {
  const panel = useMelodyPanel();
  return <button type="button" className="melody-launch" aria-label={"Open "+(panel?.label||"MELODY")} title={panel?.label||"MELODY"}
    aria-haspopup="dialog" aria-expanded={panel?.expanded ?? false} onClick={event => panel?.toggle(event.currentTarget)}>
    {panel?.admin?<NovaAdminMark/>:<MelodyMark/>}
  </button>;
}
