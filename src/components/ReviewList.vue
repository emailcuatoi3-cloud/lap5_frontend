<script setup>
import { onMounted, computed, watch } from "vue";
import { useReviewStore } from "../stores/reviewStore.js";
import ReviewItem from "./ReviewItem.vue";

const props = defineProps({
  productId: {
    type: String,
    default: "",
  },
  showProductBadge: {
    type: Boolean,
    default: true,
  },
});

const reviewStore = useReviewStore();

const FILTER_OPTIONS = [
  { value: "all", label: "Tất cả" },
  { value: 5, label: "5 sao" },
  { value: 4, label: "4 sao" },
  { value: 3, label: "3 sao" },
  { value: "low", label: "1–2 sao" },
];

const SORT_OPTIONS = [
  { value: "newest", label: "Mới nhất" },
  { value: "oldest", label: "Cũ nhất" },
  { value: "highest", label: "Sao cao → thấp" },
  { value: "lowest", label: "Sao thấp → cao" },
];

const roundedAverageStars = computed(() => Math.round(reviewStore.averageRating));
const formattedAverage = computed(() => reviewStore.averageRating.toFixed(1));

onMounted(() => {
  reviewStore.fetchReviews(props.productId);
});

watch(
  () => props.productId,
  (nextId) => {
    reviewStore.resetFilters();
    reviewStore.fetchReviews(nextId);
  },
);
</script>

