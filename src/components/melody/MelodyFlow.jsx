import MotionGradient from "@/components/MotionGradient";

export const melodyColors = Object.freeze({
  indigo: "#171844",
  blue: "#5369F7",
  lilac: "#A875EF",
  rose: "#E95291",
  apricot: "#FFAF83",
});

const COLORS = Object.values(melodyColors);

export default function MelodyFlow(props) {
  return <MotionGradient {...props} colors={COLORS} />;
}
