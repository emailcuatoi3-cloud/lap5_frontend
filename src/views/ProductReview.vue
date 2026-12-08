<script setup>
import { ref, onMounted } from "vue";
import { useReviewStore } from "../stores/reviewStore.js";
import ReviewForm from "../components/ReviewForm.vue";
import ReviewList from "../components/ReviewList.vue";

const reviewStore = useReviewStore();
const selectedProductFilter = ref("");

onMounted(async () => {
  reviewStore.setProductContext(null);
  await reviewStore.fetchProducts();
});

function handleProductFilterChange() {
  const id = selectedProductFilter.value;
  if (!id) {
    reviewStore.setProductContext(null);
  } else {
    const found = reviewStore.products.find((p) => String(p.id) === String(id));
    reviewStore.setProductContext(found || null);
  }
}

function scrollToReviews() {
  if (window.innerWidth >= 992) return;
  const section = document.getElementById("reviews-section");
  section?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
</script>

<template>
  <div class="product-review-page">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <h2 class="fw-bold mb-1">Đánh giá từ khách hàng</h2>
        <p class="text-muted small mb-0">
          Chia sẻ trải nghiệm mua sắm và xem đánh giá thực tế của khách hàng khác
        </p>
      </div>

      <div v-if="reviewStore.products.length > 0" class="d-flex align-items-center gap-2">
        <label for="filter-by-product" class="small text-muted fw-semibold text-nowrap">
          Lọc sản phẩm:
        </label>
        <select
          id="filter-by-product"
          v-model="selectedProductFilter"
          class="form-select form-select-sm"
          style="min-width: 220px"
          @change="handleProductFilterChange"
        >
          <option value="">Tất cả sản phẩm</option>
          <option v-for="p in reviewStore.products" :key="p.id" :value="String(p.id)">
            {{ p.ten }}
          </option>
        </select>
      </div>
    </div>

    <div class="product-review-grid">
      <div class="review-form-col">
        <ReviewForm :show-product-selector="true" @submitted="scrollToReviews" />
      </div>
      <div class="review-list-col">
        <ReviewList :product-id="selectedProductFilter" :show-product-badge="!selectedProductFilter" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.product-review-page {
  padding: 0.75rem 0 2.5rem;
}

.product-review-grid {
  width: 100%;
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
  align-items: start;
}

@media (min-width: 992px) {
  .product-review-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    gap: 1.75rem;
  }

  .review-form-col {
    position: sticky;
    top: 1.25rem;
  }
}
</style>
