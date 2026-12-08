<script setup>
import { useRoute } from "vue-router";
import { ref, computed, onMounted, watch } from "vue";
import apiService from "../api/api.js";
import { useCartStore, formatCurrency } from "../stores/cart.js";
import { useReviewStore } from "../stores/reviewStore.js";
import ReviewForm from "../components/ReviewForm.vue";
import ReviewList from "../components/ReviewList.vue";

const route = useRoute();
const productId = computed(() => String(route.params.id || ""));
const cartStore = useCartStore();
const reviewStore = useReviewStore();

const quantity = ref(1);
const cartFeedback = ref(null);
const productDetails = ref(null);

const handleAddToCart = () => {
  if (!productDetails.value) return;
  cartFeedback.value = cartStore.addToCart(productDetails.value, quantity.value);
};

const fetchProductDetails = async () => {
  if (!productId.value) return;
  try {
    const response = await apiService.get(`products/${encodeURIComponent(productId.value)}`);
    productDetails.value = response.data;
    reviewStore.setProductContext(response.data);
  } catch (error) {
    console.error("Error fetching product details:", error);
  }
};

function scrollToReviews() {
  if (window.innerWidth >= 992) return;
  const section = document.getElementById("reviews-section");
  section?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

onMounted(() => {
  fetchProductDetails();
});

watch(productId, () => {
  quantity.value = 1;
  cartFeedback.value = null;
  fetchProductDetails();
});
</script>

<template>
  <div class="py-3 pb-5">
    <p class="text-muted small mb-2">Mã sản phẩm: <strong>{{ productId }}</strong></p>
    <div v-if="productDetails" class="card border-0 shadow-sm p-4 my-3">
      <div class="row g-4 align-items-center">
        <div class="col-md-5 text-center">
          <img :src="productDetails.hinh_anh" alt="Product Image" class="img-fluid rounded" />
        </div>
        <div class="col-md-7">
          <h2 class="fw-bold">{{ productDetails.ten }}</h2>
          <p class="text-muted">{{ productDetails.mo_ta }}</p>
          <p class="fs-4 fw-bold text-primary mb-2">{{ formatCurrency(productDetails.gia) }}</p>
          <p class="mb-3">Tồn kho: <strong>{{ productDetails.ton_kho }}</strong></p>

          <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
            <input
              v-model.number="quantity"
              type="number"
              class="form-control"
              style="width: 90px"
              min="1"
              :max="productDetails.ton_kho"
              :disabled="productDetails.ton_kho <= 0"
            />
            <button
              type="button"
              class="btn btn-primary px-4"
              :disabled="productDetails.ton_kho <= 0"
              @click="handleAddToCart"
            >
              {{ productDetails.ton_kho > 0 ? "Thêm vào giỏ" : "Hết hàng" }}
            </button>
          </div>

          <div
            v-if="cartFeedback"
            class="alert py-2 d-flex justify-content-between align-items-center"
            :class="cartFeedback.ok ? 'alert-success' : 'alert-warning'"
            role="alert"
          >
            <span>{{ cartFeedback.message }}</span>
            <router-link v-if="cartFeedback.ok" to="/cart" class="btn btn-sm btn-success">
              Xem giỏ hàng
            </router-link>
          </div>
        </div>
      </div>
    </div>

    <!-- Khu vực đánh giá sản phẩm theo luồng lab7 -->
    <div v-if="productDetails" class="detail-review-grid mt-4">
      <div class="detail-review-form">
        <ReviewForm :product="productDetails" @submitted="scrollToReviews" />
      </div>
      <div class="detail-review-list">
        <ReviewList :product-id="productId" :show-product-badge="false" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-review-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
  align-items: start;
}

@media (min-width: 992px) {
  .detail-review-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    gap: 1.75rem;
  }

  .detail-review-form {
    position: sticky;
    top: 1.25rem;
  }
}
</style>
