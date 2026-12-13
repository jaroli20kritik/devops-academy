import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, authApi } from "../../lib/api";
import { startSession } from "../../lib/sync";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isRegister = mode === "register";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const session = isRegister ? await authApi.register(email, name, password) : await authApi.login(email, password);
      await startSession(session);
      navigate("/");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setError("Email ya password galat hai.");
      else if (err instanceof ApiError) setError(err.message);
      else setError("Server se connect nahi ho paya. Kya API chal rahi hai? Tab tak Guest mode use kar sakte ho.");
    } finally {
      setBusy(false);
    }
  };

  const field = "mt-1.5 h-11 w-full rounded-lg border border-line bg-panel px-3.5";

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold">{isRegister ? "Account banao" : "Login"}</h1>
      <p className="mt-2 text-sm text-muted">
        Login karne se progress server pe save hoti hai aur kisi bhi device pe milti hai. Is browser ki guest progress automatically merge ho jayegi.
      </p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <label className="text-sm font-medium">
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        </label>
        {isRegister && (
          <label className="text-sm font-medium">
            Display name
            <input required maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </label>
        )}
        <label className="text-sm font-medium">
          Password
          <input
            type="password"
            required
            minLength={isRegister ? 8 : undefined}
            autoComplete={isRegister ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={field}
          />
          {isRegister && <span className="mt-1 block text-xs font-normal text-muted">Kam se kam 8 characters</span>}
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-ink">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="h-11 rounded-lg bg-accent font-semibold text-on-accent disabled:opacity-60">
          {busy ? "Please wait…" : isRegister ? "Register" : "Login"}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">
        {isRegister ? (
          <>
            Pehle se account hai? <Link to="/login" className="text-accent-ink underline">Login karo</Link>
          </>
        ) : (
          <>
            Naya account? <Link to="/register" className="text-accent-ink underline">Register karo</Link>
          </>
        )}
        {" · "}
        <Link to="/" className="text-accent-ink underline">
          Guest mode mein continue
        </Link>
      </p>
    </div>
  );
}
