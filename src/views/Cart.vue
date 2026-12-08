<script setup>
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import { storeToRefs } from "pinia";
import apiService from "../api/api.js";
import { useCartStore, formatCurrency } from "../stores/cart.js";
import { useAuth } from "../composables/useAuth.js";

const FALLBACK_SAMPLE_PRODUCTS = [
  {
    id: "SP001",
    ten: "Điện Thoại Thông Minh X1",
    gia: 12500000,
    hinh_anh: "https://picsum.photos/400/400?random=1",
    ton_kho: 45,
  },
  {
    id: "SP002",
    ten: "Tai Nghe Bluetooth Không Dây Pro",
    gia: 850000,
    hinh_anh: "https://picsum.photos/400/400?random=2",
    ton_kho: 120,
  },
  {
    id: "SP003",
    ten: "Balo Du Lịch Chống Nước",
    gia: 450000,
    hinh_anh: "https://picsum.photos/400/400?random=3",
    ton_kho: 80,
  },
];

const router = useRouter();
const cartStore = useCartStore();
const { items, totalItems, totalPrice } = storeToRefs(cartStore);
const { addToCart, updateQuantity, removeFromCart, clearCart } = cartStore;
const { isAuthenticated, logout } = useAuth();

const orderMessage = ref("");
const checkoutError = ref("");
const isSeeding = ref(false);
const isSubmitting = ref(false);

const handleSeedCart = async () => {
  isSeeding.value = true;
  orderMessage.value = "";
  try {
    let sourceProducts = FALLBACK_SAMPLE_PRODUCTS;
    try {
      const response = await apiService.get("products?_per_page=3");
      const list = Array.isArray(response.data)
        ? response.data
        : response.data?.data;
      if (Array.isArray(list) && list.length > 0) {
        sourceProducts = list.slice(0, 3);
      }
    } catch {
      // Dùng dữ liệu mẫu dự phòng nếu chưa bật server
    }

    sourceProducts.forEach((p, idx) => addToCart(p, idx === 0 ? 1 : 2));
  } finally {
    isSeeding.value = false;
  }
};

const handleClearCart = () => {
  if (!confirm("Bạn có chắc chắn muốn xóa toàn bộ giỏ hàng?")) return;
  clearCart();
};

const handleCheckout = async () => {
  if (!isAuthenticated.value) {
    await router.push({ path: "/login", query: { redirect: "/cart" } });
    return;
  }

  checkoutError.value = "";
  isSubmitting.value = true;
  try {
    const response = await apiService.post("/api/orders", {
      items: items.value.map((item) => ({
        id: item.id,
        ten: item.ten,
        gia: item.gia,
        hinh_anh: item.hinh_anh,
        quantity: item.quantity,
      })),
    });

    const createdCode = response.data?.data?.code;
    if (!createdCode) {
      throw new Error("Không nhận được mã đơn hàng từ server");
    }

    await router.push(`/payment/${createdCode}`);
  } catch (err) {
    if (err?.response?.status === 401) {
      logout();
      await router.push({ path: "/login", query: { redirect: "/cart" } });
      return;
    }
    checkoutError.value =
      err?.response?.data?.error ||
      err?.message ||
      "Không thể tạo đơn hàng thanh toán. Vui lòng thử lại.";
  } finally {
    isSubmitting.value = false;
  }
};

const orders = ref([]);
const isLoadingOrders = ref(false);
const updatingOrderCode = ref("");

const ORDER_STATUS_META = {
  pending: { label: "Chờ thanh toán", badge: "bg-warning text-dark" },
  paid: { label: "Đã thanh toán", badge: "bg-success" },
  cancelled: { label: "Đã hủy", badge: "bg-secondary" },
  failed: { label: "Thất bại", badge: "bg-danger" },
};

const getStatusMeta = (status) =>
  ORDER_STATUS_META[status] || { label: status || "Không rõ", badge: "bg-light text-dark" };

const fetchOrders = async () => {
  if (!isAuthenticated.value) {
    orders.value = [];
    return;
  }
  isLoadingOrders.value = true;
  try {
    const res = await apiService.get("/api/orders");
    orders.value = Array.isArray(res.data?.data) ? res.data.data : [];
  } catch {
    orders.value = [];
  } finally {
    isLoadingOrders.value = false;
  }
};

