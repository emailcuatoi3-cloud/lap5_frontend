import { computed, reactive } from "vue";
import apiService from "../api/api.js";

const DEFAULT_PRODUCT = {
  id: "",
  ten: "Tất cả sản phẩm cửa hàng",
  mo_ta: "Đánh giá thực tế từ khách hàng đã mua sắm tại cửa hàng",
  hinh_anh: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200&q=80",
};

const state = reactive({
  product: { ...DEFAULT_PRODUCT },
  products: [],
  activeProductId: "",
  reviews: [],
  selectedFilter: "all", // 'all', 5, 4, 3, 'low'
  selectedTag: "",
  searchQuery: "",
  sortBy: "newest", // 'newest', 'oldest', 'highest', 'lowest'
  isLoading: false,
  isSubmitting: false,
  deletingId: null,
  error: null,
});

const totalReviews = computed(() => state.reviews.length);

const averageRating = computed(() => {
  if (state.reviews.length === 0) return 0;
  const sum = state.reviews.reduce((total, item) => total + (Number(item.rating) || 0), 0);
  return Number((sum / state.reviews.length).toFixed(1));
});

const filterCounts = computed(() => {
  const counts = { all: state.reviews.length, 5: 0, 4: 0, 3: 0, low: 0 };
  for (const review of state.reviews) {
    const rating = Number(review.rating);
    if (rating === 5) counts[5] += 1;
    else if (rating === 4) counts[4] += 1;
    else if (rating === 3) counts[3] += 1;
    else if (rating >= 1 && rating <= 2) counts.low += 1;
  }
  return counts;
});

const availableTags = computed(() => {
  const set = new Set();
  for (const review of state.reviews) {
    if (Array.isArray(review.tags)) {
      for (const tag of review.tags) {
        if (tag) set.add(tag);
      }
    }
  }
  return Array.from(set);
});

const hasActiveFilter = computed(
  () =>
    state.selectedFilter !== "all" ||
    state.selectedTag !== "" ||
    state.searchQuery.trim() !== "" ||
    state.sortBy !== "newest",
);

