<script setup>
<<<<<<< HEAD
import { ref, computed, watch } from "vue";
=======
import { ref, computed } from "vue";
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
import { useRouter, useRoute } from "vue-router";
import { useAuth } from "../composables/useAuth.js";
import apiService from "@/api/api.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

const router = useRouter();
const route = useRoute();
const { setSession } = useAuth();

<<<<<<< HEAD
// Chế độ: 'login' (Đăng nhập) hoặc 'register' (Đăng ký)
const isRegister = ref(route.path === "/register" || route.query.mode === "register");

// Theo dõi nếu URL thay đổi thì cập nhật tab
watch(
  () => route.path,
  (newPath) => {
    isRegister.value = newPath === "/register" || route.query.mode === "register";
  }
);

// Form Đăng nhập
const email = ref("");
const password = ref("");
const showPassword = ref(false);

// Form Đăng ký
const regName = ref("");
const regEmail = ref("");
const regPassword = ref("");
const regConfirmPassword = ref("");
const showRegPassword = ref(false);

// Trạng thái chung
const isLoading = ref(false);
const errorMessage = ref("");
const successMessage = ref("");
const submitted = ref(false);

// Chuyển tab
const switchMode = (mode) => {
  isRegister.value = mode === "register";
  errorMessage.value = "";
  successMessage.value = "";
  submitted.value = false;
};

// 1. Xử lý ĐĂNG NHẬP
const login = async () => {
  submitted.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  if (!email.value || !password.value) {
    errorMessage.value = "Vui lòng nhập đầy đủ email và mật khẩu";
=======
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
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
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
<<<<<<< HEAD
      setSession(token, user);
      alert(`Đăng nhập thành công! Xin chào ${user.name || user.email}`);
=======
      alert("Đăng nhập thành công");
      console.log(token);
      setSession(token, user);
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064

      const redirectPath =
        typeof route.query.redirect === "string" &&
        route.query.redirect.startsWith("/")
          ? route.query.redirect
          : "/";
      await router.push(redirectPath);
    } else {
<<<<<<< HEAD
      errorMessage.value = "Đăng nhập thất bại!";
=======
      alert("Đăng nhập thất bại");
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
    }
  } catch (error) {
    const msg =
      error.response?.data?.error ||
      error.message ||
<<<<<<< HEAD
      "Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin!";
    errorMessage.value = msg;
=======
      "Đăng nhập thất bại";
    errorMessage.value = msg;
    alert(msg);
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
  } finally {
    isLoading.value = false;
  }
};

<<<<<<< HEAD
// 2. Xử lý ĐĂNG KÝ VÀ LƯU VÀO HỆ THỐNG
const register = async () => {
  submitted.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  // Validation
  if (!regName.value.trim()) {
    errorMessage.value = "Vui lòng nhập họ và tên của bạn";
    return;
  }
  if (!regEmail.value.trim() || !EMAIL_RE.test(regEmail.value.trim())) {
    errorMessage.value = "Email không hợp lệ hoặc chưa nhập";
    return;
  }
  if (!regPassword.value || regPassword.value.length < MIN_PASSWORD_LENGTH) {
    errorMessage.value = `Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự`;
    return;
  }
  if (regPassword.value !== regConfirmPassword.value) {
    errorMessage.value = "Mật khẩu xác nhận không trùng khớp!";
    return;
  }

  isLoading.value = true;
  try {
    // Gọi API đăng ký của server Express backend
    const response = await apiService.post("/auth/register", {
      name: regName.value.trim(),
      email: regEmail.value.trim().toLowerCase(),
      password: regPassword.value,
    });

    if (response.data?.success) {
      const { token, user } = response.data.data;
      // Lưu phiên vào localStorage
      setSession(token, user);
      successMessage.value = "Đăng ký tài khoản thành công! Dữ liệu đã được lưu vào db.json.";
      alert(`Đăng ký thành công! Chào mừng ${user.name} đến với hệ thống.`);

      // Chuyển hướng về trang chủ
      setTimeout(async () => {
        await router.push("/");
      }, 500);
    } else {
      errorMessage.value = "Đăng ký thất bại!";
    }
  } catch (error) {
    const msg =
      error.response?.data?.error ||
      error.message ||
      "Đăng ký thất bại. Email có thể đã được sử dụng!";
    errorMessage.value = msg;
  } finally {
    isLoading.value = false;
  }
};

