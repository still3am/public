import {releasedRecapYear} from '@/lib/recapRelease';
import {useEffect} from 'react';
import {base44} from '@/api/base44Client';

export function useRecapNotification(user) {
  const uid = user?.id;
  const enabled = !!uid && !user.disabled && !user.is_blocked;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let busy = false;
    let lastCheck = 0;
    let retry;
    const check = async () => {
      const year = releasedRecapYear();
      if (year === null) return;
      const key = 'public:recap-notice:' + uid + ':' + year;
      if (busy || !navigator.onLine) return;
      try { if (sessionStorage.getItem(key)) return; } catch { /* Storage is optional. */ }
      const wait = 60_000 - (Date.now() - lastCheck);
      if (wait > 0) {
        clearTimeout(retry);
        retry = setTimeout(check, wait);
        return;
      }
      busy = true;
      lastCheck = Date.now();
      try {
        const existing=await base44.entities.Notification.filter({user_id:uid,source_key:'recap:'+year},'-created_date',1).catch(()=>null);
        if(!active)return;
        const {data} = (existing?.items??existing)?.length ? {data:{ready:true,year}} : await base44.functions.invoke('recapReady', {});
        if (!active || !data?.ready || data.year !== year) return;
        try { sessionStorage.setItem(key, '1'); } catch { /* A retry can safely recheck. */ }
        window.dispatchEvent(new Event('notifications:changed'));
      } catch { /* Retry on the next eligible app event. */ }
      finally { busy = false; }
    };
    void check();
    for (const event of ['focus','online','listening:changed','recentplays:change']) window.addEventListener(event,check);
    return () => {
      active = false;
      clearTimeout(retry);
      for (const event of ['focus','online','listening:changed','recentplays:change']) window.removeEventListener(event,check);
    };
  },[uid,enabled]);
}
