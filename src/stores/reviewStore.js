import { defineStore } from "pinia";
import apiService from "../api/api.js";

const DEFAULT_PRODUCT = {
  id: "",
  ten: "Tất cả sản phẩm cửa hàng",
  mo_ta: "Đánh giá thực tế từ khách hàng đã mua sắm tại cửa hàng",
  hinh_anh: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=200&q=80",
};

export const useReviewStore = defineStore("review", {
  state: () => ({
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
  }),

  getters: {
    totalReviews: (state) => state.reviews.length,

    averageRating: (state) => {
      if (state.reviews.length === 0) return 0;
      const sum = state.reviews.reduce((total, item) => total + (Number(item.rating) || 0), 0);
      return Number((sum / state.reviews.length).toFixed(1));
    },

    filterCounts: (state) => {
      const counts = { all: state.reviews.length, 5: 0, 4: 0, 3: 0, low: 0 };
      for (const review of state.reviews) {
        const rating = Number(review.rating);
        if (rating === 5) counts[5] += 1;
        else if (rating === 4) counts[4] += 1;
        else if (rating === 3) counts[3] += 1;
        else if (rating >= 1 && rating <= 2) counts.low += 1;
      }
      return counts;
    },

    availableTags: (state) => {
      const set = new Set();
      for (const review of state.reviews) {
        if (Array.isArray(review.tags)) {
          for (const tag of review.tags) {
            if (tag) set.add(tag);
          }
        }
      }
      return Array.from(set);
    },

    hasActiveFilter: (state) =>
      state.selectedFilter !== "all" ||
      state.selectedTag !== "" ||
      state.searchQuery.trim() !== "" ||
      state.sortBy !== "newest",

    filteredReviews: (state) => {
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
    },
  },

  actions: {
    setFilter(filter) {
      this.selectedFilter = filter;
    },

    setTagFilter(tag) {
      this.selectedTag = this.selectedTag === tag ? "" : tag;
    },

    setSearchQuery(query) {
      this.searchQuery = query;
    },

    setSortBy(sortBy) {
      this.sortBy = sortBy;
    },

    resetFilters() {
      this.selectedFilter = "all";
      this.selectedTag = "";
      this.searchQuery = "";
      this.sortBy = "newest";
    },

    setProductContext(product) {
      if (product && product.id) {
        this.activeProductId = String(product.id);
        this.product = {
          id: String(product.id),
          ten: product.ten || product.name || `Sản phẩm #${product.id}`,
          mo_ta: product.mo_ta || product.variant || "",
          hinh_anh: product.hinh_anh || product.image || DEFAULT_PRODUCT.hinh_anh,
        };
      } else {
        this.activeProductId = "";
        this.product = { ...DEFAULT_PRODUCT };
      }
    },

    async fetchProducts() {
      try {
        const res = await apiService.get("/products");
        const list = Array.isArray(res.data) ? res.data : res.data?.data;
        this.products = Array.isArray(list) ? list : [];
      } catch {
        this.products = [];
      }
    },

    async fetchReviews(productId = this.activeProductId) {
      this.isLoading = true;
      this.error = null;
      const normalizedId = String(productId || "").trim();
      this.activeProductId = normalizedId;

      try {
        const url = normalizedId
          ? `/api/reviews?productId=${encodeURIComponent(normalizedId)}`
          : "/api/reviews";
        const res = await apiService.get(url);
        const list = res.data?.data;
        this.reviews = Array.isArray(list) ? list : [];
      } catch (err) {
        this.error =
          err?.response?.data?.error ||
          "Không thể tải danh sách đánh giá. Hãy kiểm tra server backend (cổng 3005).";
        console.error("Lỗi tải đánh giá:", err);
      } finally {
        this.isLoading = false;
      }
    },

    async addReview(reviewData) {
      this.isSubmitting = true;
      this.error = null;

      const targetProductId = String(reviewData.productId ?? this.activeProductId ?? "").trim();
      const matchedProduct = this.products.find((p) => String(p.id) === targetProductId);
      const targetProductName =
        reviewData.productName ||
        (targetProductId && String(this.product.id) === targetProductId ? this.product.ten : "") ||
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
        this.reviews = [created, ...this.reviews];
        this.resetFilters();
        return created;
      } catch (err) {
        this.error =
          err?.response?.data?.error ||
          "Không thể gửi đánh giá lên máy chủ. Vui lòng thử lại.";
        console.error("Lỗi gửi đánh giá:", err);
        return null;
      } finally {
        this.isSubmitting = false;
      }
    },

    async deleteReview(id) {
      this.deletingId = id;
      this.error = null;
      try {
        await apiService.delete(`/api/reviews/${encodeURIComponent(id)}`);
        this.reviews = this.reviews.filter((item) => item.id !== id);
        return true;
      } catch (err) {
        this.error =
          err?.response?.data?.error || "Không thể xóa đánh giá. Vui lòng thử lại.";
        console.error("Lỗi xóa đánh giá:", err);
        return false;
      } finally {
        this.deletingId = null;
      }
    },
  },
});
