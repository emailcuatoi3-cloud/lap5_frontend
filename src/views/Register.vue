<script setup>
import { ref, computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useAuth } from "../composables/useAuth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const MIN_NAME_LENGTH = 2;

const router = useRouter();
const route = useRoute();
const { register } = useAuth();

const name = ref("");
const email = ref("");
const password = ref("");
const confirmPassword = ref("");
const showPassword = ref(false);
const showConfirmPassword = ref(false);
const isLoading = ref(false);
const errorMessage = ref("");
const isEmailConflict = ref(false);
const submitted = ref(false);

const nameError = computed(() => {
  if (!submitted.value && !name.value) return "";
  const trimmed = name.value.trim();
  if (!trimmed) return "Vui lòng nhập họ và tên";
  if (trimmed.length < MIN_NAME_LENGTH) {
    return `Họ và tên phải có ít nhất ${MIN_NAME_LENGTH} ký tự`;
  }
  return "";
});

const emailError = computed(() => {
  if (!submitted.value && !email.value) return "";
  const trimmed = email.value.trim();
  if (!trimmed) return "Vui lòng nhập email";
  if (!EMAIL_RE.test(trimmed)) return "Email không hợp lệ";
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

const confirmPasswordError = computed(() => {
  if (!submitted.value && !confirmPassword.value) return "";
  if (!confirmPassword.value) return "Vui lòng xác nhận mật khẩu";
  if (confirmPassword.value !== password.value) {
    return "Mật khẩu xác nhận không khớp";
  }
  return "";
});

const hasValidationErrors = computed(() =>
  Boolean(
    nameError.value ||
      emailError.value ||
      passwordError.value ||
      confirmPasswordError.value
  )
);

const handleRegister = async () => {
  submitted.value = true;
  errorMessage.value = "";
  isEmailConflict.value = false;

  if (hasValidationErrors.value) {
    return;
  }

  isLoading.value = true;
  try {
    await register(name.value.trim(), email.value.trim(), password.value);

    const redirectPath =
      typeof route.query.redirect === "string" &&
      route.query.redirect.startsWith("/")
        ? route.query.redirect
        : "/";
    await router.push(redirectPath);
  } catch (error) {
    isEmailConflict.value = error.response?.status === 409;
    errorMessage.value =
      error.response?.data?.error ||
      error.message ||
      "Đăng ký thất bại. Vui lòng thử lại.";
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <div class="row justify-content-center py-5">
    <div class="col-12 col-sm-9 col-md-6 col-lg-5">
      <div class="card shadow-sm border-0">
        <div class="card-body p-4 p-md-5">
          <h2 class="card-title text-center fw-bold mb-2">Đăng ký</h2>
          <p class="text-center text-muted mb-4">
            Tạo tài khoản mới để bắt đầu
          </p>

          <div
            v-if="errorMessage"
            class="alert alert-danger py-2 d-flex flex-wrap align-items-center justify-content-between gap-2"
            role="alert"
          >
            <span>{{ errorMessage }}</span>
            <router-link
              v-if="isEmailConflict"
              to="/login"
              class="alert-link text-decoration-underline"
            >
              Đăng nhập ngay
            </router-link>
          </div>

          <form @submit.prevent="handleRegister" novalidate>
            <div class="mb-3">
              <label for="register-name" class="form-label fw-semibold"
                >Họ và tên</label
              >
              <input
                id="register-name"
                v-model.trim="name"
                type="text"
                class="form-control"
                :class="{ 'is-invalid': nameError }"
                placeholder="Nguyễn Văn A"
                autocomplete="name"
                :disabled="isLoading"
                required
              />
              <div v-if="nameError" class="invalid-feedback">
                {{ nameError }}
              </div>
            </div>

            <div class="mb-3">
              <label for="register-email" class="form-label fw-semibold"
                >Email</label
              >
              <input
                id="register-email"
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

            <div class="mb-3">
              <label for="register-password" class="form-label fw-semibold"
                >Mật khẩu</label
              >
              <div class="input-group has-validation">
                <input
                  id="register-password"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  class="form-control"
                  :class="{ 'is-invalid': passwordError }"
                  placeholder="Ít nhất 6 ký tự"
                  autocomplete="new-password"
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

            <div class="mb-4">
              <label
                for="register-confirm-password"
                class="form-label fw-semibold"
                >Xác nhận mật khẩu</label
              >
              <div class="input-group has-validation">
                <input
                  id="register-confirm-password"
                  v-model="confirmPassword"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  class="form-control"
                  :class="{ 'is-invalid': confirmPasswordError }"
                  placeholder="Nhập lại mật khẩu"
                  autocomplete="new-password"
                  :disabled="isLoading"
                  required
                />
                <button
                  type="button"
                  class="btn btn-outline-secondary"
                  :disabled="isLoading"
                  @click="showConfirmPassword = !showConfirmPassword"
                >
                  {{ showConfirmPassword ? "Ẩn" : "Hiện" }}
                </button>
                <div v-if="confirmPasswordError" class="invalid-feedback">
                  {{ confirmPasswordError }}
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
              {{ isLoading ? "Đang tạo tài khoản..." : "Đăng ký" }}
            </button>
          </form>

          <p class="text-center text-muted small mt-4 mb-0">
            Đã có tài khoản?
            <router-link to="/login" class="fw-semibold text-decoration-none">
              Đăng nhập
            </router-link>
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

