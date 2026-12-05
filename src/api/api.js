import axios from "axios";

export const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL || "http://localhost:3005";

let currentAuthToken = "";
let hasSession = false;

export function setApiAuthToken(token) {
    currentAuthToken = String(token || "");
    if (currentAuthToken) {
        hasSession = true;
    }
}

export function setApiSessionActive(active) {
    hasSession = Boolean(active);
    if (!hasSession) {
        currentAuthToken = "";
    }
}

export function hasApiSession() {
    return Boolean(currentAuthToken || hasSession);
}

export function getApiAuthToken() {
    return currentAuthToken;
}

const apiService = axios.create({
    baseURL: API_BASE_URL,
    timeout: 10000,
    withCredentials: true,
    headers: {
        "Content-Type": "application/json",
    },
});

apiService.interceptors.request.use((config) => {
    if (currentAuthToken) {
        config.headers.Authorization = `Bearer ${currentAuthToken}`;
    }
    return config;
});

export default apiService;
