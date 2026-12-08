<script setup>
import { ref, computed, onMounted } from "vue";
import apiService from "../api/api.js";
import { formatCurrency } from "../composables/useCart.js";

const RANGE_OPTIONS = [
  { value: "7d", label: "7 ngày qua" },
  { value: "30d", label: "30 ngày qua" },
  { value: "1y", label: "Năm nay" },
  { value: "all", label: "Toàn thời gian" },
];

const STATUS_META = {
  pending: { label: "Chờ thanh toán", badge: "bg-warning text-dark", bar: "bg-warning" },
  paid: { label: "Đã thanh toán", badge: "bg-success", bar: "bg-success" },
  processing: { label: "Đang xử lý", badge: "bg-info text-dark", bar: "bg-info" },
  shipping: { label: "Đang giao", badge: "bg-primary", bar: "bg-primary" },
  completed: { label: "Hoàn thành", badge: "bg-success", bar: "bg-success" },
  cancelled: { label: "Đã hủy", badge: "bg-secondary", bar: "bg-secondary" },
  failed: { label: "Thất bại", badge: "bg-danger", bar: "bg-danger" },
};

const selectedRange = ref("7d");
const stats = ref(null);
const isLoading = ref(false);
const errorMessage = ref("");
const updatingOrderCode = ref("");

const maxChartRevenue = computed(() => {
  const series = stats.value?.revenueSeries || [];
  return Math.max(1, ...series.map((item) => Number(item.revenue) || 0));
});

function formatCompactMoney(amount) {
  const num = Number(amount) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, "")}tr`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}k`;
  return String(num);
}

function getBarHeight(revenue) {
  const val = Number(revenue) || 0;
  if (val <= 0) return "4%";
  const pct = Math.round((val / maxChartRevenue.value) * 100);
  return `${Math.max(10, pct)}%`;
}

function getStatusMeta(status) {
  return STATUS_META[status] || { label: status || "Không rõ", badge: "bg-light text-dark", bar: "bg-primary" };
}

async function fetchStats() {
  isLoading.value = true;
  errorMessage.value = "";
  try {
    const res = await apiService.get(`/api/admin/stats?range=${encodeURIComponent(selectedRange.value)}`);
    stats.value = res.data?.data || null;
  } catch (err) {
    errorMessage.value =
      err?.response?.data?.error || "Không thể tải dữ liệu thống kê admin.";
  } finally {
    isLoading.value = false;
  }
}

async function handleStatusChange(orderCode, nextStatus) {
  updatingOrderCode.value = orderCode;
  try {
    await apiService.patch(`/api/admin/orders/${encodeURIComponent(orderCode)}/status`, {
      status: nextStatus,
    });
    await fetchStats();
  } catch (err) {
    alert(err?.response?.data?.error || "Cập nhật trạng thái đơn hàng thất bại.");
  } finally {
    updatingOrderCode.value = "";
  }
}

onMounted(fetchStats);
</script>

