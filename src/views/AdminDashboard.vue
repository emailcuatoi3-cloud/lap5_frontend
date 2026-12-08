<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import apiService from "../api/api.js";
import { formatCurrency } from "../composables/useCart.js";
import AdminLayout from "../components/AdminLayout.vue";

const PRESET_OPTIONS = [
  { value: "30d", label: "30 ngày qua" },
  { value: "7d", label: "7 ngày qua" },
  { value: "month", label: "Tháng này" },
  { value: "last_month", label: "Tháng trước" },
  { value: "year", label: "Năm nay" },
  { value: "all", label: "Toàn thời gian" },
  { value: "custom", label: "Tùy chỉnh" },
];

const CHART_QUICK_PRESETS = [
  { value: "7d", label: "Ngày" },
  { value: "30d", label: "Tuần" },
  { value: "month", label: "Tháng" },
  { value: "year", label: "Năm" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "paid_group", label: "Đã thanh toán / Hoàn thành" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "cancelled", label: "Đã hủy" },
];

const STATUS_META = {
  completed: { label: "Hoàn thành", badge: "bg-success", color: "#198754" },
  paid: { label: "Đã thanh toán", badge: "bg-primary", color: "#2563eb" },
  processing: { label: "Đang xử lý", badge: "bg-info text-dark", color: "#0dcaf0" },
  shipping: { label: "Đang giao", badge: "bg-indigo", color: "#6366f1" },
  pending: { label: "Chờ thanh toán", badge: "bg-warning text-dark", color: "#f59e0b" },
  cancelled: { label: "Đã hủy", badge: "bg-secondary", color: "#ef4444" },
};

// Filter state
const preset = ref("30d");
const customFrom = ref("");
const customTo = ref("");
const selectedProductId = ref("");
const selectedStatus = ref("all");

// UI state
const stats = ref(null);
const isLoading = ref(false);
const errorMessage = ref("");
const toastMessage = ref("");
const updatingOrderCode = ref("");
const exportMenuOpen = ref(false);
const exportMenuWrapRef = ref(null);

// Interactive controls
const sortProductsBy = ref("revenue"); // 'revenue' | 'quantitySold' | 'ordersCount'
const showAllProducts = ref(false);
const hoveredPointIndex = ref(null);

let toastTimer = null;
function showToast(msg) {
  toastMessage.value = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMessage.value = "";
  }, 3000);
}

function shortMoney(v) {
  const n = Number(v || 0);
  if (!n) return "0đ";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return `${n}đ`;
}

function fmtDate(d) {
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  }
  return d || "—";
}

function getStatusMeta(status) {
  return STATUS_META[status] || { label: status || "Không rõ", badge: "bg-light text-dark", color: "#94a3b8" };
}

function calcTrend(cur, prev, isPoints = false) {
  const c = Number(cur) || 0;
  const p = Number(prev) || 0;
  if (!p && !c) return { text: "0% so với kỳ trước", tone: "text-muted" };
  if (!p) return { text: "↑ Dữ liệu mới trong kỳ", tone: "text-success fw-semibold" };
  const diff = isPoints ? Number((c - p).toFixed(1)) : Number((((c - p) / p) * 100).toFixed(1));
  const up = diff >= 0;
  return {
    text: `${up ? "↑" : "↓"} ${Math.abs(diff)}% so với kỳ trước`,
    tone: up ? "text-success fw-semibold" : "text-danger fw-semibold",
  };
}

// Smooth Bezier Area SVG Chart geometry (Current period vs Previous period)
const SVG_W = 680;
const SVG_H = 235;
const PAD_L = 50;
const PAD_R = 16;
const PAD_T = 20;
const PAD_B = 30;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

