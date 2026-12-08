<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { formatCurrency, useCart } from "../composables/useCart.js";
import { useOrders } from "../composables/useOrders.js";

const POLL_INTERVAL_MS = 1000;

const route = useRoute();
const { clearCart } = useCart();
const {
  currentOrder,
  fetchOrderStatus: fetchOrderStatusApi,
  subscribeOrderEvents,
  unsubscribeOrderEvents,
} = useOrders();

const order = ref(null);
const loading = ref(true);
const errorMessage = ref("");
const isChecking = ref(false);
const isManualChecking = ref(false);
const copiedField = ref("");
const manualCheckNote = ref("");

let pollTimer = null;
let copyTimer = null;

const orderCode = computed(() => String(route.params.code || "").trim().toUpperCase());
const isPaid = computed(() => Boolean(order.value?.confirmed || order.value?.status === "paid"));

const qrImageUrl = computed(() => {
  if (order.value?.qrUrl) return order.value.qrUrl;
  const acc = order.value?.bankInfo?.accountNumber || "";
  const bank = order.value?.bankInfo?.bankCode || "";
  if (!acc || !bank) return "";
  const amount = Math.round(Number(order.value?.totalAmount) || 0);
  const des = order.value?.code || orderCode.value;
  return `https://qr.sepay.vn/img?acc=${encodeURIComponent(acc)}&bank=${encodeURIComponent(bank)}&amount=${amount}&des=${encodeURIComponent(des)}`;
});

const formattedPaidAt = computed(() => {
  if (!order.value?.paidAt) return "";
  return new Date(order.value.paidAt).toLocaleString("vi-VN");
});

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function fetchOrderStatus({ manual = false } = {}) {
  if (!orderCode.value) {
    errorMessage.value = "Thiếu mã đơn hàng";
    loading.value = false;
    stopPolling();
    return;
  }
  if (isChecking.value && !manual) return;

  isChecking.value = true;
  if (manual) {
    isManualChecking.value = true;
    manualCheckNote.value = "";
  }
  try {
    const data = await fetchOrderStatusApi(orderCode.value);
    if (data) {
      order.value = data;
      errorMessage.value = "";

      if (data.confirmed || data.status === "paid") {
        stopPolling();
        clearCart();
      } else if (manual) {
        manualCheckNote.value = data.fallbackError
          ? `Không thể truy vấn SePay API trực tiếp (${data.fallbackError}). Nếu đang chạy localhost, cần bật Webhook qua tunnel (ngrok/cloudflared).`
          : "Chưa ghi nhận giao dịch mới khớp mã đơn hàng. Vui lòng thử lại sau vài giây.";
      }
    }
  } catch (err) {
    if (!order.value) {
      errorMessage.value =
        err?.response?.data?.error || "Không thể tải thông tin thanh toán đơn hàng";
      stopPolling();
    }
  } finally {
    loading.value = false;
    isChecking.value = false;
    if (manual) isManualChecking.value = false;
  }
}

function startPolling() {
  stopPolling();
  pollTimer = setInterval(() => {
    if (!isPaid.value) {
      fetchOrderStatus();
    } else {
      stopPolling();
    }
  }, POLL_INTERVAL_MS);
}

async function copyText(field, value) {
  if (!value) return;
  try {
    await navigator.clipboard.writeText(String(value));
    copiedField.value = field;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copiedField.value = "";
    }, 1800);
  } catch {
    // Trình duyệt không cho phép clipboard API
  }
}

watch(currentOrder, (nextOrder) => {
  if (!nextOrder || String(nextOrder.code || "").toUpperCase() !== orderCode.value) return;
  order.value = nextOrder;
  if (nextOrder.confirmed || nextOrder.status === "paid") {
    stopPolling();
    clearCart();
  }
});

onMounted(async () => {
  subscribeOrderEvents();
  await fetchOrderStatus({ manual: true });
  if (!isPaid.value && !errorMessage.value) {
    startPolling();
  }
});

onUnmounted(() => {
  stopPolling();
  unsubscribeOrderEvents();
  if (copyTimer) clearTimeout(copyTimer);
});
</script>

