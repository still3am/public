import { useEffect, useRef, useState } from "react";

/**
 * Rings the bell the moment a new notification arrives: true for a few seconds
 * whenever the unread count grows, so the indicator is noticed without a toast.
 */
export function useNotificationRing(count) {
  const [ringing, setRinging] = useState(false);
  const previous = useRef(count);
  useEffect(() => {
    if (count > previous.current) {
      setRinging(true);
      previous.current = count;
      const timer = setTimeout(() => setRinging(false), 2800);
      return () => clearTimeout(timer);
    }
    previous.current = count;
  }, [count]);
  return ringing;
}