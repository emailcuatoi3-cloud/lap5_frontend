import { ref, computed } from "vue";
import apiService from "../api/api.js";
import { useCartStore } from "../stores/cart.js";

const TOKEN_KEY = "token";
const USER_KEY = "user";

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const token = ref(localStorage.getItem(TOKEN_KEY) || "");
const user = ref(readStoredUser());

function setSession(nextToken, nextUser) {
  token.value = nextToken || "";
  user.value = nextUser || null;

  if (token.value) {
    localStorage.setItem(TOKEN_KEY, token.value);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }

  if (user.value) {
    localStorage.setItem(USER_KEY, JSON.stringify(user.value));
  } else {
    localStorage.removeItem(USER_KEY);
  }
}

export function useAuth() {
  const isAuthenticated = computed(() => Boolean(token.value));

  async function login(email, password) {
    const response = await apiService.post("/auth/login", { email, password });
    const payload = response.data?.data;
    if (!payload?.token || !payload?.user) {
      throw new Error("Phản hồi đăng nhập không hợp lệ");
    }
    setSession(payload.token, payload.user);
    await useCartStore().loadCartFromServer();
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
    await useCartStore().loadCartFromServer();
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
    if (!token.value) return null;
    try {
      const response = await apiService.get("/auth/me");
      const currentUser = response.data?.data?.user || null;
      if (currentUser) {
        setSession(token.value, currentUser);
        await useCartStore().loadCartFromServer();
      }
      return currentUser;
    } catch (error) {
      if (error.response?.status === 401) {
        logout();
      }
      return null;
    }
  }

  function logout() {
    setSession("", null);
    try {
      useCartStore().resetLocalCart();
    } catch {
      // Bỏ qua nếu gọi ngoài ngữ cảnh Pinia
    }
  }

  return {
    token,
    user,
    isAuthenticated,
    setSession,
    login,
    register,
    requestForgotPasswordOtp,
    verifyResetOtp,
    resetPasswordWithOtp,
    logout,
    fetchMe,
  };
}
