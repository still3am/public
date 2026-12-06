import { useEffect, useMemo, useState } from "react";

export function useWordReveal(text) {
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  const [progress, setProgress] = useState({ text: null, count: 0 });
  const count = progress.text === text ? progress.count : 0;

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || !text) {
      setProgress({ text, count: words.length });
      return;
    }

    const step = Math.max(1, Math.ceil(words.length / 30));
    let next = 0;
    const timer = window.setInterval(() => {
      next = Math.min(words.length, next + step);
      setProgress({ text, count: next });
      if (next === words.length) window.clearInterval(timer);
    }, 65);
    return () => window.clearInterval(timer);
  }, [text, words]);

  return { visibleText: words.slice(0, count).join(""), finishedTyping: count >= words.length };
}
