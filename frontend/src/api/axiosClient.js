import axios from "axios";

const api = axios.create({ baseURL: (import.meta.env.VITE_API_URL || import.meta.env.VITE_SCHOOL_API_URL) || "http://localhost:3100" });
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("school_token");
  config.headers = config.headers ?? {};
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers["Accept-Language"] = localStorage.getItem("school_lang") || "ar";
  return config;
});
api.interceptors.response.use((response) => response, (error) => {
  if (error?.response?.status === 401) {
    localStorage.removeItem("school_token");
    localStorage.removeItem("school_user");
    window.dispatchEvent(new Event("school:unauthorized"));
  }
  return Promise.reject(error);
});
export default api;
