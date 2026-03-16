import { useState } from "react";
import api from "../api";
import Modal from "../components/Modal";
import { Mail, Lock, ArrowRight, HelpCircle } from "lucide-react";

export default function LoginPage({ onLogin, dark }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [openReset, setOpenReset] = useState(false);
  const [identity, setIdentity] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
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
      setError("Credenciales inválidas. Por favor intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  const requestReset = async () => {
    setResetMessage("");
    try {
      const res = await api.post("/auth/password-reset/request/", {
        email_or_username: identity,
        whatsapp_phone: whatsappPhone,
      });
      setResetMessage(res.data.detail || "Token enviado a tu WhatsApp.");
    } catch (err) {
      setResetMessage(err?.response?.data?.detail || "No se pudo solicitar recuperación.");
    }
  };

  const confirmReset = async () => {
    setResetMessage("");
    try {
      const res = await api.post("/auth/password-reset/confirm/", {
        email_or_username: identity,
        whatsapp_phone: whatsappPhone,
        token,
        new_password: newPassword,
      });
      setResetMessage(res.data.detail || "Contraseña actualizada correctamente.");
      setTimeout(() => setOpenReset(false), 2000);
    } catch (err) {
      setResetMessage(err?.response?.data?.detail || "No se pudo confirmar recuperación.");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="w-full max-w-md">
        {/* Logo - Consistente con navbar */}
        <div className="mb-8 flex flex-col items-center">
            <img
              src="/logo.svg"
              alt="Logo"
              className={`h-11 w-11< object-contain transition-all ${
                dark ? "brightness-0 invert" : ""
              }`}
            />
          <h1 className="text-center text-xl font-bold text-slate-900 dark:text-slate-100">
            Plataforma de Campañas
          </h1>
          <p className="mt-1 text-center text-sm text-slate-500 dark:text-slate-400">
            Gestión de mensajería WhatsApp
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Usuario</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  placeholder="nombre@empresa.com"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Contraseña</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {loading ? "Entrando..." : (
                <>
                  Iniciar sesión
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {error && (
            <div className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => setOpenReset(true)}
            className="mt-4 flex w-full items-center justify-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
          >
            <HelpCircle className="h-4 w-4" />
            ¿Olvidaste tu contraseña?
          </button>
        </div>
      </div>

      {/* Reset Modal */}
      <Modal
        open={openReset}
        onClose={() => setOpenReset(false)}
        title="Recuperar contraseña"
        footer={
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={requestReset}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Enviar token
            </button>
            <button
              type="button"
              onClick={confirmReset}
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
            >
              Cambiar contraseña
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Ingresa tus datos y recibirás un token de recuperación por WhatsApp.
          </p>
          <input
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Usuario o correo electrónico"
            value={identity}
            onChange={(e) => setIdentity(e.target.value)}
          />
          <input
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Número WhatsApp (573001234567)"
            value={whatsappPhone}
            onChange={(e) => setWhatsappPhone(e.target.value)}
          />
          <input
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Token de 6 dígitos"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <input
            type="password"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Nueva contraseña"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          {resetMessage && (
            <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
              {resetMessage}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}