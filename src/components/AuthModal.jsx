import { useState } from "react";
import { X } from "lucide-react";
import { supabase } from "../supabaseClient";

export default function AuthModal({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);

    try {
      if (mode === "signup") {
        const normalizedUsername = username.trim();
        if (!/^[a-zA-Z0-9_]{3,24}$/.test(normalizedUsername)) {
          throw new Error("Choose a username with 3–24 letters, numbers, or underscores.");
        }

        const { data: existing, error: lookupError } = await supabase
          .from("profiles")
          .select("id")
          .eq("username", normalizedUsername)
          .maybeSingle();
        if (lookupError) throw lookupError;
        if (existing) throw new Error("That username is already taken.");

        const { data, error: signupError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { username: normalizedUsername } },
        });
        if (signupError) throw signupError;

        if (data.session) {
          onAuthenticated(data.session.user);
          onClose();
        } else {
          setMessage("Check your email to confirm your account. Your profile will be ready when you sign in.");
          setMode("login");
        }
      } else {
        const { data, error: loginError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (loginError) throw loginError;
        onAuthenticated(data.user);
        onClose();
      }
    } catch (submitError) {
      setError(submitError.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="auth-heading"
        aria-modal="true"
        className="relative w-full max-w-md rounded-xl border border-line bg-paper p-6 shadow-2xl sm:p-8"
        role="dialog"
      >
        <button
          aria-label="Close dialog"
          className="absolute right-4 top-4 rounded-full p-2 text-muted hover:bg-line/60 hover:text-ink"
          onClick={onClose}
          type="button"
        >
          <X size={18} />
        </button>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-moss">A quieter corner</p>
        <h2 className="font-serif text-3xl" id="auth-heading">
          {mode === "login" ? "Welcome back." : "Make a little room."}
        </h2>
        <p className="mb-7 mt-2 text-sm leading-6 text-muted">
          {mode === "login" ? "Sign in to write and join the conversation." : "Create an account to publish writing made by hand."}
        </p>
        <form className="space-y-4" onSubmit={handleSubmit}>
          {mode === "signup" && (
            <label className="block text-sm font-medium">
              Username
              <input
                autoComplete="username"
                className="mt-1.5 w-full rounded-md border border-line bg-white px-3 py-2.5 outline-none focus:border-moss"
                maxLength={24}
                onChange={(event) => setUsername(event.target.value)}
                pattern="[a-zA-Z0-9_]{3,24}"
                required
                value={username}
              />
              <span className="mt-1 block text-xs font-normal text-muted">3–24 letters, numbers, or underscores.</span>
            </label>
          )}
          <label className="block text-sm font-medium">
            Email
            <input
              autoComplete="email"
              className="mt-1.5 w-full rounded-md border border-line bg-white px-3 py-2.5 outline-none focus:border-moss"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className="mt-1.5 w-full rounded-md border border-line bg-white px-3 py-2.5 outline-none focus:border-moss"
              minLength={6}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          {message && <p className="text-sm text-moss" role="status">{message}</p>}
          <button
            className="w-full rounded-md bg-ink px-4 py-3 text-sm font-semibold text-paper transition hover:bg-moss disabled:cursor-wait disabled:opacity-60"
            disabled={busy}
            type="submit"
          >
            {busy ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-muted">
          {mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button
            className="font-semibold text-ink underline underline-offset-4"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError("");
              setMessage("");
            }}
            type="button"
          >
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </section>
    </div>
  );
}
