import { useState } from "react";
import { X } from "lucide-react";

function formatTimestamp(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}m ${remainder}s`;
}

export default function ProcessModal({ post, onClose }) {
  const snapshots = Array.isArray(post.snapshots) ? post.snapshots : [];
  const [index, setIndex] = useState(Math.max(0, snapshots.length - 1));
  const snapshot = snapshots[index];

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="presentation"
    >
      <section
        aria-labelledby="process-heading"
        aria-modal="true"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-line bg-paper shadow-2xl"
        role="dialog"
      >
        <header className="flex items-start justify-between border-b border-line px-5 py-4 sm:px-7">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-moss">
              {post.source_type === "google_docs" ? "Revision history" : "Draft, in sequence"}
            </p>
            <h2 className="mt-1 font-serif text-2xl" id="process-heading">
              {post.source_type === "google_docs" ? "Google Docs revisions" : "The writing process"}
            </h2>
          </div>
          <button aria-label="Close process history" className="rounded-full p-2 text-muted hover:bg-line/60" onClick={onClose} type="button">
            <X size={18} />
          </button>
        </header>
        {snapshots.length ? (
          <>
            <div className="flex items-center justify-between px-5 pt-5 text-xs text-muted sm:px-7">
              <span>{post.source_type === "google_docs" ? `Revision ${index + 1} of ${snapshots.length}` : `Draft ${index + 1} of ${snapshots.length}`}</span>
              <span className="font-semibold text-ink">
                {post.source_type === "google_docs" && snapshot?.revision_time
                  ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(snapshot.revision_time))
                  : `${formatTimestamp(Number(snapshot?.timestamp_sec) || 0)} active`}
              </span>
            </div>
            <div className="px-5 py-4 sm:px-7">
              <input
                aria-label="Select a draft snapshot"
                className="range-slider w-full"
                max={snapshots.length - 1}
                min="0"
                onChange={(event) => setIndex(Number(event.target.value))}
                step="1"
                type="range"
                value={index}
              />
            </div>
            <pre className="reading-copy mx-5 mb-5 min-h-48 overflow-y-auto rounded-md border border-line bg-white p-4 font-serif text-base leading-7 sm:mx-7 sm:p-6">
              {snapshot?.text || ""}
            </pre>
          </>
        ) : (
          <p className="p-7 font-serif text-lg text-muted">No draft snapshots were recorded for this essay.</p>
        )}
      </section>
    </div>
  );
}
