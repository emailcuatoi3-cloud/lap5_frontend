<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import apiService from "../api/api.js";
import { useCart, formatCurrency } from "../composables/useCart.js";
import { useOrders } from "../composables/useOrders.js";
import { useAuth } from "../composables/useAuth.js";
import { usePromotions } from "../composables/usePromotions.js";

const router = useRouter();
const { items, totalItems, totalPrice, addToCart, updateQuantity, removeFromCart, clearCart } =
  useCart();
const { createOrder } = useOrders();
const { isAuthenticated, logout } = useAuth();
const { availablePromotions, fetchAvailablePromotions, applyPromotion } = usePromotions();

const orderMessage = ref("");
const checkoutError = ref("");
const isSeeding = ref(false);
const isSubmitting = ref(false);

const promoCodeInput = ref("");
const appliedPromo = ref(null);
const promoError = ref("");
const isApplyingPromo = ref(false);

const discountAmount = computed(() => Number(appliedPromo.value?.discountAmount || 0));
const finalTotalPrice = computed(() =>
  Math.max(0, totalPrice.value - discountAmount.value)
);

watch(totalPrice, async (newTotal) => {
  if (!appliedPromo.value?.promotion?.code) return;
  if (newTotal <= 0) {
    appliedPromo.value = null;
    return;
  }
  try {
    appliedPromo.value = await applyPromotion(appliedPromo.value.promotion.code, newTotal);
    promoError.value = "";
  } catch (err) {
    promoError.value = err?.response?.data?.error || "Mã giảm giá không còn hợp lệ";
    appliedPromo.value = null;
  }
});

const handleApplyPromo = async (codeOverride = "") => {
  const code = String(codeOverride || promoCodeInput.value || "").trim().toUpperCase();
  promoError.value = "";
  if (!code) {
    promoError.value = "Vui lòng nhập mã khuyến mãi";
    return;
  }
  if (!isAuthenticated.value) {
    await router.push({ path: "/login", query: { redirect: "/cart" } });
    return;
  }

  promoCodeInput.value = code;
  isApplyingPromo.value = true;
  try {
    appliedPromo.value = await applyPromotion(code, totalPrice.value);
  } catch (err) {
    appliedPromo.value = null;
    promoError.value =
      err?.response?.data?.error || err?.message || "Không thể áp dụng mã khuyến mãi";
  } finally {
    isApplyingPromo.value = false;
  }
};

const handleRemovePromo = () => {
  appliedPromo.value = null;
  promoCodeInput.value = "";
  promoError.value = "";
};

const handleSeedCart = async () => {
  isSeeding.value = true;
  orderMessage.value = "";
  checkoutError.value = "";
  try {
    const response = await apiService.get("products?_per_page=3");
    const list = Array.isArray(response.data) ? response.data : response.data?.data;
    if (!Array.isArray(list) || list.length === 0) {
      checkoutError.value = "Không có sản phẩm nào trong Database.";
      return;
    }
    list.slice(0, 3).forEach((p, idx) => addToCart(p, idx === 0 ? 1 : 2));
  } catch (err) {
    checkoutError.value =
      err?.response?.data?.error || err?.message || "Không thể tải sản phẩm từ API.";
  } finally {
    isSeeding.value = false;
  }
};

const handleClearCart = () => {
  if (!confirm("Bạn có chắc chắn muốn xóa toàn bộ giỏ hàng?")) return;
  clearCart();
  handleRemovePromo();
};

