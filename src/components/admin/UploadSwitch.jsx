import AutoRecover from "@/components/AutoRecover";
import { useRef, useState } from "react";
import { Ban, CheckCircle2 } from "lucide-react";
import { useUploadsEnabled } from "@/hooks/useUploadsEnabled";
import { useToast } from "@/components/ui/use-toast";

export default function UploadSwitch() {
  const { loading, enabled, setEnabled,error,reload } = useUploadsEnabled();
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const lock = useRef(false);

  async function toggle() {
    if(lock.current||saving||loading||error)return;
    lock.current=true;setSaving(true);
    try {
      await setEnabled(!enabled);
      toast({ title: enabled ? "Uploads stopped" : "Uploads reopened" });
    } catch {toast({title:"Couldn’t change upload access. Please try again.",variant:"destructive"});} finally {
      lock.current=false;setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border p-5 text-sm text-muted-foreground" role="status">Checking upload access…</div>
    );
  }

  if(error)return <div className="border rounded-2xl p-5 space-y-3"><p className="text-sm">Couldn’t read upload access.</p><AutoRecover scope="UploadSwitch.jsx1042" run={reload}/></div>;
  return (
    <div className="max-w-md rounded-2xl p-5 bg-card ring-1 ring-inset ring-border space-y-4">
      <div className="flex items-center gap-2 text-sm font-extrabold tracking-tight">
        {enabled ? (
          <CheckCircle2 size={16} className="text-emerald-500" />
        ) : (
          <Ban size={16} className="text-destructive" />
        )}
        Uploads are {enabled ? "open" : "stopped"}
      </div>
      <p className="text-xs text-foreground/55 leading-relaxed">
        {enabled
          ? "Signed-in listeners can add files to their private libraries. Sharing in the public catalog still requires approval. Stop uploads to pause new uploads for non-admins."
          : "Uploading is closed — non-admin users can't add new music until you reopen it. Admins can still upload."}
      </p>
      <button
        onClick={toggle}
        disabled={saving}
        className={`w-full inline-flex items-center justify-center gap-2 py-3 rounded-full text-sm font-bold transition disabled:opacity-50 ${
          enabled
            ? "bg-destructive text-destructive-foreground"
            : "bg-foreground text-background"
        }`}
      >
        {!saving&&(enabled ? <Ban size={14} /> : <CheckCircle2 size={14} />)}
        {saving?"Saving…":enabled ? "Stop uploads" : "Reopen uploads"}
      </button>
    </div>
  );
}