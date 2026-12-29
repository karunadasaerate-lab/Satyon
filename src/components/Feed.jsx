import { useCallback, useEffect, useState } from "react";
import { Clock3, Heart, RefreshCw } from "lucide-react";
import { supabase } from "../supabaseClient";
import ProcessModal from "./ProcessModal";

const REACTION_TYPES = ["Thoughtful", "Well Argued", "Resonates"];

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(value));
}

function countWords(value) {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}

function formatDuration(seconds) {
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function PostCard({ post, user, onViewProcess, onAuthRequired }) {
  const [expanded, setExpanded] = useState(false);
  const [busyReaction, setBusyReaction] = useState("");
  const bodyWords = countWords(post.body);
  const reactions = post.reactions || [];
  const visibleBody = !expanded && bodyWords > 300
    ? `${post.body.trim().split(/\s+/).slice(0, 300).join(" ")}…`
    : post.body;

  async function toggleReaction(type) {
    if (!user) {
      onAuthRequired();
      return;
    }
    setBusyReaction(type);
    try {
      const ownReaction = reactions.find((reaction) => reaction.user_id === user.id && reaction.reaction_type === type);
      const result = ownReaction
        ? await supabase.from("reactions").delete().eq("id", ownReaction.id)
        : await supabase.from("reactions").insert({
            post_id: post.id,
            user_id: user.id,
            reaction_type: type,
          });
      if (result.error) throw result.error;
      post.onRefresh();
    } catch (reactionError) {
      post.onError(reactionError.message || "Could not update your reaction.");
    } finally {
      setBusyReaction("");
    }
  }

  return (
    <article className="border-b border-line py-9 first:pt-2 sm:py-11">
      <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span className="font-semibold text-ink">@{post.profiles?.username || "writer"}</span>
        <span aria-hidden="true">·</span>
        <time dateTime={post.created_at}>{formatDate(post.created_at)}</time>
      </div>
      <h2 className="font-serif text-3xl leading-tight sm:text-4xl">{post.title}</h2>
      <div className="my-4 flex flex-wrap items-center gap-2">
        {post.source_type === "google_docs" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d9e0d4] bg-[#f0f3ed] px-2.5 py-1 text-[10px] font-semibold text-[#40553b] sm:text-[11px]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-moss" />
            Imported from Google Docs · {post.revision_count} revisions
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d9e0d4] bg-[#f0f3ed] px-2.5 py-1 text-[10px] font-semibold text-[#40553b] sm:text-[11px]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-moss" />
            Typed by hand over {formatDuration(post.typing_seconds)} • {post.edit_count} edits
          </span>
        )}
      </div>
      <div className="reading-copy mt-5 font-serif text-base leading-8 text-[#30302f] sm:text-lg sm:leading-9">
        {visibleBody}
      </div>
      {bodyWords > 300 && (
        <button className="mt-3 text-xs font-semibold text-moss underline underline-offset-4" onClick={() => setExpanded(!expanded)} type="button">
          {expanded ? "Read less" : "Read more"}
        </button>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
        <button
          className="inline-flex items-center gap-2 text-xs font-semibold text-muted transition hover:text-ink"
          onClick={() => onViewProcess(post)}
          type="button"
        >
          <Clock3 size={15} strokeWidth={1.8} /> View Process
        </button>
        <div className="flex flex-wrap gap-2">
          {REACTION_TYPES.map((type) => {
            const count = reactions.filter((reaction) => reaction.reaction_type === type).length;
            const selected = reactions.some((reaction) => reaction.user_id === user?.id && reaction.reaction_type === type);
            return (
              <button
                aria-pressed={selected}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] transition sm:text-xs ${
                  selected ? "border-moss bg-[#f0f3ed] text-[#40553b]" : "border-line text-muted hover:border-[#b8c5b1] hover:text-ink"
                }`}
                disabled={busyReaction === type}
                key={type}
                onClick={() => toggleReaction(type)}
                type="button"
              >
                {type === "Thoughtful" && <Heart size={12} fill={selected ? "currentColor" : "none"} />}
                <span>{type}</span>
                <span className="font-semibold">{count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
}

export default function Feed({ user, refreshToken, onAuthRequired }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedPost, setSelectedPost] = useState(null);
  const [notice, setNotice] = useState("");

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: fetchError } = await supabase
      .from("posts")
      .select("id, author_id, title, body, typing_seconds, edit_count, snapshots, source_type, revision_count, created_at, profiles(username), reactions(id, user_id, reaction_type)")
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message || "The feed could not be loaded.");
      setLoading(false);
      return;
    }
    setPosts(data || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts, refreshToken]);

  const postsWithActions = posts.map((post) => ({
    ...post,
    onRefresh: fetchPosts,
    onError: setNotice,
  }));

  return (
    <main className="mx-auto max-w-3xl px-5 pb-20 pt-9 sm:px-8 sm:pt-14">
      <section className="mb-10 border-b border-line pb-8 sm:mb-12">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-moss sm:text-xs">A space for writing with care</p>
        <h1 className="max-w-2xl font-serif text-4xl leading-[1.08] sm:text-6xl">Thoughts worth taking your time with.</h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted sm:text-base">Essays composed here or imported with verified Google Docs revision history. Read slowly. Respond thoughtfully.</p>
      </section>
      {notice && (
        <div className="mb-4 flex items-center justify-between rounded-md border border-line bg-white px-4 py-3 text-sm" role="alert">
          <span>{notice}</span>
          <button aria-label="Dismiss message" className="ml-3 text-muted" onClick={() => setNotice("")} type="button">×</button>
        </div>
      )}
      {loading ? (
        <p className="py-12 text-center text-sm text-muted">Gathering the latest essays…</p>
      ) : error ? (
        <div className="py-12 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button className="mt-3 inline-flex items-center gap-2 text-sm font-semibold" onClick={fetchPosts} type="button">
            <RefreshCw size={14} /> Try again
          </button>
        </div>
      ) : postsWithActions.length ? (
        postsWithActions.map((post) => (
          <PostCard
            key={post.id}
            onAuthRequired={onAuthRequired}
            onViewProcess={setSelectedPost}
            post={post}
            user={user}
          />
        ))
      ) : (
        <div className="py-16 text-center">
          <p className="font-serif text-2xl">The page is still quiet.</p>
          <p className="mt-2 text-sm text-muted">Be the first to leave a thought here.</p>
        </div>
      )}
      {selectedPost && <ProcessModal key={selectedPost.id} onClose={() => setSelectedPost(null)} post={selectedPost} />}
    </main>
  );
}
