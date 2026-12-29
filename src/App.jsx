import { useEffect, useState } from "react";
import { LogOut, PenLine } from "lucide-react";
import AuthModal from "./components/AuthModal";
import Editor from "./components/Editor";
import Feed from "./components/Feed";
import { supabase } from "./supabaseClient";

export default function App() {
  const [user, setUser] = useState(null);
  const [providerToken, setProviderToken] = useState(null);
  const [username, setUsername] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error("Could not restore the Supabase session:", error);
      if (active) {
        const session = data?.session;
        setUser(session?.user || null);
        setProviderToken(session?.provider_token || null);
        if (session && window.sessionStorage.getItem("satyon.pendingGoogleDoc")) {
          setEditorOpen(true);
        }
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
      setProviderToken(session?.provider_token || null);
      if (session && window.sessionStorage.getItem("satyon.pendingGoogleDoc")) {
        setEditorOpen(true);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setUsername("");
      return;
    }
    let active = true;
    supabase
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .single()
      .then(({ data, error }) => {
        if (error) {
          console.error("Could not load the profile:", error);
          return;
        }
        if (active) setUsername(data.username);
      });
    return () => {
      active = false;
    };
  }, [user]);

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) console.error("Could not sign out:", error);
    else {
      setUser(null);
      setUsername("");
    }
  }

  function startWriting() {
    setEditorOpen(true);
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5 sm:px-8">
          <a className="flex items-center gap-2 font-serif text-xl tracking-tight sm:text-2xl" href="/">
            <img alt="" aria-hidden="true" className="h-7 w-7 rounded-md object-cover" src="/logo.png" />
            <span>Satyon<span className="text-moss">.</span></span>
          </a>
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              className="inline-flex items-center gap-1.5 rounded-md bg-ink px-3 py-2 text-xs font-semibold text-paper transition hover:bg-moss sm:px-4 sm:text-sm"
              onClick={startWriting}
              type="button"
            >
              <PenLine size={14} /> Write
            </button>
            {user ? (
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="hidden text-xs text-muted sm:inline">@{username || "writer"}</span>
                <button
                  aria-label="Sign out"
                  className="rounded-full border border-line p-2 text-muted hover:bg-white hover:text-ink"
                  onClick={signOut}
                  title="Sign out"
                  type="button"
                >
                  <LogOut size={15} />
                </button>
              </div>
            ) : (
              <button
                className="px-2 py-2 text-xs font-semibold text-ink hover:text-moss sm:px-3 sm:text-sm"
                onClick={() => setAuthOpen(true)}
                type="button"
              >
                Sign in
              </button>
            )}
          </div>
        </nav>
      </header>
      <Feed
        onAuthRequired={() => setAuthOpen(true)}
        refreshToken={refreshToken}
        user={user}
      />
      {authOpen && (
        <AuthModal
          onAuthenticated={setUser}
          onClose={() => setAuthOpen(false)}
        />
      )}
      {editorOpen && (
        <Editor
          onAuthRequired={() => setAuthOpen(true)}
          onClose={() => setEditorOpen(false)}
          onPublished={() => setRefreshToken((token) => token + 1)}
          providerToken={providerToken}
          user={user}
        />
      )}
    </div>
  );
}