<template>
  <section id="reviews-section" class="reviews-card">
    <!-- Header thống kê tổng quan -->
    <div class="summary-header">
      <div>
        <div class="title-row">
          <h2 class="section-title">Đánh giá từ khách hàng</h2>
          <span class="total-badge">{{ reviewStore.totalReviews }}</span>
        </div>
        <p class="section-subtitle">
          Phản hồi thực tế từ người dùng đã trải nghiệm sản phẩm
        </p>
      </div>

      <!-- Điểm trung bình -->
      <div class="average-box">
        <span class="average-score">{{ formattedAverage }}</span>
        <div>
          <div class="average-stars" :aria-label="`Trung bình ${formattedAverage} trên 5 sao`">
            <svg
              v-for="star in 5"
              :key="star"
              class="avg-star-icon"
              :class="star <= roundedAverageStars ? 'star-filled' : 'star-empty'"
              viewBox="0 0 24 24"
            >
              <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
            </svg>
          </div>
          <span class="average-count">Dựa trên {{ reviewStore.totalReviews }} đánh giá</span>
        </div>
      </div>
    </div>

    <!-- Khu vực lọc & tìm kiếm -->
    <div class="filter-section">
      <!-- Tìm kiếm & sắp xếp -->
      <div class="filter-controls-row">
        <div class="search-box">
          <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            :value="reviewStore.searchQuery"
            type="text"
            class="search-input"
            placeholder="Tìm theo tên, tiêu đề, nhận xét..."
            aria-label="Tìm kiếm đánh giá"
            @input="reviewStore.setSearchQuery($event.target.value)"
          />
          <button
            v-if="reviewStore.searchQuery"
            type="button"
            class="search-clear"
            aria-label="Xóa từ khóa tìm kiếm"
            @click="reviewStore.setSearchQuery('')"
          >
            ×
          </button>
        </div>

        <select
          :value="reviewStore.sortBy"
          class="sort-select"
          aria-label="Sắp xếp đánh giá"
          @change="reviewStore.setSortBy($event.target.value)"
        >
          <option v-for="opt in SORT_OPTIONS" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </div>

      <!-- Lọc theo số sao -->
      <div class="filter-group" role="group" aria-label="Lọc đánh giá theo số sao">
        <button
          v-for="option in FILTER_OPTIONS"
          :key="option.value"
          type="button"
          class="filter-btn"
          :class="{ 'is-active': reviewStore.selectedFilter === option.value }"
          @click="reviewStore.setFilter(option.value)"
        >
          <span>{{ option.label }}</span>
          <span class="filter-count">{{ reviewStore.filterCounts[option.value] ?? 0 }}</span>
        </button>
      </div>

      <!-- Lọc theo thẻ ưu điểm -->
      <div v-if="reviewStore.availableTags.length > 0" class="tag-filter-row" role="group" aria-label="Lọc theo thẻ ưu điểm">
        <span class="tag-filter-label">Thẻ:</span>
        <button
          type="button"
          class="tag-filter-btn"
          :class="{ 'is-active': reviewStore.selectedTag === '' }"
          @click="reviewStore.setTagFilter('')"
        >
          Tất cả thẻ
        </button>
        <button
          v-for="tag in reviewStore.availableTags"
          :key="tag"
          type="button"
          class="tag-filter-btn"
          :class="{ 'is-active': reviewStore.selectedTag === tag }"
          @click="reviewStore.setTagFilter(tag)"
        >
          {{ tag }}
        </button>
      </div>

      <!-- Tóm tắt kết quả lọc + đặt lại -->
      <div v-if="reviewStore.totalReviews > 0" class="filter-summary-row">
        <span class="filter-result-text">
          Hiển thị <strong>{{ reviewStore.filteredReviews.length }}</strong> / {{ reviewStore.totalReviews }} đánh giá
        </span>
        <button
          v-if="reviewStore.hasActiveFilter"
          type="button"
          class="clear-filters-btn"
          @click="reviewStore.resetFilters()"
        >
          Xóa bộ lọc
        </button>
      </div>
    </div>

    <!-- Thông báo lỗi API -->
    <div v-if="reviewStore.error" class="api-error" role="alert">
      <span>{{ reviewStore.error }}</span>
      <button type="button" class="retry-btn" @click="reviewStore.fetchReviews(props.productId)">
        Thử lại
      </button>
    </div>

    <!-- Trạng thái đang tải -->
    <div v-if="reviewStore.isLoading" class="loading-box">
      <div class="loading-spinner" aria-hidden="true"></div>
      <p class="loading-text">Đang tải danh sách đánh giá...</p>
    </div>

    <!-- Danh sách thẻ đánh giá hoặc trạng thái trống -->
    <div v-else class="reviews-list">
      <div v-if="reviewStore.filteredReviews.length === 0" class="empty-state">
        <p class="empty-title">
          {{
            reviewStore.totalReviews === 0
              ? "Chưa có đánh giá nào cho sản phẩm này"
              : "Không tìm thấy đánh giá phù hợp với bộ lọc"
          }}
        </p>
        <p class="empty-desc">
          {{
            reviewStore.totalReviews === 0
              ? "Hãy là người đầu tiên gửi đánh giá ở biểu mẫu bên cạnh."
              : "Hãy thử đổi từ khóa, chọn mức sao khác hoặc xóa bộ lọc để xem toàn bộ."
          }}
        </p>
        <button
          v-if="reviewStore.hasActiveFilter"
          type="button"
          class="reset-filter-btn"
          @click="reviewStore.resetFilters()"
        >
          Xem tất cả đánh giá
        </button>
      </div>

      <TransitionGroup v-else name="review-fade" tag="div" class="reviews-stack">
        <ReviewItem
          v-for="item in reviewStore.filteredReviews"
          :key="item.id"
          :review="item"
          :is-deleting="reviewStore.deletingId === item.id"
          :show-product-badge="props.showProductBadge"
          @delete="reviewStore.deleteReview"
        />
      </TransitionGroup>
    </div>
  </section>
</template>

<style scoped>
.reviews-card {
  background: #ffffff;
  border-radius: 1.25rem;
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 12px 24px -8px rgba(15, 23, 42, 0.08);
  padding: 1.5rem;
}

.summary-header {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 1.125rem;
  border-bottom: 1px solid #f1f5f9;
}

@media (min-width: 640px) {
  .summary-header {
    flex-direction: row;
    align-items: center;
  }
}

.title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.section-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  color: #0f172a;
}

.total-badge {
  padding: 0.125rem 0.6rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 700;
  background: #f1f5f9;
  color: #334155;
}

.section-subtitle {
  margin: 0.2rem 0 0;
  font-size: 0.78rem;
  color: #64748b;
}

.average-box {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: #f8fafc;
  padding: 0.6rem 0.95rem;
  border-radius: 0.9rem;
  border: 1px solid #f1f5f9;
  align-self: flex-start;
}

.average-score {
  font-size: 1.5rem;
  font-weight: 700;
  color: #0f172a;
  line-height: 1;
}

.average-stars {
  display: flex;
  align-items: center;
  gap: 0.125rem;
}

