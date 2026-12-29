import { useEffect, useRef, useState } from "react";
import { FileText, X } from "lucide-react";
import { supabase } from "../supabaseClient";
import { fetchGoogleDocRevisions } from "../lib/googleDriveRevisions";

function wordCount(value) {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}

function formatDuration(seconds) {
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export default function Editor({ user, providerToken, onClose, onPublished, onAuthRequired }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const [importedSnapshots, setImportedSnapshots] = useState(null);
  const [revisionCount, setRevisionCount] = useState(0);
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [editCount, setEditCount] = useState(0);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [importing, setImporting] = useState(false);
  const startedRef = useRef(false);
  const lastActivityRef = useRef(0);
  const lastTickRef = useRef(0);
  const activeMillisecondsRef = useRef(0);
  const snapshotsRef = useRef([]);
  const nextSnapshotAtRef = useRef(45);
  const draftRef = useRef({ title, body });
  const toastTimeoutRef = useRef(null);
  const autoImportStartedRef = useRef(false);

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

  useEffect(() => {
    const pendingUrl = window.sessionStorage.getItem("satyon.pendingGoogleDoc");
    if (!providerToken || !pendingUrl || autoImportStartedRef.current) return;
    autoImportStartedRef.current = true;
    window.sessionStorage.removeItem("satyon.pendingGoogleDoc");
    setDocumentUrl(pendingUrl);
    importGoogleDoc(pendingUrl, providerToken);
  }, [providerToken]);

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

  async function importGoogleDoc(url = documentUrl, existingToken = providerToken) {
    setError("");
    if (!url.trim()) {
      setError("Enter a Google Docs link to import.");
      return;
    }

    let token = existingToken;
    if (!token) {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        setError(sessionError.message || "Could not check your Google Drive connection.");
        return;
      }
      token = data.session?.provider_token;
    }

    if (!token) {
      window.sessionStorage.setItem("satyon.pendingGoogleDoc", url.trim());
      try {
        const { error: oauthError } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            scopes: "https://www.googleapis.com/auth/drive.readonly",
            redirectTo: window.location.origin,
          },
        });
        if (oauthError) throw oauthError;
      } catch (oauthError) {
        window.sessionStorage.removeItem("satyon.pendingGoogleDoc");
        setError(oauthError.message || "Could not connect Google Drive. Please try again.");
      }
      return;
    }

    setImporting(true);
    try {
      const imported = await fetchGoogleDocRevisions(url.trim(), token);
      setTitle(imported.title.slice(0, 180));
      setBody(imported.body);
      setImportedSnapshots(imported.snapshots);
      setRevisionCount(imported.revisionCount);
      startedRef.current = false;
      lastActivityRef.current = 0;
      lastTickRef.current = Date.now();
      activeMillisecondsRef.current = 0;
      snapshotsRef.current = [];
      nextSnapshotAtRef.current = 45;
      setActiveSeconds(0);
      setEditCount(0);
    } catch (importError) {
      console.error("Could not import verified Google Docs history:", importError);
      setError(importError.message || "The Google Doc could not be imported.");
    } finally {
      setImporting(false);
    }
  }

  function startManualDraft() {
    setImportedSnapshots(null);
    setRevisionCount(0);
    setTitle("");
    setBody("");
    startedRef.current = false;
    lastActivityRef.current = 0;
    lastTickRef.current = Date.now();
    activeMillisecondsRef.current = 0;
    snapshotsRef.current = [];
    nextSnapshotAtRef.current = 45;
    setActiveSeconds(0);
    setEditCount(0);
    setError("");
  }

  async function publish(event) {
    event.preventDefault();
    setError("");
    if (!user) {
      setError("Please sign in to publish your essay.");
      onAuthRequired();
      return;
    }
    if (!importedSnapshots && (activeSeconds < 30 || wordCount(body) < 20)) return;
    if (!importedSnapshots) captureSnapshot(true);
    setPublishing(true);
    try {
      const { error: insertError } = await supabase.from("posts").insert({
        author_id: user.id,
        title: title.trim(),
        body: body.trim(),
        typing_seconds: importedSnapshots ? 0 : activeSeconds,
        edit_count: importedSnapshots ? 0 : editCount,
        snapshots: importedSnapshots || snapshotsRef.current,
        source_type: importedSnapshots ? "google_docs" : "manual",
        revision_count: importedSnapshots ? revisionCount : 0,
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
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:flex-nowrap sm:gap-4 sm:px-8">
          <div>
            <p className="font-serif text-xl">Satyon.</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-muted">The writing room</p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <input
              aria-label="Google Docs URL"
              className="min-w-0 flex-1 rounded-md border border-line bg-white px-2.5 py-2 text-xs outline-none focus:border-moss sm:w-56 sm:flex-none"
              onChange={(event) => setDocumentUrl(event.target.value)}
              placeholder="Google Docs link"
              value={documentUrl}
            />
            <button
              aria-label="Import from Google Docs"
              className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-2 text-xs font-semibold text-ink transition hover:bg-white disabled:opacity-50 sm:px-3"
              disabled={importing}
              onClick={() => importGoogleDoc()}
              title="Import from Google Docs"
              type="button"
            >
              <FileText size={14} />
              <span className="hidden sm:inline">{importing ? "Importing…" : "Import from Google Docs"}</span>
              <span className="sm:hidden">{importing ? "Importing…" : "Import"}</span>
            </button>
            <button
              aria-label="Close editor"
              className="rounded-full border border-line p-2 text-muted hover:bg-white hover:text-ink"
              onClick={onClose}
              type="button"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      </header>
      <form className="mx-auto max-w-4xl px-5 pb-36 pt-10 sm:px-8 sm:pt-16" id="essay-form" onSubmit={publish}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-moss">
            {importedSnapshots ? `Verified Google Docs · ${revisionCount} revisions` : "An essay, written here"}
          </p>
          {importedSnapshots && (
            <button className="text-xs font-semibold text-muted underline underline-offset-4 hover:text-ink" onClick={startManualDraft} type="button">
              Start a manual draft
            </button>
          )}
        </div>
        <input
          aria-label="Essay title"
          className="w-full border-0 bg-transparent font-serif text-3xl leading-tight outline-none placeholder:text-[#b5b1aa] sm:text-5xl"
          maxLength={180}
          readOnly={Boolean(importedSnapshots)}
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
          readOnly={Boolean(importedSnapshots)}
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
            {importedSnapshots ? (
              <span><strong className="text-ink">{revisionCount}</strong> verified revisions</span>
            ) : (
              <>
                <span><strong className="text-ink">{formatDuration(activeSeconds)}</strong> active</span>
                <span><strong className="text-ink">{editCount}</strong> edits</span>
              </>
            )}
            <span><strong className="text-ink">{words}</strong> words</span>
          </div>
          <button
            className="rounded-md bg-ink px-4 py-2.5 text-xs font-semibold text-paper transition hover:bg-moss disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
            disabled={publishing || !title.trim() || !body.trim() || (!importedSnapshots && (activeSeconds < 30 || words < 20))}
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
        {!importedSnapshots && (activeSeconds < 30 || words < 20) && (
          <p className="pb-2 text-center text-[10px] text-muted sm:text-xs">
            {activeSeconds < 30 ? `${30 - activeSeconds}s of active writing` : "20 words"} needed to publish
          </p>
        )}
      </footer>
    </div>
  );
}
