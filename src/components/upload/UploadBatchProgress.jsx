import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { Upload, X } from "lucide-react";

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

export default function UploadBatchProgress({ items, matches, onRetry, onRemove, onClear, uploadsAllowed, active }) {
  const heading = useRef(null);
  useEffect(() => {if (active) heading.current?.focus();}, [active]);
  const done = items.filter((item) => item.status === "done");
  const problems = items.filter((item) => item.error || item.status === "error");
  const pending = items.filter((item) => item.status !== "done" && item.status !== "error" && !item.error);
  const percent = Math.floor(items.reduce((sum, item) => sum + trackProgress(item), 0) / items.length);
  const savedPrivately = done.filter((item) => item.releaseStatus === "private").length;
  const matchesById = new Map((matches || []).map((match) => [match.id, match]));
  return <section className="upload-batch" aria-label="Upload progress" data-active={active}>
    <div className="upload-batch-heading">
      {active && <span className="upload-drop-symbol upload-wait-symbol" aria-hidden="true"><Upload size={28} /></span>}
      <div>
        <h1 ref={heading} tabIndex={-1}>{active ? "Uploading music" : problems.length ? "Upload results" : "Upload complete"}</h1>
        <p role="status">{active ? batchStatus(pending) : problems.length ? `${problems.length} ${problems.length === 1 ? "song needs" : "songs need"} attention` : "Your batch has finished."}</p>
      </div>
    </div>
    <div className="upload-progress-meter" role="progressbar" aria-label="Batch progress"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}
      aria-valuetext={`${done.length} of ${items.length} uploaded`}>
      <span className="upload-progress-fill" style={{ "--upload-progress": percent / 100 }} />
    </div>
    <p className="upload-progress-count">{done.length} of {items.length} uploaded</p>
    {active ? <p className="upload-bottom-note">Keep this tab open. You can browse PUBLIC while the batch runs.</p> : <>
      {savedPrivately > 0 && <p className="upload-batch-private">{savedPrivately} saved privately. <Link to="/unfinished-uploads">Add missing details</Link></p>}
      {problems.length > 0 && <ul className="upload-progress-list">
        {problems.map((item) => {
          const match = matchesById.get(item.id);
          return <li key={item.id} className="upload-progress-row">
            <div className="upload-progress-copy">
              <strong>{item.title || item.file?.name}</strong>
              <p>{item.error}</p>
              {match && /^[a-f0-9]{24}$/.test(match.existingId || "") && <Link to={"/track/" + match.existingId}>View similar song</Link>}
            </div>
            {uploadsAllowed && item.issue !== "duplicate" && <button type="button" className="upload-back" onClick={() => onRetry(item.id, item.issue === "possible-duplicate")}>{item.issue === "possible-duplicate" ? "Upload different recording" : "Retry"}</button>}
            <button type="button" className="upload-icon-button" aria-label={"Remove " + (item.title || "upload")} onClick={() => onRemove(item.id)}><X size={17} /></button>
          </li>;
        })}
      </ul>}
      {done.length > 0 && <div className="upload-batch-actions">
        <Link className="upload-saved" to="/my-uploads">View uploads</Link>
        <button type="button" className="upload-back" onClick={onClear}>Clear finished</button>
      </div>}
    </>}
  </section>;
}
