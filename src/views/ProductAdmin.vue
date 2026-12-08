<script setup>
import { ref, computed, onMounted } from "vue";
import apiService from "../api/api.js";
import { formatCurrency } from "../composables/useCart.js";
import AdminLayout from "../components/AdminLayout.vue";

const products = ref([]);
const isLoading = ref(false);
const isSaving = ref(false);
const errorMessage = ref("");
const successMessage = ref("");
const searchKeyword = ref("");
const editingId = ref(null);

const form = ref({
  ten: "",
  danh_muc: "",
  gia: 0,
  ton_kho: 0,
  hinh_anh: "",
  mo_ta: "",
});

const filteredProducts = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase();
  if (!kw) return products.value;
  return products.value.filter(
    (p) =>
      String(p.ten || "").toLowerCase().includes(kw) ||
      String(p.danh_muc || "").toLowerCase().includes(kw)
  );
});

const resetForm = () => {
  editingId.value = null;
  form.value = {
    ten: "",
    danh_muc: "",
    gia: 0,
    ton_kho: 0,
    hinh_anh: "",
    mo_ta: "",
  };
};

const fetchProducts = async () => {
  isLoading.value = true;
  errorMessage.value = "";
  try {
    const res = await apiService.get("products");
    const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
    products.value = list;
  } catch (err) {
    errorMessage.value =
      err.response?.data?.error || err.message || "Không thể tải danh sách sản phẩm";
  } finally {
    isLoading.value = false;
  }
};

const startEdit = (product) => {
  editingId.value = product.id;
  errorMessage.value = "";
  successMessage.value = "";
  form.value = {
    ten: product.ten || "",
    danh_muc: product.danh_muc || "",
    gia: Number(product.gia || 0),
    ton_kho: Number(product.ton_kho || 0),
    hinh_anh: product.hinh_anh || "",
    mo_ta: product.mo_ta || "",
  };
  window.scrollTo({ top: 0, behavior: "smooth" });
};

const handleSubmit = async () => {
  errorMessage.value = "";
  successMessage.value = "";

  if (!form.value.ten.trim()) {
    errorMessage.value = "Vui lòng nhập tên sản phẩm";
    return;
  }

  const payload = {
    ten: form.value.ten.trim(),
    danh_muc: form.value.danh_muc.trim() || "Khác",
    gia: Math.max(0, Number(form.value.gia) || 0),
    ton_kho: Math.max(0, Math.floor(Number(form.value.ton_kho) || 0)),
    hinh_anh:
      form.value.hinh_anh.trim() ||
      "https://placehold.co/400x400?text=Product",
    mo_ta: form.value.mo_ta.trim(),
  };

  isSaving.value = true;
  try {
    if (editingId.value) {
      await apiService.put(`products/${editingId.value}`, payload);
      successMessage.value = "Cập nhật sản phẩm thành công!";
    } else {
      await apiService.post("products", payload);
      successMessage.value = "Thêm sản phẩm mới thành công!";
    }
    resetForm();
    await fetchProducts();
  } catch (err) {
    errorMessage.value =
      err.response?.data?.error || err.message || "Lưu sản phẩm thất bại";
  } finally {
    isSaving.value = false;
  }
};

const handleDelete = async (product) => {
  if (!confirm(`Bạn có chắc muốn xóa sản phẩm "${product.ten}"?`)) return;

  errorMessage.value = "";
  successMessage.value = "";
  try {
    await apiService.delete(`products/${product.id}`);
    successMessage.value = "Đã xóa sản phẩm!";
    if (editingId.value === product.id) {
      resetForm();
    }
    await fetchProducts();
  } catch (err) {
    errorMessage.value =
      err.response?.data?.error || err.message || "Xóa sản phẩm thất bại";
  }
};

onMounted(fetchProducts);
</script>