<template>
  <div class="py-4">
    <div v-if="loading" class="card border-0 shadow-sm text-center py-5">
      <div class="card-body">
        <div class="spinner-border text-primary mb-3" role="status">
          <span class="visually-hidden">Đang tải...</span>
        </div>
        <p class="text-muted mb-0">Đang khởi tạo mã thanh toán VietQR...</p>
      </div>
    </div>

    <div v-else-if="errorMessage" class="card border-0 shadow-sm text-center py-5">
      <div class="card-body">
        <h4 class="text-danger fw-bold mb-2">Không thể tải đơn hàng</h4>
        <p class="text-muted mb-4">{{ errorMessage }}</p>
        <div class="d-flex justify-content-center gap-2">
          <router-link to="/cart" class="btn btn-outline-secondary">Quay lại giỏ hàng</router-link>
          <router-link to="/" class="btn btn-primary">Về trang chủ</router-link>
        </div>
      </div>
    </div>

    <!-- Giao diện sau khi xác nhận thanh toán thành công -->
    <div v-else-if="isPaid" class="row justify-content-center">
      <div class="col-lg-8">
        <div class="card border-0 shadow-sm border-top border-4 border-success">
          <div class="card-body p-4 p-md-5 text-center">
            <div
              class="d-inline-flex align-items-center justify-content-center rounded-circle bg-success bg-opacity-10 text-success mb-3"
              style="width: 72px; height: 72px; font-size: 2rem"
            >
              ✓
            </div>
            <h2 class="fw-bold text-success mb-2">Thanh toán thành công!</h2>
            <p class="text-muted mb-4">
              Hệ thống đã tự động xác nhận giao dịch chuyển khoản cho đơn hàng
              <strong>{{ order.code }}</strong>.
            </p>

            <div class="bg-light rounded p-3 p-md-4 text-start mb-4">
              <div class="row g-3">
                <div class="col-sm-6">
                  <div class="text-muted small">Mã đơn hàng</div>
                  <div class="fw-bold">{{ order.code }}</div>
                </div>
                <div class="col-sm-6">
                  <div class="text-muted small">Số tiền đã thanh toán</div>
                  <div class="fw-bold text-success fs-5">
                    {{ formatCurrency(order.paidAmount || order.totalAmount) }}
                  </div>
                </div>
                <div class="col-sm-6" v-if="order.customerName">
                  <div class="text-muted small">Khách hàng</div>
                  <div class="fw-semibold">{{ order.customerName }}</div>
                </div>
                <div class="col-sm-6" v-if="formattedPaidAt">
                  <div class="text-muted small">Thời gian xác nhận</div>
                  <div class="fw-semibold">{{ formattedPaidAt }}</div>
                </div>
                <div class="col-sm-6" v-if="order.referenceCode || order.transactionId">
                  <div class="text-muted small">Mã giao dịch ngân hàng</div>
                  <div class="fw-semibold">{{ order.referenceCode || order.transactionId }}</div>
                </div>
                <div class="col-sm-6" v-if="order.gateway">
                  <div class="text-muted small">Ngân hàng</div>
                  <div class="fw-semibold">{{ order.gateway }}</div>
                </div>
              </div>
            </div>

            <div class="text-start mb-4" v-if="order.items?.length">
              <h6 class="fw-bold mb-2">Chi tiết sản phẩm</h6>
              <ul class="list-group list-group-flush border rounded">
                <li
                  v-for="item in order.items"
                  :key="item.id"
                  class="list-group-item d-flex justify-content-between align-items-center"
                >
                  <span>{{ item.ten }} × {{ item.quantity }}</span>
                  <span class="fw-semibold">{{ formatCurrency(item.subtotal) }}</span>
                </li>
              </ul>
            </div>

            <div class="d-flex flex-wrap justify-content-center gap-2">
              <router-link to="/" class="btn btn-primary px-4">Tiếp tục mua sắm</router-link>
              <router-link to="/orders" class="btn btn-outline-primary px-4">
                Quản lý đơn hàng
              </router-link>
              <router-link to="/collection" class="btn btn-outline-secondary px-4">
                Xem bộ sưu tập
              </router-link>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Giao diện chờ thanh toán QR SePay -->
    <div v-else class="row g-4 align-items-start">
      <div class="col-lg-5">
        <div class="card border-0 shadow-sm text-center">
          <div class="card-body p-4">
            <span class="badge bg-primary-subtle text-primary mb-2 px-3 py-2">
              Thanh toán tự động SePay (VietQR)
            </span>
            <h5 class="fw-bold mb-1">Quét mã QR để thanh toán</h5>
            <p class="text-muted small mb-3">
              Mở ứng dụng ngân hàng bất kỳ và quét mã bên dưới
            </p>

            <div v-if="qrImageUrl" class="border rounded-3 p-3 bg-white d-inline-block mb-3">
              <img
                :src="qrImageUrl"
                :alt="`Mã VietQR thanh toán đơn ${order.code}`"
                class="img-fluid"
                style="max-width: 280px"
              />
            </div>
            <div v-else class="alert alert-warning small text-start mb-3">
              Chưa cấu hình đầy đủ thông tin tài khoản SePay trong <code>server/.env</code>.
            </div>

            <button
              type="button"
              class="btn btn-outline-primary btn-sm w-100"
              :disabled="isManualChecking"
              @click="fetchOrderStatus({ manual: true })"
            >
              {{ isManualChecking ? "Đang kiểm tra..." : "Tôi đã chuyển khoản, kiểm tra ngay" }}
            </button>

            <p v-if="manualCheckNote" class="text-warning-emphasis small mt-2 mb-0 text-start">
              {{ manualCheckNote }}
            </p>
          </div>
        </div>
      </div>

      <div class="col-lg-7">
        <div class="card border-0 shadow-sm mb-4">
          <div class="card-body p-4">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h5 class="fw-bold mb-0">Thông tin chuyển khoản</h5>
              <span class="badge bg-warning text-dark">Chờ thanh toán</span>
            </div>

            <div class="alert alert-warning small mb-3">
              Vui lòng giữ nguyên <strong>nội dung chuyển khoản</strong>
              <code>{{ order.code }}</code> để hệ thống tự động xác nhận đơn hàng.
            </div>

            <div class="list-group list-group-flush">
              <div class="list-group-item px-0 d-flex justify-content-between align-items-center">
                <span class="text-muted">Ngân hàng</span>
                <span class="fw-semibold">
                  {{ order.bankInfo?.bankName || order.bankInfo?.bankCode || "Chưa cấu hình" }}
                  <template v-if="order.bankInfo?.bankBin">
                    (BIN: {{ order.bankInfo.bankBin }})
                  </template>
                </span>
              </div>
              <div class="list-group-item px-0 d-flex justify-content-between align-items-center">
                <span class="text-muted">Chủ tài khoản</span>
                <span class="fw-semibold">{{ order.bankInfo?.accountName || "Chưa cấu hình" }}</span>
              </div>
              <div class="list-group-item px-0 d-flex justify-content-between align-items-center gap-2">
                <span class="text-muted">Số tài khoản</span>
                <div class="d-flex align-items-center gap-2">
                  <span class="fw-bold fs-6">{{ order.bankInfo?.accountNumber || "Chưa cấu hình" }}</span>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary py-0 px-2"
                    :disabled="!order.bankInfo?.accountNumber"
                    @click="copyText('acc', order.bankInfo?.accountNumber)"
                  >
                    {{ copiedField === "acc" ? "Đã chép" : "Sao chép" }}
                  </button>
                </div>
              </div>
              <div class="list-group-item px-0 d-flex justify-content-between align-items-center gap-2">
                <span class="text-muted">Số tiền cần chuyển</span>
                <div class="d-flex align-items-center gap-2">
                  <span class="fw-bold text-primary fs-5">
                    {{ formatCurrency(order.totalAmount) }}
                  </span>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary py-0 px-2"
                    @click="copyText('amount', order.totalAmount)"
                  >
                    {{ copiedField === "amount" ? "Đã chép" : "Sao chép" }}
                  </button>
                </div>
              </div>
              <div class="list-group-item px-0 d-flex justify-content-between align-items-center gap-2">
                <span class="text-muted">Nội dung chuyển khoản</span>
                <div class="d-flex align-items-center gap-2">
                  <code class="fw-bold fs-6 bg-light px-2 py-1 rounded">{{ order.code }}</code>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary py-0 px-2"
                    @click="copyText('code', order.code)"
                  >
                    {{ copiedField === "code" ? "Đã chép" : "Sao chép" }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card border-0 shadow-sm">
          <div class="card-body p-4">
            <h6 class="fw-bold mb-3">Đơn hàng {{ order.code }}</h6>
            <div class="d-flex flex-column gap-2">
              <div
                v-for="item in order.items"
                :key="item.id"
                class="d-flex justify-content-between align-items-center small"
              >
                <span>{{ item.ten }} × {{ item.quantity }}</span>
                <span class="fw-semibold">{{ formatCurrency(item.subtotal) }}</span>
              </div>
            </div>
            <hr />
            <div class="d-flex justify-content-between align-items-center">
              <span class="fw-bold">Tổng thanh toán</span>
              <span class="fw-bold text-primary fs-5">
                {{ formatCurrency(order.totalAmount) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