const handleCheckout = async () => {
  if (!isAuthenticated.value) {
    await router.push({ path: "/login", query: { redirect: "/cart" } });
    return;
  }

  checkoutError.value = "";
  isSubmitting.value = true;
  try {
    const createdOrder = await createOrder(
      items.value.map((item) => ({
        id: item.id,
        ten: item.ten,
        gia: item.gia,
        hinh_anh: item.hinh_anh,
        quantity: item.quantity,
      })),
      appliedPromo.value?.promotion?.code || ""
    );

    await router.push(`/payment/${createdOrder.code}`);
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

onMounted(() => {
  if (isAuthenticated.value) {
    fetchAvailablePromotions();
  }
});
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
      v-if="orderMessage"
      class="alert alert-success d-flex justify-content-between align-items-center"
      role="alert"
    >
      <span>{{ orderMessage }}</span>
      <router-link to="/" class="btn btn-sm btn-success">
        Tiếp tục mua sắm
      </router-link>
    </div>

    <div v-if="checkoutError" class="alert alert-danger py-2" role="alert">
      {{ checkoutError }}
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
            {{ isSeeding ? "Đang tải..." : "Thêm sản phẩm từ API" }}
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

            <div class="mb-3">
              <label class="form-label small fw-semibold">Mã khuyến mãi</label>
              <div class="input-group input-group-sm">
                <input
                  v-model.trim="promoCodeInput"
                  type="text"
                  class="form-control text-uppercase"
                  placeholder="Nhập mã giảm giá"
                  :disabled="isApplyingPromo"
                />
                <button
                  v-if="!appliedPromo"
                  type="button"
                  class="btn btn-outline-primary"
                  :disabled="isApplyingPromo"
                  @click="handleApplyPromo()"
                >
                  {{ isApplyingPromo ? "..." : "Áp dụng" }}
                </button>
                <button
                  v-else
                  type="button"
                  class="btn btn-outline-danger"
                  @click="handleRemovePromo"
                >
                  Gỡ mã
                </button>
              </div>
              <div v-if="promoError" class="text-danger small mt-1">{{ promoError }}</div>
              <div v-if="appliedPromo" class="text-success small mt-1">
                Đã áp dụng <strong>{{ appliedPromo.promotion.code }}</strong>:
                {{ appliedPromo.promotion.name }}
              </div>

              <div v-if="availablePromotions.length > 0 && !appliedPromo" class="mt-2">
                <div class="text-muted small mb-1">Mã khả dụng:</div>
                <div class="d-flex flex-wrap gap-1">
                  <button
                    v-for="p in availablePromotions"
                    :key="p.id"
                    type="button"
                    class="btn btn-light border btn-sm py-0 px-2"
                    @click="handleApplyPromo(p.code)"
                  >
                    {{ p.code }}
                  </button>
                </div>
              </div>
            </div>

            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted">Tổng số lượng</span>
              <span>{{ totalItems }} sản phẩm</span>
            </div>
            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted">Tạm tính</span>
              <span>{{ formatCurrency(totalPrice) }}</span>
            </div>
            <div v-if="discountAmount > 0" class="d-flex justify-content-between mb-2 text-success">
              <span>Giảm giá</span>
              <span>-{{ formatCurrency(discountAmount) }}</span>
            </div>
            <div class="d-flex justify-content-between mb-2">
              <span class="text-muted">Phí vận chuyển</span>
              <span class="text-success">Miễn phí</span>
            </div>
            <hr />
            <div class="d-flex justify-content-between align-items-center mb-4">
              <span class="fw-bold">Tổng thanh toán</span>
              <span class="fs-5 fw-bold text-primary">
                {{ formatCurrency(finalTotalPrice) }}
              </span>
            </div>

            <button
              type="button"
              class="btn btn-primary w-100 py-2 fw-semibold mb-2"
              :disabled="isSubmitting"
              @click="handleCheckout"
            >
              {{
                isSubmitting
                  ? "Đang tạo đơn hàng..."
                  : isAuthenticated
                    ? "Thanh toán qua SePay (VietQR)"
                    : "Đăng nhập để thanh toán"
              }}
            </button>
            <router-link to="/" class="btn btn-outline-secondary w-100">
              Tiếp tục mua sắm
            </router-link>
          </div>
        </div>
      </div>
    </div>

    <div v-if="isAuthenticated" class="card border-0 shadow-sm mt-4">
      <div class="card-body p-4 d-flex flex-wrap justify-content-between align-items-center gap-2">
        <div>
          <h5 class="fw-bold mb-1">Theo dõi đơn hàng &amp; trạng thái</h5>
          <p class="text-muted small mb-0">
            Xem lịch sử đơn hàng, thanh toán lại, hủy đơn hoặc mua lại nhanh chóng.
          </p>
        </div>
        <router-link to="/my-orders" class="btn btn-outline-primary btn-sm">
          Xem đơn hàng của tôi
        </router-link>
      </div>
    </div>
  </div>
</template>