<template>
  <AdminLayout
    title="Quản lý sản phẩm"
    subtitle="Thêm, sửa, xóa sản phẩm trong cửa hàng"
  >
  <div>
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h2 class="fw-bold mb-1">Quản lý sản phẩm</h2>
        <p class="text-muted mb-0">Thêm, sửa, xóa sản phẩm trong cửa hàng</p>
      </div>
      <span class="badge bg-primary fs-6">{{ products.length }} sản phẩm</span>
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
          <div class="card-body p-4">
            <h5 class="fw-bold mb-3">
              {{ editingId ? "Chỉnh sửa sản phẩm" : "Thêm sản phẩm mới" }}
            </h5>
            <form @submit.prevent="handleSubmit">
              <div class="mb-3">
                <label class="form-label fw-semibold">Tên sản phẩm *</label>
                <input
                  v-model="form.ten"
                  type="text"
                  class="form-control"
                  placeholder="Ví dụ: Áo thun polo"
                  required
                />
              </div>

              <div class="mb-3">
                <label class="form-label fw-semibold">Danh mục</label>
                <input
                  v-model="form.danh_muc"
                  type="text"
                  class="form-control"
                  placeholder="Ví dụ: Thời trang"
                />
              </div>

              <div class="row g-2 mb-3">
                <div class="col-6">
                  <label class="form-label fw-semibold">Giá (VND)</label>
                  <input
                    v-model.number="form.gia"
                    type="number"
                    min="0"
                    class="form-control"
                  />
                </div>
                <div class="col-6">
                  <label class="form-label fw-semibold">Tồn kho</label>
                  <input
                    v-model.number="form.ton_kho"
                    type="number"
                    min="0"
                    class="form-control"
                  />
                </div>
              </div>

              <div class="mb-3">
                <label class="form-label fw-semibold">Link hình ảnh</label>
                <input
                  v-model="form.hinh_anh"
                  type="url"
                  class="form-control"
                  placeholder="https://..."
                />
              </div>

              <div class="mb-3">
                <label class="form-label fw-semibold">Mô tả</label>
                <textarea
                  v-model="form.mo_ta"
                  rows="3"
                  class="form-control"
                  placeholder="Mô tả ngắn về sản phẩm..."
                ></textarea>
              </div>

              <div class="d-grid gap-2">
                <button
                  type="submit"
                  class="btn btn-primary fw-semibold"
                  :disabled="isSaving"
                >
                  {{
                    isSaving
                      ? "Đang lưu..."
                      : editingId
                        ? "Cập nhật sản phẩm"
                        : "Thêm sản phẩm"
                  }}
                </button>
                <button
                  v-if="editingId"
                  type="button"
                  class="btn btn-outline-secondary"
                  @click="resetForm"
                >
                  Hủy chỉnh sửa
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <div class="col-lg-8">
        <div class="card border-0 shadow-sm">
          <div class="card-body p-4">
            <div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
              <h5 class="fw-bold mb-0">Danh sách sản phẩm</h5>
              <input
                v-model="searchKeyword"
                type="search"
                class="form-control form-control-sm"
                style="max-width: 240px"
                placeholder="Tìm theo tên hoặc danh mục..."
              />
            </div>

            <div v-if="isLoading" class="text-center py-4 text-muted">
              Đang tải dữ liệu...
            </div>

            <div v-else-if="filteredProducts.length === 0" class="text-center py-4 text-muted">
              Chưa có sản phẩm nào.
            </div>

            <div v-else class="table-responsive">
              <table class="table align-middle table-hover mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Sản phẩm</th>
                    <th>Danh mục</th>
                    <th>Giá</th>
                    <th>Kho</th>
                    <th class="text-end">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in filteredProducts" :key="item.id">
                    <td>
                      <div class="d-flex align-items-center gap-2">
                        <img
                          :src="item.hinh_anh || 'https://placehold.co/48x48'"
                          :alt="item.ten"
                          class="rounded object-fit-cover"
                          width="44"
                          height="44"
                        />
                        <div>
                          <div class="fw-semibold">{{ item.ten }}</div>
                          <small class="text-muted text-truncate d-inline-block" style="max-width: 200px">
                            {{ item.mo_ta }}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span class="badge bg-light text-dark border">
                        {{ item.danh_muc || "Khác" }}
                      </span>
                    </td>
                    <td class="fw-semibold text-primary">
                      {{ formatCurrency(item.gia) }}
                    </td>
                    <td>{{ item.ton_kho }}</td>
                    <td class="text-end">
                      <div class="btn-group btn-group-sm">
                        <button
                          type="button"
                          class="btn btn-outline-primary"
                          @click="startEdit(item)"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          class="btn btn-outline-danger"
                          @click="handleDelete(item)"
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  </AdminLayout>
</template>
