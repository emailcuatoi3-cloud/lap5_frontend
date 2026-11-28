<script setup>
import { ref, computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useAuth } from "../composables/useAuth.js";
import apiService from "@/api/api.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

const router = useRouter();
const route = useRoute();
const { setSession } = useAuth();

const email = ref("");
const password = ref("");
const showPassword = ref(false);
const isLoading = ref(false);
const errorMessage = ref("");
const submitted = ref(false);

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
              :disabled="isLoading"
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

          <p class="text-center text-muted small mt-4 mb-0">
            Chưa có tài khoản?
            <router-link
              to="/register"
              class="fw-semibold text-decoration-none"
            >
              Đăng ký ngay
            </router-link>
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
