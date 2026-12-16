import './melody-mark.css';
import MelodyFlow from "./MelodyFlow";

export default function MelodyMark() {
  return <span className="melody-mark" aria-hidden="true">
    <MelodyFlow className="melody-mark-flow" speed={0.65} />
  </span>;
}
