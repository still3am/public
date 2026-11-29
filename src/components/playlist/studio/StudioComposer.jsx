import { ArrowUp, Loader2 } from "lucide-react";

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
  return (
    <form
      className="studio-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSubmit();
      }}
    >
      <div className="studio-composer-field">
        <input
          className="studio-composer-input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          maxLength={600}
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