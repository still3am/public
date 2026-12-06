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

export default function MelodyFlow(props) {
  const colors = usePublicMelodyColors();
  return <MotionGradient {...props} colors={colors} />;
}
