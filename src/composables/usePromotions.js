import { ref } from "vue";
import apiService from "../api/api.js";

const promotions = ref([]);
const availablePromotions = ref([]);
const isLoading = ref(false);
const isSaving = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

export function usePromotions() {
  function clearMessages() {
    errorMessage.value = "";
    successMessage.value = "";
  }

  async function fetchPromotions() {
    isLoading.value = true;
    errorMessage.value = "";
    try {
      const response = await apiService.get("/api/promotions");
      promotions.value = Array.isArray(response.data?.data) ? response.data.data : [];
      return promotions.value;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể tải danh sách khuyến mãi";
      throw err;
    } finally {
      isLoading.value = false;
    }
  }

  async function fetchAvailablePromotions() {
    try {
      const response = await apiService.get("/api/promotions/available");
      availablePromotions.value = Array.isArray(response.data?.data)
        ? response.data.data
        : [];
      return availablePromotions.value;
    } catch {
      availablePromotions.value = [];
      return [];
    }
  }

  async function createPromotion(payload) {
    isSaving.value = true;
    clearMessages();
    try {
      const response = await apiService.post("/api/promotions", payload);
      const created = response.data?.data;
      if (created) {
        promotions.value.unshift(created);
      }
      successMessage.value = `Đã tạo mã khuyến mãi ${created?.code || ""}.`;
      return created;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể tạo mã khuyến mãi";
      throw err;
    } finally {
      isSaving.value = false;
    }
  }

  async function updatePromotion(id, payload) {
    isSaving.value = true;
    clearMessages();
    try {
      const response = await apiService.put(
        `/api/promotions/${encodeURIComponent(id)}`,
        payload
      );
      const updated = response.data?.data;
      if (updated) {
        const idx = promotions.value.findIndex((p) => p.id === id);
        if (idx !== -1) promotions.value[idx] = updated;
      }
      successMessage.value = `Đã cập nhật mã khuyến mãi ${updated?.code || ""}.`;
      return updated;
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể cập nhật mã khuyến mãi";
      throw err;
    } finally {
      isSaving.value = false;
    }
  }

  async function deletePromotion(id) {
    clearMessages();
    try {
      await apiService.delete(`/api/promotions/${encodeURIComponent(id)}`);
      promotions.value = promotions.value.filter((p) => p.id !== id);
      successMessage.value = "Đã xóa mã khuyến mãi.";
    } catch (err) {
      errorMessage.value =
        err?.response?.data?.error || err?.message || "Không thể xóa mã khuyến mãi";
      throw err;
    }
  }

  async function applyPromotion(code, amount) {
    const response = await apiService.post("/api/promotions/apply", { code, amount });
    return response.data?.data;
  }

  return {
    promotions,
    availablePromotions,
    isLoading,
    isSaving,
    errorMessage,
    successMessage,
    clearMessages,
    fetchPromotions,
    fetchAvailablePromotions,
    createPromotion,
    updatePromotion,
    deletePromotion,
    applyPromotion,
  };
}

