import MotionGradient from "@/components/MotionGradient";
import { flowColors } from "@/lib/flowArtwork";

// The studio's neutral cover, drawn live so every draft has artwork before
// anything is uploaded: gray fields over charcoal, never colour.
export default function FlowArtwork({ seed = "", colors, className = "", label = "FLOW" }) {
  const palette = colors || flowColors(seed);
  return (
    <div className={"studio-flow " + className}>
      <MotionGradient colors={palette} speed={0.5} className="studio-flow-canvas" />
      <span className="studio-flow-shade" aria-hidden="true" />
      {label ? <span className="studio-flow-label">{label}</span> : null}
    </div>
  );
}