// Báo lỗi kiểm tra cho form Đăng nhập
=======
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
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
<<<<<<< HEAD

// Báo lỗi kiểm tra cho form Đăng ký
const regNameError = computed(() => {
  if (!submitted.value && !regName.value) return "";
  if (!regName.value.trim()) return "Vui lòng nhập họ và tên";
  return "";
});

const regEmailError = computed(() => {
  if (!submitted.value && !regEmail.value) return "";
  if (!regEmail.value.trim()) return "Vui lòng nhập email";
  if (!EMAIL_RE.test(regEmail.value.trim())) return "Email không hợp lệ";
  return "";
});

const regPasswordError = computed(() => {
  if (!submitted.value && !regPassword.value) return "";
  if (!regPassword.value) return "Vui lòng nhập mật khẩu";
  if (regPassword.value.length < MIN_PASSWORD_LENGTH) {
    return `Mật khẩu phải từ ${MIN_PASSWORD_LENGTH} ký tự trở lên`;
  }
  return "";
});

const regConfirmPasswordError = computed(() => {
  if (!submitted.value && !regConfirmPassword.value) return "";
  if (regPassword.value !== regConfirmPassword.value) {
    return "Mật khẩu xác nhận không trùng khớp";
  }
  return "";
});
</script>

<template>
  <div class="row justify-content-center py-4">
    <div class="col-12 col-sm-10 col-md-7 col-lg-5">
      <div class="card shadow-sm border-0 rounded-4 overflow-hidden">
        <!-- TAB CHUYỂN ĐỔI: ĐĂNG NHẬP / ĐĂNG KÝ -->
        <div class="card-header bg-white p-0 border-bottom">
          <div class="d-flex text-center">
            <button
              type="button"
              class="btn flex-fill py-3 fw-bold rounded-0 border-0"
              :class="!isRegister ? 'btn-primary text-white' : 'btn-light text-muted'"
              @click="switchMode('login')"
            >
              <i class="bi bi-box-arrow-in-right me-1"></i> Đăng Nhập
            </button>
            <button
              type="button"
              class="btn flex-fill py-3 fw-bold rounded-0 border-0"
              :class="isRegister ? 'btn-primary text-white' : 'btn-light text-muted'"
              @click="switchMode('register')"
            >
              <i class="bi bi-person-plus-fill me-1"></i> Đăng Ký Tài Khoản
            </button>
          </div>
        </div>

        <div class="card-body p-4 p-md-5">
          <!-- THÔNG BÁO LỖI -->
          <div v-if="errorMessage" class="alert alert-danger py-2 small rounded-3" role="alert">
            <i class="bi bi-exclamation-triangle-fill me-1"></i> {{ errorMessage }}
          </div>

          <!-- THÔNG BÁO THÀNH CÔNG -->
          <div v-if="successMessage" class="alert alert-success py-2 small rounded-3" role="alert">
            <i class="bi bi-check-circle-fill me-1"></i> {{ successMessage }}
          </div>

          <!-- ================= FORM 1: ĐĂNG NHẬP ================= -->
          <div v-if="!isRegister">
            <h3 class="card-title text-center fw-bold mb-1">Chào Mừng Trở Lại</h3>
            <p class="text-center text-muted small mb-4">
              Nhập email và mật khẩu của bạn để đăng nhập
            </p>

            <form @submit.prevent="login" novalidate>
              <!-- Email -->
              <div class="mb-3">
                <label for="login-email" class="form-label small fw-semibold">Email</label>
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

              <!-- Mật khẩu -->
              <div class="mb-4">
                <label for="login-password" class="form-label small fw-semibold">Mật khẩu</label>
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

              <!-- Nút Đăng nhập -->
              <button
                type="submit"
                class="btn btn-primary w-100 py-2 fw-semibold shadow-sm rounded-3"
                :disabled="isLoading"
              >
                <span
                  v-if="isLoading"
                  class="spinner-border spinner-border-sm me-2"
                  role="status"
                  aria-hidden="true"
                ></span>
                {{ isLoading ? "Đang xử lý..." : "Đăng Nhập" }}
              </button>
            </form>

            <div class="text-center mt-4">
              <span class="text-muted small">Chưa có tài khoản? </span>
              <button
                type="button"
                class="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
                @click="switchMode('register')"
              >
                Đăng ký ngay
              </button>
            </div>
          </div>

          <!-- ================= FORM 2: ĐĂNG KÝ VÀ LƯU ================= -->
          <div v-else>
            <h3 class="card-title text-center fw-bold mb-1">Tạo Tài Khoản Mới</h3>
            <p class="text-center text-muted small mb-4">
              Điền thông tin để đăng ký và lưu tài khoản vào hệ thống
            </p>

            <form @submit.prevent="register" novalidate>
              <!-- Họ và tên -->
              <div class="mb-3">
                <label for="reg-name" class="form-label small fw-semibold">Họ và tên <span class="text-danger">*</span></label>
                <input
                  id="reg-name"
                  v-model.trim="regName"
                  type="text"
                  class="form-control"
                  :class="{ 'is-invalid': regNameError }"
                  placeholder="VD: Nguyễn Văn A"
                  :disabled="isLoading"
                  required
                />
                <div v-if="regNameError" class="invalid-feedback">
                  {{ regNameError }}
                </div>
              </div>

              <!-- Email -->
              <div class="mb-3">
                <label for="reg-email" class="form-label small fw-semibold">Email <span class="text-danger">*</span></label>
                <input
                  id="reg-email"
                  v-model.trim="regEmail"
                  type="email"
                  class="form-control"
                  :class="{ 'is-invalid': regEmailError }"
                  placeholder="name@example.com"
                  autocomplete="email"
                  :disabled="isLoading"
                  required
                />
                <div v-if="regEmailError" class="invalid-feedback">
                  {{ regEmailError }}
                </div>
              </div>

              <!-- Mật khẩu -->
              <div class="mb-3">
                <label for="reg-password" class="form-label small fw-semibold">Mật khẩu (tối thiểu 6 ký tự) <span class="text-danger">*</span></label>
                <div class="input-group">
                  <input
                    id="reg-password"
                    v-model="regPassword"
                    :type="showRegPassword ? 'text' : 'password'"
                    class="form-control"
                    :class="{ 'is-invalid': regPasswordError }"
                    placeholder="Tối thiểu 6 ký tự"
                    autocomplete="new-password"
                    :disabled="isLoading"
                    required
                  />
                  <button
                    type="button"
                    class="btn btn-outline-secondary"
                    :disabled="isLoading"
                    @click="showRegPassword = !showRegPassword"
                  >
                    {{ showRegPassword ? "Ẩn" : "Hiện" }}
                  </button>
                  <div v-if="regPasswordError" class="invalid-feedback">
                    {{ regPasswordError }}
                  </div>
                </div>
              </div>

              <!-- Nhập lại mật khẩu -->
              <div class="mb-4">
                <label for="reg-confirm-password" class="form-label small fw-semibold">Xác nhận mật khẩu <span class="text-danger">*</span></label>
                <input
                  id="reg-confirm-password"
                  v-model="regConfirmPassword"
                  :type="showRegPassword ? 'text' : 'password'"
                  class="form-control"
                  :class="{ 'is-invalid': regConfirmPasswordError }"
                  placeholder="Nhập lại mật khẩu ở trên"
                  autocomplete="new-password"
                  :disabled="isLoading"
                  required
                />
                <div v-if="regConfirmPasswordError" class="invalid-feedback">
                  {{ regConfirmPasswordError }}
                </div>
              </div>

              <!-- Nút Đăng ký và Lưu -->
              <button
                type="submit"
                class="btn btn-success w-100 py-2 fw-semibold shadow-sm rounded-3"
                :disabled="isLoading"
              >
                <span
                  v-if="isLoading"
                  class="spinner-border spinner-border-sm me-2"
                  role="status"
                  aria-hidden="true"
                ></span>
                <i v-else class="bi bi-person-check-fill me-1"></i>
                {{ isLoading ? "Đang lưu tài khoản..." : "Đăng Ký & Lưu Tài Khoản" }}
              </button>
            </form>

            <div class="text-center mt-4">
              <span class="text-muted small">Đã có tài khoản? </span>
              <button
                type="button"
                class="btn btn-link btn-sm p-0 fw-bold text-decoration-none"
                @click="switchMode('login')"
              >
                Đăng nhập ngay
              </button>
            </div>
          </div>
=======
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
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
        </div>
      </div>
    </div>
  </div>
</template>
