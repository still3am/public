import { Link } from "react-router-dom";
import { Check, Music2, X } from "lucide-react";

const phases = {
  verifying: [58, "Checking for duplicates"],
  transferring: [72, "Uploading audio and artwork"],
  saving: [92, "Saving to PUBLIC"],
};

function uploadProgress(item) {
  if (item.status === "done") return [100, item.releaseStatus === "approved" ? "Published" : item.releaseStatus === "pending" ? "Awaiting review" : "Saved privately"];
  if (item.status === "error") return [8, "Needs attention"];
  if (item.error) return [phases[item.phase]?.[0] ?? 46, item.issue === "duplicate" ? "Duplicate" : "Needs attention"];
  if (item.status === "analyzing") return [8, "Reading audio"];
  if (item.detecting) return [30, "Matching song details"];
  return phases[item.phase] || [46, "Queued"];
}

export default function UploadBatchProgress({ items, matches, onRetry, onRemove, onClear, uploadsAllowed }) {
  const done = items.filter((item) => item.status === "done");
  const problems = items.filter((item) => item.error || item.status === "error");
  const remaining = items.length - done.length - problems.length;
  const percent = Math.floor(items.reduce((sum, item) => sum + uploadProgress(item)[0], 0) / items.length);
  const matchesById = new Map((matches || []).map((match) => [match.id, match]));
  return <section className="upload-batch" aria-label="Upload progress">
    <div className="upload-batch-heading">
      <div>
        <h2>{remaining ? "Uploading music" : problems.length ? "Upload results" : "Upload complete"}</h2>
        <p role="status">{done.length} of {items.length} uploaded{problems.length ? ` · ${problems.length} need attention` : ""}</p>
      </div>
      {done.length > 0 && <Link className="upload-saved" to="/my-uploads">View uploads</Link>}
    </div>
    <progress className="upload-progress-meter" aria-label="Batch progress" value={percent} max={100} />
    <ul className="upload-progress-list">
      {items.map((item) => {
        const [, label] = uploadProgress(item);
        const match = matchesById.get(item.id);
        const retryable = uploadsAllowed && (item.error || item.status === "error") && item.issue !== "duplicate";
        return <li key={item.id} className="upload-progress-row">
          <span className="upload-progress-icon" aria-hidden="true">{item.status === "done" ? <Check size={19} /> : <Music2 size={19} />}</span>
          <div className="upload-progress-copy">
            <strong>{item.title || item.file?.name}</strong>
            <span>{[item.artist, item.genre, label].filter(Boolean).join(" · ")}</span>
            {item.error && <p>{item.error}</p>}
            {item.status === "done" && item.releaseStatus === "approved" && item.trackId && <Link to={"/track/" + item.trackId}>Open song</Link>}
            {item.status === "done" && item.releaseStatus === "private" && <Link to="/unfinished-uploads">Add missing details</Link>}
            {match && /^[a-f0-9]{24}$/.test(match.existingId || "") && <Link to={"/track/" + match.existingId}>View similar song</Link>}
          </div>
          {retryable && <button type="button" className="upload-back" onClick={() => onRetry(item.id, item.issue === "possible-duplicate")}>{item.issue === "possible-duplicate" ? "Upload different recording" : "Retry"}</button>}
          {item.error && <button type="button" className="upload-icon-button" aria-label={"Remove " + (item.title || "upload")} onClick={() => onRemove(item.id)}><X size={17} /></button>}
        </li>;
      })}
    </ul>
    {remaining > 0 && <p className="upload-bottom-note">You can browse PUBLIC while uploads run. Keep this tab open.</p>}
    {!remaining && done.length > 0 && <button type="button" className="upload-back" onClick={onClear}>Clear finished</button>}
  </section>;
}
