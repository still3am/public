import { useLayoutEffect, useState } from "react";
import MotionGradient from "@/components/MotionGradient";
import { useTheme } from "@/lib/useTheme";

const ORIGINAL = ["#161616", "#414141", "#777777", "#b1b1b1", "#555555"];
const TONES = [0.12, 0.27, 0.43, 0.61, 0.33];

function hexColor(hue, saturation, lightness) {
  const amplitude = saturation * Math.min(lightness, 1 - lightness);
  return "#" + [0, 8, 4].map((offset) => {
    const wave = (offset + hue / 30) % 12;
    const value = lightness - amplitude * Math.max(-1, Math.min(wave - 3, 9 - wave, 1));
    return Math.round(255 * value).toString(16).padStart(2, "0");
  }).join("");
}

export default function MelodyFlow(props) {
  const { theme, palette } = useTheme();
  const [colors, setColors] = useState(ORIGINAL);

  useLayoutEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    const hue = parseFloat(styles.getPropertyValue("--palette-hue"));
    const saturation = parseFloat(styles.getPropertyValue("--palette-saturation"));
    if (palette === "Original" || !Number.isFinite(hue) || !Number.isFinite(saturation)) {
      setColors(ORIGINAL);
      return;
    }
    setColors(TONES.map((tone) => hexColor(hue, saturation / 100, tone)));
  }, [palette, theme]);

  return <MotionGradient {...props} colors={colors} />;
}
