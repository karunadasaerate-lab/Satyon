import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { supabase } from "../supabaseClient";

function wordCount(value) {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}

function formatDuration(seconds) {
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export default function Editor({ user, onClose, onPublished, onAuthRequired }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [editCount, setEditCount] = useState(0);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const startedRef = useRef(false);
  const lastActivityRef = useRef(0);
  const lastTickRef = useRef(0);
  const activeMillisecondsRef = useRef(0);
  const snapshotsRef = useRef([]);
  const nextSnapshotAtRef = useRef(45);
  const draftRef = useRef({ title, body });
  const toastTimeoutRef = useRef(null);

  draftRef.current = { title, body };

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!startedRef.current) return;
      const now = Date.now();
      const from = lastTickRef.current;
      const activeUntil = lastActivityRef.current + 10_000;
      const activeTo = Math.min(now, activeUntil);
      if (activeTo > from) activeMillisecondsRef.current += activeTo - from;
      lastTickRef.current = now;

      const elapsedSeconds = Math.floor(activeMillisecondsRef.current / 1000);
      setActiveSeconds(elapsedSeconds);
      while (elapsedSeconds >= nextSnapshotAtRef.current) {
        const timestamp = nextSnapshotAtRef.current;
        const draft = draftRef.current;
        snapshotsRef.current.push({
          timestamp_sec: timestamp,
          text: `${draft.title}${draft.title && draft.body ? "\n\n" : ""}${draft.body}`,
        });
        nextSnapshotAtRef.current += 45;
      }
    }, 250);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  function recordActivity() {
    const now = Date.now();
    if (!startedRef.current) {
      startedRef.current = true;
      lastTickRef.current = now;
      lastActivityRef.current = now;
      return;
    }
    lastActivityRef.current = now;
  }

  function handleKeyDown(event) {
    recordActivity();
    if (event.key === "Backspace" || event.key === "Delete") {
      setEditCount((count) => count + 1);
    }
  }

  function blockTransfer(event) {
    event.preventDefault();
    setToast("Human writing only — pasting is disabled to honor manual craft");
    window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => setToast(""), 3800);
  }

  function captureSnapshot(force = false) {
    const draft = draftRef.current;
    const elapsed = Math.floor(activeMillisecondsRef.current / 1000);
    const snapshot = {
      timestamp_sec: elapsed,
      text: `${draft.title}${draft.title && draft.body ? "\n\n" : ""}${draft.body}`,
    };
    const previous = snapshotsRef.current[snapshotsRef.current.length - 1];
    if (force || !previous || previous.timestamp_sec !== snapshot.timestamp_sec || previous.text !== snapshot.text) {
      snapshotsRef.current = [...snapshotsRef.current, snapshot];
    }
  }

  async function publish(event) {
    event.preventDefault();
    setError("");
    if (!user) {
      setError("Please sign in to publish your essay.");
      onAuthRequired();
      return;
    }
    if (activeSeconds < 30 || wordCount(body) < 20) return;
    captureSnapshot(true);
    setPublishing(true);
    try {
      const { error: insertError } = await supabase.from("posts").insert({
        author_id: user.id,
        title: title.trim(),
        body: body.trim(),
        typing_seconds: activeSeconds,
        edit_count: editCount,
        snapshots: snapshotsRef.current,
      });
      if (insertError) throw insertError;
      onPublished();
      onClose();
    } catch (publishError) {
      console.error("Could not publish essay to Supabase:", publishError);
      setError(publishError.message || "Your essay could not be published. Please try again.");
    } finally {
      setPublishing(false);
    }
  }

  const words = wordCount(body);
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-paper">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4 sm:px-8">
          <div>
            <p className="font-serif text-xl">Satyon.</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-muted">The writing room</p>
          </div>
          <button
            aria-label="Close editor"
            className="rounded-full border border-line p-2 text-muted hover:bg-white hover:text-ink"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
      </header>
      <form className="mx-auto max-w-4xl px-5 pb-36 pt-10 sm:px-8 sm:pt-16" id="essay-form" onSubmit={publish}>
        <p className="mb-5 text-xs font-semibold uppercase tracking-[0.18em] text-moss">An essay, written here</p>
        <input
          aria-label="Essay title"
          className="w-full border-0 bg-transparent font-serif text-3xl leading-tight outline-none placeholder:text-[#b5b1aa] sm:text-5xl"
          maxLength={180}
          onChange={(event) => {
            recordActivity();
            setTitle(event.target.value);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={blockTransfer}
          onKeyDown={handleKeyDown}
          onPaste={blockTransfer}
          placeholder="Give this thought a name"
          required
          value={title}
        />
        <div className="my-8 h-px bg-line" />
        <textarea
          aria-label="Essay text"
          className="reading-copy min-h-[48vh] w-full resize-y border-0 bg-transparent font-serif text-lg leading-8 outline-none placeholder:text-[#b5b1aa] sm:text-xl sm:leading-9"
          onChange={(event) => {
            recordActivity();
            setBody(event.target.value);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDrop={blockTransfer}
          onKeyDown={handleKeyDown}
          onPaste={blockTransfer}
          placeholder="Stay with the thought. Let it find its own shape."
          required
          value={body}
        />
        {error && <p className="mt-5 text-sm text-red-700" role="alert">{error}</p>}
      </form>
      {toast && (
        <div className="fixed bottom-24 left-1/2 z-20 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-md border border-line bg-white px-4 py-3 text-center text-sm shadow-lg" role="status">
          {toast}
        </div>
      )}
      <footer className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-muted sm:gap-x-6 sm:text-xs">
            <span><strong className="text-ink">{formatDuration(activeSeconds)}</strong> active</span>
            <span><strong className="text-ink">{editCount}</strong> edits</span>
            <span><strong className="text-ink">{words}</strong> words</span>
          </div>
          <button
            className="rounded-md bg-ink px-4 py-2.5 text-xs font-semibold text-paper transition hover:bg-moss disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
            disabled={publishing || activeSeconds < 30 || words < 20 || !title.trim()}
            form="essay-form"
            onClick={(event) => {
              if (!user) {
                event.preventDefault();
                setError("Please sign in to publish your essay.");
                onAuthRequired();
              }
            }}
            type="submit"
          >
            {publishing ? "Publishing…" : "Publish Essay"}
          </button>
        </div>
        {(activeSeconds < 30 || words < 20) && (
          <p className="pb-2 text-center text-[10px] text-muted sm:text-xs">
            {activeSeconds < 30 ? `${30 - activeSeconds}s of active writing` : "20 words"} needed to publish
          </p>
        )}
      </footer>
    </div>
  );
}
