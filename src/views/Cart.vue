<script setup>
import { storeToRefs } from "pinia";
import { useCartStore, formatCurrency } from "../stores/cart.js";

const cartStore = useCartStore();
const { items, totalItems, totalPrice } = storeToRefs(cartStore);
const { updateQuantity, removeFromCart, clearCart } = cartStore;

// Đặt hàng đơn giản
const checkout = () => {
  alert(`Đặt hàng thành công! Tổng tiền: ${formatCurrency(totalPrice.value)}`);
  clearCart();
};
</script>

<template>
  <div class="py-4">
    <!-- Tiêu đề -->
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h2 class="fw-bold mb-1">Giỏ hàng của bạn</h2>
        <span class="text-muted small">
          Đang có <strong class="text-primary">{{ totalItems }}</strong> sản phẩm trong giỏ
        </span>
      </div>

      <button
        v-if="items.length > 0"
        class="btn btn-outline-danger btn-sm rounded-pill px-3"
        @click="clearCart"
      >
        Xóa tất cả
      </button>
    </div>

    <!-- Khi giỏ hàng trống -->
    <div v-if="items.length === 0" class="card border-0 shadow-sm rounded-4 text-center py-5">
      <div class="card-body">
        <div class="fs-1 mb-2">🛒</div>
        <h4 class="fw-bold mb-2">Giỏ hàng đang trống</h4>
        <p class="text-muted mb-4">Hãy chọn thêm sản phẩm yêu thích để thêm vào giỏ nhé!</p>
        <router-link to="/" class="btn btn-primary rounded-pill px-4 py-2 fw-semibold">
          Khám phá sản phẩm ngay
        </router-link>
      </div>
    </div>

    <!-- Khi có sản phẩm -->
    <div v-else class="row g-4">
      <!-- Cột trái: Danh sách sản phẩm -->
      <div class="col-lg-8">
        <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0">
              <thead class="table-light">
                <tr>
                  <th class="ps-4 py-3">Sản phẩm</th>
                  <th class="py-3">Đơn giá</th>
                  <th class="text-center py-3">Số lượng</th>
                  <th class="text-end py-3">Thành tiền</th>
                  <th class="text-end pe-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in items" :key="item.id">
                  <td class="ps-4 py-3">
                    <div class="d-flex align-items-center gap-3">
                      <img
                        :src="item.hinh_anh"
                        :alt="item.ten"
                        width="64"
                        height="64"
                        class="rounded-3 border object-fit-cover"
                      />
                      <div>
                        <router-link
                          :to="`/product/${item.id}`"
                          class="fw-semibold text-dark text-decoration-none d-block"
                        >
                          {{ item.ten }}
                        </router-link>
                        <small class="text-muted">Kho còn: {{ item.ton_kho }}</small>
                      </div>
                    </div>
                  </td>

                  <td class="text-nowrap">{{ formatCurrency(item.gia) }}</td>

                  <td>
                    <div class="d-flex justify-content-center align-items-center gap-2">
                      <button
                        class="btn btn-sm btn-light border rounded-circle qty-btn"
                        @click="updateQuantity(item.id, item.quantity - 1)"
                      >
                        -
                      </button>
                      <span class="fw-semibold px-1">{{ item.quantity }}</span>
                      <button
                        class="btn btn-sm btn-light border rounded-circle qty-btn"
                        @click="updateQuantity(item.id, item.quantity + 1)"
                      >
                        +
                      </button>
                    </div>
                  </td>

                  <td class="text-end fw-bold text-primary text-nowrap">
                    {{ formatCurrency(item.gia * item.quantity) }}
                  </td>

                  <td class="text-end pe-4">
                    <button
                      class="btn btn-sm btn-outline-danger rounded-pill px-3"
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

      <!-- Cột phải: Tóm tắt đơn hàng -->
      <div class="col-lg-4">
        <div class="card border-0 shadow-sm rounded-4 p-4">
          <h5 class="fw-bold mb-3">Tóm tắt đơn hàng</h5>

          <div class="d-flex justify-content-between mb-2">
            <span class="text-muted">Số lượng</span>
            <span class="fw-semibold">{{ totalItems }} sản phẩm</span>
          </div>

          <div class="d-flex justify-content-between mb-2">
            <span class="text-muted">Phí vận chuyển</span>
            <span class="text-success fw-semibold">Miễn phí</span>
          </div>

          <hr class="my-3" />

          <div class="d-flex justify-content-between align-items-center mb-4">
            <span class="fw-bold">Tổng thanh toán</span>
            <span class="fs-4 fw-bold text-primary">{{ formatCurrency(totalPrice) }}</span>
          </div>

          <button
            class="btn btn-primary w-100 py-2 rounded-pill fw-semibold mb-2 shadow-sm"
            @click="checkout"
          >
            Đặt hàng ngay
          </button>

          <router-link to="/" class="btn btn-outline-secondary w-100 rounded-pill">
            Tiếp tục mua sắm
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.qty-btn {
  width: 28px;
  height: 28px;
  padding: 0;
  line-height: 1;
}
</style>
