<script setup>
import { onMounted, ref } from "vue";
import { formatCurrency } from "../composables/useCart.js";
import { usePromotions } from "../composables/usePromotions.js";

const {
  promotions,
  isLoading,
  isSaving,
  errorMessage,
  successMessage,
  clearMessages,
  fetchPromotions,
  createPromotion,
  updatePromotion,
  deletePromotion,
} = usePromotions();

const editingId = ref(null);

const createEmptyForm = () => ({
  code: "",
  name: "",
  description: "",
  discountType: "percent",
  discountValue: 10,
  maxDiscount: 50000,
  minOrderAmount: 0,
  startDate: "",
  endDate: "",
  usageLimit: "",
  active: true,
});

const form = ref(createEmptyForm());

function resetForm() {
  editingId.value = null;
  form.value = createEmptyForm();
}

function handleEdit(promo) {
  clearMessages();
  editingId.value = promo.id;
  form.value = {
    code: promo.code || "",
    name: promo.name || "",
    description: promo.description || "",
    discountType: promo.discountType || "percent",
    discountValue: Number(promo.discountValue || 0),
    maxDiscount: Number(promo.maxDiscount || 0),
    minOrderAmount: Number(promo.minOrderAmount || 0),
    startDate: promo.startDate ? String(promo.startDate).slice(0, 10) : "",
    endDate: promo.endDate ? String(promo.endDate).slice(0, 10) : "",
    usageLimit: promo.usageLimit ?? "",
    active: Boolean(promo.active),
  };
}

async function handleSubmit() {
  const payload = {
    ...form.value,
    code: form.value.code.trim().toUpperCase(),
    usageLimit:
      form.value.usageLimit === "" || form.value.usageLimit === null
        ? null
        : Number(form.value.usageLimit),
  };

  try {
    if (editingId.value) {
      await updatePromotion(editingId.value, payload);
    } else {
      await createPromotion(payload);
    }
    resetForm();
  } catch {
    // errorMessage xử lý trong usePromotions
  }
}

async function handleToggleActive(promo) {
  try {
    await updatePromotion(promo.id, { active: !promo.active });
  } catch {
    // errorMessage xử lý trong usePromotions
  }
}

async function handleDelete(promo) {
  if (!confirm(`Bạn có chắc muốn xóa mã khuyến mãi "${promo.code}"?`)) return;
  try {
    await deletePromotion(promo.id);
    if (editingId.value === promo.id) {
      resetForm();
    }
  } catch {
    // errorMessage xử lý trong usePromotions
  }
}

onMounted(() => {
  fetchPromotions().catch(() => {});
});
</script>

