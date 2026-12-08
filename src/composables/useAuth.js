import { ref, computed } from "vue";
import apiService, { setApiAuthToken, setApiSessionActive } from "../api/api.js";
import { useCart } from "./useCart.js";

const token = ref("");
const user = ref(null);
let initPromise = null;

function setSession(nextToken, nextUser) {
  token.value = nextToken || "";
  user.value = nextUser || null;
  setApiAuthToken(token.value);
  setApiSessionActive(Boolean(token.value || user.value));
}

export function useAuth() {
  const isAuthenticated = computed(() => Boolean(token.value || user.value));
  const isAdmin = computed(() => user.value?.role === "admin");

  async function login(email, password) {
    const response = await apiService.post("/auth/login", { email, password });
    const payload = response.data?.data;
    if (!payload?.token || !payload?.user) {
      throw new Error("Phản hồi đăng nhập không hợp lệ");
    }
    setSession(payload.token, payload.user);
    await useCart().loadCartFromServer();
    return payload;
  }

  async function register(name, email, password) {
    const response = await apiService.post("/auth/register", {
      name,
      email,
      password,
    });
    const payload = response.data?.data;
    if (!payload?.token || !payload?.user) {
      throw new Error("Phản hồi đăng ký không hợp lệ");
    }
    setSession(payload.token, payload.user);
    await useCart().loadCartFromServer();
    return payload;
  }

  async function requestForgotPasswordOtp(email) {
    const response = await apiService.post("/auth/forgot-password", {
      email: String(email || "").trim(),
    });
    return response.data?.data;
  }

  async function verifyResetOtp(email, otp) {
    const response = await apiService.post("/auth/verify-otp", {
      email: String(email || "").trim(),
      otp: String(otp || "").trim(),
    });
    return response.data?.data;
  }

  async function resetPasswordWithOtp({ email, otp, newPassword }) {
    const response = await apiService.post("/auth/reset-password", {
      email: String(email || "").trim(),
      otp: String(otp || "").trim(),
      newPassword,
    });
    return response.data?.data;
  }

  async function fetchMe() {
    try {
      const response = await apiService.get("/auth/me");
      const currentUser = response.data?.data?.user || null;
      if (currentUser) {
        setSession(token.value, currentUser);
        await useCart().loadCartFromServer();
      }
      return currentUser;
    } catch (error) {
      if (error.response?.status === 401) {
        setSession("", null);
        useCart().resetLocalState();
      }
      return null;
    }
  }

  async function ensureAuthChecked() {
    if (isAuthenticated.value) return user.value;
    if (!initPromise) {
      initPromise = fetchMe().finally(() => {
        initPromise = null;
      });
    }
    return initPromise;
  }

  async function logout() {
    setSession("", null);
    useCart().resetLocalState();
    try {
      await apiService.post("/auth/logout");
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất
    }
  }

  return {
    token,
    user,
    isAuthenticated,
    isAdmin,
    setSession,
    login,
    register,
    requestForgotPasswordOtp,
    verifyResetOtp,
    resetPasswordWithOtp,
    logout,
    fetchMe,
    ensureAuthChecked,
  };
}
