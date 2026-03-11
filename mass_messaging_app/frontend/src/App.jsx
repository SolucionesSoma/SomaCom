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
  const [activePage, setActivePage] = useState(localStorage.getItem("active_page") || "contacts");
  const [dark, setDark] = useState(localStorage.getItem("theme") === "dark");
  const [me, setMe] = useState(null);

  const [statusInfo, setStatusInfo] = useState(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [statusError, setStatusError] = useState("");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    localStorage.setItem("active_page", activePage);
  }, [activePage]);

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
  }, [ready, me?.id, activePage]);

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
    <div className="min-h-screen bg-slate-50 pb-10 dark:bg-slate-950">
      <Navbar
        active={activePage}
        onChange={setActivePage}
        onToggleTheme={() => setDark((s) => !s)}
        dark={dark}
        onLogout={logout}
      />

      <WhatsAppStatus statusInfo={statusInfo} loading={checkingStatus} />
      {statusError ? (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{statusError}</p>
        </div>
      ) : null}

      {activePage === "contacts" ? <ContactsPage /> : null}
      {activePage === "campaigns" ? <CampaignsPage /> : null}
    </div>
  );
}