function buildSmoothPath(pts) {
  if (!pts.length) return "";
  if (pts.length === 1) return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

const areaChartData = computed(() => {
  const series = stats.value?.revenueSeries || [];
  if (!series.length) return null;

  const maxVal = Math.max(
    10_000,
    ...series.map((s) => Math.max(Number(s.revenue) || 0, Number(s.prevRevenue) || 0)),
  );
  const labelEvery = series.length > 16 ? Math.ceil(series.length / 7) : series.length > 10 ? 2 : 1;
  const stepX = series.length > 1 ? PLOT_W / (series.length - 1) : 0;

  const curPts = series.map((s, i) => [
    PAD_L + (series.length > 1 ? i * stepX : PLOT_W / 2),
    PAD_T + PLOT_H - ((Number(s.revenue) || 0) / maxVal) * PLOT_H,
  ]);
  const prevPts = series.map((s, i) => [
    PAD_L + (series.length > 1 ? i * stepX : PLOT_W / 2),
    PAD_T + PLOT_H - ((Number(s.prevRevenue) || 0) / maxVal) * PLOT_H,
  ]);

  const curLine = buildSmoothPath(curPts);
  const prevLine = buildSmoothPath(prevPts);
  const bottomY = (PAD_T + PLOT_H).toFixed(1);

  const curArea =
    curPts.length > 1
      ? `${curLine} L ${curPts[curPts.length - 1][0].toFixed(1)},${bottomY} L ${curPts[0][0].toFixed(1)},${bottomY} Z`
      : "";
  const prevArea =
    prevPts.length > 1
      ? `${prevLine} L ${prevPts[prevPts.length - 1][0].toFixed(1)},${bottomY} L ${prevPts[0][0].toFixed(1)},${bottomY} Z`
      : "";

  const gridLines = [0.25, 0.5, 0.75, 1].map((r) => ({
    y: Number((PAD_T + PLOT_H * (1 - r)).toFixed(1)),
    label: shortMoney(Math.round(maxVal * r)),
  }));

  const points = series.map((s, i) => ({
    idx: i,
    item: s,
    cx: Number(curPts[i][0].toFixed(1)),
    cy: Number(curPts[i][1].toFixed(1)),
    px: Number(prevPts[i][0].toFixed(1)),
    py: Number(prevPts[i][1].toFixed(1)),
    showLabel: i === 0 || i === series.length - 1 || i % labelEvery === 0,
  }));

  return { gridLines, curLine, prevLine, curArea, prevArea, points, bottomY };
});

const hoveredPoint = computed(() => {
  if (hoveredPointIndex.value === null) return null;
  return stats.value?.revenueSeries?.[hoveredPointIndex.value] || null;
});

// Donut chart geometry
const DONUT_R = 46;
const DONUT_C = 2 * Math.PI * DONUT_R;

const donutData = computed(() => {
  const list = stats.value?.statusBreakdown || [];
  const total = list.reduce((sum, item) => sum + (Number(item.count) || 0), 0);
  let offset = 0;
  const segments = list.map((item) => {
    const val = Number(item.count) || 0;
    const len = total > 0 ? (val / total) * DONUT_C : 0;
    const seg = {
      ...item,
      color: getStatusMeta(item.status).color,
      dashArray: `${len.toFixed(2)} ${(DONUT_C - len).toFixed(2)}`,
      dashOffset: (-offset).toFixed(2),
      hasValue: val > 0,
    };
    offset += len;
    return seg;
  });
  return { total, segments };
});

// Peak hours
const peakHoursMeta = computed(() => {
  const list = stats.value?.peakHours || [];
  const max = Math.max(1, ...list.map((p) => Number(p.count) || 0));
  const busiest = [...list].sort((a, b) => b.count - a.count)[0];
  return { list, max, busiestCount: busiest?.count || 0 };
});

// Top products sorting
const sortedTopProducts = computed(() => {
  const list = [...(stats.value?.topProducts || [])];
  const key = sortProductsBy.value;
  list.sort((a, b) => (Number(b[key]) || 0) - (Number(a[key]) || 0));
  return list;
});

const visibleTopProducts = computed(() =>
  showAllProducts.value ? sortedTopProducts.value : sortedTopProducts.value.slice(0, 5),
);

const healthyProductsCount = computed(() => {
  const total = Number(stats.value?.kpis?.totalProducts) || 0;
  const low = Number(stats.value?.kpis?.lowStockProducts) || 0;
  return Math.max(0, total - low);
});

async function fetchStats() {
  isLoading.value = true;
  errorMessage.value = "";
  hoveredPointIndex.value = null;
  try {
    const params = new URLSearchParams();
    params.set("preset", preset.value);
    if (preset.value === "custom") {
      if (customFrom.value) params.set("from", customFrom.value);
      if (customTo.value) params.set("to", customTo.value);
    }
    if (selectedProductId.value) params.set("productId", selectedProductId.value);
    if (selectedStatus.value && selectedStatus.value !== "all") {
      params.set("status", selectedStatus.value);
    }

    const res = await apiService.get(`/api/admin/stats?${params.toString()}`);
    stats.value = res.data?.data || null;
    if (stats.value?.range) {
      if (!customFrom.value) customFrom.value = stats.value.range.from;
      if (!customTo.value) customTo.value = stats.value.range.to;
    }
  } catch (err) {
    errorMessage.value =
      err?.response?.data?.error || "Không thể tải dữ liệu thống kê admin.";
  } finally {
    isLoading.value = false;
  }
}

function selectPreset(nextPreset) {
  preset.value = nextPreset;
  if (nextPreset === "custom") {
    if (stats.value?.range) {
      customFrom.value = customFrom.value || stats.value.range.from;
      customTo.value = customTo.value || stats.value.range.to;
    }
    return;
  }
  fetchStats();
}

function applyCustomRange() {
  if (customFrom.value && customTo.value && customFrom.value > customTo.value) {
    errorMessage.value = "Ngày bắt đầu không được lớn hơn ngày kết thúc.";
    return;
  }
  fetchStats();
}

function resetAllFilters() {
  preset.value = "30d";
  customFrom.value = "";
  customTo.value = "";
  selectedProductId.value = "";
  selectedStatus.value = "all";
  fetchStats();
}

async function handleStatusChange(orderCode, nextStatus) {
  let note = "";
  if (nextStatus === "cancelled") {
    const inputReason = prompt(`Nhập lý do hủy đơn hàng ${orderCode}:`);
    if (inputReason === null) return;
    if (!inputReason.trim()) {
      alert("Vui lòng nhập lý do khi hủy đơn hàng.");
      return;
    }
    note = inputReason.trim();
  }

  updatingOrderCode.value = orderCode;
  try {
    await apiService.patch(`/api/admin/orders/${encodeURIComponent(orderCode)}/status`, {
      status: nextStatus,
      note,
    });
    showToast(`Đã cập nhật trạng thái đơn ${orderCode}.`);
    await fetchStats();
  } catch (err) {
    alert(err?.response?.data?.error || "Cập nhật trạng thái đơn hàng thất bại.");
  } finally {
    updatingOrderCode.value = "";
  }
}

// ===== XUẤT BÁO CÁO (PDF / EXCEL / CSV / PNG) =====
function csvCell(val) {
  const s = String(val ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsvOrExcel(isExcel = false) {
  exportMenuOpen.value = false;
  if (!stats.value) return;
  const d = stats.value;
  const kpi = d.kpis;
  const r = d.range;
  const pay = d.payments;

  const rows = [
    ["BÁO CÁO THỐNG KÊ HOẠT ĐỘNG CỬA HÀNG"],
    ["Khoảng thời gian", `${fmtDate(r.from)} - ${fmtDate(r.to)} (${r.label})`],
    [],
    ["CHỈ SỐ TỔNG QUAN", "Giá trị"],
    ["Tổng doanh thu (VNĐ)", kpi.totalRevenue],
    ["Doanh thu kỳ trước (VNĐ)", kpi.prevRevenue],
    ["Tổng đơn hàng", kpi.totalOrders],
    ["Đơn đã thanh toán", kpi.paidOrders],
    ["Tỷ lệ chuyển đổi (%)", kpi.conversionRate],
    ["Tổng khách hàng", kpi.totalCustomers],
    ["Khách mới / Quay lại", `${kpi.newCustomers} / ${kpi.returningCustomers}`],
    ["Điểm đánh giá trung bình", `${kpi.averageRating}/5 (${kpi.totalReviews} lượt)`],
    [],
    ["THANH TOÁN & KHUYẾN MÃI", "Giá trị"],
    ["Đã thu đủ (VNĐ)", pay.paidTotal],
    ["Chờ thanh toán (VNĐ)", pay.pendingTotal],
    ["Đã giảm khuyến mãi (VNĐ)", pay.discountTotal],
    ["Giá trị TB/đơn (VNĐ)", pay.avgOrderValue],
    ["Số đơn dùng mã KM", pay.promoOrdersCount],
    [],
    ["TRẠNG THÁI ĐƠN HÀNG", "Số đơn", "Tỷ lệ (%)"],
    ...d.statusBreakdown.map((st) => [st.label, st.count, st.percent]),
    [],
    ["TOP SẢN PHẨM BÁN CHẠY", "Mã SP", "Số đơn", "Số lượng bán", "Doanh thu (VNĐ)"],
    ...d.topProducts.map((p) => [p.ten, p.id, p.ordersCount, p.quantitySold, p.revenue]),
  ];

  const csvContent = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bao-cao-thong-ke-${r.from}-${r.to}.${isExcel ? "csv" : "csv"}`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(isExcel ? "Đã xuất file báo cáo Excel (.csv UTF-8)." : "Đã xuất file báo cáo CSV.");
}

function exportChartPng() {
  exportMenuOpen.value = false;
  const svgEl = document.getElementById("sd-main-svg");
  if (!svgEl) {
    alert("Không tìm thấy biểu đồ để tải PNG.");
    return;
  }
  const clone = svgEl.cloneNode(true);
  clone.setAttribute("width", "1360");
  clone.setAttribute("height", "470");
  const svgData = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
  const urlObj = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1360;
    canvas.height = 470;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(urlObj);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `bieu-do-doanh-thu-${stats.value?.range?.from || "export"}.png`;
    a.click();
    showToast("Đã tải ảnh biểu đồ PNG.");
  };
  img.src = urlObj;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function exportPrintablePdf() {
  exportMenuOpen.value = false;
  if (!stats.value) return;
  const d = stats.value;
  const kpi = d.kpis;
  const r = d.range;
  const pay = d.payments;

  const win = window.open("", "_blank", "width=960,height=720");
  if (!win) {
    alert("Trình duyệt đang chặn popup in PDF. Hãy cho phép popup và thử lại.");
    return;
  }

  win.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Báo cáo Thống kê Quản trị</title>
    <style>
      body{font-family:Arial,sans-serif;color:#0f172a;padding:28px;font-size:13px}
      h1{margin:0 0 4px;font-size:20px;color:#2563eb}
      .meta{color:#64748b;margin-bottom:18px}
      table{width:100%;border-collapse:collapse;margin:10px 0 22px}
      th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left}
      th{background:#f8fafc;font-size:11px;text-transform:uppercase;color:#475569}
      .num{text-align:right;font-weight:700}
      .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}
      .card{border:1px solid #e2e8f0;border-radius:8px;padding:10px}
      .card small{color:#64748b;display:block}
      .card b{font-size:16px}
    </style></head><body>
    <h1>BÁO CÁO THỐNG KÊ HOẠT ĐỘNG CỬA HÀNG</h1>
    <div class="meta">Thời gian: <b>${escapeHtml(fmtDate(r.from))} – ${escapeHtml(fmtDate(r.to))}</b> (${escapeHtml(r.label)})</div>
    <div class="grid">
      <div class="card"><small>Tổng doanh thu</small><b>${escapeHtml(formatCurrency(kpi.totalRevenue))}</b></div>
      <div class="card"><small>Tổng đơn hàng</small><b>${kpi.totalOrders} (${kpi.paidOrders} thanh toán)</b></div>
      <div class="card"><small>Tỷ lệ chuyển đổi</small><b>${kpi.conversionRate}%</b></div>
      <div class="card"><small>Khách hàng</small><b>${kpi.totalCustomers} (${kpi.newCustomers} mới)</b></div>
    </div>
    <h3>Thanh toán &amp; Khuyến mãi</h3>
    <table>
      <tr><th>Đã thu đủ</th><th>Chờ thanh toán</th><th>Đã giảm KM</th><th>TB / đơn</th><th>Đơn dùng KM</th></tr>
      <tr>
        <td class="num">${escapeHtml(formatCurrency(pay.paidTotal))}</td>
        <td class="num">${escapeHtml(formatCurrency(pay.pendingTotal))}</td>
        <td class="num">${escapeHtml(formatCurrency(pay.discountTotal))}</td>
        <td class="num">${escapeHtml(formatCurrency(pay.avgOrderValue))}</td>
        <td class="num">${pay.promoOrdersCount}</td>
      </tr>
    </table>
    <h3>Top sản phẩm bán chạy</h3>
    <table>
      <tr><th>Sản phẩm</th><th class="num">Số đơn</th><th class="num">Đã bán</th><th class="num">Doanh thu</th></tr>
      ${d.topProducts
        .map(
          (p) =>
            `<tr><td>${escapeHtml(p.ten)}</td><td class="num">${p.ordersCount}</td><td class="num">${p.quantitySold}</td><td class="num">${escapeHtml(formatCurrency(p.revenue))}</td></tr>`,
        )
        .join("")}
    </table>
    <script>window.onload=function(){window.print();};<\/script>
  </body></html>`);
  win.document.close();
}

function handleDocumentClick(e) {
  if (exportMenuOpen.value && exportMenuWrapRef.value && !exportMenuWrapRef.value.contains(e.target)) {
    exportMenuOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener("click", handleDocumentClick);
  fetchStats();
});

onUnmounted(() => {
  document.removeEventListener("click", handleDocumentClick);
  if (toastTimer) clearTimeout(toastTimer);
});
</script>

<template>
  <AdminLayout
    title="Thống kê & Báo cáo"
    subtitle="Tổng quan hiệu quả kinh doanh theo thời gian thực"
    :pending-orders="stats?.kpis?.pendingOrders || 0"
  >
        <!-- Toast thông báo nhỏ -->
        <div v-if="toastMessage" class="alert alert-success py-2 px-3 small mb-3 shadow-sm" role="status">
          {{ toastMessage }}
        </div>

        <!-- ===== THANH BỘ LỌC PRESET + DROPDOWN + XUẤT BÁO CÁO ===== -->
        <div class="card border-0 shadow-sm mb-4">
          <div class="card-body py-3">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <!-- Nhóm nút preset thời gian -->
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <button
                  v-for="opt in PRESET_OPTIONS"
                  :key="opt.value"
                  type="button"
                  class="btn btn-sm preset-btn"
                  :class="preset === opt.value ? 'btn-primary' : 'btn-outline-secondary'"
                  @click="selectPreset(opt.value)"
                >
                  {{ opt.label }}
                </button>
              </div>

              <!-- Nhóm bộ lọc sản phẩm, trạng thái, làm mới & xuất báo cáo -->
              <div class="d-flex flex-wrap align-items-center gap-2">
                <select
                  v-model="selectedProductId"
                  class="form-select form-select-sm"
                  style="width: auto; max-width: 190px"
                  aria-label="Lọc theo sản phẩm"
                  @change="fetchStats"
                >
                  <option value="">Tất cả sản phẩm</option>
                  <option
                    v-for="p in stats?.filters?.products || []"
                    :key="p.id"
                    :value="p.id"
                  >
                    {{ p.ten }}
                  </option>
                </select>

                <select
                  v-model="selectedStatus"
                  class="form-select form-select-sm"
                  style="width: auto"
                  aria-label="Lọc theo trạng thái đơn"
                  @change="fetchStats"
                >
                  <option v-for="st in STATUS_FILTER_OPTIONS" :key="st.value" :value="st.value">
                    {{ st.label }}
                  </option>
                </select>

                <button
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  title="Làm mới số liệu"
                  :disabled="isLoading"
                  @click="fetchStats"
                >
                  {{ isLoading ? "..." : "↻ Làm mới" }}
                </button>

                <!-- Dropdown Xuất báo cáo -->
                <div ref="exportMenuWrapRef" class="position-relative">
                  <button
                    type="button"
                    class="btn btn-primary btn-sm fw-semibold"
                    @click.stop="exportMenuOpen = !exportMenuOpen"
                  >
                    ⬇ Xuất báo cáo ▾
                  </button>
                  <div v-if="exportMenuOpen" class="export-dropdown shadow">
                    <button type="button" class="export-item" @click="exportPrintablePdf">
                      📄 Xuất PDF (In báo cáo)
                    </button>
                    <button type="button" class="export-item" @click="exportCsvOrExcel(true)">
                      📊 Xuất Excel (.csv)
                    </button>
                    <button type="button" class="export-item" @click="exportCsvOrExcel(false)">
                      📋 Xuất CSV
                    </button>
                    <button type="button" class="export-item" @click="exportChartPng">
                      🖼️ Ảnh biểu đồ PNG
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Form khoảng ngày tùy chỉnh -->
            <form
              v-if="preset === 'custom'"
              class="d-flex flex-wrap align-items-center gap-2 border-top mt-3 pt-3 small"
              @submit.prevent="applyCustomRange"
            >
              <span class="fw-semibold text-muted">Khoảng ngày:</span>
              <input v-model="customFrom" type="date" class="form-control form-control-sm" style="width: auto" required />
              <span class="text-muted">→</span>
              <input v-model="customTo" type="date" class="form-control form-control-sm" style="width: auto" required />
              <button type="submit" class="btn btn-primary btn-sm">Áp dụng</button>
              <button type="button" class="btn btn-outline-secondary btn-sm" @click="resetAllFilters">
                Đặt lại
              </button>
            </form>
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
          <p class="text-muted small mb-0">Đang tổng hợp dữ liệu thống kê...</p>
        </div>

        <template v-else-if="stats">
          <!-- ===== HÀNG 1: 4 THẺ KPI ĐỐI CHIẾU KỲ TRƯỚC ===== -->
          <div class="row g-3 mb-4">
            <div class="col-12 col-sm-6 col-xl-3">
              <div class="card border-0 shadow-sm h-100 kpi-card">
                <div class="card-body d-flex align-items-center justify-content-between gap-2">
                  <div>
                    <div class="kpi-label">Tổng doanh thu</div>
                    <div class="kpi-value text-primary">
                      {{ formatCurrency(stats.kpis.totalRevenue) }}
                    </div>
                    <div class="kpi-sub" :class="calcTrend(stats.kpis.totalRevenue, stats.kpis.prevRevenue).tone">
                      {{ calcTrend(stats.kpis.totalRevenue, stats.kpis.prevRevenue).text }}
                    </div>
                  </div>
                  <div class="mini-bars mini-bars-blue" aria-hidden="true">
                    <span style="height: 12px"></span>
                    <span style="height: 20px"></span>
                    <span style="height: 15px"></span>
                    <span style="height: 26px"></span>
                  </div>
                </div>
              </div>
            </div>

            <div class="col-12 col-sm-6 col-xl-3">
              <div class="card border-0 shadow-sm h-100 kpi-card">
                <div class="card-body d-flex align-items-center justify-content-between gap-2">
                  <div>
                    <div class="kpi-label">Tổng đơn hàng</div>
                    <div class="kpi-value">{{ stats.kpis.totalOrders }} đơn</div>
                    <div class="kpi-sub" :class="calcTrend(stats.kpis.paidOrders, stats.kpis.prevOrders).tone">
                      {{ calcTrend(stats.kpis.paidOrders, stats.kpis.prevOrders).text }}
                    </div>
                  </div>
                  <div class="mini-bars mini-bars-indigo" aria-hidden="true">
                    <span style="height: 14px"></span>
                    <span style="height: 18px"></span>
                    <span style="height: 24px"></span>
                    <span style="height: 20px"></span>
                  </div>
                </div>
              </div>
            </div>

            <div class="col-12 col-sm-6 col-xl-3">
              <div class="card border-0 shadow-sm h-100 kpi-card">
                <div class="card-body d-flex align-items-center justify-content-between gap-2">
                  <div>
                    <div class="kpi-label">Tỷ lệ thanh toán</div>
                    <div class="kpi-value">{{ stats.kpis.conversionRate }}%</div>
                    <div
                      class="kpi-sub"
                      :class="calcTrend(stats.kpis.conversionRate, stats.kpis.prevConversionRate, true).tone"
                    >
                      {{ calcTrend(stats.kpis.conversionRate, stats.kpis.prevConversionRate, true).text }}
                    </div>
                  </div>
                  <div class="mini-bars mini-bars-amber" aria-hidden="true">
                    <span style="height: 16px"></span>
                    <span style="height: 12px"></span>
                    <span style="height: 22px"></span>
                    <span style="height: 26px"></span>
                  </div>
                </div>
              </div>
            </div>

            <div class="col-12 col-sm-6 col-xl-3">
              <div class="card border-0 shadow-sm h-100 kpi-card">
                <div class="card-body d-flex align-items-center justify-content-between gap-2">
                  <div>
                    <div class="kpi-label">Khách hàng</div>
                    <div class="kpi-value">{{ stats.kpis.totalCustomers }} khách</div>
                    <div class="kpi-sub">
                      <span class="text-success fw-semibold">↑ {{ stats.kpis.newCustomers }} mới</span>
                      <span class="text-muted"> • {{ stats.kpis.returningCustomers }} quay lại</span>
                    </div>
                  </div>
                  <div class="mini-bars mini-bars-emerald" aria-hidden="true">
                    <span style="height: 10px"></span>
                    <span style="height: 18px"></span>
                    <span style="height: 20px"></span>
                    <span style="height: 28px"></span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ===== HÀNG 2: BIỂU ĐỒ ĐƯỜNG CONG MƯỢT SVG + DONUT TRẠNG THÁI ĐƠN ===== -->
          <div class="row g-4 mb-4">
            <!-- Biểu đồ đường cong mượt đối chiếu kỳ hiện tại vs kỳ trước -->
            <div class="col-12 col-lg-7">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body">
                  <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                    <div>
                      <h5 class="fw-bold mb-0">Doanh thu theo thời gian</h5>
                      <div class="text-muted" style="font-size: 0.75rem">
                        {{ fmtDate(stats.range.from) }} – {{ fmtDate(stats.range.to) }} · Di chuột lên điểm dữ liệu để xem chi tiết
                      </div>
                    </div>
                    <div class="seg-group">
                      <button
                        v-for="q in CHART_QUICK_PRESETS"
                        :key="q.value"
                        type="button"
                        class="seg-btn"
                        :class="{ 'is-active': preset === q.value }"
                        @click="selectPreset(q.value)"
                      >
                        {{ q.label }}
                      </button>
                    </div>
                  </div>

                  <!-- Chú giải 2 đường -->
                  <div class="d-flex justify-content-end align-items-center gap-3 small fw-semibold text-secondary mt-2">
                    <span class="d-inline-flex align-items-center gap-1">
                      <span class="legend-dot" style="background: #2563eb"></span>Kỳ hiện tại
                    </span>
                    <span class="d-inline-flex align-items-center gap-1">
                      <span class="legend-dot" style="background: #f59e0b"></span>Kỳ trước
                    </span>
                  </div>

                  <!-- SVG Smooth Area Chart -->
                  <div class="position-relative mt-2">
                    <div v-if="hoveredPoint" class="chart-tooltip">
                      <div class="fw-bold text-dark">
                        {{ hoveredPoint.label }} ({{ fmtDate(hoveredPoint.from) }})
                      </div>
                      <div class="fw-semibold text-primary">
                        Kỳ hiện tại: {{ formatCurrency(hoveredPoint.revenue) }} ({{ hoveredPoint.ordersCount }} đơn)
                      </div>
                      <div class="text-muted" style="font-size: 0.75rem">
                        Kỳ trước: {{ formatCurrency(hoveredPoint.prevRevenue) }} ({{ hoveredPoint.prevOrdersCount }} đơn)
                      </div>
                    </div>

                    <svg
                      v-if="areaChartData"
                      id="sd-main-svg"
                      :viewBox="`0 0 ${SVG_W} ${SVG_H}`"
                      class="w-100"
                      style="height: 245px; overflow: visible; user-select: none"
                      xmlns="http://www.w3.org/2000/svg"
                      @mouseleave="hoveredPointIndex = null"
                    >
                      <defs>
                        <linearGradient id="sd-cur-area" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stop-color="#2563eb" stop-opacity="0.24" />
                          <stop offset="100%" stop-color="#2563eb" stop-opacity="0.01" />
                        </linearGradient>
                        <linearGradient id="sd-prev-area" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.18" />
                          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0.01" />
                        </linearGradient>
                      </defs>

                      <!-- Đường kẻ ngang -->
                      <g v-for="g in areaChartData.gridLines" :key="g.y">
                        <line
                          :x1="PAD_L"
                          :y1="g.y"
                          :x2="SVG_W - PAD_R"
                          :y2="g.y"
                          stroke="#e2e8f0"
                          stroke-dasharray="4 4"
                        />
                        <text :x="PAD_L - 8" :y="g.y + 3" text-anchor="end" font-size="10" fill="#64748b">
                          {{ g.label }}
                        </text>
                      </g>
                      <line
                        :x1="PAD_L"
                        :y1="areaChartData.bottomY"
                        :x2="SVG_W - PAD_R"
                        :y2="areaChartData.bottomY"
                        stroke="#cbd5e1"
                      />

                      <!-- Vùng gradient -->
                      <path v-if="areaChartData.prevArea" :d="areaChartData.prevArea" fill="url(#sd-prev-area)" />
                      <path v-if="areaChartData.curArea" :d="areaChartData.curArea" fill="url(#sd-cur-area)" />

                      <!-- Đường cong mượt -->
                      <path
                        v-if="areaChartData.prevLine"
                        :d="areaChartData.prevLine"
                        fill="none"
                        stroke="#f59e0b"
                        stroke-width="2"
                        stroke-dasharray="5 4"
                        stroke-linecap="round"
                      />
                      <path
                        v-if="areaChartData.curLine"
                        :d="areaChartData.curLine"
                        fill="none"
                        stroke="#2563eb"
                        stroke-width="2.6"
                        stroke-linecap="round"
                      />

                      <!-- Các điểm dữ liệu tương tác -->
                      <g
                        v-for="pt in areaChartData.points"
                        :key="pt.idx"
                        style="cursor: pointer"
                        @mouseenter="hoveredPointIndex = pt.idx"
                      >
                        <circle :cx="pt.cx" :cy="pt.cy" r="14" fill="transparent" />
                        <circle :cx="pt.px" :cy="pt.py" r="14" fill="transparent" />
                        <circle :cx="pt.px" :cy="pt.py" r="3.5" fill="#f59e0b" stroke="#ffffff" stroke-width="1.5" />
                        <circle
                          :cx="pt.cx"
                          :cy="pt.cy"
                          :r="hoveredPointIndex === pt.idx ? 5.5 : 4"
                          fill="#2563eb"
                          stroke="#ffffff"
                          stroke-width="1.8"
                        />
                        <text
                          v-if="pt.showLabel"
                          :x="pt.cx"
                          :y="SVG_H - 6"
                          text-anchor="middle"
                          font-size="10"
                          fill="#64748b"
                        >
                          {{ pt.item.label }}
                        </text>
                      </g>
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            <!-- Biểu đồ Donut Trạng thái đơn hàng -->
            <div class="col-12 col-lg-5">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body d-flex flex-column justify-content-between">
                  <div>
                    <h5 class="fw-bold mb-1">Trạng thái đơn hàng</h5>
                    <div class="text-muted small">Phân bổ đơn trong kỳ {{ stats.range.label }}</div>
                  </div>

                  <div class="d-flex flex-wrap align-items-center justify-content-center gap-4 my-3">
                    <svg viewBox="0 0 130 130" style="width: 146px; height: 146px; flex-shrink: 0">
                      <circle
                        v-if="donutData.total === 0"
                        cx="65"
                        cy="65"
                        :r="DONUT_R"
                        fill="transparent"
                        stroke="#e2e8f0"
                        stroke-width="20"
                      />
                      <template v-else>
                        <circle
                          v-for="seg in donutData.segments"
                          v-show="seg.hasValue"
                          :key="seg.status"
                          cx="65"
                          cy="65"
                          :r="DONUT_R"
                          fill="transparent"
                          :stroke="seg.color"
                          stroke-width="20"
                          :stroke-dasharray="seg.dashArray"
                          :stroke-dashoffset="seg.dashOffset"
                          transform="rotate(-90 65 65)"
                        />
                      </template>
                      <text x="65" y="63" text-anchor="middle" font-size="22" font-weight="800" fill="#0f172a">
                        {{ donutData.total }}
                      </text>
                      <text x="65" y="80" text-anchor="middle" font-size="11" fill="#64748b">Đơn</text>
                    </svg>

                    <ul class="list-unstyled mb-0 flex-grow-1" style="min-width: 170px">
                      <li
                        v-for="seg in donutData.segments"
                        :key="seg.status"
                        class="d-flex align-items-center justify-content-between py-1 small"
                      >
                        <router-link
                          to="/admin/orders"
                          class="text-decoration-none text-secondary d-inline-flex align-items-center gap-2"
                        >
                          <span class="legend-dot" :style="{ background: seg.color }"></span>
                          <span>{{ seg.label }}</span>
                        </router-link>
                        <span class="fw-bold text-dark">
                          {{ seg.count }} <span class="text-muted fw-normal">({{ seg.percent }}%)</span>
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div class="text-end">
                    <router-link to="/admin/orders" class="small text-decoration-none fw-semibold">
                      Mở trang Quản lý đơn hàng →
                    </router-link>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ===== HÀNG 3 (3 CỘT): ĐÁNH GIÁ & KHO + KHUNG GIỜ ĐÔNG KHÁCH + TOP SẢN PHẨM ===== -->
          <div class="row g-4 mb-4">
            <!-- Cột 1: Hiệu suất Đánh giá & Kho -->
            <div class="col-12 col-md-6 col-xl-4">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body">
                  <div class="d-flex justify-content-between align-items-center mb-3">
                    <h6 class="fw-bold mb-0">Đánh giá &amp; Tồn kho</h6>
                    <router-link to="/reviews" class="small text-decoration-none fw-semibold">
                      {{ stats.kpis.averageRating.toFixed(1) }} ★
                    </router-link>
                  </div>

                  <div class="row g-2 mb-3">
                    <div class="col-6">
                      <div class="sub-box">
                        <div class="small text-muted">Điểm trung bình</div>
                        <div class="fs-5 fw-bold text-dark mt-1">
                          {{ stats.kpis.averageRating.toFixed(1) }} <span class="text-warning">★</span>
                        </div>
                        <div class="text-muted" style="font-size: 0.72rem">{{ stats.kpis.totalReviews }} đánh giá</div>
                      </div>
                    </div>
                    <div class="col-6">
                      <div class="sub-box">
                        <div class="small text-muted">Tổng sản phẩm</div>
                        <div class="fs-5 fw-bold text-primary mt-1">{{ stats.kpis.totalProducts }}</div>
                        <div class="text-muted" style="font-size: 0.72rem">
                          {{ healthyProductsCount }} sẵn ·
                          <span :class="stats.kpis.lowStockProducts > 0 ? 'text-danger fw-semibold' : ''">
                            {{ stats.kpis.lowStockProducts }} sắp hết
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div class="d-flex flex-column gap-1.5">
                    <div
                      v-for="row in stats.ratingBreakdown"
                      :key="row.star"
                      class="d-flex align-items-center gap-2 small"
                    >
                      <span class="fw-semibold text-nowrap" style="width: 36px">{{ row.star }} ★</span>
                      <div class="progress flex-grow-1" style="height: 7px">
                        <div class="progress-bar bg-warning" :style="{ width: `${row.percent}%` }"></div>
                      </div>
                      <span class="text-muted text-end" style="width: 50px; font-size: 0.72rem">
                        {{ row.count }} ({{ row.percent }}%)
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Cột 2: Khung giờ đặt hàng đông khách -->
            <div class="col-12 col-md-6 col-xl-3">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body d-flex flex-column">
                  <h6 class="fw-bold mb-1">Khung giờ đặt hàng</h6>
                  <div class="text-muted mb-3" style="font-size: 0.72rem">
                    Mật độ đơn đặt theo khung 2 tiếng trong ngày
                  </div>

                  <div class="peak-chart mt-auto">
                    <div
                      v-for="ph in peakHoursMeta.list"
                      :key="ph.label"
                      class="peak-col"
                      :title="`${ph.label}: ${ph.count} đơn`"
                    >
                      <span
                        class="peak-val"
                        :class="ph.count > 0 && ph.count === peakHoursMeta.busiestCount ? 'text-primary fw-bold' : 'text-muted'"
                      >
                        {{ ph.count || "" }}
                      </span>
                      <div class="peak-track">
                        <div
                          class="peak-bar"
                          :class="{
                            'is-peak': ph.count > 0 && ph.count === peakHoursMeta.busiestCount,
                            'is-empty': ph.count === 0,
                          }"
                          :style="{
                            height: ph.count > 0 ? `${Math.max(12, Math.round((ph.count / peakHoursMeta.max) * 100))}%` : '4%',
                          }"
                        ></div>
                      </div>
                      <span class="peak-lbl">{{ ph.label.slice(0, 2) }}h</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Cột 3: Top sản phẩm bán chạy (có sắp xếp + Xem tất cả) -->
            <div class="col-12 col-xl-5">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body">
                  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                    <h6 class="fw-bold mb-0">🏆 Top sản phẩm bán chạy</h6>
                    <div class="d-flex align-items-center gap-1">
                      <button
                        v-for="[sk, sl] in [
                          ['revenue', 'Doanh thu'],
                          ['quantitySold', 'Đã bán'],
                          ['ordersCount', 'Đơn'],
                        ]"
                        :key="sk"
                        type="button"
                        class="btn btn-xs"
                        :class="sortProductsBy === sk ? 'btn-primary-soft' : 'btn-ghost-soft'"
                        @click="sortProductsBy = sk"
                      >
                        {{ sl }}
                      </button>
                      <button
                        v-if="sortedTopProducts.length > 5"
                        type="button"
                        class="btn btn-link btn-sm p-0 ms-1 text-decoration-none fw-semibold"
                        style="font-size: 0.75rem"
                        @click="showAllProducts = !showAllProducts"
                      >
                        {{ showAllProducts ? "Thu gọn" : "Xem tất cả →" }}
                      </button>
                    </div>
                  </div>

                  <div v-if="visibleTopProducts.length === 0" class="text-muted small py-4 text-center">
                    Chưa có đơn hàng thanh toán trong kỳ để xếp hạng sản phẩm.
                  </div>
                  <div v-else class="table-responsive">
                    <table class="table table-sm align-middle mb-0 small">
                      <thead class="table-light">
                        <tr>
                          <th>Sản phẩm</th>
                          <th class="text-end">Đơn</th>
                          <th class="text-end">SL</th>
                          <th class="text-end">Doanh thu</th>
                          <th class="text-end">Kho</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr v-for="(prod, idx) in visibleTopProducts" :key="prod.id">
                          <td class="fw-semibold">
                            <span class="text-muted me-1">{{ idx + 1 }}.</span>{{ prod.ten }}
                          </td>
                          <td class="text-end">{{ prod.ordersCount }}</td>
                          <td class="text-end fw-semibold">{{ prod.quantitySold }}</td>
                          <td class="text-end text-primary fw-bold text-nowrap">
                            {{ formatCurrency(prod.revenue) }}
                          </td>
                          <td class="text-end">
                            <span
                              v-if="prod.ton_kho !== null"
                              class="badge"
                              :class="prod.ton_kho >= 20 ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-warning-emphasis'"
                            >
                              {{ prod.ton_kho }}
                            </span>
                            <span v-else class="text-muted">—</span>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ===== HÀNG 4 (3 CỘT): THANH TOÁN & KM + KHÁCH HÀNG NỔI BẬT + ĐƠN HỦY & ĐÁNH GIÁ ===== -->
          <div class="row g-4 mb-4">
            <!-- Cột 1: Thanh toán & Khuyến mãi (6 ô số liệu) -->
            <div class="col-12 col-lg-5">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body">
                  <h6 class="fw-bold mb-3">Thanh toán &amp; Khuyến mãi</h6>
                  <div class="row g-2">
                    <div class="col-6 col-sm-4">
                      <div class="sub-box text-start">
                        <div class="text-muted" style="font-size: 0.72rem">Đã thu đủ</div>
                        <div class="fw-bold text-success mt-1 small text-nowrap">
                          {{ formatCurrency(stats.payments.paidTotal) }}
                        </div>
                      </div>
                    </div>
                    <div class="col-6 col-sm-4">
                      <div class="sub-box text-start">
                        <div class="text-muted" style="font-size: 0.72rem">Chờ thanh toán</div>
                        <div class="fw-bold text-warning-emphasis mt-1 small text-nowrap">
                          {{ formatCurrency(stats.payments.pendingTotal) }}
                        </div>
                      </div>
                    </div>
                    <div class="col-6 col-sm-4">
                      <div class="sub-box text-start">
                        <div class="text-muted" style="font-size: 0.72rem">Đã giảm KM</div>
                        <div class="fw-bold text-primary mt-1 small text-nowrap">
                          {{ formatCurrency(stats.payments.discountTotal) }}
                        </div>
                      </div>
                    </div>
                    <div class="col-6 col-sm-4">
                      <div class="sub-box text-start">
                        <div class="text-muted" style="font-size: 0.72rem">Giá trị TB/đơn</div>
                        <div class="fw-bold text-dark mt-1 small text-nowrap">
                          {{ formatCurrency(stats.payments.avgOrderValue) }}
                        </div>
                      </div>
                    </div>
                    <div class="col-6 col-sm-4">
                      <div class="sub-box text-start">
                        <div class="text-muted" style="font-size: 0.72rem">Đơn dùng mã KM</div>
                        <div class="fw-bold text-dark mt-1 small">
                          {{ stats.payments.promoOrdersCount }} đơn
                        </div>
                      </div>
                    </div>
                    <div class="col-6 col-sm-4">
                      <div class="sub-box text-start">
                        <div class="text-muted" style="font-size: 0.72rem">Giao dịch</div>
                        <div class="fw-bold text-dark mt-1 small">
                          {{ stats.payments.txCount }} GD
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Cột 2: Khách hàng nổi bật -->
            <div class="col-12 col-md-6 col-lg-4">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body">
                  <h6 class="fw-bold mb-3">
                    Khách hàng nổi bật
                    <span class="text-muted fw-normal small">
                      ({{ stats.kpis.newCustomers }} mới / {{ stats.kpis.returningCustomers }} quay lại)
                    </span>
                  </h6>
                  <div v-if="stats.topCustomers.length === 0" class="text-muted small py-3 text-center">
                    Chưa có khách đặt hàng trong kỳ này.
                  </div>
                  <div v-else class="d-flex flex-column gap-2">
                    <div
                      v-for="(cu, i) in stats.topCustomers.slice(0, 5)"
                      :key="cu.key"
                      class="d-flex align-items-center justify-content-between bg-light rounded px-3 py-2 small"
                    >
                      <div class="text-truncate pe-2">
                        <span class="fw-semibold text-dark">{{ i + 1 }}. {{ cu.name }}</span>
                        <span class="text-muted ms-1">({{ cu.ordersCount }} đơn)</span>
                      </div>
                      <span class="fw-bold text-primary text-nowrap">{{ formatCurrency(cu.spend) }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Cột 3: Đơn hủy & Đánh giá gần đây -->
            <div class="col-12 col-md-6 col-lg-3">
              <div class="card border-0 shadow-sm h-100">
                <div class="card-body">
                  <div class="d-flex align-items-center justify-content-between mb-2">
                    <h6 class="fw-bold mb-0">Đơn hủy &amp; Đánh giá</h6>
                    <span class="badge bg-danger-subtle text-danger">
                      Hủy {{ stats.cancellations.total }} ({{ stats.cancellations.rate }}%)
                    </span>
                  </div>

                  <div v-if="stats.cancellations.reasons.length > 0" class="d-flex flex-column gap-1 mb-3">
                    <div
                      v-for="rs in stats.cancellations.reasons.slice(0, 2)"
                      :key="rs.reason"
                      class="bg-light rounded px-2 py-1 small text-secondary"
                    >
                      • {{ rs.reason }} (<strong>{{ rs.count }}</strong>)
                    </div>
                  </div>

                  <div class="d-flex flex-column gap-2">
                    <div
                      v-for="rev in stats.recentReviews.slice(0, 2)"
                      :key="rev.id"
                      class="review-mini-card rounded bg-light border border-light-subtle"
                    >
                      <div class="d-flex justify-content-between align-items-center gap-1">
                        <span class="fw-semibold small text-truncate">{{ rev.author }}</span>
                        <span class="text-warning small fw-bold text-nowrap">
                          {{ "★".repeat(rev.rating) }}
                        </span>
                      </div>
                      <p class="text-muted mb-0 text-truncate" style="font-size: 0.74rem">
                        {{ rev.comment }}
                      </p>
                    </div>
                    <div v-if="stats.recentReviews.length === 0" class="text-muted small">
                      Chưa có đánh giá mới.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- ===== DẢI NHẬN ĐỊNH KINH DOANH TỰ ĐỘNG (INSIGHTS PILLS) ===== -->
          <div v-if="stats.insights.length > 0" class="d-flex flex-wrap gap-2 mb-4">
            <span
              v-for="(ins, idx) in stats.insights"
              :key="idx"
              class="insight-pill"
              :class="`insight-${ins.type}`"
            >
              <span>{{ ins.type === "positive" ? "📈" : ins.type === "warning" ? "⚠️" : "💡" }}</span>
              <span>{{ ins.text }}</span>
            </span>
          </div>

          <!-- ===== BẢNG ĐƠN HÀNG GẦN ĐÂY ===== -->
          <div class="card border-0 shadow-sm">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-center mb-3">
                <h5 class="fw-bold mb-0">Đơn hàng gần đây</h5>
                <span class="text-muted small">Tổng cộng {{ stats.kpis.allTimeOrders }} đơn</span>
              </div>

              <div v-if="stats.recentOrders.length === 0" class="text-muted small py-4 text-center">
                Chưa có đơn hàng nào phù hợp với bộ lọc.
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
                      <td class="fw-semibold">
                        {{ ord.code }}
                        <span v-if="ord.promoCode" class="badge bg-primary-subtle text-primary ms-1">
                          {{ ord.promoCode }}
                        </span>
                      </td>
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
                          :disabled="updatingOrderCode === ord.code || ord.status === 'cancelled'"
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
  </AdminLayout>
</template>

<style scoped>
.admin-shell {
  min-height: 100vh;
  display: flex;
  background: #f1f5f9;
}

.admin-sidebar {
  width: 250px;
  flex-shrink: 0;
  background: #0f172a;
  color: #cbd5e1;
  display: flex;
  flex-direction: column;
  padding: 1.25rem 0.9rem;
  position: sticky;
  top: 0;
  height: 100vh;
  z-index: 1040;
}

.sidebar-brand {
  padding: 0.25rem 0.6rem 1.15rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  margin-bottom: 0.75rem;
}

.brand-logo {
  font-size: 1.25rem;
  font-weight: 800;
  color: #ffffff;
  letter-spacing: -0.02em;
}

.brand-logo span {
  color: #60a5fa;
}

.brand-sub {
  display: block;
  color: #94a3b8;
  font-size: 0.72rem;
}

.sidebar-group {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #64748b;
  margin: 0.9rem 0.6rem 0.4rem;
}

.sidebar-link {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.6rem 0.75rem;
  border-radius: 0.65rem;
  color: #cbd5e1;
  text-decoration: none;
  font-size: 0.875rem;
  font-weight: 500;
  border: none;
  background: transparent;
  width: 100%;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.sidebar-link:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
}

.sidebar-link.is-active {
  background: #2563eb;
  color: #ffffff;
  font-weight: 600;
}

.sidebar-badge {
  margin-left: auto;
  background: #f59e0b;
  color: #0f172a;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.1rem 0.45rem;
  border-radius: 9999px;
}

.sidebar-foot {
  margin-top: auto;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.sidebar-logout:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #fecaca;
}

.admin-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.admin-topbar {
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  padding: 0.85rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  position: sticky;
  top: 0;
  z-index: 1020;
}

.admin-user-chip {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.3rem 0.65rem 0.3rem 0.35rem;
  border-radius: 9999px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}

.admin-avatar {
  width: 2rem;
  height: 2rem;
  border-radius: 9999px;
  background: #2563eb;
  color: #ffffff;
  font-weight: 700;
  font-size: 0.75rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.admin-content {
  padding: 1.5rem;
  max-width: 1420px;
  width: 100%;
  margin: 0 auto;
}

.sidebar-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  z-index: 1030;
}

@media (max-width: 991.98px) {
  .admin-sidebar {
    position: fixed;
    left: 0;
    top: 0;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }

  .admin-sidebar.is-open {
    transform: translateX(0);
  }
}

.gap-1\.5 {
  gap: 0.375rem;
}

.preset-btn {
  font-size: 0.78rem;
  font-weight: 600;
  border-radius: 0.55rem;
}

.export-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 40;
  width: 190px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 0.75rem;
  padding: 0.35rem 0;
}

