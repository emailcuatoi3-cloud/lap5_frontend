<script setup>
import { formatCurrency } from "../composables/useCart.js";
import { getOrderStatusMeta } from "../composables/useOrders.js";

const props = defineProps({
  order: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(["close"]);

function formatDateTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("vi-VN");
}
</script>

<template>
  <div
    v-if="props.order"
    class="modal fade show d-block"
    tabindex="-1"
    role="dialog"
    style="background-color: rgba(0, 0, 0, 0.5)"
    @click.self="emit('close')"
  >
    <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
      <div class="modal-content border-0 shadow">
        <div class="modal-header">
          <div>
            <h5 class="modal-title fw-bold mb-0">
              Chi tiết đơn hàng {{ props.order.code }}
            </h5>
            <small class="text-muted">
              Tạo lúc: {{ formatDateTime(props.order.createdAt) }}
            </small>
          </div>
          <button
            type="button"
            class="btn-close"
            aria-label="Đóng"
            @click="emit('close')"
          ></button>
        </div>

        <div class="modal-body">
          <div class="row g-3 mb-4">
            <div class="col-md-6">
              <div class="p-3 bg-light rounded h-100">
                <div class="text-muted small mb-1">Thông tin khách hàng</div>
                <div class="fw-semibold">
                  {{ props.order.customerName || "Khách hàng" }}
                </div>
                <div class="text-muted small">
                  {{ props.order.customerEmail || "—" }}
                </div>
              </div>
            </div>
            <div class="col-md-6">
              <div class="p-3 bg-light rounded h-100">
                <div class="text-muted small mb-1">Trạng thái & Thanh toán</div>
                <div class="mb-1">
                  <span
                    class="badge"
                    :class="getOrderStatusMeta(props.order.status).badgeClass"
                  >
                    {{ getOrderStatusMeta(props.order.status).label }}
                  </span>
                </div>
                <div v-if="props.order.paidAt" class="text-muted small">
                  Thanh toán lúc: {{ formatDateTime(props.order.paidAt) }}
                </div>
                <div v-if="props.order.cancelledAt" class="text-danger small">
                  Đã hủy lúc: {{ formatDateTime(props.order.cancelledAt) }}
                  <span v-if="props.order.cancelReason">
                    ({{ props.order.cancelReason }})
                  </span>
                </div>
                <div v-if="props.order.statusNote" class="text-muted small">
                  Ghi chú: {{ props.order.statusNote }}
                </div>
              </div>
            </div>
          </div>

          <h6 class="fw-bold mb-2">Danh sách sản phẩm</h6>
          <div class="table-responsive border rounded mb-3">
            <table class="table table-sm align-middle mb-0">
              <thead class="table-light">
                <tr>
                  <th>Sản phẩm</th>
                  <th class="text-end">Đơn giá</th>
                  <th class="text-center">SL</th>
                  <th class="text-end">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in props.order.items || []" :key="item.id">
                  <td>
                    <div class="d-flex align-items-center gap-2">
                      <img
                        v-if="item.hinh_anh"
                        :src="item.hinh_anh"
                        :alt="item.ten"
                        class="rounded object-fit-cover"
                        style="width: 40px; height: 40px"
                      />
                      <span class="fw-medium">{{ item.ten }}</span>
                    </div>
                  </td>
                  <td class="text-end text-nowrap">
                    {{ formatCurrency(item.gia) }}
                  </td>
                  <td class="text-center">{{ item.quantity }}</td>
                  <td class="text-end fw-semibold text-nowrap">
                    {{ formatCurrency(item.subtotal ?? item.gia * item.quantity) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="bg-light rounded p-3">
            <div class="d-flex justify-content-between mb-1">
              <span class="text-muted">Tạm tính</span>
              <span>
                {{
                  formatCurrency(
                    props.order.subtotalAmount ?? props.order.totalAmount
                  )
                }}
              </span>
            </div>
            <div
              v-if="props.order.discountAmount > 0"
              class="d-flex justify-content-between mb-1 text-success"
            >
              <span>
                Giảm giá
                <span v-if="props.order.promoCode" class="badge bg-success-subtle text-success ms-1">
                  {{ props.order.promoCode }}
                </span>
              </span>
              <span>-{{ formatCurrency(props.order.discountAmount) }}</span>
            </div>
            <hr class="my-2" />
            <div class="d-flex justify-content-between align-items-center">
              <span class="fw-bold">Tổng thanh toán</span>
              <span class="fs-5 fw-bold text-primary">
                {{ formatCurrency(props.order.totalAmount) }}
              </span>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            @click="emit('close')"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

