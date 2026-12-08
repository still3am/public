import { useEffect, useState } from "react";
import MotionGradient from "@/components/MotionGradient";
import { getCachedUser, getUsersByIds } from "@/lib/userLookup";

const PUBLIC_PROFILE_ID = "6a5676aa61ea8a51237aa4ef";
const PUBLIC_COLORS = ["#eed400", "#f51511", "#000000", "#032dd0", "#00c4ff"];

function profilePalette(profile) {
  const colors = Array.isArray(profile?.profile_background_colors)
    ? profile.profile_background_colors.filter((value) => /^#[\da-f]{6}$/i.test(value)).slice(0, 5)
    : [];
  return profile?.profile_background_mode === "custom" && colors.length ? colors : PUBLIC_COLORS;
}

export function usePublicMelodyColors() {
  const [colors, setColors] = useState(() => profilePalette(getCachedUser(PUBLIC_PROFILE_ID)));
  useEffect(() => {
    let active = true;
    let revision = 0;
    function refresh() {
      const request = ++revision;
      getUsersByIds([PUBLIC_PROFILE_ID]).then(([profile]) => {
        if (active && request === revision) setColors(profilePalette(profile));
      }).catch(() => {});
    }
    refresh();
    window.addEventListener("profiles:changed", refresh);
    window.addEventListener("account:cleared", refresh);
    return () => {
      active = false;
      window.removeEventListener("profiles:changed", refresh);
      window.removeEventListener("account:cleared", refresh);
    };
  }, []);
  return colors;
}

const FLOW_PHASES = {
  ready: { order: [3, 4, 2], speed: 0.48 },
  listening: { order: [4, 3, 2], speed: 0.76 },
  hearing: { order: [4, 0, 3], speed: 1.3 },
  thinking: { order: [3, 2, 4], speed: 0.49 },
  warm: { order: [0, 4, 3], speed: 0.9 },
  bright: { order: [0, 1, 4], speed: 1.3 },
  gentle: { order: [3, 4, 2], speed: 0.38 },
};

export function melodyFlowStyle(colors, phase) {
  const flow = FLOW_PHASES[phase] || FLOW_PHASES.ready;
  return { colors: flow.order.map(index => colors[index % colors.length]), speed: flow.speed };
}

const SHOW_PALETTES = {
  fireworks: [
    ["#ff275d", "#ff7900", "#fff09a", "#ff00b7", "#ae42ff"],
    ["#084dff", "#00e7ff", "#d9ffff", "#7b31ff", "#fd26ea"],
    ["#05f198", "#e0ff39", "#fff5ba", "#15d6ff", "#ab4dff"],
    ["#ff3b2c", "#ffb600", "#fff7c9", "#ff39a0", "#7550ff"],
  ],
  lights: [
    ["#023fff", "#26eaff", "#d0fffb", "#873dff", "#f72dff"],
    ["#632bff", "#ff31cf", "#ffe3f3", "#ff921e", "#ffe436"],
    ["#00a853", "#51ffca", "#defff6", "#016bff", "#d359ff"],
  ],
};

export default function MelodyFlow({ phase, show, ...props }) {
  const colors = usePublicMelodyColors();
  const [beat, setBeat] = useState(null);
  useEffect(() => {
    if (!show || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let index = 0;
    const timer = setInterval(() => setBeat({ show, index: ++index }), show.mode === "fireworks" ? 1450 : 1950);
    return () => clearInterval(timer);
  }, [show]);
  const palettes = SHOW_PALETTES[show?.mode];
  const flow = palettes
    ? { colors: palettes[(beat?.show === show ? beat.index : 0) % palettes.length], speed: show.mode === "fireworks" ? 1.4 : 1.05 }
    : phase ? melodyFlowStyle(colors, phase) : { colors, speed: 0.65 };
  const energy = show ? 1.35 : { hearing: 1, listening: 0.62, bright: 1.15, warm: 0.9, gentle: 0.48, thinking: 0.36 }[phase] ?? 0.45;
  return <MotionGradient variant="melody" energy={energy} {...flow} {...props} />;
}
