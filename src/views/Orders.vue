<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import OrderDetailModal from "../components/OrderDetailModal.vue";
import CancelOrderModal from "../components/CancelOrderModal.vue";
import AdminLayout from "../components/AdminLayout.vue";
import { formatCurrency } from "../composables/useCart.js";
import {
  ORDER_STATUS_OPTIONS,
  getOrderStatusMeta,
  getSelectableStatusOptions,
  isFinalOrderStatus,
  useOrders,
} from "../composables/useOrders.js";

const {
  orders,
  isLoading,
  updatingCode,
  errorMessage,
  successMessage,
  orderCountsByStatus,
  totalPaidRevenue,
  sseConnected,
  clearMessages,
  fetchOrders,
  fetchOrderDetail,
  updateOrderStatus,
  subscribeOrderEvents,
  unsubscribeOrderEvents,
} = useOrders();

const activeStatusFilter = ref("all");
const searchKeyword = ref("");
const selectedStatuses = reactive({});
const detailOrder = ref(null);
const cancelTargetOrder = ref(null);

watch(
  orders,
  (list) => {
    for (const order of list) {
      selectedStatuses[order.code] = order.status;
    }
  },
  { immediate: true, deep: true }
);

const filteredOrders = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase();
  return orders.value.filter((order) => {
    if (
      activeStatusFilter.value !== "all" &&
      String(order.status || "").toLowerCase() !== activeStatusFilter.value
    ) {
      return false;
    }
    if (!kw) return true;
    const haystack = [order.code, order.customerName, order.customerEmail]
      .map((v) => String(v || "").toLowerCase())
      .join(" ");
    return haystack.includes(kw);
  });
});

function formatDateTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("vi-VN");
}

