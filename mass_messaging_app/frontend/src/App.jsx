import { useEffect, useState } from "react";
import api from "./api";
import Navbar from "./components/Navbar";
import WhatsAppStatus from "./components/WhatsAppStatus";
import CampaignsPage from "./pages/CampaignsPage";
import ContactsPage from "./pages/ContactsPage";
import LoginPage from "./pages/LoginPage";

const resultOf = (payload) => payload?.results ?? payload;
const deviceIdOf = (item) => item?.id || item?.device || item?.device_id || "";

export default function App() {
  const [ready, setReady] = useState(Boolean(localStorage.getItem("access_token")));
  const [dark, setDark] = useState(localStorage.getItem("theme") === "dark");
  const [me, setMe] = useState(null);
  const [contactsOpenMobile, setContactsOpenMobile] = useState(localStorage.getItem("contacts_open_mobile") !== "false");

  const [statusInfo, setStatusInfo] = useState(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [statusError, setStatusError] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    localStorage.setItem("contacts_open_mobile", String(contactsOpenMobile));
  }, [contactsOpenMobile]);

  useEffect(() => {
    if (!ready) return;
    api
      .get("/me/")
      .then((res) => {
        const user = res.data;
        setMe(user);
        localStorage.setItem("current_user_id", String(user.id));
        if (user.gowa_device_id) {
          localStorage.setItem(`gowa_device_id:${user.id}`, user.gowa_device_id);
        }
      })
      .catch(() => {
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        localStorage.removeItem("current_user_id");
        setReady(false);
      });
  }, [ready]);

  const refreshStatus = async () => {
    setCheckingStatus(true);
    setStatusError("");
    try {
      const currentUserId = localStorage.getItem("current_user_id");
      const storedDeviceId = currentUserId ? localStorage.getItem(`gowa_device_id:${currentUserId}`) : "";
      let deviceId = me?.gowa_device_id || storedDeviceId || "";
      if (!deviceId) {
        const listRes = await api.get("/gowa/devices/");
        const list = resultOf(listRes.data);
        if (Array.isArray(list) && list.length > 0) {
          deviceId = deviceIdOf(list[0]);
        }
      }
      if (!deviceId) {
        throw new Error("No hay device_id disponible en gowa.");
      }
      await api.post("/me/", { gowa_device_id: deviceId });
      if (currentUserId) {
        localStorage.setItem(`gowa_device_id:${currentUserId}`, deviceId);
      }
      setMe((prev) => (prev ? { ...prev, gowa_device_id: deviceId } : prev));
      const statusRes = await api.get(`/gowa/devices/${encodeURIComponent(deviceId)}/status/`);
      setStatusInfo(resultOf(statusRes.data));
    } catch (err) {
      setStatusError(err?.response?.data?.detail || err?.message || "No se pudo consultar estado.");
    } finally {
      setCheckingStatus(false);
    }
  };

  useEffect(() => {
    if (!ready || !me) return;
    refreshStatus();
  }, [ready, me?.id]);

  const logout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("current_user_id");
    setMe(null);
    setReady(false);
  };

  if (!ready) {
    return <LoginPage onLogin={() => setReady(true)} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Navbar onToggleTheme={() => setDark((s) => !s)} dark={dark} onLogout={logout} />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <WhatsAppStatus statusInfo={statusInfo} loading={checkingStatus} />
        
        {statusError ? (
          <div className="mb-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300">
            {statusError}
          </div>
        ) : null}

        <div className="hidden gap-6 lg:grid lg:grid-cols-12 lg:items-start">
          <div className="col-span-5 rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <ContactsPage />
          </div>
          <div className="col-span-7 rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CampaignsPage />
          </div>
        </div>

        <div className="space-y-4 lg:hidden">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CampaignsPage />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setContactsOpenMobile((s) => !s)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <span>Contactos</span>
              <span className="text-slate-500">{contactsOpenMobile ? "−" : "+"}</span>
            </button>
            {contactsOpenMobile ? (
              <div className="border-t border-slate-200 dark:border-slate-800">
                <ContactsPage />
              </div>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}