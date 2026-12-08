import { computed, ref } from "vue";
import apiService, { API_BASE_URL } from "../api/api.js";

export const ORDER_STATUS_OPTIONS = [
  { value: "pending", label: "Chờ thanh toán", badgeClass: "bg-warning text-dark" },
  { value: "paid", label: "Đã thanh toán", badgeClass: "bg-success" },
  { value: "processing", label: "Đang xử lý", badgeClass: "bg-info text-dark" },
  { value: "shipping", label: "Đang giao hàng", badgeClass: "bg-primary" },
  {
    value: "completed",
    label: "Hoàn thành",
    badgeClass: "bg-success-subtle text-success border border-success-subtle",
  },
  { value: "cancelled", label: "Đã hủy", badgeClass: "bg-danger" },
];

const STATUS_META_MAP = Object.fromEntries(
  ORDER_STATUS_OPTIONS.map((opt) => [opt.value, opt])
);

export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  pending: ["paid", "cancelled"],
  paid: ["processing", "cancelled"],
  processing: ["shipping", "cancelled"],
  shipping: ["completed"],
  completed: [],
  cancelled: [],
});

export function getAllowedNextStatuses(currentStatus) {
  const key = String(currentStatus || "pending").trim().toLowerCase();
  return ALLOWED_STATUS_TRANSITIONS[key] || [];
}

export function isFinalOrderStatus(currentStatus) {
  return getAllowedNextStatuses(currentStatus).length === 0;
}

export function getSelectableStatusOptions(currentStatus) {
  const key = String(currentStatus || "pending").trim().toLowerCase();
  const allowed = new Set([key, ...getAllowedNextStatuses(key)]);
  return ORDER_STATUS_OPTIONS.filter((opt) => allowed.has(opt.value));
}

export function getOrderStatusMeta(status) {
  const key = String(status || "pending").trim().toLowerCase();
  return (
    STATUS_META_MAP[key] || {
      value: key,
      label: key || "Không rõ",
      badgeClass: "bg-secondary",
    }
  );
}

const orders = ref([]);
const currentOrder = ref(null);
const isLoading = ref(false);
const isCreating = ref(false);
const updatingCode = ref("");
const cancellingCode = ref("");
const buyingAgainCode = ref("");
const errorMessage = ref("");
const successMessage = ref("");
const sseConnected = ref(false);

let eventSource = null;
let sseRefCount = 0;

