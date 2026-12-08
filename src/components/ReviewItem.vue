<script setup>
import { ref, computed } from "vue";

const props = defineProps({
  review: {
    type: Object,
    required: true,
  },
  isDeleting: {
    type: Boolean,
    default: false,
  },
  showProductBadge: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits(["delete"]);

const confirmingDelete = ref(false);

const AVATAR_PALETTES = [
  "avatar-blue",
  "avatar-emerald",
  "avatar-violet",
  "avatar-amber",
  "avatar-rose",
  "avatar-cyan",
];

const initials = computed(() => {
  const name = (props.review.author || "KH").trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
});

const avatarTone = computed(() => {
  const name = props.review.author || "";
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
});

const formattedDate = computed(() => {
  if (!props.review.createdAt) return "Vừa xong";
  const date = new Date(props.review.createdAt);
  if (Number.isNaN(date.getTime())) return "Vừa xong";

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMs >= 0) {
    if (diffMins < 1) return "Vừa xong";
    if (diffMins < 60) return `${diffMins} phút trước`;
    if (diffHours < 24) return `${diffHours} giờ trước`;
    if (diffDays <= 7) return `${diffDays} ngày trước`;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
});

function confirmDelete() {
  confirmingDelete.value = false;
  emit("delete", props.review.id);
}
</script>

<template>
  <article class="review-item">
    <div class="review-item-header">
      <div class="author-meta">
        <div class="avatar-badge" :class="avatarTone">
          {{ initials }}
        </div>
        <div>
          <div class="author-row">
            <h3 class="author-name">{{ review.author }}</h3>
            <span class="verified-pill">
              <svg class="verified-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              Đã mua hàng
            </span>
            <router-link
              v-if="showProductBadge && review.productId && review.productName"
              :to="`/product/${review.productId}`"
              class="product-pill"
            >
              {{ review.productName }}
            </router-link>
          </div>
          <div class="rating-time-row">
            <div class="stars-row" :aria-label="`${review.rating} trên 5 sao`">
              <svg
                v-for="star in 5"
                :key="star"
                class="star-icon"
                :class="star <= Number(review.rating) ? 'star-filled' : 'star-empty'"
                viewBox="0 0 24 24"
              >
                <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
              </svg>
            </div>
            <span class="dot-sep">•</span>
            <time :datetime="review.createdAt" class="review-time">
              {{ formattedDate }}
            </time>
          </div>
        </div>
      </div>

      <!-- Thao tác xóa 2 bước -->
      <div class="delete-actions">
        <template v-if="!confirmingDelete">
          <button
            type="button"
            class="delete-trigger"
            title="Xóa đánh giá"
            :disabled="isDeleting"
            @click="confirmingDelete = true"
          >
            <svg class="trash-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
            <span>{{ isDeleting ? "Đang xóa..." : "Xóa" }}</span>
          </button>
        </template>
        <template v-else>
          <div class="confirm-group">
            <button
              type="button"
              class="confirm-btn confirm-yes"
              :disabled="isDeleting"
              @click="confirmDelete"
            >
              Xác nhận
            </button>
            <button
              type="button"
              class="confirm-btn confirm-no"
              :disabled="isDeleting"
              @click="confirmingDelete = false"
            >
              Hủy
            </button>
          </div>
        </template>
      </div>
    </div>

    <div class="review-body">
      <h4 v-if="review.title" class="review-title">{{ review.title }}</h4>
      <p class="review-comment">{{ review.comment }}</p>
    </div>

    <div v-if="review.tags && review.tags.length > 0" class="review-tags">
      <span v-for="tag in review.tags" :key="tag" class="review-tag-pill">
        {{ tag }}
      </span>
    </div>
  </article>
</template>

<style scoped>
.review-item {
  padding: 1rem 1.2rem;
  border-radius: 1rem;
  background: rgba(248, 250, 252, 0.85);
  border: 1px solid rgba(226, 232, 240, 0.85);
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.review-item:hover {
  background: #f8fafc;
  border-color: #cbd5e1;
}

.review-item-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.author-meta {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.avatar-badge {
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 0.75rem;
  border: 1px solid transparent;
  font-weight: 700;
  font-size: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.avatar-blue { background: #dbeafe; color: #1d4ed8; border-color: #bfdbfe; }
.avatar-emerald { background: #d1fae5; color: #047857; border-color: #a7f3d0; }
.avatar-violet { background: #ede9fe; color: #6d28d9; border-color: #ddd6fe; }
.avatar-amber { background: #fef3c7; color: #b45309; border-color: #fde68a; }
.avatar-rose { background: #ffe4e6; color: #be123c; border-color: #fecdd3; }
.avatar-cyan { background: #cffafe; color: #0e7490; border-color: #a5f3fc; }

.author-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.author-name {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 700;
  color: #0f172a;
}

.verified-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.1rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.65rem;
  font-weight: 600;
  background: #ecfdf5;
  color: #047857;
  border: 1px solid rgba(167, 243, 208, 0.85);
}

.verified-icon {
  width: 0.625rem;
  height: 0.625rem;
}

.product-pill {
  padding: 0.1rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.65rem;
  font-weight: 600;
  background: #f1f5f9;
  color: #334155;
  text-decoration: none;
}

.product-pill:hover {
  background: #e2e8f0;
  color: #0f172a;
}

.rating-time-row {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-top: 0.2rem;
}

.stars-row {
  display: flex;
  align-items: center;
  gap: 0.1rem;
}

.star-icon {
  width: 0.875rem;
  height: 0.875rem;
  fill: currentColor;
}

.star-filled { color: #fbbf24; }
.star-empty { color: #e2e8f0; }

.dot-sep {
  color: #cbd5e1;
  font-size: 0.75rem;
}

.review-time {
  font-size: 0.75rem;
  color: #94a3b8;
}

.delete-actions {
  flex-shrink: 0;
}

.delete-trigger {
  background: transparent;
  border: 1px solid transparent;
  color: #94a3b8;
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.25rem 0.5rem;
  border-radius: 0.5rem;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  cursor: pointer;
}

.delete-trigger:hover:not(:disabled) {
  color: #e11d48;
  background: #fff1f2;
  border-color: #fecdd3;
}

.trash-icon {
  width: 0.8125rem;
  height: 0.8125rem;
}

.confirm-group {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.confirm-btn {
  border: none;
  padding: 0.25rem 0.55rem;
  border-radius: 0.5rem;
  font-size: 0.7rem;
  font-weight: 600;
  cursor: pointer;
}

.confirm-yes {
  background: #e11d48;
  color: #ffffff;
}

.confirm-no {
  background: #e2e8f0;
  color: #334155;
}

.review-body {
  margin-top: 0.7rem;
}

.review-title {
  margin: 0 0 0.25rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: #1e293b;
}

.review-comment {
  margin: 0;
  font-size: 0.875rem;
  color: #475569;
  line-height: 1.55;
  white-space: pre-line;
}

.review-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.7rem;
}

.review-tag-pill {
  padding: 0.125rem 0.6rem;
  border-radius: 0.5rem;
  font-size: 0.7rem;
  font-weight: 500;
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #dbeafe;
}
</style>