const filteredReviews = computed(() => {
  const filter = state.selectedFilter;
  const tag = state.selectedTag;
  const query = state.searchQuery.trim().toLowerCase();

  const list = state.reviews.filter((review) => {
    const rating = Number(review.rating);
    if (filter === "low") {
      if (rating < 1 || rating > 2) return false;
    } else if (filter !== "all" && rating !== Number(filter)) {
      return false;
    }

    if (tag && (!Array.isArray(review.tags) || !review.tags.includes(tag))) {
      return false;
    }

    if (query) {
      const haystack = `${review.author || ""} ${review.title || ""} ${review.comment || ""} ${review.productName || ""}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  return [...list].sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    const ratingA = Number(a.rating) || 0;
    const ratingB = Number(b.rating) || 0;

    if (state.sortBy === "oldest") return timeA - timeB;
    if (state.sortBy === "highest") return ratingB - ratingA || timeB - timeA;
    if (state.sortBy === "lowest") return ratingA - ratingB || timeB - timeA;
    return timeB - timeA;
  });
});

function setFilter(filter) {
  state.selectedFilter = filter;
}

function setTagFilter(tag) {
  state.selectedTag = state.selectedTag === tag ? "" : tag;
}

function setSearchQuery(query) {
  state.searchQuery = query;
}

function setSortBy(sortBy) {
  state.sortBy = sortBy;
}

function resetFilters() {
  state.selectedFilter = "all";
  state.selectedTag = "";
  state.searchQuery = "";
  state.sortBy = "newest";
}

function setProductContext(product) {
  if (product && product.id) {
    state.activeProductId = String(product.id);
    state.product = {
      id: String(product.id),
      ten: product.ten || product.name || `Sản phẩm #${product.id}`,
      mo_ta: product.mo_ta || product.variant || "",
      hinh_anh: product.hinh_anh || product.image || DEFAULT_PRODUCT.hinh_anh,
    };
  } else {
    state.activeProductId = "";
    state.product = { ...DEFAULT_PRODUCT };
  }
}

async function fetchProducts() {
  try {
    const res = await apiService.get("/products");
    const list = Array.isArray(res.data) ? res.data : res.data?.data;
    state.products = Array.isArray(list) ? list : [];
  } catch {
    state.products = [];
  }
}

async function fetchReviews(productId = state.activeProductId) {
  state.isLoading = true;
  state.error = null;
  const normalizedId = String(productId || "").trim();
  state.activeProductId = normalizedId;

  try {
    const url = normalizedId
      ? `/api/reviews?productId=${encodeURIComponent(normalizedId)}`
      : "/api/reviews";
    const res = await apiService.get(url);
    const list = res.data?.data;
    state.reviews = Array.isArray(list) ? list : [];
  } catch (err) {
    state.error =
      err?.response?.data?.error ||
      "Không thể tải danh sách đánh giá. Hãy kiểm tra server backend (cổng 3005).";
    console.error("Lỗi tải đánh giá:", err);
  } finally {
    state.isLoading = false;
  }
}

async function addReview(reviewData) {
  state.isSubmitting = true;
  state.error = null;

  const targetProductId = String(reviewData.productId ?? state.activeProductId ?? "").trim();
  const matchedProduct = state.products.find((p) => String(p.id) === targetProductId);
  const targetProductName =
    reviewData.productName ||
    (targetProductId && String(state.product.id) === targetProductId ? state.product.ten : "") ||
    matchedProduct?.ten ||
    "";

  const payload = {
    productId: targetProductId || null,
    productName: targetProductName,
    author: String(reviewData.author || "").trim(),
    rating: Number(reviewData.rating),
    tags: Array.isArray(reviewData.tags) ? [...reviewData.tags] : [],
    title: reviewData.title ? String(reviewData.title).trim() : "",
    comment: String(reviewData.comment || "").trim(),
  };

  try {
    const response = await apiService.post("/api/reviews", payload);
    const created = response.data?.data;
    if (!created) {
      throw new Error("Phản hồi tạo đánh giá không hợp lệ");
    }
    state.reviews = [created, ...state.reviews];
    resetFilters();
    return created;
  } catch (err) {
    state.error =
      err?.response?.data?.error ||
      "Không thể gửi đánh giá lên máy chủ. Vui lòng thử lại.";
    console.error("Lỗi gửi đánh giá:", err);
    return null;
  } finally {
    state.isSubmitting = false;
  }
}

async function deleteReview(id) {
  state.deletingId = id;
  state.error = null;
  try {
    await apiService.delete(`/api/reviews/${encodeURIComponent(id)}`);
    state.reviews = state.reviews.filter((item) => item.id !== id);
    return true;
  } catch (err) {
    state.error =
      err?.response?.data?.error || "Không thể xóa đánh giá. Vui lòng thử lại.";
    console.error("Lỗi xóa đánh giá:", err);
    return false;
  } finally {
    state.deletingId = null;
  }
}

const reviewStore = reactive({
  get product() {
    return state.product;
  },
  get products() {
    return state.products;
  },
  get activeProductId() {
    return state.activeProductId;
  },
  get reviews() {
    return state.reviews;
  },
  get selectedFilter() {
    return state.selectedFilter;
  },
  get selectedTag() {
    return state.selectedTag;
  },
  get searchQuery() {
    return state.searchQuery;
  },
  get sortBy() {
    return state.sortBy;
  },
  get isLoading() {
    return state.isLoading;
  },
  get isSubmitting() {
    return state.isSubmitting;
  },
  get deletingId() {
    return state.deletingId;
  },
  get error() {
    return state.error;
  },
  totalReviews,
  averageRating,
  filterCounts,
  availableTags,
  hasActiveFilter,
  filteredReviews,
  setFilter,
  setTagFilter,
  setSearchQuery,
  setSortBy,
  resetFilters,
  setProductContext,
  fetchProducts,
  fetchReviews,
  addReview,
  deleteReview,
});

export function useReviews() {
  return reviewStore;
}
