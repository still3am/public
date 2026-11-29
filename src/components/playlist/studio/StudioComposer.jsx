import { useEffect, useRef } from "react";
import { Loader2, Sparkles } from "lucide-react";

export const MIX_EXAMPLES = [
  "Late-night drill for a rainy drive",
  "Sunlit soul and funk, nothing sad",
  "Afrobeats and amapiano for a backyard party",
  "Slow indie for headphones at 2am",
  "90s R&B slow jams, no skips",
];

export default function StudioComposer({ prompt, onPrompt, examples = MIX_EXAMPLES, onGenerate, busy, error }) {
  const field = useRef(null);
  // Put the cursor in the prompt on a keyboard device; phones keep the keyboard closed.
  useEffect(() => {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    const timer = setTimeout(() => field.current?.focus(), 90);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="studio-compose">
      <p className="studio-eyebrow">Describe your mix</p>
      <h3 className="studio-headline">What should it feel like?</h3>
      <textarea
        ref={field}
        className="studio-input studio-prompt"
        rows={3}
        maxLength={600}
        value={prompt}
        onChange={(event) => onPrompt(event.target.value)}
        placeholder="A mood, a moment, a genre, an era. Mention anything you don’t want."
        aria-label="Describe your mix"
        disabled={busy}
      />
      <div className="studio-examples" aria-label="Mix examples">
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            className="studio-example"
            onClick={() => onPrompt(example)}
            disabled={busy}
          >
            {example}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="studio-generate"
        onClick={onGenerate}
        disabled={busy || !prompt.trim()}
      >
        {busy ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
        {busy ? "Building your mix…" : "Generate mix"}
      </button>
      <p className="studio-hint">Every song is a real, playable PUBLIC release. Nothing is invented.</p>
      {error ? <p role="alert" className="studio-error">{error}</p> : null}
    </div>
  );
}