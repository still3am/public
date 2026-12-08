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
  listening: { order: [4, 3, 2], speed: 0.8 },
  hearing: { order: [4, 0, 3], speed: 1.15 },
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
    ["#26122f", "#ff497d", "#ffab35", "#7946ff", "#ffe28a"],
    ["#191739", "#7e5dff", "#40d9ff", "#ff537e", "#f6b94a"],
    ["#082f3f", "#1ce2c3", "#b3f768", "#5367ff", "#ff89bc"],
  ],
  lights: [
    ["#112947", "#2275ff", "#52e9ef", "#7545ef", "#9ca4ff"],
    ["#22203e", "#993eff", "#f467d7", "#3d92ff", "#ffb477"],
    ["#15363b", "#54f1b4", "#299dfb", "#b663fb", "#ffd267"],
  ],
};

export default function MelodyFlow({ phase, show, ...props }) {
  const colors = usePublicMelodyColors();
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!show || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setBeat(value => value + 1), 1350);
    return () => clearInterval(timer);
  }, [show]);
  const palettes = SHOW_PALETTES[show?.mode];
  const flow = palettes
    ? { colors: palettes[beat % palettes.length], speed: show.mode === "fireworks" ? 1.45 : 0.85 }
    : phase ? melodyFlowStyle(colors, phase) : { colors, speed: 0.65 };
  return <MotionGradient {...flow} {...props} />;
}
