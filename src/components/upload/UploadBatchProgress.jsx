import { useEffect, useRef } from "react";
import { Upload } from "lucide-react";

const phaseProgress = { verifying: 58, transferring: 72, saving: 92 };

function trackProgress(item) {
  if (item.status === "done") return 100;
  if (item.status === "error" || item.status === "analyzing") return 8;
  if (item.detecting) return 30;
  return phaseProgress[item.phase] ?? 46;
}

function batchStatus(pending) {
  if (pending.some((item) => item.phase === "transferring")) return "Uploading audio and artwork…";
  if (pending.some((item) => item.phase === "saving")) return "Saving songs to PUBLIC…";
  if (pending.some((item) => item.phase === "verifying")) return "Checking for duplicates…";
  if (pending.some((item) => item.status !== "analyzing" && item.detecting)) return "Matching song details…";
  if (pending.some((item) => item.status === "analyzing")) return "Reading audio files…";
  return "Preparing your upload…";
}

export default function UploadBatchProgress({ items, pending }) {
  const heading = useRef(null);
  useEffect(() => {heading.current?.focus();}, []);
  const done = items.filter((item) => item.status === "done").length;
  const percent = Math.floor(items.reduce((sum, item) => sum + trackProgress(item), 0) / items.length);

  return <section className="upload-batch" aria-label="Upload progress">
    <div className="upload-batch-heading">
      <span className="upload-drop-symbol upload-wait-symbol hidden" aria-hidden="true"><Upload size={28} /></span>
      <div>
        <h1 ref={heading} tabIndex={-1}>Uploading music</h1>
        <p role="status">{batchStatus(pending)}</p>
      </div>
    </div>
    <div className="upload-progress-meter" role="progressbar" aria-label="Batch progress"
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
    aria-valuetext={`${done} of ${items.length} uploaded`}>
      <span className="upload-progress-fill" style={{ "--upload-progress": percent / 100 }} />
    </div>
    <p className="upload-progress-count">{done} of {items.length} uploaded</p>
    <p className="upload-bottom-note">Keep this tab open while the batch runs.</p>
  </section>;
}