<script setup>
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRouter } from "vue-router";
import OrderDetailModal from "../components/OrderDetailModal.vue";
import CancelOrderModal from "../components/CancelOrderModal.vue";
import { formatCurrency, useCart } from "../composables/useCart.js";
import {
  ORDER_STATUS_OPTIONS,
  getOrderStatusMeta,
  useOrders,
} from "../composables/useOrders.js";

const router = useRouter();
const { setCartItems } = useCart();
const {
  orders,
  isLoading,
  cancellingCode,
  buyingAgainCode,
  errorMessage,
  successMessage,
  sseConnected,
  clearMessages,
  fetchOrders,
  fetchOrderDetail,
  cancelOrder,
  buyAgain,
  subscribeOrderEvents,
  unsubscribeOrderEvents,
} = useOrders();

const activeStatusFilter = ref("all");
const detailOrder = ref(null);
const cancelTargetOrder = ref(null);
const actionNotice = ref("");

const USER_CANCEL_REASONS = [
  "Đổi ý không mua nữa",
  "Muốn đổi sản phẩm / số lượng",
  "Tìm được giá tốt hơn",
  "Đặt nhầm thông tin giao hàng",
];

const filteredOrders = computed(() => {
  if (activeStatusFilter.value === "all") return orders.value;
  return orders.value.filter(
    (o) => String(o.status || "").toLowerCase() === activeStatusFilter.value
  );
});

function formatDateTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("vi-VN");
}

async function loadMyOrders() {
  clearMessages();
  actionNotice.value = "";
  try {
    await fetchOrders({ scope: "mine" });
  } catch {
    // errorMessage xử lý trong useOrders
  }
}

async function handleViewDetail(order) {
  try {
    const fresh = await fetchOrderDetail(order.code);
    detailOrder.value = fresh || order;
  } catch {
    detailOrder.value = order;
  }
}

function handleCancelOrder(order) {
  if (order.status !== "pending") return;
  cancelTargetOrder.value = order;
}

async function handleConfirmCancel(reason) {
  const target = cancelTargetOrder.value;
  if (!target) return;
  try {
    await cancelOrder(target.code, reason);
    cancelTargetOrder.value = null;
  } catch {
    // errorMessage xử lý trong useOrders
  }
}

async function handleBuyAgain(order) {
  actionNotice.value = "";
  try {
    const result = await buyAgain(order.code);
    if (Array.isArray(result?.items)) {
      setCartItems(result.items);
    }
    if (Array.isArray(result?.warnings) && result.warnings.length > 0) {
      actionNotice.value = result.warnings.join("; ");
    }
    await router.push("/cart");
  } catch {
    // errorMessage xử lý trong useOrders
  }
}

onMounted(() => {
  loadMyOrders();
  subscribeOrderEvents();
});

onUnmounted(() => {
  unsubscribeOrderEvents();
});
</script>

