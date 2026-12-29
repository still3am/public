import { createContext, useContext, useEffect, useRef, useState, lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/lib/AuthContext";
import ErrorBoundary from "@/components/ErrorBoundary";
import {isNovaAdmin} from "@/lib/novaInbox";
const MelodyAssistant=lazy(()=>import("./MelodyAssistant"));
const NovaAdminPanel=lazy(()=>import("./NovaAdminPanel"));

const MelodyPanelContext = createContext(null);
const NOVA_OPEN_KEY="public:nova-panel-open:v1";
function savedNovaScope(){try{return sessionStorage.getItem(NOVA_OPEN_KEY);}catch{return null;}}
function persistNovaScope(value){try{if(value)sessionStorage.setItem(NOVA_OPEN_KEY,value);else sessionStorage.removeItem(NOVA_OPEN_KEY);}catch{}}


export function useMelodyPanel() {
  return useContext(MelodyPanelContext);
}

export default function MelodyPanelProvider({ children }) {
  const { user } = useAuth();
  const admin = isNovaAdmin(user);
  const { key: locationKey } = useLocation();
  const docked = !useIsMobile();
  const scope = admin ? JSON.stringify([user.id,"nova"]) : JSON.stringify([user?.id ?? null,"melody",docked?"desktop":locationKey]);
  const [openScope, setOpenScope] = useState(null);
  const opener = useRef(null);
  const expanded = openScope === scope;

  useEffect(() => {
    const previous=savedNovaScope();
    if(user?.id&&previous&&(!admin||previous!==scope))persistNovaScope(null);
    setOpenScope(open => open===scope||admin&&previous===scope?scope:null);
  }, [scope,admin,user?.id]);
  useEffect(()=>{const clear=()=>{persistNovaScope(null);setOpenScope(null);opener.current=null;};window.addEventListener("account:cleared",clear);return()=>window.removeEventListener("account:cleared",clear);},[]);

  function close() {
    if(admin)persistNovaScope(null);
    setOpenScope(null);
    const button = opener.current;
    opener.current = null;
    if (button?.isConnected && button.getClientRects().length) button.focus({ preventScroll: true });
  }

  function toggle(button) {
    if (expanded) close();
    else {
      opener.current = button;
      if(admin)persistNovaScope(scope);
      setOpenScope(scope);
    }
  }

  return <MelodyPanelContext.Provider value={{ docked, expanded, toggle, admin, label:admin?"NOVA":"MELODY" }}>
    {children}
    {expanded && <ErrorBoundary scope="page" resetKey={scope}><Suspense fallback={<div role="status" className="fixed z-[90] bottom-[max(90px,env(safe-area-inset-bottom))] right-4 flex items-center gap-3 rounded-2xl border border-border bg-background px-4 py-2 shadow-lg text-sm"><span>Opening {admin?"NOVA":"MELODY"}…</span><button className="h-11 px-3 font-semibold" onClick={close}>Cancel</button></div>}>
      {admin?<NovaAdminPanel key={scope} docked={docked} onClose={close}/>:<MelodyAssistant key={scope} docked={docked} onClose={close}/>}
    </Suspense></ErrorBoundary>}
  </MelodyPanelContext.Provider>;
}
