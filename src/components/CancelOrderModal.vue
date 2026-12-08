<script setup>
import { ref, watch } from "vue";
import { formatCurrency } from "../composables/useCart.js";

const props = defineProps({
  order: {
    type: Object,
    default: null,
  },
  isSubmitting: {
    type: Boolean,
    default: false,
  },
  quickReasons: {
    type: Array,
    default: () => [
      "Khách yêu cầu hủy đơn",
      "Hết hàng trong kho",
      "Không liên hệ được khách hàng",
      "Thông tin giao hàng chưa chính xác",
    ],
  },
});

const emit = defineEmits(["close", "confirm"]);

const reason = ref("");
const validationError = ref("");

watch(
  () => props.order,
  (nextOrder) => {
    if (nextOrder) {
      reason.value = "";
      validationError.value = "";
    }
  }
);

function selectQuickReason(text) {
  reason.value = text;
  validationError.value = "";
}

function handleSubmit() {
  const clean = reason.value.trim();
  if (!clean) {
    validationError.value = "Vui lòng nhập lý do hủy đơn hàng.";
    return;
  }
  validationError.value = "";
  emit("confirm", clean);
}
</script>

<template>
  <div
    v-if="props.order"
    class="modal fade show d-block"
    tabindex="-1"
    role="dialog"
    aria-modal="true"
    style="background-color: rgba(0, 0, 0, 0.5)"
    @click.self="!props.isSubmitting && emit('close')"
  >
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content border-0 shadow">
        <div class="modal-header">
          <div>
            <h5 class="modal-title fw-bold mb-0 text-danger">
              Xác nhận hủy đơn hàng {{ props.order.code }}
            </h5>
            <small class="text-muted">
              Tổng tiền: <strong>{{ formatCurrency(props.order.totalAmount) }}</strong>
            </small>
          </div>
          <button
            type="button"
            class="btn-close"
            aria-label="Đóng"
            :disabled="props.isSubmitting"
            @click="emit('close')"
          ></button>
        </div>

        <form @submit.prevent="handleSubmit">
          <div class="modal-body">
            <div class="alert alert-warning py-2 small mb-3">
              Sau khi hủy, đơn hàng sẽ ở trạng thái cuối và không thể chuyển ngược lại.
            </div>

            <div v-if="props.quickReasons.length > 0" class="mb-3">
              <div class="form-label small fw-semibold mb-1">Gợi ý lý do nhanh</div>
              <div class="d-flex flex-wrap gap-1">
                <button
                  v-for="item in props.quickReasons"
                  :key="item"
                  type="button"
                  class="btn btn-sm"
                  :class="reason === item ? 'btn-danger' : 'btn-outline-secondary'"
                  :disabled="props.isSubmitting"
                  @click="selectQuickReason(item)"
                >
                  {{ item }}
                </button>
              </div>
            </div>

            <div>
              <label for="cancel-order-reason" class="form-label small fw-semibold">
                Lý do hủy đơn hàng <span class="text-danger">*</span>
              </label>
              <textarea
                id="cancel-order-reason"
                v-model="reason"
                rows="3"
                class="form-control"
                :class="{ 'is-invalid': validationError }"
                placeholder="Nhập lý do cụ thể..."
                :disabled="props.isSubmitting"
                @input="validationError = ''"
              ></textarea>
              <div v-if="validationError" class="invalid-feedback d-block">
                {{ validationError }}
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <button
              type="button"
              class="btn btn-outline-secondary btn-sm"
              :disabled="props.isSubmitting"
              @click="emit('close')"
            >
              Đóng
            </button>
            <button
              type="submit"
              class="btn btn-danger btn-sm"
              :disabled="props.isSubmitting"
            >
              {{ props.isSubmitting ? "Đang hủy..." : "Xác nhận hủy đơn" }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>