<template>
  <div class="py-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h2 class="fw-bold mb-1">Quản lý khuyến mãi (Admin)</h2>
        <p class="text-muted mb-0">
          Tạo, chỉnh sửa, bật/tắt và theo dõi lượt sử dụng mã giảm giá qua API
        </p>
      </div>
      <button
        type="button"
        class="btn btn-outline-primary btn-sm"
        :disabled="isLoading"
        @click="fetchPromotions"
      >
        {{ isLoading ? "Đang tải..." : "Làm mới" }}
      </button>
    </div>

    <div v-if="errorMessage" class="alert alert-danger py-2" role="alert">
      {{ errorMessage }}
    </div>
    <div v-if="successMessage" class="alert alert-success py-2" role="alert">
      {{ successMessage }}
    </div>

    <div class="row g-4">
      <div class="col-lg-4">
        <div class="card border-0 shadow-sm">
          <div class="card-body">
            <h5 class="fw-bold mb-3">
              {{ editingId ? "Cập nhật mã khuyến mãi" : "Thêm mã khuyến mãi" }}
            </h5>

            <form @submit.prevent="handleSubmit">
              <div class="mb-2">
                <label class="form-label small fw-semibold">Mã code *</label>
                <input
                  v-model.trim="form.code"
                  type="text"
                  class="form-control form-control-sm text-uppercase"
                  placeholder="VD: SALE20"
                  required
                />
              </div>

              <div class="mb-2">
                <label class="form-label small fw-semibold">Tên chương trình *</label>
                <input
                  v-model.trim="form.name"
                  type="text"
                  class="form-control form-control-sm"
                  placeholder="VD: Giảm 20% đơn từ 50k"
                  required
                />
              </div>

              <div class="row g-2 mb-2">
                <div class="col-6">
                  <label class="form-label small fw-semibold">Loại giảm</label>
                  <select v-model="form.discountType" class="form-select form-select-sm">
                    <option value="percent">Phần trăm (%)</option>
                    <option value="fixed">Số tiền (₫)</option>
                  </select>
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold">Giá trị *</label>
                  <input
                    v-model.number="form.discountValue"
                    type="number"
                    class="form-control form-control-sm"
                    min="1"
                    required
                  />
                </div>
              </div>

              <div class="row g-2 mb-2">
                <div class="col-6">
                  <label class="form-label small fw-semibold">Giảm tối đa (₫)</label>
                  <input
                    v-model.number="form.maxDiscount"
                    type="number"
                    class="form-control form-control-sm"
                    min="0"
                    :disabled="form.discountType === 'fixed'"
                  />
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold">Đơn tối thiểu (₫)</label>
                  <input
                    v-model.number="form.minOrderAmount"
                    type="number"
                    class="form-control form-control-sm"
                    min="0"
                  />
                </div>
              </div>

              <div class="row g-2 mb-2">
                <div class="col-6">
                  <label class="form-label small fw-semibold">Từ ngày</label>
                  <input
                    v-model="form.startDate"
                    type="date"
                    class="form-control form-control-sm"
                  />
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold">Đến ngày</label>
                  <input
                    v-model="form.endDate"
                    type="date"
                    class="form-control form-control-sm"
                  />
                </div>
              </div>

              <div class="mb-2">
                <label class="form-label small fw-semibold">Giới hạn lượt dùng</label>
                <input
                  v-model="form.usageLimit"
                  type="number"
                  class="form-control form-control-sm"
                  min="1"
                  placeholder="Để trống = không giới hạn"
                />
              </div>

              <div class="mb-3">
                <label class="form-label small fw-semibold">Mô tả</label>
                <textarea
                  v-model.trim="form.description"
                  class="form-control form-control-sm"
                  rows="2"
                ></textarea>
              </div>

              <div class="form-check form-switch mb-3">
                <input
                  id="promo-active"
                  v-model="form.active"
                  class="form-check-input"
                  type="checkbox"
                />
                <label class="form-check-label small" for="promo-active">
                  Đang kích hoạt
                </label>
              </div>

              <div class="d-flex gap-2">
                <button
                  type="submit"
                  class="btn btn-primary btn-sm flex-fill"
                  :disabled="isSaving"
                >
                  {{ isSaving ? "Đang lưu..." : editingId ? "Lưu thay đổi" : "Tạo mã" }}
                </button>
                <button
                  v-if="editingId"
                  type="button"
                  class="btn btn-outline-secondary btn-sm"
                  @click="resetForm"
                >
                  Hủy
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div class="col-lg-8">
        <div class="card border-0 shadow-sm">
          <div class="table-responsive">
            <table class="table align-middle mb-0">
              <thead class="table-light">
                <tr>
                  <th>Mã / Tên</th>
                  <th>Mức giảm</th>
                  <th>Điều kiện & Hạn</th>
                  <th>Lượt dùng</th>
                  <th>Trạng thái</th>
                  <th class="text-end">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="promotions.length === 0">
                  <td colspan="6" class="text-center text-muted py-4">
                    Chưa có mã khuyến mãi nào.
                  </td>
                </tr>
                <tr v-for="promo in promotions" :key="promo.id">
                  <td>
                    <div class="fw-bold text-primary">{{ promo.code }}</div>
                    <div class="small fw-medium">{{ promo.name }}</div>
                  </td>
                  <td class="small">
                    <span v-if="promo.discountType === 'percent'">
                      Giảm {{ promo.discountValue }}%
                      <span v-if="promo.maxDiscount > 0" class="d-block text-muted">
                        Tối đa {{ formatCurrency(promo.maxDiscount) }}
                      </span>
                    </span>
                    <span v-else>
                      Giảm {{ formatCurrency(promo.discountValue) }}
                    </span>
                  </td>
                  <td class="small">
                    <div>Đơn tối thiểu: {{ formatCurrency(promo.minOrderAmount) }}</div>
                    <div class="text-muted">
                      {{ promo.startDate || "..." }} → {{ promo.endDate || "Không hạn" }}
                    </div>
                  </td>
                  <td class="small">
                    {{ promo.usedCount || 0 }} /
                    {{ promo.usageLimit ?? "∞" }}
                  </td>
                  <td>
                    <button
                      type="button"
                      class="btn btn-sm"
                      :class="promo.active ? 'btn-success' : 'btn-outline-secondary'"
                      @click="handleToggleActive(promo)"
                    >
                      {{ promo.active ? "Đang bật" : "Đang tắt" }}
                    </button>
                  </td>
                  <td class="text-end text-nowrap">
                    <button
                      type="button"
                      class="btn btn-outline-warning btn-sm me-1"
                      @click="handleEdit(promo)"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      class="btn btn-outline-danger btn-sm"
                      @click="handleDelete(promo)"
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
    </div>
  </div>
</template>