const handleCancelOrder = async (code) => {
  if (!confirm(`Bạn có chắc muốn hủy đơn hàng ${code}?`)) return;
  updatingOrderCode.value = code;
  try {
    const res = await apiService.patch(`/api/orders/${encodeURIComponent(code)}/status`, {
      status: "cancelled",
    });
    const updated = res.data?.data;
    if (updated) {
      orders.value = orders.value.map((o) => (o.code === code ? updated : o));
    }
  } catch (err) {
    alert(err?.response?.data?.error || "Không thể cập nhật trạng thái đơn hàng");
  } finally {
    updatingOrderCode.value = "";
  }
};

onMounted(fetchOrders);
</script>

<template>
  <div class="py-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h2 class="fw-bold mb-1">Giỏ hàng của bạn</h2>
        <p class="text-muted mb-0">
          Hiện có <strong>{{ totalItems }}</strong> sản phẩm trong giỏ
        </p>
      </div>
      <button
        v-if="items.length > 0"
        type="button"
        class="btn btn-outline-danger btn-sm"
        @click="handleClearCart"
      >
        Xóa tất cả
      </button>
    </div>

    <div
      v-if="checkoutError"
      class="alert alert-danger"
      role="alert"
    >
      {{ checkoutError }}
    </div>

    <div
      v-if="orderMessage"
      class="alert alert-success d-flex justify-content-between align-items-center"
      role="alert"
    >
      <span>{{ orderMessage }}</span>
      <router-link to="/" class="btn btn-sm btn-success">
        Tiếp tục mua sắm
      </router-link>
    </div>

    <div v-if="items.length === 0" class="card border-0 shadow-sm text-center py-5">
      <div class="card-body">
        <h5 class="fw-semibold mb-2">Giỏ hàng đang trống</h5>
        <p class="text-muted mb-4">
          Hãy chọn thêm sản phẩm từ cửa hàng để thêm vào giỏ nhé.
        </p>
        <div class="d-flex flex-wrap justify-content-center gap-2">
          <router-link to="/" class="btn btn-primary px-4">
            Xem sản phẩm
          </router-link>
          <button
            type="button"
            class="btn btn-outline-secondary px-4"
            :disabled="isSeeding"
            @click="handleSeedCart"
          >
            {{ isSeeding ? "Đang tạo..." : "Tạo dữ liệu mẫu" }}
          </button>
        </div>
      </div>
    </div>

    <div v-else class="row g-4">
      <div class="col-lg-8">
        <div class="card border-0 shadow-sm">
          <div class="table-responsive">
            <table class="table align-middle mb-0">
              <thead class="table-light">
                <tr>
                  <th>Sản phẩm</th>
                  <th class="text-end">Đơn giá</th>
                  <th class="text-center" style="width: 150px">Số lượng</th>
                  <th class="text-end">Thành tiền</th>
                  <th class="text-end"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in items" :key="item.id">
                  <td>
                    <div class="d-flex align-items-center gap-3">
                      <img
                        :src="item.hinh_anh"
                        :alt="item.ten"
                        class="rounded object-fit-cover"
                        style="width: 60px; height: 60px"
                      />
                      <div>
                        <router-link
                          :to="`/product/${item.id}`"
                          class="fw-semibold text-decoration-none text-dark"
                        >
                          {{ item.ten }}
                        </router-link>
                        <div class="text-muted small">
                          Còn lại: {{ item.ton_kho }}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td class="text-end text-nowrap">
                    {{ formatCurrency(item.gia) }}
                  </td>
                  <td>
                    <div class="input-group input-group-sm justify-content-center">
                      <button
                        type="button"
                        class="btn btn-outline-secondary"
                        @click="updateQuantity(item.id, item.quantity - 1)"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        class="form-control text-center"
                        style="max-width: 56px"
                        min="1"
                        :max="item.ton_kho"
                        :value="item.quantity"
                        @change="updateQuantity(item.id, $event.target.value)"
                      />
                      <button
                        type="button"
                        class="btn btn-outline-secondary"
                        :disabled="item.quantity >= item.ton_kho"
                        @click="updateQuantity(item.id, item.quantity + 1)"
                      >
                        +
                      </button>
                    </div>
                  </td>
                  <td class="text-end fw-semibold text-nowrap">
                    {{ formatCurrency(item.gia * item.quantity) }}
                  </td>
                  <td class="text-end">
                    <button
                      type="button"
                      class="btn btn-sm btn-outline-danger"
                      @click="removeFromCart(item.id)"
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="card border-0 shadow-sm">
          <div class="card-body p-4">
            <h5 class="fw-bold mb-3">Tóm tắt đơn hàng</h5>
            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted">Tổng số lượng</span>
              <span>{{ totalItems }} sản phẩm</span>
            </div>
            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted">Phí vận chuyển</span>
              <span class="text-success">Miễn phí</span>
            </div>
            <hr />
            <div class="d-flex justify-content-between align-items-center mb-4">
              <span class="fw-bold">Tổng thanh toán</span>
              <span class="fs-5 fw-bold text-primary">
                {{ formatCurrency(totalPrice) }}
              </span>
            </div>

            <button
              type="button"
              class="btn btn-primary w-100 py-2 fw-semibold mb-2"
              :disabled="isSubmitting"
              @click="handleCheckout"
            >
              <template v-if="isSubmitting">Đang tạo đơn hàng...</template>
              <template v-else>{{ isAuthenticated ? "Thanh toán qua SePay (VietQR)" : "Đăng nhập để thanh toán" }}</template>
            </button>
            <router-link to="/" class="btn btn-outline-secondary w-100">
              Tiếp tục mua sắm
            </router-link>
          </div>
        </div>
      </div>
    </div>

    <div v-if="isAuthenticated" class="card border-0 shadow-sm mt-4">
      <div class="card-body p-4">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h5 class="fw-bold mb-0">Đơn hàng & Trạng thái</h5>
          <button
            type="button"
            class="btn btn-sm btn-outline-secondary"
            :disabled="isLoadingOrders"
            @click="fetchOrders"
          >
            {{ isLoadingOrders ? "Đang tải..." : "Làm mới" }}
          </button>
        </div>

        <div v-if="isLoadingOrders" class="text-muted py-3 text-center">
          Đang tải danh sách đơn hàng...
        </div>
        <div v-else-if="orders.length === 0" class="text-muted py-3 text-center">
          Bạn chưa có đơn hàng nào.
        </div>
        <div v-else class="table-responsive">
          <table class="table align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Mã đơn</th>
                <th>Tổng tiền</th>
                <th>Trạng thái</th>
                <th>Ngày tạo</th>
                <th class="text-end">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ord in orders" :key="ord.code">
                <td class="fw-semibold">{{ ord.code }}</td>
                <td class="text-primary fw-semibold">{{ formatCurrency(ord.totalAmount) }}</td>
                <td>
                  <span class="badge" :class="getStatusMeta(ord.status).badge">
                    {{ getStatusMeta(ord.status).label }}
                  </span>
                </td>
                <td class="text-muted small">
                  {{ ord.createdAt ? new Date(ord.createdAt).toLocaleString("vi-VN") : "-" }}
                </td>
                <td class="text-end">
                  <div class="btn-group btn-group-sm" v-if="ord.status === 'pending'">
                    <router-link
                      :to="`/payment/${ord.code}`"
                      class="btn btn-outline-primary"
                    >
                      Thanh toán
                    </router-link>
                    <button
                      type="button"
                      class="btn btn-outline-danger"
                      :disabled="updatingOrderCode === ord.code"
                      @click="handleCancelOrder(ord.code)"
                    >
                      {{ updatingOrderCode === ord.code ? "Đang hủy..." : "Hủy đơn" }}
                    </button>
                  </div>
                  <router-link
                    v-else
                    :to="`/payment/${ord.code}`"
                    class="btn btn-sm btn-outline-secondary"
                  >
                    Chi tiết
                  </router-link>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

