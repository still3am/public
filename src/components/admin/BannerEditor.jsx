import AutoRecover from "@/components/AutoRecover";
import {reportActionError} from "@/lib/actionError";
import { useState, useEffect, useRef } from "react";
import { Plus, Trash2, Megaphone, RotateCcw } from "lucide-react";
import { useBannerMessages } from "@/hooks/useBannerMessages";
import { useToast } from "@/components/ui/use-toast";

export default function BannerEditor() {
  const { loading, error, reload, messages, isCustom, setMessages } = useBannerMessages();
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const dirty=useRef(false),lock=useRef(false);
  const messageKey=JSON.stringify(messages);

  useEffect(() => {
    if (!loading && !error && !dirty.current) setDraft(messages);
  }, [loading, error, messageKey]);

  if(error&&draft===null)return <div className="rounded-2xl border p-5 text-sm" role="status">Banner settings are unavailable. Updating automatically.<AutoRecover scope="admin-banner" run={reload}/></div>;
  if (loading || draft === null) {
    return (
      <div className="rounded-2xl border p-5 text-sm text-muted-foreground" role="status">Opening banner settings…</div>
    );
  }

  const cleaned = draft.map(m=>m.trim()).filter(Boolean);
  const changed = JSON.stringify(cleaned) !== JSON.stringify(messages.filter((m) => m.trim()));
  const previewMsgs = cleaned.length > 0 ? cleaned : ["—"];

  async function save() {
    if(lock.current||error||loading||!cleaned.length)return;
    lock.current=true;setSaving(true);
    try {
      const clean = draft.map(message=>message.trim()).filter(Boolean);
      await setMessages(clean);
      dirty.current=false;setDraft(clean);
      toast({ title: "Banner updated" });
    } catch(error) {reportActionError(error,"Couldn’t save the banner. Your draft is still here.");} finally {
      lock.current=false;setSaving(false);
    }
  }

  function reset() {
    dirty.current=true;setDraft(["Made by the people, for the people.", "New Music Weekly"]);
  }

  return (
    <div className="max-w-md space-y-4">
      {error&&<div role="alert" className="border rounded-xl p-3 text-sm">Banner settings could not refresh. Your draft is kept; saving resumes after reconnection. <AutoRecover scope="BannerEditor.jsx1936" run={reload}/></div>}
      {/* Live preview */}
      <div className="rounded-2xl overflow-hidden ring-1 ring-inset ring-border">
        <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-foreground/40 border-b border-border">
          Live Preview
        </div>
        <div className="w-full overflow-hidden bg-foreground text-background py-2 px-4">
          <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.25em] whitespace-nowrap overflow-hidden">
            {previewMsgs.map((m, i) => (
              <span key={i} className="inline-flex items-center gap-3">
                {m}
                {i < previewMsgs.length - 1 && <span className="text-background/30">·</span>}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Editor */}
      <div className="rounded-2xl p-5 bg-card ring-1 ring-inset ring-border space-y-3">
        <div className="flex items-center gap-2 text-sm font-extrabold tracking-tight">
          <Megaphone size={16} />
          Banner Messages
        </div>
        <p className="text-xs text-foreground/55 leading-relaxed">
          These scroll across the top of the app. Add one or more — they'll scroll together in the banner. Up to 8 messages, 200 characters each.
        </p>

        <div className="space-y-2">
          {draft.map((msg, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                aria-label={`Banner message ${i+1}`} maxLength={200} disabled={saving}
                value={msg}
                onChange={(e) => {dirty.current=true;setDraft(draft.map((m, idx) => (idx === i ? e.target.value : m)));}}
                placeholder="Message text"
                className="min-w-0 flex-1 px-3 py-2 rounded-lg bg-background ring-1 ring-inset ring-border text-sm focus:ring-foreground/30 outline-none"
              />
              <button
                onClick={() => {dirty.current=true;setDraft(draft.filter((_, idx) => idx !== i));}}
                aria-label={`Remove banner message ${i+1}`} disabled={saving||draft.length <= 1}
                className="shrink-0 w-11 h-11 grid place-items-center rounded-lg text-muted-foreground hover:text-destructive disabled:opacity-30 transition"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        <button
          disabled={saving||draft.length>=8} onClick={() => {dirty.current=true;setDraft([...draft, ""]);}}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground ring-1 ring-inset ring-border transition"
        >
          <Plus size={13} /> Add message
        </button>

        {!cleaned.length&&<p role="status" className="text-xs text-muted-foreground">Add at least one message before saving.</p>}
        <div className="flex items-center gap-2 pt-2">
          <button
            onClick={save}
            disabled={!changed || saving || error || loading || !cleaned.length}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-full text-sm font-bold bg-foreground text-background disabled:opacity-40 transition"
          >
            {saving?"Saving…":"Save banner"}
          </button>
          {isCustom && (
            <button
              disabled={saving} onClick={reset}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground ring-1 ring-inset ring-border transition"
            >
              <RotateCcw size={13} /> Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}