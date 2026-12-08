<script setup>
import { ref, computed, watch } from "vue";
import { useReviewStore } from "../stores/reviewStore.js";
import { useAuth } from "../composables/useAuth.js";

const props = defineProps({
  product: {
    type: Object,
    default: null,
  },
  showProductSelector: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["submitted"]);

const reviewStore = useReviewStore();
const { user } = useAuth();

const TAG_OPTIONS = [
  "Chất lượng tốt",
  "Giao hàng nhanh",
  "Đóng gói cẩn thận",
  "Thiết kế đẹp",
  "Đúng mô tả",
  "Đáng tiền",
];

const RATING_LABELS = {
  1: { text: "1 sao — Rất tệ", tone: "tone-rose" },
  2: { text: "2 sao — Chưa hài lòng", tone: "tone-orange" },
  3: { text: "3 sao — Bình thường", tone: "tone-amber" },
  4: { text: "4 sao — Hài lòng", tone: "tone-emerald" },
  5: { text: "5 sao — Tuyệt vời", tone: "tone-blue" },
};

const FALLBACK_IMAGE = "https://placehold.co/120x120/f1f5f9/0f172a?text=SHOP";

const rating = ref(0);
const hoveredRating = ref(0);
const selectedTags = ref([]);
const author = ref(user.value?.name || "");
const title = ref("");
const comment = ref("");
const selectedProductId = ref(props.product?.id ? String(props.product.id) : "");

const errorMessage = ref("");
const fieldErrors = ref({
  rating: false,
  author: false,
  comment: false,
});
const showSuccess = ref(false);

const authorInputRef = ref(null);
const commentInputRef = ref(null);

watch(
  () => user.value?.name,
  (nextName) => {
    if (nextName && !author.value.trim()) {
      author.value = nextName;
    }
  },
);

watch(
  () => props.product?.id,
  (nextId) => {
    selectedProductId.value = nextId ? String(nextId) : "";
  },
);

watch(
  () => reviewStore.activeProductId,
  (nextId) => {
    if (!props.product?.id) {
      selectedProductId.value = nextId || "";
    }
  },
);

const headerProduct = computed(() => {
  if (props.product) {
    return {
      ten: props.product.ten || props.product.name || "Sản phẩm",
      mo_ta: props.product.mo_ta || props.product.variant || "",
      hinh_anh: props.product.hinh_anh || props.product.image || FALLBACK_IMAGE,
    };
  }
  if (selectedProductId.value) {
    const found = reviewStore.products.find(
      (p) => String(p.id) === String(selectedProductId.value),
    );
    if (found) return found;
  }
  return reviewStore.product;
});

const displayRating = computed(() => hoveredRating.value || rating.value);

const ratingMeta = computed(() => {
  const val = displayRating.value;
  if (val > 0 && RATING_LABELS[val]) {
    return RATING_LABELS[val];
  }
  return { text: "Chạm vào ngôi sao để chọn mức đánh giá", tone: "tone-muted" };
});

const commentLength = computed(() => comment.value.trim().length);

function onImageError(event) {
  if (event.target.src !== FALLBACK_IMAGE) {
    event.target.src = FALLBACK_IMAGE;
  }
}

function selectStar(star) {
  rating.value = star;
  fieldErrors.value.rating = false;
  if (errorMessage.value) errorMessage.value = "";
}

function toggleTag(tag) {
  if (selectedTags.value.includes(tag)) {
    selectedTags.value = selectedTags.value.filter((item) => item !== tag);
  } else {
    selectedTags.value = [...selectedTags.value, tag];
  }
}

function clearFieldError(field) {
  fieldErrors.value[field] = false;
  if (errorMessage.value) errorMessage.value = "";
}

function resetForm() {
  rating.value = 0;
  hoveredRating.value = 0;
  selectedTags.value = [];
  author.value = user.value?.name || "";
  title.value = "";
  comment.value = "";
  fieldErrors.value = { rating: false, author: false, comment: false };
}

function validateForm() {
  const missingRating = rating.value === 0;
  const missingAuthor = !author.value.trim();
  const shortComment = comment.value.trim().length < 10;

  fieldErrors.value = {
    rating: missingRating,
    author: missingAuthor,
    comment: shortComment,
  };

  if (missingRating) {
    errorMessage.value = "Vui lòng chọn số sao đánh giá (từ 1 đến 5 sao).";
    return false;
  }
  if (missingAuthor) {
    errorMessage.value = "Vui lòng nhập họ và tên hiển thị của bạn.";
    authorInputRef.value?.focus();
    return false;
  }
  if (shortComment) {
    errorMessage.value = "Nội dung nhận xét phải có ít nhất 10 ký tự.";
    commentInputRef.value?.focus();
    return false;
  }

  errorMessage.value = "";
  return true;
}

async function handleSubmit() {
  showSuccess.value = false;
  if (!validateForm()) return;

  const targetId = props.product?.id
    ? String(props.product.id)
    : selectedProductId.value;
  const matched = reviewStore.products.find((p) => String(p.id) === String(targetId));

  const created = await reviewStore.addReview({
    productId: targetId || null,
    productName: props.product?.ten || matched?.ten || "",
    author: author.value,
    rating: rating.value,
    tags: selectedTags.value,
    title: title.value,
    comment: comment.value,
  });

  if (created) {
    resetForm();
    showSuccess.value = true;
    emit("submitted", created);
  } else {
    errorMessage.value = reviewStore.error || "Gửi đánh giá thất bại. Vui lòng thử lại.";
  }
}
</script>

<template>
  <section class="review-card">
    <!-- Thông tin tóm tắt sản phẩm -->
    <div class="product-header">
      <img
        :src="headerProduct.hinh_anh || FALLBACK_IMAGE"
        :alt="headerProduct.ten"
        class="product-thumb"
        @error="onImageError"
      />
      <div class="product-info">
        <span class="product-kicker">Đánh giá sản phẩm</span>
        <h2 class="product-title">{{ headerProduct.ten }}</h2>
        <p v-if="headerProduct.mo_ta" class="product-variant">
          {{ headerProduct.mo_ta }}
        </p>
      </div>
    </div>

    <!-- Thông báo lỗi validation / API -->
    <div v-if="errorMessage" class="alert-banner alert-error" role="alert">
      <svg class="alert-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
      <span>{{ errorMessage }}</span>
    </div>

    <!-- Thông báo gửi thành công -->
    <div v-if="showSuccess" class="alert-banner alert-success" role="status">
      <div class="alert-success-body">
        <svg class="alert-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
        <span>Cảm ơn bạn! Đánh giá đã được gửi và hiển thị trong danh sách.</span>
      </div>
      <button
        type="button"
        class="alert-close"
        aria-label="Đóng thông báo"
        @click="showSuccess = false"
      >
        ×
      </button>
    </div>

    <!-- Form nhập liệu -->
    <form class="review-form" novalidate @submit.prevent="handleSubmit">
      <!-- Chọn sản phẩm (trên trang /reviews tổng hợp) -->
      <div v-if="showProductSelector && reviewStore.products.length > 0" class="field-block">
        <label for="review-product-select" class="field-label">
          Sản phẩm đánh giá <span class="optional-mark">(tùy chọn)</span>
        </label>
        <select
          id="review-product-select"
          v-model="selectedProductId"
          class="field-input"
        >
          <option value="">Đánh giá chung cửa hàng</option>
          <option v-for="p in reviewStore.products" :key="p.id" :value="String(p.id)">
            {{ p.ten }}
          </option>
        </select>
      </div>

      <!-- Chọn 1-5 sao -->
      <div class="rating-box" :class="{ 'rating-box--error': fieldErrors.rating }">
        <span class="rating-title">
          Mức độ hài lòng của bạn <span class="required-mark">*</span>
        </span>
        <div
          class="star-group"
          role="radiogroup"
          aria-label="Đánh giá sao"
          @mouseleave="hoveredRating = 0"
        >
          <button
            v-for="star in 5"
            :key="star"
            type="button"
            class="star-btn"
            :class="{ 'is-active': star <= displayRating }"
            :aria-label="`${star} sao`"
            :aria-checked="rating === star"
            role="radio"
            @mouseenter="hoveredRating = star"
            @click="selectStar(star)"
          >
            <svg class="star-svg" viewBox="0 0 24 24">
              <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
            </svg>
          </button>
        </div>
        <p class="rating-label" :class="ratingMeta.tone">
          {{ ratingMeta.text }}
        </p>
      </div>

      <!-- Thẻ ưu điểm nhanh -->
      <div class="field-block">
        <label class="field-label">
          Điểm bạn thích nhất <span class="optional-mark">(tùy chọn)</span>
        </label>
        <div class="tag-list">
          <button
            v-for="tag in TAG_OPTIONS"
            :key="tag"
            type="button"
            class="tag-pill"
            :class="{ 'is-selected': selectedTags.includes(tag) }"
            @click="toggleTag(tag)"
          >
            {{ tag }}
          </button>
        </div>
      </div>

      <!-- Tên hiển thị & Tiêu đề -->
      <div class="field-grid">
        <div class="field-block">
          <label for="reviewer-name" class="field-label">
            Họ và tên của bạn <span class="required-mark">*</span>
          </label>
          <input
            id="reviewer-name"
            ref="authorInputRef"
            v-model="author"
            type="text"
            placeholder="Ví dụ: Nguyễn Minh Khoa"
            class="field-input"
            :class="{ 'is-invalid': fieldErrors.author }"
            @input="clearFieldError('author')"
          />
        </div>

        <div class="field-block">
          <label for="review-title" class="field-label">
            Tiêu đề ngắn gọn <span class="optional-mark">(tùy chọn)</span>
          </label>
          <input
            id="review-title"
            v-model="title"
            type="text"
            placeholder="Tóm tắt trải nghiệm..."
            class="field-input"
          />
        </div>
      </div>

      <!-- Nội dung nhận xét -->
      <div class="field-block">
        <div class="field-label-row">
          <label for="review-comment" class="field-label">
            Nhận xét chi tiết <span class="required-mark">*</span>
          </label>
          <span class="char-counter" :class="{ 'is-valid': commentLength >= 10 }">
            {{ commentLength }}/10 ký tự tối thiểu
          </span>
        </div>
        <textarea
          id="review-comment"
          ref="commentInputRef"
          v-model="comment"
          rows="3"
          placeholder="Chia sẻ cảm nhận thực tế về chất lượng sản phẩm, giao hàng hoặc độ hoàn thiện..."
          class="field-input field-textarea"
          :class="{ 'is-invalid': fieldErrors.comment }"
          @input="clearFieldError('comment')"
        ></textarea>
      </div>

      <!-- Nút gửi đánh giá -->
      <button
        type="submit"
        class="submit-btn"
        :disabled="reviewStore.isSubmitting"
      >
        <span v-if="reviewStore.isSubmitting" class="btn-spinner" aria-hidden="true"></span>
        <span>{{ reviewStore.isSubmitting ? "Đang gửi đánh giá..." : "Gửi đánh giá" }}</span>
      </button>
    </form>
  </section>
</template>

<style scoped>
.review-card {
  background: #ffffff;
  border-radius: 1.25rem;
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 12px 24px -8px rgba(15, 23, 42, 0.08);
  padding: 1.5rem;
}

.product-header {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  padding-bottom: 1.125rem;
  border-bottom: 1px solid #f1f5f9;
}

.product-thumb {
  width: 3.5rem;
  height: 3.5rem;
  border-radius: 0.875rem;
  object-fit: cover;
  background: #f1f5f9;
  flex-shrink: 0;
  border: 1px solid rgba(226, 232, 240, 0.8);
}

.product-kicker {
  display: block;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #2563eb;
}

.product-title {
  font-size: 1.05rem;
  font-weight: 700;
  color: #0f172a;
  line-height: 1.35;
  margin: 0.15rem 0 0;
}

.product-variant {
  font-size: 0.78rem;
  color: #64748b;
  margin: 0.2rem 0 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.alert-banner {
  margin-top: 1rem;
  padding: 0.75rem 1rem;
  border-radius: 0.875rem;
  font-size: 0.8125rem;
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.alert-error {
  background: #fff1f2;
  border: 1px solid #fecdd3;
  color: #be123c;
}

.alert-success {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  justify-content: space-between;
}

.alert-success-body {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.alert-icon {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

.alert-close {
  background: transparent;
  border: none;
  color: #059669;
  font-size: 1.15rem;
  line-height: 1;
  padding: 0.15rem 0.35rem;
  border-radius: 0.375rem;
  cursor: pointer;
}

.review-form {
  margin-top: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}

.rating-box {
  background: #f8fafc;
  border: 1px solid #f1f5f9;
  border-radius: 1rem;
  padding: 1rem;
  text-align: center;
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.rating-box--error {
  border-color: #fda4af;
  background: rgba(255, 241, 242, 0.5);
}

.rating-title {
  display: block;
  font-size: 0.78rem;
  font-weight: 600;
  color: #64748b;
  margin-bottom: 0.4rem;
}

.required-mark {
  color: #f43f5e;
}

.optional-mark {
  color: #94a3b8;
  font-weight: 400;
}

.star-group {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
}

.star-btn {
  background: transparent;
  border: none;
  padding: 0.3rem;
  border-radius: 0.625rem;
  color: #cbd5e1;
  cursor: pointer;
  transition: transform 0.15s ease, color 0.15s ease;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.star-btn:hover {
  transform: scale(1.12);
}

.star-btn.is-active {
  color: #fbbf24;
}

.star-svg {
  width: 2rem;
  height: 2rem;
  fill: currentColor;
}

.rating-label {
  margin: 0.45rem 0 0;
  font-size: 0.78rem;
  font-weight: 600;
  min-height: 1rem;
}

.tone-muted { color: #94a3b8; }
.tone-rose { color: #e11d48; }
.tone-orange { color: #ea580c; }
.tone-amber { color: #d97706; }
.tone-emerald { color: #059669; }
.tone-blue { color: #2563eb; }

.field-block {
  display: flex;
  flex-direction: column;
}

.field-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.35rem;
}

.field-label-row .field-label {
  margin-bottom: 0;
}

.field-label {
  display: block;
  font-size: 0.78rem;
  font-weight: 600;
  color: #334155;
  margin-bottom: 0.35rem;
}

.char-counter {
  font-size: 0.72rem;
  font-weight: 500;
  color: #94a3b8;
}

.char-counter.is-valid {
  color: #059669;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.tag-pill {
  padding: 0.35rem 0.75rem;
  border-radius: 0.75rem;
  font-size: 0.76rem;
  font-weight: 500;
  background: #f1f5f9;
  color: #475569;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease;
}

.tag-pill:hover {
  background: #e2e8f0;
}

.tag-pill.is-selected {
  background: #eff6ff;
  color: #1d4ed8;
  border-color: #bfdbfe;
  font-weight: 600;
}

.field-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.875rem;
}

@media (min-width: 640px) {
  .field-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.field-input {
  width: 100%;
  padding: 0.6rem 0.9rem;
  border-radius: 0.75rem;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  font-size: 0.875rem;
  color: #0f172a;
  transition: all 0.15s ease;
}

.field-input:focus {
  background: #ffffff;
  outline: none;
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
}

.field-input.is-invalid {
  border-color: #f43f5e;
  background: #fff1f2;
}

.field-textarea {
  resize: vertical;
  min-height: 5.5rem;
}

.submit-btn {
  width: 100%;
  padding: 0.8rem 1.5rem;
  border-radius: 0.9rem;
  border: none;
  background: #0f172a;
  color: #ffffff;
  font-weight: 600;
  font-size: 0.875rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  transition: all 0.15s ease;
}

.submit-btn:hover:not(:disabled) {
  background: #2563eb;
}

.submit-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.btn-spinner {
  width: 1rem;
  height: 1rem;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #ffffff;
  border-radius: 9999px;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
