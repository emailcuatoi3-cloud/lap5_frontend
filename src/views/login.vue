<script setup>
import { ref, computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useAuth } from "../composables/useAuth.js";
import { useSocialAuth } from "../composables/useSocialAuth.js";
import apiService from "@/api/api.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

const router = useRouter();
const route = useRoute();
const { setSession } = useAuth();
const { loginWithGoogle, loginWithFacebook } = useSocialAuth();

const email = ref("");
const password = ref("");
const showPassword = ref(false);
const isLoading = ref(false);
const socialLoading = ref("");
const errorMessage = ref("");
const submitted = ref(false);

const getRedirectPath = () =>
  typeof route.query.redirect === "string" &&
  route.query.redirect.startsWith("/")
    ? route.query.redirect
    : "/";

const handleSocialLogin = async (provider) => {
  errorMessage.value = "";
  socialLoading.value = provider;
  try {
    const result =
      provider === "google"
        ? await loginWithGoogle()
        : await loginWithFacebook();

    setSession(result.token, result.user);
    await router.push(getRedirectPath());
  } catch (error) {
    errorMessage.value =
      error?.message || `Đăng nhập ${provider} thất bại`;
  } finally {
    socialLoading.value = "";
  }
};

const login = async () => {
  submitted.value = true;
  errorMessage.value = "";

  if (!email.value || !password.value) {
    alert("Vui lòng nhập email và mật khẩu");
    return;
  }

  isLoading.value = true;
  try {
    const response = await apiService.post("/auth/login", {
      email: email.value.trim(),
      password: password.value,
    });

    if (response.status === 200 && response.data?.success) {
      const { token, user } = response.data.data;
      alert("Đăng nhập thành công");
      console.log(token);
      setSession(token, user);

      const redirectPath =
        typeof route.query.redirect === "string" &&
        route.query.redirect.startsWith("/")
          ? route.query.redirect
          : "/";
      await router.push(redirectPath);
    } else {
      alert("Đăng nhập thất bại");
    }
  } catch (error) {
    const msg =
      error.response?.data?.error ||
      error.message ||
      "Đăng nhập thất bại";
    errorMessage.value = msg;
    alert(msg);
  } finally {
    isLoading.value = false;
  }
};

const emailError = computed(() => {
  if (!submitted.value && !email.value) return "";
  if (!email.value.trim()) return "Vui lòng nhập email";
  if (!EMAIL_RE.test(email.value.trim())) return "Email không hợp lệ";
  return "";
});

const passwordError = computed(() => {
  if (!submitted.value && !password.value) return "";
  if (!password.value) return "Vui lòng nhập mật khẩu";
  if (password.value.length < MIN_PASSWORD_LENGTH) {
    return `Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự`;
  }
  return "";
});
</script>

<template>
  <div class="row justify-content-center py-5">
    <div class="col-12 col-sm-9 col-md-6 col-lg-5">
      <div class="card shadow-sm border-0">
        <div class="card-body p-4 p-md-5">
          <h2 class="card-title text-center fw-bold mb-2">Đăng nhập</h2>
          <p class="text-center text-muted mb-4">
            Nhập email và mật khẩu để tiếp tục
          </p>

          <div v-if="errorMessage" class="alert alert-danger py-2" role="alert">
            {{ errorMessage }}
          </div>

          <form @submit.prevent="login" novalidate>
            <div class="mb-3">
              <label for="login-email" class="form-label fw-semibold"
                >Email</label
              >
              <input
                id="login-email"
                v-model.trim="email"
                type="email"
                class="form-control"
                :class="{ 'is-invalid': emailError }"
                placeholder="name@example.com"
                autocomplete="email"
                :disabled="isLoading"
                required
              />
              <div v-if="emailError" class="invalid-feedback">
                {{ emailError }}
              </div>
            </div>

            <div class="mb-4">
              <label for="login-password" class="form-label fw-semibold"
                >Mật khẩu</label
              >
              <div class="input-group">
                <input
                  id="login-password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  class="form-control"
                  :class="{ 'is-invalid': passwordError }"
                  placeholder="Nhập mật khẩu"
                  autocomplete="current-password"
                  :disabled="isLoading"
                  required
                />
                <button
                  type="button"
                  class="btn btn-outline-secondary"
                  :disabled="isLoading"
                  @click="showPassword = !showPassword"
                >
                  {{ showPassword ? "Ẩn" : "Hiện" }}
                </button>
                <div v-if="passwordError" class="invalid-feedback">
                  {{ passwordError }}
                </div>
              </div>
            </div>

            <button
              type="submit"
              class="btn btn-primary w-100 py-2 fw-semibold"
              :disabled="isLoading || Boolean(socialLoading)"
            >
              <span
                v-if="isLoading"
                class="spinner-border spinner-border-sm me-2"
                role="status"
                aria-hidden="true"
              ></span>
              {{ isLoading ? "Đang đăng nhập..." : "Đăng nhập" }}
            </button>
          </form>

<<<<<<< HEAD
          <div class="d-flex align-items-center my-4">
            <hr class="flex-grow-1 m-0" />
            <span class="px-3 text-muted small">Hoặc đăng nhập bằng</span>
            <hr class="flex-grow-1 m-0" />
          </div>

          <div class="d-grid gap-2">
            <button
              type="button"
              class="btn btn-outline-dark py-2 d-flex align-items-center justify-content-center gap-2 fw-medium"
              :disabled="isLoading || Boolean(socialLoading)"
              @click="handleSocialLogin('google')"
            >
              <span
                v-if="socialLoading === 'google'"
                class="spinner-border spinner-border-sm"
                role="status"
                aria-hidden="true"
              ></span>
              <svg
                v-else
                width="18"
                height="18"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.2-1.5 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-2H12z"
                />
              </svg>
              <span>{{
                socialLoading === "google"
                  ? "Đang kết nối Google..."
                  : "Tiếp tục với Google"
              }}</span>
            </button>

            <button
              type="button"
              class="btn btn-outline-primary py-2 d-flex align-items-center justify-content-center gap-2 fw-medium"
              :disabled="isLoading || Boolean(socialLoading)"
              @click="handleSocialLogin('facebook')"
            >
              <span
                v-if="socialLoading === 'facebook'"
                class="spinner-border spinner-border-sm"
                role="status"
                aria-hidden="true"
              ></span>
              <svg
                v-else
                width="18"
                height="18"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#1877F2"
                  d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.01 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.96h-1.51c-1.49 0-1.95.93-1.95 1.88v2.27h3.33l-.53 3.49h-2.8V24C19.61 23.08 24 18.09 24 12.07z"
                />
              </svg>
              <span>{{
                socialLoading === "facebook"
                  ? "Đang kết nối Facebook..."
                  : "Tiếp tục với Facebook"
              }}</span>
            </button>
          </div>
=======
          <p class="text-center text-muted small mt-4 mb-0">
            Chưa có tài khoản?
            <router-link
              to="/register"
              class="fw-semibold text-decoration-none"
            >
              Đăng ký ngay
            </router-link>
          </p>
>>>>>>> 861018d901e16c9d1c52c55dc632fe604dae3391
        </div>
      </div>
    </div>
  </div>
</template>
