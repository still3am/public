import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AudioLines } from "lucide-react";
import MotionGradient from "@/components/MotionGradient";
import { useAuth } from "@/lib/AuthContext";
import MelodyAssistant, { MELODY_COLORS } from "./MelodyAssistant";

export default function MelodyLauncher() {
  const { user } = useAuth();
  const { key: locationKey } = useLocation();
  const trigger = useRef(null);
  const [session, setSession] = useState(null);
  const scope = JSON.stringify([user?.id ?? null, locationKey]);
  const expanded = session === scope;

  useEffect(() => {
    setSession(null);
  }, [scope]);

  return <>
    <button ref={trigger} type="button" className="melody-launch" aria-label="Open MELODY" title="MELODY"
      aria-haspopup="dialog" aria-expanded={expanded} onClick={() => setSession(expanded ? null : scope)}>
      <MotionGradient colors={MELODY_COLORS} className="melody-launch-flow" />
      <AudioLines size={19} aria-hidden="true" />
    </button>
    {expanded && <MelodyAssistant onClose={() => {
      setSession(null);
      trigger.current?.focus();
    }} />}
  </>;
}
