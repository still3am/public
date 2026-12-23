/** @param {any} props */
export default function StatusMessage({ value, editMode, onChange, disabled=false }) {
  if (editMode) {
    return (
      <div className="mt-3 w-full max-w-2xl mx-auto md:mx-0">
        <div className="flex items-baseline justify-between mb-2 text-sm font-medium">
          Profile status<span aria-hidden="true" className="text-xs font-normal text-muted-foreground tabular-nums">{(value||"").length} / 140</span>
        </div>
        <input aria-label="Profile status" disabled={disabled}
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="What's your current mood?"
          maxLength={140}
          className="w-full min-h-11 px-3 py-2 rounded-xl bg-foreground/5 text-base md:text-sm" />
        
      </div>);

  }
  if (!value) return null;
  return (
    <p className="mt-3 w-full max-w-2xl mx-auto md:mx-0 text-sm italic text-foreground/60 leading-relaxed break-words">
      {value}
    </p>
  );




}