export function useOrders() {
  const totalOrders = computed(() => orders.value.length);

  const orderCountsByStatus = computed(() => {
    const counts = {
      all: orders.value.length,
      pending: 0,
      paid: 0,
      processing: 0,
      shipping: 0,
      completed: 0,
      cancelled: 0,
    };

    for (const order of orders.value) {
      const key = String(order.status || "pending").toLowerCase();
      if (key in counts) {
        counts[key] += 1;
      }
    }
    return counts;
  });

  const totalPaidRevenue = computed(() =>
    orders.value
      .filter((o) => ["paid", "processing", "shipping", "completed"].includes(o.status))
      .reduce((sum, o) => sum + Number(o.paidAmount || o.totalAmount || 0), 0)
  );

  function upsertOrder(order) {
    if (!order?.code) return;
    const targetCode = String(order.code).toUpperCase();
    const index = orders.value.findIndex(
      (o) => String(o.code || "").toUpperCase() === targetCode
    );
    if (index === -1) {
      orders.value.unshift(order);
    } else {
      orders.value[index] = order;
    }

    if (
      currentOrder.value &&
      String(currentOrder.value.code || "").toUpperCase() === targetCode
    ) {
      currentOrder.value = order;
    }
  }

  function clearMessages() {
    errorMessage.value = "";
    successMessage.value = "";
  }

  async function fetchOrders(params = {}) {
    isLoading.value = true;
    errorMessage.value = "";
    try {
      const response = await apiService.get("/api/orders", { params });
      orders.value = Array.isArray(response.data?.data) ? response.data.data : [];
      return orders.value;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể tải danh sách đơn hàng";
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchOrderDetail(code) {
    const cleanCode = String(code || "").trim().toUpperCase();
    const response = await apiService.get(`/api/orders/${encodeURIComponent(cleanCode)}`);
    const detail = response.data?.data;
    if (detail) {
      currentOrder.value = detail;
      upsertOrder(detail);
    }
    return detail;
  }

  async function createOrder(items, promoCode = "") {
    isCreating.value = true;
    errorMessage.value = "";
    successMessage.value = "";
    try {
      const response = await apiService.post("/api/orders", {
        items,
        promoCode: String(promoCode || "").trim(),
      });
      const created = response.data?.data;
      if (!created?.code) {
        throw new Error("Không nhận được mã đơn hàng từ server");
      }
      currentOrder.value = created;
      upsertOrder(created);
      return created;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể tạo đơn hàng mới";
      throw err;
    } finally {
      isCreating.value = false;
    }
  }

  async function fetchOrderStatus(code) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) {
      throw new Error("Thiếu mã đơn hàng");
    }
    const response = await apiService.get(
      `/api/orders/${encodeURIComponent(cleanCode)}/status`
    );
    const data = response.data?.data;
    if (data) {
      currentOrder.value = data;
      upsertOrder(data);
    }
    return data;
  }

  async function updateOrderStatus(code, status, options = {}) {
    const cleanCode = String(code || "").trim().toUpperCase();
    const note = typeof options === "string" ? options : options?.note || "";
    const cancelReason = typeof options === "object" ? options?.cancelReason || "" : "";
    updatingCode.value = cleanCode;
    errorMessage.value = "";
    successMessage.value = "";
    try {
      const response = await apiService.patch(
        `/api/orders/${encodeURIComponent(cleanCode)}/status`,
        { status, note, cancelReason }
      );
      const updated = response.data?.data;
      if (updated) {
        upsertOrder(updated);
      }
      const meta = getOrderStatusMeta(updated?.status || status);
      successMessage.value = `Đã cập nhật đơn ${cleanCode} sang "${meta.label}".`;
      return updated;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error ||
        err?.message ||
        "Cập nhật trạng thái đơn hàng thất bại";
      throw err;
    } finally {
      updatingCode.value = "";
    }
  }

  async function cancelOrder(code, reason = "") {
    const cleanCode = String(code || "").trim().toUpperCase();
    cancellingCode.value = cleanCode;
    errorMessage.value = "";
    successMessage.value = "";
    try {
      const response = await apiService.post(
        `/api/orders/${encodeURIComponent(cleanCode)}/cancel`,
        { reason }
      );
      const updated = response.data?.data;
      if (updated) {
        upsertOrder(updated);
      }
      successMessage.value = `Đã hủy đơn hàng ${cleanCode}.`;
      return updated;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể hủy đơn hàng";
      throw err;
    } finally {
      cancellingCode.value = "";
    }
  }

  async function buyAgain(code) {
    const cleanCode = String(code || "").trim().toUpperCase();
    buyingAgainCode.value = cleanCode;
    errorMessage.value = "";
    successMessage.value = "";
    try {
      const response = await apiService.post(
        `/api/orders/${encodeURIComponent(cleanCode)}/buy-again`
      );
      return response.data?.data;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể mua lại đơn hàng";
      throw err;
    } finally {
      buyingAgainCode.value = "";
    }
  }

  function subscribeOrderEvents() {
    sseRefCount += 1;
    if (eventSource || typeof EventSource === "undefined") return;

    eventSource = new EventSource(`${API_BASE_URL}/api/orders/events`, {
      withCredentials: true,
    });

    eventSource.addEventListener("connected", () => {
      sseConnected.value = true;
    });

    eventSource.addEventListener("order_updated", (event) => {
      try {
        const updatedOrder = JSON.parse(event.data);
        if (updatedOrder?.code) {
          upsertOrder(updatedOrder);
        }
      } catch {
        // Bỏ qua frame lỗi JSON
      }
    });

    eventSource.onerror = () => {
      sseConnected.value = false;
    };
  }

  function unsubscribeOrderEvents() {
    sseRefCount = Math.max(0, sseRefCount - 1);
    if (sseRefCount === 0 && eventSource) {
      eventSource.close();
      eventSource = null;
      sseConnected.value = false;
    }
  }

  return {
    orders,
    currentOrder,
    isLoading,
    isCreating,
    updatingCode,
    cancellingCode,
    buyingAgainCode,
    errorMessage,
    successMessage,
    sseConnected,
    totalOrders,
    orderCountsByStatus,
    totalPaidRevenue,
    clearMessages,
    fetchOrders,
    fetchOrderDetail,
    createOrder,
    fetchOrderStatus,
    updateOrderStatus,
    cancelOrder,
    buyAgain,
    subscribeOrderEvents,
    unsubscribeOrderEvents,
  };
}

