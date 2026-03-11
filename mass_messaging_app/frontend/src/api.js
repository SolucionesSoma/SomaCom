import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  const currentUserId = localStorage.getItem("current_user_id");
  const deviceKey = currentUserId ? `gowa_device_id:${currentUserId}` : "";
  const deviceId = deviceKey ? localStorage.getItem(deviceKey) : "";
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (deviceId) {
    config.headers["X-Device-Id"] = deviceId;
  }
  return config;
});

export default api;
