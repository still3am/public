import MotionGradient from "@/components/MotionGradient";

export const melodyColors = Object.freeze({
  indigo: "#10123B",
  cyan: "#24DBFC",
  violet: "#7450FF",
  magenta: "#F328C1",
  lime: "#B8F784",
});

const COLORS = Object.values(melodyColors);

export default function MelodyFlow(props) {
  return <MotionGradient {...props} colors={COLORS} />;
}
