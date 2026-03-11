import { useState } from "react";
import api from "../api";
import Modal from "../components/Modal";

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin12345");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [openReset, setOpenReset] = useState(false);
  const [identity, setIdentity] = useState("");
  const [uid, setUid] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetMessage, setResetMessage] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      localStorage.removeItem("current_user_id");
      const res = await api.post("/auth/login/", { username, password });
      localStorage.setItem("access_token", res.data.access);
      localStorage.setItem("refresh_token", res.data.refresh);
      onLogin();
    } catch {
      setError("Credenciales inválidas.");
    } finally {
      setLoading(false);
    }
  };

  const requestReset = async () => {
    setResetMessage("");
    const res = await api.post("/auth/password-reset/request/", { email_or_username: identity });
    if (res.data.uid) setUid(res.data.uid);
    if (res.data.token) setToken(res.data.token);
    setResetMessage(res.data.detail || "Solicitud enviada.");
  };

  const confirmReset = async () => {
    setResetMessage("");
    const res = await api.post("/auth/password-reset/confirm/", { uid, token, new_password: newPassword });
    setResetMessage(res.data.detail || "Contraseña actualizada.");
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Iniciar sesión</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Accede a contactos y campañas.</p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <input
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Usuario"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <input
            type="password"
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {loading ? "Entrando..." : "Entrar"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setOpenReset(true)}
          className="mt-4 text-sm text-indigo-600 hover:text-indigo-500"
        >
          Olvidé mi contraseña
        </button>

        {error ? <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      </div>

      <Modal
        open={openReset}
        onClose={() => setOpenReset(false)}
        title="Recuperar contraseña"
        footer={
          <>
            <button
              type="button"
              onClick={requestReset}
              className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900"
            >
              Solicitar token
            </button>
            <button
              type="button"
              onClick={confirmReset}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Confirmar cambio
            </button>
          </>
        }
      >
        <input
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          placeholder="Usuario o correo"
          value={identity}
          onChange={(e) => setIdentity(e.target.value)}
        />
        <input
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          placeholder="UID"
          value={uid}
          onChange={(e) => setUid(e.target.value)}
        />
        <input
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          placeholder="Token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <input
          type="password"
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          placeholder="Nueva contraseña"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        {resetMessage ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            {resetMessage}
          </p>
        ) : null}
      </Modal>
    </main>
  );
}
