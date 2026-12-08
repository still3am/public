import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/lib/AuthContext";
import MelodyAssistant from "./MelodyAssistant";

const MelodyPanelContext = createContext(null);

export function useMelodyPanel() {
  return useContext(MelodyPanelContext);
}

export default function MelodyPanelProvider({ children }) {
  const { user } = useAuth();
  const { key: locationKey } = useLocation();
  const docked = !useIsMobile();
  const scope = JSON.stringify([user?.id ?? null, docked ? "desktop" : locationKey]);
  const [openScope, setOpenScope] = useState(null);
  const opener = useRef(null);
  const expanded = openScope === scope;

  useEffect(() => {
    setOpenScope(open => open === scope ? open : null);
  }, [scope]);

  function close() {
    setOpenScope(null);
    const button = opener.current;
    opener.current = null;
    if (button?.isConnected && button.getClientRects().length) button.focus({ preventScroll: true });
  }

  function toggle(button) {
    if (expanded) close();
    else {
      opener.current = button;
      setOpenScope(scope);
    }
  }

  return <MelodyPanelContext.Provider value={{ docked, expanded, toggle }}>
    {children}
    {expanded && <MelodyAssistant key={scope} docked={docked} onClose={close} />}
  </MelodyPanelContext.Provider>;
}
