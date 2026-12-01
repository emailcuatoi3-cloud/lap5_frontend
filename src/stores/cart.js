import { ref, computed } from "vue";
import { defineStore } from "pinia";

// Hàm định dạng tiền VNĐ
export function formatCurrency(amount) {
  return Number(amount || 0).toLocaleString("vi-VN", {
    style: "currency",
    currency: "VND",
  });
}

export const useCartStore = defineStore("cart", () => {
  // 1. Danh sách sản phẩm trong giỏ (lấy từ localStorage nếu có)
  const saved = localStorage.getItem("cart_items");
  const items = ref(saved ? JSON.parse(saved) : []);

  // Hàm lưu giỏ hàng vào localStorage
  function saveCart() {
    localStorage.setItem("cart_items", JSON.stringify(items.value));
  }

  // 2. Tổng số lượng sản phẩm
  const totalItems = computed(() => {
    return items.value.reduce((sum, item) => sum + item.quantity, 0);
  });

  // 3. Tổng tiền phải trả
  const totalPrice = computed(() => {
    return items.value.reduce((sum, item) => sum + item.gia * item.quantity, 0);
  });

  // 4. Thêm sản phẩm vào giỏ
  function addToCart(product, quantity = 1) {
    const qty = Number(quantity) || 1;
    const found = items.value.find((item) => item.id === product.id);

    if (found) {
      found.quantity += qty;
    } else {
      items.value.push({
        id: product.id,
        ten: product.ten,
        gia: Number(product.gia || 0),
        hinh_anh: product.hinh_anh || "",
        ton_kho: Number(product.ton_kho || 0),
        quantity: qty,
      });
    }

    saveCart();
    return { ok: true, message: `Đã thêm "${product.ten}" vào giỏ hàng` };
  }

  // 5. Cập nhật số lượng
  function updateQuantity(productId, quantity) {
    const item = items.value.find((i) => i.id === productId);
    if (!item) return;

    const newQty = Number(quantity);
    if (newQty <= 0) {
      removeFromCart(productId);
    } else {
      item.quantity = newQty;
      saveCart();
    }
  }

  // 6. Xóa 1 sản phẩm khỏi giỏ
  function removeFromCart(productId) {
    items.value = items.value.filter((item) => item.id !== productId);
    saveCart();
  }

  // 7. Xóa toàn bộ giỏ hàng
  function clearCart() {
    items.value = [];
    saveCart();
  }

  return {
    items,
    totalItems,
    totalPrice,
    addToCart,
    updateQuantity,
    removeFromCart,
    clearCart,
  };
});