<template>
  <div class="admin-dashboard py-3 pb-5">
    <!-- Header -->
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <span class="badge bg-primary-subtle text-primary fw-semibold mb-1">Admin Dashboard</span>
        <h2 class="fw-bold mb-1">Thống kê hoạt động cửa hàng</h2>
        <p class="text-muted small mb-0">
          Tổng quan doanh thu, đơn hàng, khách hàng và đánh giá theo thời gian thực
        </p>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <select
          v-model="selectedRange"
          class="form-select form-select-sm"
          style="width: auto; min-width: 150px"
          aria-label="Khoảng thời gian thống kê"
          @change="fetchStats"
        >
          <option v-for="opt in RANGE_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>

        <button
          type="button"
          class="btn btn-outline-primary btn-sm"
          :disabled="isLoading"
          @click="fetchStats"
        >
          {{ isLoading ? "Đang tải..." : "Làm mới" }}
        </button>

        <router-link to="/products-manage" class="btn btn-primary btn-sm">
          + Quản lý sản phẩm
        </router-link>
      </div>
    </div>

    <!-- Error -->
    <div v-if="errorMessage" class="alert alert-danger d-flex justify-content-between align-items-center" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="btn btn-sm btn-danger" @click="fetchStats">Thử lại</button>
    </div>

    <!-- Loading initial -->
    <div v-if="isLoading && !stats" class="text-center py-5">
      <div class="spinner-border text-primary mb-2" role="status"></div>
      <p class="text-muted small mb-0">Đang tổng hợp số liệu thống kê...</p>
    </div>

    <template v-else-if="stats">
      <!-- 4 KPI Cards -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card border-0 shadow-sm h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">Doanh thu ({{ stats.range.label }})</div>
              <div class="kpi-value text-primary">
                {{ formatCurrency(stats.kpis.totalRevenue) }}
              </div>
              <div class="kpi-sub text-muted">
                Tổng toàn thời gian: <strong>{{ formatCurrency(stats.kpis.allTimeRevenue) }}</strong>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card border-0 shadow-sm h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">Đơn hàng ({{ stats.range.label }})</div>
              <div class="kpi-value">{{ stats.kpis.totalOrders }}</div>
              <div class="kpi-sub">
                <span class="text-success fw-semibold">{{ stats.kpis.paidOrders }} đã thanh toán</span>
                <span class="text-muted"> • Chuyển đổi {{ stats.kpis.conversionRate }}%</span>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card border-0 shadow-sm h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">Khách hàng &amp; Kho</div>
              <div class="kpi-value">{{ stats.kpis.totalCustomers }} khách</div>
              <div class="kpi-sub">
                <span class="text-primary fw-semibold">+{{ stats.kpis.newCustomers }} mới</span>
                <span class="text-muted"> • </span>
                <span :class="stats.kpis.lowStockProducts > 0 ? 'text-danger fw-semibold' : 'text-muted'">
                  {{ stats.kpis.lowStockProducts }} SP sắp hết
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-3">
          <div class="card border-0 shadow-sm h-100 kpi-card">
            <div class="card-body">
              <div class="kpi-label">Đánh giá khách hàng</div>
              <div class="kpi-value d-flex align-items-baseline gap-2">
                <span>{{ stats.kpis.averageRating.toFixed(1) }}</span>
                <span class="text-warning fs-5">★</span>
              </div>
              <div class="kpi-sub text-muted">
                Tổng cộng <strong>{{ stats.kpis.totalReviews }}</strong> lượt đánh giá
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Charts row -->
      <div class="row g-4 mb-4">
        <!-- Biểu đồ doanh thu -->
        <div class="col-12 col-lg-7">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h5 class="fw-bold mb-0">Biểu đồ doanh thu ({{ stats.range.label }})</h5>
                <span class="badge bg-light text-secondary border">Đơn đã thanh toán</span>
              </div>

              <div class="revenue-chart-wrap">
                <div class="revenue-chart">
                  <div
                    v-for="point in stats.revenueSeries"
                    :key="point.key"
                    class="chart-col"
                    :title="`${point.label}: ${formatCurrency(point.revenue)} (${point.ordersCount} đơn)`"
                  >
                    <span class="chart-val">
                      {{ point.revenue > 0 ? formatCompactMoney(point.revenue) : "" }}
                    </span>
                    <div class="chart-bar-track">
                      <div
                        class="chart-bar"
                        :class="{ 'is-empty': point.revenue === 0 }"
                        :style="{ height: getBarHeight(point.revenue) }"
                      ></div>
                    </div>
                    <span class="chart-label">{{ point.label }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Phân bổ trạng thái đơn & sao đánh giá -->
        <div class="col-12 col-lg-5">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body d-flex flex-column gap-4">
              <div>
                <h5 class="fw-bold mb-3">Tỉ lệ trạng thái đơn hàng</h5>
                <div class="d-flex flex-column gap-2">
                  <div v-for="item in stats.statusBreakdown" :key="item.status">
                    <div class="d-flex justify-content-between small mb-1">
                      <span class="fw-medium">{{ item.label }}</span>
                      <span>
                        <strong>{{ item.count }}</strong> đơn ({{ item.percent }}%)
                      </span>
                    </div>
                    <div class="progress" style="height: 8px">
                      <div
                        class="progress-bar"
                        :class="getStatusMeta(item.status).bar"
                        :style="{ width: `${item.percent}%` }"
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <div class="border-top pt-3">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <h6 class="fw-bold mb-0">Phân bổ đánh giá sao</h6>
                  <router-link to="/reviews" class="small text-decoration-none">Xem tất cả</router-link>
                </div>
                <div class="d-flex flex-column gap-2">
                  <div
                    v-for="row in stats.ratingBreakdown"
                    :key="row.star"
                    class="d-flex align-items-center gap-2 small"
                  >
                    <span class="text-nowrap fw-semibold" style="width: 42px">{{ row.star }} ★</span>
                    <div class="progress flex-grow-1" style="height: 8px">
                      <div class="progress-bar bg-warning" :style="{ width: `${row.percent}%` }"></div>
                    </div>
                    <span class="text-muted text-end" style="width: 54px">
                      {{ row.count }} ({{ row.percent }}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Top Products & Recent Reviews -->
      <div class="row g-4 mb-4">
        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <h5 class="fw-bold mb-3">Top sản phẩm bán chạy</h5>
              <div v-if="stats.topProducts.length === 0" class="text-muted small py-3 text-center">
                Chưa có đơn hàng thanh toán để thống kê sản phẩm bán chạy.
              </div>
              <div v-else class="table-responsive">
                <table class="table table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Sản phẩm</th>
                      <th class="text-center">Đã bán</th>
                      <th class="text-end">Doanh thu</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="prod in stats.topProducts" :key="prod.id">
                      <td>
                        <div class="d-flex align-items-center gap-2">
                          <img
                            v-if="prod.hinh_anh"
                            :src="prod.hinh_anh"
                            :alt="prod.ten"
                            class="rounded object-fit-cover"
                            style="width: 36px; height: 36px"
                          />
                          <span class="fw-medium small">{{ prod.ten }}</span>
                        </div>
                      </td>
                      <td class="text-center fw-semibold">{{ prod.quantitySold }}</td>
                      <td class="text-end text-primary fw-semibold text-nowrap">
                        {{ formatCurrency(prod.revenue) }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h5 class="fw-bold mb-0">Đánh giá gần đây</h5>
                <router-link to="/reviews" class="small text-decoration-none">Quản lý đánh giá</router-link>
              </div>
              <div v-if="stats.recentReviews.length === 0" class="text-muted small py-3 text-center">
                Chưa có đánh giá nào từ khách hàng.
              </div>
              <div v-else class="d-flex flex-column gap-2">
                <div
                  v-for="rev in stats.recentReviews"
                  :key="rev.id"
                  class="p-2.5 rounded bg-light border border-light-subtle"
                >
                  <div class="d-flex justify-content-between align-items-center gap-2">
                    <span class="fw-semibold small">{{ rev.author }}</span>
                    <span class="text-warning small fw-bold">
                      {{ "★".repeat(rev.rating) }}{{ "☆".repeat(Math.max(0, 5 - rev.rating)) }}
                    </span>
                  </div>
                  <div v-if="rev.productName" class="text-primary" style="font-size: 0.72rem">
                    {{ rev.productName }}
                  </div>
                  <p class="text-muted small mb-0 mt-1 text-truncate">{{ rev.comment }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Recent Orders Table -->
      <div class="card border-0 shadow-sm">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h5 class="fw-bold mb-0">Đơn hàng gần đây</h5>
            <span class="text-muted small">Tổng cộng {{ stats.kpis.allTimeOrders }} đơn</span>
          </div>

          <div v-if="stats.recentOrders.length === 0" class="text-muted small py-4 text-center">
            Chưa có đơn hàng nào trong hệ thống.
          </div>
          <div v-else class="table-responsive">
            <table class="table align-middle mb-0">
              <thead class="table-light">
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th class="text-center">SL món</th>
                  <th class="text-end">Tổng tiền</th>
                  <th>Trạng thái</th>
                  <th>Ngày tạo</th>
                  <th class="text-end">Cập nhật trạng thái</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ord in stats.recentOrders" :key="ord.code">
                  <td class="fw-semibold">{{ ord.code }}</td>
                  <td>
                    <div class="fw-medium small">{{ ord.customerName }}</div>
                    <div v-if="ord.customerEmail" class="text-muted" style="font-size: 0.75rem">
                      {{ ord.customerEmail }}
                    </div>
                  </td>
                  <td class="text-center">{{ ord.itemsCount }}</td>
                  <td class="text-end text-primary fw-semibold text-nowrap">
                    {{ formatCurrency(ord.totalAmount) }}
                  </td>
                  <td>
                    <span class="badge" :class="getStatusMeta(ord.status).badge">
                      {{ getStatusMeta(ord.status).label }}
                    </span>
                  </td>
                  <td class="text-muted small text-nowrap">
                    {{ ord.createdAt ? new Date(ord.createdAt).toLocaleString("vi-VN") : "-" }}
                  </td>
                  <td class="text-end">
                    <select
                      class="form-select form-select-sm d-inline-block"
                      style="width: auto"
                      :value="ord.status"
                      :disabled="updatingOrderCode === ord.code"
                      aria-label="Đổi trạng thái đơn hàng"
                      @change="handleStatusChange(ord.code, $event.target.value)"
                    >
                      <option value="pending">Chờ thanh toán</option>
                      <option value="paid">Đã thanh toán</option>
                      <option value="processing">Đang xử lý</option>
                      <option value="shipping">Đang giao</option>
                      <option value="completed">Hoàn thành</option>
                      <option value="cancelled">Đã hủy</option>
                    </select>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.kpi-card {
  border-radius: 1rem;
}

.kpi-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.kpi-value {
  font-size: 1.55rem;
  font-weight: 800;
  color: #0f172a;
  margin: 0.35rem 0;
  line-height: 1.2;
}

.kpi-sub {
  font-size: 0.78rem;
}

.revenue-chart-wrap {
  overflow-x: auto;
  padding-bottom: 0.25rem;
}

.revenue-chart {
  display: flex;
  align-items: flex-end;
  gap: 0.5rem;
  height: 220px;
  min-width: 340px;
  padding-top: 1.25rem;
}

.chart-col {
  flex: 1;
  min-width: 28px;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.35rem;
}

.chart-val {
  font-size: 0.68rem;
  font-weight: 600;
  color: #2563eb;
  min-height: 1rem;
  white-space: nowrap;
}

.chart-bar-track {
  flex: 1;
  width: 100%;
  max-width: 36px;
  display: flex;
  align-items: flex-end;
  background: #f1f5f9;
  border-radius: 0.5rem;
  overflow: hidden;
}

.chart-bar {
  width: 100%;
  background: linear-gradient(180deg, #2563eb 0%, #60a5fa 100%);
  border-radius: 0.5rem 0.5rem 0 0;
  transition: height 0.3s ease;
}

.chart-bar.is-empty {
  background: #cbd5e1;
}

.chart-label {
  font-size: 0.7rem;
  color: #64748b;
  white-space: nowrap;
}

.p-2\.5 {
  padding: 0.65rem 0.85rem;
}
</style>