.export-item {
  width: 100%;
  display: block;
  padding: 0.5rem 0.9rem;
  font-size: 0.8rem;
  font-weight: 600;
  color: #1e293b;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
}

.export-item:hover {
  background: #f1f5f9;
}

.kpi-card {
  border-radius: 1rem;
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.kpi-card:hover {
  transform: translateY(-2px);
}

.kpi-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.kpi-value {
  font-size: 1.45rem;
  font-weight: 800;
  color: #0f172a;
  margin: 0.3rem 0;
  line-height: 1.2;
}

.kpi-sub {
  font-size: 0.75rem;
}

.mini-bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  opacity: 0.32;
  pointer-events: none;
}

.mini-bars span {
  width: 5px;
  border-radius: 2px 2px 0 0;
}

.mini-bars-blue span { background: #2563eb; }
.mini-bars-indigo span { background: #6366f1; }
.mini-bars-amber span { background: #f59e0b; }
.mini-bars-emerald span { background: #10b981; }

.seg-group {
  display: inline-flex;
  background: #f1f5f9;
  border: 1px solid #e2e8f0;
  border-radius: 0.55rem;
  padding: 2px;
  gap: 2px;
}

.seg-btn {
  border: none;
  background: transparent;
  color: #64748b;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.25rem 0.6rem;
  border-radius: 0.4rem;
  cursor: pointer;
}

.seg-btn.is-active {
  background: #2563eb;
  color: #ffffff;
}

.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 9999px;
  display: inline-block;
  flex-shrink: 0;
}

.chart-tooltip {
  position: absolute;
  right: 8px;
  top: 0;
  z-index: 25;
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid #bfdbfe;
  border-radius: 0.65rem;
  padding: 0.5rem 0.75rem;
  font-size: 0.78rem;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.1);
  pointer-events: none;
}

.sub-box {
  background: #f8fafc;
  border: 1px solid #f1f5f9;
  border-radius: 0.75rem;
  padding: 0.65rem 0.75rem;
  text-align: center;
}

.peak-chart {
  display: flex;
  align-items: flex-end;
  gap: 5px;
  height: 155px;
}

.peak-col {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}

.peak-val {
  font-size: 0.65rem;
  min-height: 0.9rem;
}

.peak-track {
  flex: 1;
  width: 100%;
  display: flex;
  align-items: flex-end;
}

.peak-bar {
  width: 100%;
  border-radius: 4px 4px 0 0;
  background: #93c5fd;
  transition: height 0.25s ease;
}

.peak-bar.is-peak {
  background: #2563eb;
}

.peak-bar.is-empty {
  background: #e2e8f0;
}

.peak-lbl {
  font-size: 0.62rem;
  color: #64748b;
}

.btn-xs {
  padding: 0.2rem 0.48rem;
  font-size: 0.72rem;
  font-weight: 600;
  border-radius: 0.4rem;
  border: none;
}

.btn-primary-soft {
  background: #eff6ff;
  color: #2563eb;
}

.btn-ghost-soft {
  background: transparent;
  color: #64748b;
}

.btn-ghost-soft:hover {
  background: #f1f5f9;
}

.bg-indigo {
  background-color: #6366f1 !important;
  color: #ffffff;
}

.review-mini-card {
  padding: 0.55rem 0.75rem;
}

.insight-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border-radius: 9999px;
  padding: 0.35rem 0.8rem;
  font-size: 0.78rem;
  font-weight: 500;
}

.insight-positive {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
}

.insight-warning {
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
}

.insight-info {
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e40af;
}
</style>