async function handleReload() {
  clearMessages();
  try {
    await fetchOrders();
  } catch {
    // errorMessage được xử lý trong useOrders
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

async function handleStatusUpdate(order) {
  const nextStatus = selectedStatuses[order.code];
  if (!nextStatus || nextStatus === order.status) return;
  if (nextStatus === "cancelled") {
    cancelTargetOrder.value = order;
    return;
  }
  try {
    await updateOrderStatus(order.code, nextStatus);
  } catch {
    selectedStatuses[order.code] = order.status;
  }
}

function handleCancelModalClose() {
  if (cancelTargetOrder.value) {
    selectedStatuses[cancelTargetOrder.value.code] = cancelTargetOrder.value.status;
  }
  cancelTargetOrder.value = null;
}

async function handleConfirmCancel(cancelReason) {
  const target = cancelTargetOrder.value;
  if (!target) return;
  try {
    await updateOrderStatus(target.code, "cancelled", { cancelReason });
    cancelTargetOrder.value = null;
  } catch {
    selectedStatuses[target.code] = target.status;
  }
}

onMounted(() => {
  handleReload();
  subscribeOrderEvents();
});

onUnmounted(() => {
  unsubscribeOrderEvents();
});
</script>

<template>
  <AdminLayout
    title="Quản lý đơn hàng"
    subtitle="Theo dõi, tìm kiếm, xem chi tiết và cập nhật trạng thái đơn hàng"
    :pending-orders="orderCountsByStatus.pending || 0"
  >
  <div>
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h2 class="fw-bold mb-1 d-flex align-items-center gap-2">
          <span>Quản lý đơn hàng (Admin)</span>
          <span
            v-if="sseConnected"
            class="badge bg-success-subtle text-success border border-success-subtle fs-6 fw-normal"
          >
            ● Real-time
          </span>
        </h2>
        <p class="text-muted mb-0">
          Theo dõi, tìm kiếm, xem chi tiết và thay đổi trạng thái đơn hàng qua API
        </p>
      </div>
      <div class="d-flex gap-2">
        <button
          type="button"
          class="btn btn-outline-primary btn-sm"
          :disabled="isLoading"
          @click="handleReload"
        >
          {{ isLoading ? "Đang tải..." : "Làm mới dữ liệu" }}
        </button>
      </div>
    </div>

    <div class="row g-3 mb-4">
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <div class="text-muted small">Tổng đơn hàng</div>
            <div class="fs-4 fw-bold">{{ orderCountsByStatus.all }}</div>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <div class="text-muted small">Chờ thanh toán</div>
            <div class="fs-4 fw-bold text-warning-emphasis">
              {{ orderCountsByStatus.pending }}
            </div>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <div class="text-muted small">Đã thanh toán / Giao</div>
            <div class="fs-4 fw-bold text-success">
              {{
                orderCountsByStatus.paid +
                orderCountsByStatus.processing +
                orderCountsByStatus.shipping +
                orderCountsByStatus.completed
              }}
            </div>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <div class="text-muted small">Doanh thu ghi nhận</div>
            <div class="fs-5 fw-bold text-primary">
              {{ formatCurrency(totalPaidRevenue) }}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div class="d-flex flex-wrap gap-2">
          <button
            type="button"
            class="btn btn-sm"
            :class="activeStatusFilter === 'all' ? 'btn-dark' : 'btn-outline-secondary'"
            @click="activeStatusFilter = 'all'"
          >
            Tất cả ({{ orderCountsByStatus.all }})
          </button>
          <button
            v-for="opt in ORDER_STATUS_OPTIONS"
            :key="opt.value"
            type="button"
            class="btn btn-sm"
            :class="activeStatusFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'"
            @click="activeStatusFilter = opt.value"
          >
            {{ opt.label }} ({{ orderCountsByStatus[opt.value] || 0 }})
          </button>
        </div>

        <input
          v-model.trim="searchKeyword"
          type="search"
          class="form-control form-control-sm"
          style="max-width: 280px"
          placeholder="Tìm theo mã ORD, tên, email..."
        />
      </div>
    </div>

    <div v-if="errorMessage" class="alert alert-danger py-2" role="alert">
      {{ errorMessage }}
    </div>

    <div v-if="successMessage" class="alert alert-success py-2" role="alert">
      {{ successMessage }}
    </div>

    <div v-if="isLoading && orders.length === 0" class="text-center py-5">
      <div class="spinner-border text-primary" role="status"></div>
    </div>

    <div
      v-else-if="filteredOrders.length === 0"
      class="card border-0 shadow-sm text-center py-5"
    >
      <div class="card-body">
        <h5 class="fw-semibold mb-2">Không có đơn hàng phù hợp</h5>
        <p class="text-muted mb-0">
          Hãy thử đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.
        </p>
      </div>
    </div>

    <div v-else class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th>Mã đơn</th>
              <th>Khách hàng</th>
              <th>Sản phẩm</th>
              <th class="text-end">Tổng tiền</th>
              <th>Trạng thái</th>
              <th style="min-width: 250px">Thay đổi trạng thái</th>
              <th class="text-end">Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in filteredOrders" :key="order.id || order.code">
              <td>
                <div class="fw-bold">{{ order.code }}</div>
                <div class="text-muted small">
                  {{ formatDateTime(order.createdAt) }}
                </div>
              </td>
              <td>
                <div class="fw-medium">{{ order.customerName || "Khách hàng" }}</div>
                <div class="text-muted small">{{ order.customerEmail || "—" }}</div>
              </td>
              <td>
                <ul class="list-unstyled mb-0 small">
                  <li v-for="item in order.items || []" :key="item.id">
                    {{ item.ten }} × <strong>{{ item.quantity }}</strong>
                  </li>
                </ul>
              </td>
              <td class="text-end fw-semibold text-nowrap">
                <div>{{ formatCurrency(order.totalAmount) }}</div>
                <div v-if="order.promoCode" class="text-success small">
                  Mã: {{ order.promoCode }}
                </div>
              </td>
              <td>
                <span class="badge" :class="getOrderStatusMeta(order.status).badgeClass">
                  {{ getOrderStatusMeta(order.status).label }}
                </span>
                <div
                  v-if="order.status === 'cancelled' && order.cancelReason"
                  class="text-danger small mt-1"
                  style="max-width: 200px"
                >
                  Lý do: {{ order.cancelReason }}
                </div>
              </td>
              <td>
                <div v-if="isFinalOrderStatus(order.status)" class="text-muted small fst-italic">
                  Trạng thái cuối (đã khóa)
                </div>
                <div v-else class="input-group input-group-sm">
                  <select
                    v-model="selectedStatuses[order.code]"
                    class="form-select"
                    :disabled="updatingCode === order.code"
                  >
                    <option
                      v-for="opt in getSelectableStatusOptions(order.status)"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>
                  <button
                    type="button"
                    class="btn"
                    :class="
                      selectedStatuses[order.code] === 'cancelled'
                        ? 'btn-danger'
                        : 'btn-primary'
                    "
                    :disabled="
                      updatingCode === order.code ||
                      selectedStatuses[order.code] === order.status
                    "
                    @click="handleStatusUpdate(order)"
                  >
                    {{
                      updatingCode === order.code
                        ? "Đang lưu..."
                        : selectedStatuses[order.code] === "cancelled"
                          ? "Hủy đơn"
                          : "Cập nhật"
                    }}
                  </button>
                </div>
              </td>
              <td class="text-end text-nowrap">
                <button
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  @click="handleViewDetail(order)"
                >
                  Xem
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <OrderDetailModal :order="detailOrder" @close="detailOrder = null" />
    <CancelOrderModal
      :order="cancelTargetOrder"
      :is-submitting="Boolean(cancelTargetOrder && updatingCode === cancelTargetOrder.code)"
      @close="handleCancelModalClose"
      @confirm="handleConfirmCancel"
    />
  </div>
  </AdminLayout>
</template>