.avg-star-icon {
  width: 0.875rem;
  height: 0.875rem;
  fill: currentColor;
}

.star-filled { color: #fbbf24; }
.star-empty { color: #e2e8f0; }

.average-count {
  display: block;
  margin-top: 0.15rem;
  font-size: 0.7rem;
  color: #64748b;
}

.filter-section {
  padding: 1rem 0;
  border-bottom: 1px solid #f1f5f9;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.filter-controls-row {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

@media (min-width: 540px) {
  .filter-controls-row {
    flex-direction: row;
    align-items: center;
  }
}

.search-box {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 0.75rem;
  width: 0.95rem;
  height: 0.95rem;
  color: #94a3b8;
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding: 0.5rem 2rem 0.5rem 2.2rem;
  border-radius: 0.75rem;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  font-size: 0.8125rem;
  color: #0f172a;
}

.search-input:focus {
  background: #ffffff;
  outline: none;
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14);
}

.search-clear {
  position: absolute;
  right: 0.5rem;
  width: 1.35rem;
  height: 1.35rem;
  border: none;
  border-radius: 9999px;
  background: #e2e8f0;
  color: #475569;
  cursor: pointer;
  line-height: 1;
}

.sort-select {
  padding: 0.5rem 0.75rem;
  border-radius: 0.75rem;
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  font-size: 0.8125rem;
  font-weight: 500;
  color: #334155;
  cursor: pointer;
}

.filter-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.filter-btn {
  padding: 0.35rem 0.7rem;
  border-radius: 0.7rem;
  border: none;
  font-size: 0.75rem;
  font-weight: 500;
  background: #f1f5f9;
  color: #475569;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}

.filter-btn.is-active {
  background: #0f172a;
  color: #ffffff;
  font-weight: 600;
}

.filter-count {
  padding: 0.05rem 0.35rem;
  border-radius: 9999px;
  font-size: 0.68rem;
  background: rgba(15, 23, 42, 0.08);
}

.filter-btn.is-active .filter-count {
  background: rgba(255, 255, 255, 0.2);
}

.tag-filter-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.tag-filter-label {
  font-size: 0.75rem;
  font-weight: 600;
  color: #64748b;
}

.tag-filter-btn {
  padding: 0.22rem 0.6rem;
  border-radius: 0.6rem;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #475569;
  font-size: 0.7rem;
  font-weight: 500;
  cursor: pointer;
}

.tag-filter-btn.is-active {
  background: #eff6ff;
  color: #1d4ed8;
  border-color: #bfdbfe;
  font-weight: 600;
}

.filter-summary-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.75rem;
  color: #64748b;
}

.clear-filters-btn {
  background: transparent;
  border: none;
  font-size: 0.75rem;
  font-weight: 600;
  color: #2563eb;
  cursor: pointer;
}

.api-error {
  margin-top: 1rem;
  padding: 0.8rem 1rem;
  border-radius: 0.9rem;
  background: #fff1f2;
  border: 1px solid #fecdd3;
  color: #be123c;
  font-size: 0.8125rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.retry-btn {
  background: #be123c;
  color: #ffffff;
  border: none;
  padding: 0.35rem 0.75rem;
  border-radius: 0.6rem;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.loading-box {
  padding: 2rem 1rem;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.loading-spinner {
  width: 1.75rem;
  height: 1.75rem;
  border: 3px solid #e2e8f0;
  border-top-color: #2563eb;
  border-radius: 9999px;
  animation: spin 0.8s linear infinite;
}

.loading-text {
  margin: 0;
  font-size: 0.875rem;
  color: #64748b;
}

.reviews-list {
  margin-top: 1.15rem;
}

.reviews-stack {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.empty-state {
  padding: 2.25rem 1rem;
  text-align: center;
  border-radius: 1rem;
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
}

.empty-title {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 600;
  color: #475569;
}

.empty-desc {
  margin: 0.25rem 0 0;
  font-size: 0.75rem;
  color: #94a3b8;
}

.reset-filter-btn {
  margin-top: 0.85rem;
  padding: 0.4rem 0.85rem;
  border-radius: 0.7rem;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #0f172a;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}

.review-fade-enter-active,
.review-fade-leave-active {
  transition: all 0.25s ease;
}

.review-fade-enter-from,
.review-fade-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
