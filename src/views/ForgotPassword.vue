<script setup>
import { ref, computed, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { useAuth } from "../composables/useAuth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_RE = /^\d{6}$/;
const MIN_PASSWORD_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

const router = useRouter();
const { requestForgotPasswordOtp, resetPasswordWithOtp } = useAuth();

// step: 1 = Nhập Email & Gửi OTP, 2 = Xác thực OTP & Đặt mật khẩu mới, 3 = Hoàn tất
const step = ref(1);
const email = ref("");
const otp = ref("");
const newPassword = ref("");
const confirmPassword = ref("");

const showNewPassword = ref(false);
const showConfirmPassword = ref(false);

const isLoading = ref(false);
const isResending = ref(false);
const step1Submitted = ref(false);
const step2Submitted = ref(false);

const errorMessage = ref("");
const successMessage = ref("");

const expiresInSeconds = ref(0);
const resendCooldown = ref(0);
let countdownTimer = null;

function stopCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function startCountdown(expiresAtIso, fallbackSeconds = 300) {
  stopCountdown();
  const expiresAtMs = expiresAtIso ? new Date(expiresAtIso).getTime() : Date.now() + fallbackSeconds * 1000;
  resendCooldown.value = RESEND_COOLDOWN_SECONDS;

  const updateTick = () => {
    const remaining = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
    expiresInSeconds.value = remaining;
    if (resendCooldown.value > 0) {
      resendCooldown.value = Math.max(0, resendCooldown.value - 1);
    }
    if (remaining === 0 && resendCooldown.value === 0) {
      stopCountdown();
    }
  };

  expiresInSeconds.value = Math.max(0, Math.ceil((expiresAtMs - Date.now()) / 1000));
  countdownTimer = setInterval(updateTick, 1000);
}

onUnmounted(() => {
  stopCountdown();
});

const formattedCountdown = computed(() => {
  const mins = Math.floor(expiresInSeconds.value / 60);
  const secs = expiresInSeconds.value % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
});

const emailError = computed(() => {
  if (!step1Submitted.value && !email.value) return "";
  if (!email.value.trim()) return "Vui lòng nhập email";
  if (!EMAIL_RE.test(email.value.trim())) return "Email không hợp lệ";
  return "";
});

const otpError = computed(() => {
  if (!step2Submitted.value && !otp.value) return "";
  if (!otp.value.trim()) return "Vui lòng nhập mã OTP";
  if (!OTP_RE.test(otp.value.trim())) return "Mã OTP phải gồm đúng 6 chữ số";
  return "";
});

const newPasswordError = computed(() => {
  if (!step2Submitted.value && !newPassword.value) return "";
  if (!newPassword.value) return "Vui lòng nhập mật khẩu mới";
  if (newPassword.value.length < MIN_PASSWORD_LENGTH) {
    return `Mật khẩu mới phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự`;
  }
  return "";
});

const confirmPasswordError = computed(() => {
  if (!step2Submitted.value && !confirmPassword.value) return "";
  if (!confirmPassword.value) return "Vui lòng xác nhận mật khẩu mới";
  if (confirmPassword.value !== newPassword.value) {
    return "Mật khẩu xác nhận không khớp";
  }
  return "";
});

function handleOtpInput(event) {
  otp.value = event.target.value.replace(/\D/g, "").slice(0, 6);
}

function extractApiError(error, fallback) {
  return error?.response?.data?.error || error?.message || fallback;
}

// Bước 1: Kiểm tra email & gửi mã OTP về email qua Nodemailer
const handleSendOtp = async () => {
  step1Submitted.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  if (emailError.value) return;

  isLoading.value = true;
  try {
    const data = await requestForgotPasswordOtp(email.value);
    email.value = data?.email || email.value.trim().toLowerCase();
    otp.value = "";
    newPassword.value = "";
    confirmPassword.value = "";
    step2Submitted.value = false;
    step.value = 2;
    successMessage.value =
      data?.message || "Mã OTP 6 chữ số đã được gửi tới email của bạn.";
    startCountdown(data?.expiresAt, data?.expiresInSeconds || 300);
  } catch (error) {
    errorMessage.value = extractApiError(error, "Không thể gửi mã OTP");
  } finally {
    isLoading.value = false;
  }
};

// Gửi lại OTP ở Bước 2 (vô hiệu hóa OTP cũ chưa dùng trên backend)
const handleResendOtp = async () => {
  if (resendCooldown.value > 0 || isResending.value) return;
  errorMessage.value = "";
  successMessage.value = "";
  isResending.value = true;

  try {
    const data = await requestForgotPasswordOtp(email.value);
    otp.value = "";
    step2Submitted.value = false;
    successMessage.value =
      "Đã gửi lại mã OTP mới qua email (mã OTP cũ đã được vô hiệu hóa).";
    startCountdown(data?.expiresAt, data?.expiresInSeconds || 300);
  } catch (error) {
    errorMessage.value = extractApiError(error, "Không thể gửi lại mã OTP");
  } finally {
    isResending.value = false;
  }
};

// Bước 2: Xác thực OTP & Đổi mật khẩu mới
const handleResetPassword = async () => {
  step2Submitted.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  if (otpError.value || newPasswordError.value || confirmPasswordError.value) {
    return;
  }

  isLoading.value = true;
  try {
    await resetPasswordWithOtp({
      email: email.value,
      otp: otp.value,
      newPassword: newPassword.value,
    });
    stopCountdown();
    step.value = 3;
  } catch (error) {
    errorMessage.value = extractApiError(error, "Đặt lại mật khẩu thất bại");
  } finally {
    isLoading.value = false;
  }
};

const backToStep1 = () => {
  stopCountdown();
  step.value = 1;
  otp.value = "";
  newPassword.value = "";
  confirmPassword.value = "";
  step2Submitted.value = false;
  errorMessage.value = "";
  successMessage.value = "";
};

const goToLogin = async () => {
  await router.push({
    path: "/login",
    query: { email: email.value.trim(), reset: "1" },
  });
};
</script>

<template>
  <div class="row justify-content-center py-5">
    <div class="col-12 col-sm-9 col-md-6 col-lg-5">
      <div class="card shadow-sm border-0">
        <div class="card-body p-4 p-md-5">
          <h2 class="card-title text-center fw-bold mb-2">Quên mật khẩu</h2>
          <p class="text-center text-muted mb-4">
            {{
              step === 1
                ? "Bước 1: Nhập email tài khoản để nhận mã OTP"
                : step === 2
                  ? "Bước 2: Nhập mã OTP từ email và đặt mật khẩu mới"
                  : "Hoàn tất đặt lại mật khẩu"
            }}
          </p>

          <!-- Thanh trạng thái 2 bước -->
          <div class="d-flex align-items-center justify-content-between mb-4 px-2">
            <div class="d-flex align-items-center gap-2">
              <span
                class="badge rounded-pill"
                :class="step > 1 ? 'bg-success' : 'bg-primary'"
              >
                {{ step > 1 ? "✓" : "1" }}
              </span>
              <span class="small fw-semibold">Nhập Email</span>
            </div>
            <div class="flex-grow-1 border-top mx-2"></div>
            <div class="d-flex align-items-center gap-2">
              <span
                class="badge rounded-pill"
                :class="
                  step === 3
                    ? 'bg-success'
                    : step === 2
                      ? 'bg-primary'
                      : 'bg-secondary'
                "
              >
                {{ step === 3 ? "✓" : "2" }}
              </span>
              <span class="small fw-semibold">OTP &amp; Mật khẩu mới</span>
            </div>
          </div>

          <div v-if="errorMessage" class="alert alert-danger py-2" role="alert">
            {{ errorMessage }}
          </div>

          <div
            v-if="successMessage && step !== 3"
            class="alert alert-success py-2"
            role="alert"
          >
            {{ successMessage }}
          </div>

          <!-- BƯỚC 1: NHẬP EMAIL & GỬI OTP -->
          <form v-if="step === 1" @submit.prevent="handleSendOtp" novalidate>
            <div class="mb-4">
              <label for="forgot-email" class="form-label fw-semibold"
                >Email đã đăng ký</label
              >
              <input
                id="forgot-email"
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
              <div class="form-text">
                Mã OTP gồm 6 chữ số sẽ được gửi tới email của bạn (hiệu lực 5 phút).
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
              {{ isLoading ? "Đang gửi mã OTP..." : "Gửi mã OTP" }}
            </button>
          </form>

          <!-- BƯỚC 2: XÁC THỰC OTP & ĐỔI MẬT KHẨU MỚI -->
          <form
            v-else-if="step === 2"
            @submit.prevent="handleResetPassword"
            novalidate
          >
            <div class="bg-light rounded p-3 mb-3 small">
              <div class="d-flex justify-content-between align-items-center flex-wrap gap-1">
                <span>
                  Email: <strong>{{ email }}</strong>
                </span>
                <span
                  class="badge"
                  :class="expiresInSeconds > 0 ? 'bg-warning text-dark' : 'bg-danger'"
                >
                  {{
                    expiresInSeconds > 0
                      ? `Hết hạn sau ${formattedCountdown}`
                      : "OTP đã hết hạn"
                  }}
                </span>
              </div>
            </div>

            <div class="mb-3">
              <label for="forgot-otp" class="form-label fw-semibold"
                >Mã OTP (6 chữ số)</label
              >
              <input
                id="forgot-otp"
                :value="otp"
                type="text"
                inputmode="numeric"
                maxlength="6"
                autocomplete="one-time-code"
                class="form-control text-center fw-bold fs-5"
                :class="{ 'is-invalid': otpError }"
                style="letter-spacing: 0.35rem"
                placeholder="000000"
                :disabled="isLoading"
                required
                @input="handleOtpInput"
              />
              <div v-if="otpError" class="invalid-feedback">
                {{ otpError }}
              </div>
            </div>

            <div class="mb-3">
              <label for="forgot-new-password" class="form-label fw-semibold"
                >Mật khẩu mới</label
              >
              <div class="input-group">
                <input
                  id="forgot-new-password"
                  v-model="newPassword"
                  :type="showNewPassword ? 'text' : 'password'"
                  class="form-control"
                  :class="{ 'is-invalid': newPasswordError }"
                  placeholder="Tối thiểu 6 ký tự"
                  autocomplete="new-password"
                  :disabled="isLoading"
                  required
                />
                <button
                  type="button"
                  class="btn btn-outline-secondary"
                  :disabled="isLoading"
                  @click="showNewPassword = !showNewPassword"
                >
                  {{ showNewPassword ? "Ẩn" : "Hiện" }}
                </button>
                <div v-if="newPasswordError" class="invalid-feedback">
                  {{ newPasswordError }}
                </div>
              </div>
            </div>

            <div class="mb-4">
              <label for="forgot-confirm-password" class="form-label fw-semibold"
                >Xác nhận mật khẩu mới</label
              >
              <div class="input-group">
                <input
                  id="forgot-confirm-password"
                  v-model="confirmPassword"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  class="form-control"
                  :class="{ 'is-invalid': confirmPasswordError }"
                  placeholder="Nhập lại mật khẩu mới"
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
              class="btn btn-primary w-100 py-2 fw-semibold mb-3"
              :disabled="isLoading || expiresInSeconds === 0"
            >
              <span
                v-if="isLoading"
                class="spinner-border spinner-border-sm me-2"
                role="status"
                aria-hidden="true"
              ></span>
              {{ isLoading ? "Đang xử lý..." : "Xác nhận OTP & Đổi mật khẩu" }}
            </button>

            <div class="d-flex justify-content-between align-items-center small">
              <button
                type="button"
                class="btn btn-link btn-sm p-0 text-decoration-none"
                :disabled="isLoading || isResending"
                @click="backToStep1"
              >
                Đổi email khác
              </button>

              <button
                type="button"
                class="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                :disabled="resendCooldown > 0 || isResending || isLoading"
                @click="handleResendOtp"
              >
                {{
                  isResending
                    ? "Đang gửi lại..."
                    : resendCooldown > 0
                      ? `Gửi lại OTP (${resendCooldown}s)`
                      : "Gửi lại mã OTP"
                }}
              </button>
            </div>
          </form>

          <!-- BƯỚC 3: HOÀN TẤT -->
          <div v-else class="text-center py-2">
            <div class="alert alert-success mb-4" role="alert">
              Mật khẩu cho tài khoản <strong>{{ email }}</strong> đã được đặt lại thành công!
            </div>
            <button
              type="button"
              class="btn btn-primary w-100 py-2 fw-semibold"
              @click="goToLogin"
            >
              Đăng nhập ngay
            </button>
          </div>

          <div v-if="step !== 3" class="text-center mt-4 small">
            <span class="text-muted">Đã nhớ mật khẩu? </span>
            <router-link to="/login" class="text-decoration-none fw-semibold">
              Quay lại Đăng nhập
            </router-link>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
