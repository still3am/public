import { useEffect, useRef } from "react";
import { ArrowRight, Loader2, X } from "lucide-react";
import { useWordReveal } from "@/hooks/useWordReveal";
import MelodyFlow from "./MelodyFlow";

export default function MelodyWriting({ stage, onBack }) {
  const close = useRef(null);
  const body = useRef(null);
  const text = stage.reply || stage.status;
  const { visibleText } = useWordReveal(text);

  useEffect(() => { close.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [visibleText]);

  return (
    <section className="melody-writing" role="dialog" aria-label="MELODY" data-public-dialog
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onBack();
        }
      }}>
      <MelodyFlow className="melody-writing-flow" speed={0.75} />
      <div className="melody-writing-content">
        <header className="melody-writing-header">
          <button ref={close} type="button" className="melody-close" onClick={onBack} aria-label="Back to conversation"><X size={19} /></button>
          {!stage.reply && <Loader2 size={18} className="melody-spin" aria-hidden="true" />}
        </header>
        <div className="melody-writing-body" ref={body} role="status">
          <span className="sr-only">{text}</span>
          <p aria-hidden="true">{visibleText}</p>
        </div>
        {stage.reply && <button className="melody-writing-back" type="button" onClick={onBack}>Back to conversation <ArrowRight size={17} aria-hidden="true" /></button>}
      </div>
    </section>
  );
}