<template>
  <div class="py-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h2 class="fw-bold mb-1 d-flex align-items-center gap-2">
          <span>Đơn hàng của tôi</span>
          <span
            v-if="sseConnected"
            class="badge bg-success-subtle text-success border border-success-subtle fs-6 fw-normal"
          >
            ● Real-time
          </span>
        </h2>
        <p class="text-muted mb-0">
          Xem lịch sử đơn hàng, chi tiết, hủy đơn hoặc mua lại nhanh
        </p>
      </div>
      <div class="d-flex gap-2">
        <button
          type="button"
          class="btn btn-outline-primary btn-sm"
          :disabled="isLoading"
          @click="loadMyOrders"
        >
          {{ isLoading ? "Đang tải..." : "Làm mới" }}
        </button>
        <router-link to="/cart" class="btn btn-primary btn-sm">
          Giỏ hàng
        </router-link>
      </div>
    </div>

    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body d-flex flex-wrap gap-2">
        <button
          type="button"
          class="btn btn-sm"
          :class="activeStatusFilter === 'all' ? 'btn-dark' : 'btn-outline-secondary'"
          @click="activeStatusFilter = 'all'"
        >
          Tất cả ({{ orders.length }})
        </button>
        <button
          v-for="opt in ORDER_STATUS_OPTIONS"
          :key="opt.value"
          type="button"
          class="btn btn-sm"
          :class="activeStatusFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'"
          @click="activeStatusFilter = opt.value"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <div v-if="errorMessage" class="alert alert-danger py-2" role="alert">
      {{ errorMessage }}
    </div>
    <div v-if="successMessage" class="alert alert-success py-2" role="alert">
      {{ successMessage }}
    </div>
    <div v-if="actionNotice" class="alert alert-warning py-2" role="alert">
      {{ actionNotice }}
    </div>

    <div v-if="isLoading && orders.length === 0" class="text-center py-5">
      <div class="spinner-border text-primary" role="status"></div>
    </div>

    <div
      v-else-if="filteredOrders.length === 0"
      class="card border-0 shadow-sm text-center py-5"
    >
      <div class="card-body">
        <h5 class="fw-semibold mb-2">Bạn chưa có đơn hàng nào</h5>
        <p class="text-muted mb-3">
          Hãy chọn sản phẩm yêu thích và đặt đơn hàng đầu tiên nhé.
        </p>
        <router-link to="/" class="btn btn-primary btn-sm px-4">
          Mua sắm ngay
        </router-link>
      </div>
    </div>

    <div v-else class="row g-3">
      <div v-for="order in filteredOrders" :key="order.id || order.code" class="col-12">
        <div class="card border-0 shadow-sm">
          <div class="card-body">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 border-bottom pb-2 mb-3">
              <div>
                <span class="fw-bold me-2">{{ order.code }}</span>
                <span class="text-muted small">{{ formatDateTime(order.createdAt) }}</span>
              </div>
              <span class="badge" :class="getOrderStatusMeta(order.status).badgeClass">
                {{ getOrderStatusMeta(order.status).label }}
              </span>
            </div>

            <div class="row align-items-center g-3">
              <div class="col-md-7">
                <ul class="list-unstyled mb-0 small">
                  <li v-for="item in order.items || []" :key="item.id" class="mb-1">
                    {{ item.ten }} × <strong>{{ item.quantity }}</strong>
                    <span class="text-muted">
                      ({{ formatCurrency(item.subtotal ?? item.gia * item.quantity) }})
                    </span>
                  </li>
                </ul>
                <div v-if="order.promoCode" class="text-success small mt-1">
                  Đã áp dụng mã <strong>{{ order.promoCode }}</strong> (-{{
                    formatCurrency(order.discountAmount)
                  }})
                </div>
                <div
                  v-if="order.status === 'cancelled' && order.cancelReason"
                  class="text-danger small mt-1"
                >
                  Lý do hủy: <strong>{{ order.cancelReason }}</strong>
                </div>
              </div>

              <div class="col-md-5 text-md-end">
                <div class="text-muted small">Tổng thanh toán</div>
                <div class="fs-5 fw-bold text-primary mb-2">
                  {{ formatCurrency(order.totalAmount) }}
                </div>
                <div class="d-flex flex-wrap justify-content-md-end gap-2">
                  <button
                    type="button"
                    class="btn btn-outline-secondary btn-sm"
                    @click="handleViewDetail(order)"
                  >
                    Chi tiết
                  </button>
                  <router-link
                    v-if="order.status === 'pending'"
                    :to="`/payment/${order.code}`"
                    class="btn btn-primary btn-sm"
                  >
                    Thanh toán QR
                  </router-link>
                  <button
                    v-if="order.status === 'pending'"
                    type="button"
                    class="btn btn-outline-danger btn-sm"
                    :disabled="cancellingCode === order.code"
                    @click="handleCancelOrder(order)"
                  >
                    {{ cancellingCode === order.code ? "Đang hủy..." : "Hủy đơn" }}
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline-success btn-sm"
                    :disabled="buyingAgainCode === order.code"
                    @click="handleBuyAgain(order)"
                  >
                    {{ buyingAgainCode === order.code ? "Đang thêm..." : "Mua lại" }}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <OrderDetailModal :order="detailOrder" @close="detailOrder = null" />
    <CancelOrderModal
      :order="cancelTargetOrder"
      :is-submitting="Boolean(cancelTargetOrder && cancellingCode === cancelTargetOrder.code)"
      :quick-reasons="USER_CANCEL_REASONS"
      @close="cancelTargetOrder = null"
      @confirm="handleConfirmCancel"
    />
  </div>
</template>

