import { useCallback, useEffect, useRef } from "react";
import { ArrowUp, Loader2 } from "lucide-react";

const MAX_LENGTH = 600;
const MAX_LINES = 3;

// The one fixed control at the bottom of the studio: describe a mix to build
// one, then the same field refines it. One send button, one job.
export default function StudioComposer({
  value,
  onChange,
  onSubmit,
  busy = false,
  disabled = false,
  placeholder,
  ariaLabel,
  sendLabel,
  allowEmpty = false,
}) {
  const blocked = disabled || busy;
  const canSend = !blocked && (allowEmpty || !!value.trim());
  const fieldRef = useRef(null);
  const capRef = useRef(0);
  const composing = useRef(false);

  // The cap is measured from the real line height and padding, so three lines
  // stay three lines at any zoom, and the field never grows past them.
  const measure = useCallback(() => {
    const el = fieldRef.current;
    if (!el) return;
    const styles = window.getComputedStyle(el);
    const line = parseFloat(styles.lineHeight) || 22;
    const padding = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
    capRef.current = Math.round(line * MAX_LINES + padding);
    el.style.maxHeight = capRef.current + "px";
  }, []);

  // One line when empty, growing line by line, then scrolling inside.
  const fit = useCallback(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = "auto";
    const cap = capRef.current || el.scrollHeight;
    const next = Math.min(el.scrollHeight, cap);
    el.style.height = next + "px";
    el.style.overflowY = el.scrollHeight > next + 1 ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    measure();
    fit();
  }, [measure, fit, value]);

  useEffect(() => {
    const onResize = () => {
      measure();
      fit();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measure, fit]);

  return (
    <form
      className="studio-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSubmit();
      }}
    >
      <div className="studio-composer-field">
        <textarea
          ref={fieldRef}
          className="studio-composer-input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends, Shift+Enter breaks the line, and an IME candidate
            // (composing) is never treated as a submit.
            if (event.key !== "Enter" || event.shiftKey) return;
            if (event.nativeEvent?.isComposing || composing.current) return;
            event.preventDefault();
            if (canSend) onSubmit();
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          rows={1}
          maxLength={MAX_LENGTH}
          placeholder={placeholder}
          aria-label={ariaLabel}
          enterKeyHint="send"
          autoComplete="off"
          disabled={blocked}
        />
        <button type="submit" className="studio-send" aria-label={sendLabel} disabled={!canSend}>
          {busy ? (
            <Loader2 size={18} className="studio-spin" aria-hidden="true" />
          ) : (
            <ArrowUp size={19} aria-hidden="true" />
          )}
        </button>
      </div>
    </form>
  );
}