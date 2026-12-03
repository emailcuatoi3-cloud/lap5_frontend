<script setup>
import { computed, onMounted, reactive, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { formatCurrency } from "../stores/cart.js";
import {
  ORDER_STATUS_OPTIONS,
  getOrderStatusMeta,
  useOrderStore,
} from "../stores/order.js";

const orderStore = useOrderStore();
const {
  orders,
  isLoading,
  updatingCode,
  errorMessage,
  successMessage,
  orderCountsByStatus,
  totalPaidRevenue,
} = storeToRefs(orderStore);

const activeStatusFilter = ref("all");
const searchKeyword = ref("");
const selectedStatuses = reactive({});

watch(
  orders,
  (list) => {
    for (const order of list) {
      selectedStatuses[order.code] = order.status;
    }
  },
  { immediate: true, deep: true },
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
  orderStore.clearMessages();
  try {
    await orderStore.fetchOrders();
  } catch {
    // errorMessage đã được gán trong Pinia store
  }
}

async function handleStatusUpdate(order) {
  const nextStatus = selectedStatuses[order.code];
  if (!nextStatus || nextStatus === order.status) return;
  try {
    await orderStore.updateOrderStatus(order.code, nextStatus);
  } catch {
    selectedStatuses[order.code] = order.status;
  }
}

onMounted(() => {
  handleReload();
});
</script>

<template>
  <div class="py-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h2 class="fw-bold mb-1">Quản lý & Cập nhật trạng thái đơn hàng</h2>
        <p class="text-muted mb-0">
          Đồng bộ trạng thái đơn hàng qua Pinia Store & API Backend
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
        <router-link to="/cart" class="btn btn-primary btn-sm">
          Tạo đơn mới từ giỏ
        </router-link>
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
            <div class="fs-4 fw-bold text-warning-emphasis">{{ orderCountsByStatus.pending }}</div>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <div class="text-muted small">Đã thanh toán / Hoàn thành</div>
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
            <div class="text-muted small">Doanh thu đã ghi nhận</div>
            <div class="fs-5 fw-bold text-primary">{{ formatCurrency(totalPaidRevenue) }}</div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="errorMessage" class="alert alert-danger py-2" role="alert">
      {{ errorMessage }}
    </div>
    <div v-if="successMessage" class="alert alert-success py-2" role="alert">
      {{ successMessage }}
    </div>

    <div class="card border-0 shadow-sm mb-4">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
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
              :class="activeStatusFilter === opt.value ? 'btn-dark' : 'btn-outline-secondary'"
              @click="activeStatusFilter = opt.value"
            >
              {{ opt.label }} ({{ orderCountsByStatus[opt.value] || 0 }})
            </button>
          </div>
          <div style="min-width: 240px">
            <input
              v-model="searchKeyword"
              type="search"
              class="form-control form-control-sm"
              placeholder="Tìm mã đơn, tên, email..."
            />
          </div>
        </div>
      </div>
    </div>

    <div class="card border-0 shadow-sm">
      <div v-if="isLoading && orders.length === 0" class="text-center py-5">
        <div class="spinner-border text-primary mb-2" role="status"></div>
        <div class="text-muted">Đang tải danh sách đơn hàng...</div>
      </div>

      <div v-else-if="filteredOrders.length === 0" class="text-center py-5 text-muted">
        Không có đơn hàng nào phù hợp.
      </div>

      <div v-else class="table-responsive">
        <table class="table align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th>Mã đơn</th>
              <th>Khách hàng</th>
              <th>Sản phẩm</th>
              <th class="text-end">Tổng tiền</th>
              <th>Trạng thái</th>
              <th style="min-width: 250px">Cập nhật trạng thái</th>
              <th class="text-end">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="order in filteredOrders" :key="order.id || order.code">
              <td>
                <div class="fw-bold">{{ order.code }}</div>
                <div class="text-muted small">{{ formatDateTime(order.createdAt) }}</div>
              </td>
              <td>
                <div class="fw-semibold">{{ order.customerName || "Khách hàng" }}</div>
                <div class="text-muted small">{{ order.customerEmail || "—" }}</div>
              </td>
              <td>
                <div v-for="item in order.items" :key="item.id" class="small">
                  {{ item.ten }} × {{ item.quantity }}
                </div>
              </td>
              <td class="text-end fw-semibold text-nowrap">
                {{ formatCurrency(order.totalAmount) }}
              </td>
              <td>
                <span class="badge" :class="getOrderStatusMeta(order.status).badgeClass">
                  {{ getOrderStatusMeta(order.status).label }}
                </span>
              </td>
              <td>
                <div class="input-group input-group-sm">
                  <select
                    v-model="selectedStatuses[order.code]"
                    class="form-select"
                    :disabled="updatingCode === order.code"
                  >
                    <option
                      v-for="opt in ORDER_STATUS_OPTIONS"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>
                  <button
                    type="button"
                    class="btn btn-primary"
                    :disabled="
                      updatingCode === order.code ||
                      selectedStatuses[order.code] === order.status
                    "
                    @click="handleStatusUpdate(order)"
                  >
                    {{ updatingCode === order.code ? "Đang lưu..." : "Cập nhật" }}
                  </button>
                </div>
              </td>
              <td class="text-end text-nowrap">
                <router-link
                  :to="`/payment/${order.code}`"
                  class="btn btn-sm btn-outline-secondary"
                >
                  {{ order.status === "pending" ? "Thanh toán QR" : "Chi tiết" }}
                </router-link>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
