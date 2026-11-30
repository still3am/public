import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import MotionGradient from "@/components/MotionGradient";
import { flowColors } from "@/lib/flowArtwork";

// The cover and the studio glow share the mix palette.
export default function FlowArtwork({ seed = "", colors, className = "", label = "FLOW" }) {
  const palette = colors || flowColors(seed);
  const cover = useRef(null);
  const [glow, setGlow] = useState(null);
  useEffect(() => {
    if (className === "studio-art-flow") {
      setGlow(cover.current?.closest(".playlist-studio-panel")?.querySelector(".studio-glow") || null);
    }
  }, [className]);
  const hasColor = palette.some((color) => /^#[\da-f]{6}$/i.test(color) && !/^#([\da-f]{2})\1\1$/i.test(color));
  return (
    <div ref={cover} className={"studio-flow " + className}>
      <MotionGradient colors={palette} speed={0.5} className="studio-flow-canvas" />
      {glow && hasColor ? createPortal(
        <MotionGradient colors={palette} speed={0.5} style={{ position: "absolute", inset: 0, opacity: 0.24 }} />,
        glow
      ) : null}
      <span className="studio-flow-shade" aria-hidden="true" />
      {label ? <span className="studio-flow-label">{label}</span> : null}
    </div>
  );
}