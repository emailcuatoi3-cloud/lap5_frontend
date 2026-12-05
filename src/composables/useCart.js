import { ref, computed } from "vue";
import apiService, { hasApiSession } from "../api/api.js";

export function formatCurrency(amount) {
  return Number(amount || 0).toLocaleString("vi-VN", {
    style: "currency",
    currency: "VND",
  });
}

const items = ref([]);
const isSyncing = ref(false);

export function useCart() {
  const totalItems = computed(() =>
    items.value.reduce((sum, item) => sum + item.quantity, 0)
  );

  const totalPrice = computed(() =>
    items.value.reduce((sum, item) => sum + item.gia * item.quantity, 0)
  );

  async function syncCartToServer() {
    if (!hasApiSession()) return;
    isSyncing.value = true;
    try {
      const response = await apiService.put("/api/cart", { items: items.value });
      const serverItems = response.data?.data?.items;
      if (Array.isArray(serverItems)) {
        items.value = serverItems;
      }
    } finally {
      isSyncing.value = false;
    }
  }

  async function loadCartFromServer() {
    if (!hasApiSession()) return items.value;
    isSyncing.value = true;
    try {
      const response = await apiService.get("/api/cart");
      const serverItems = response.data?.data?.items;
      if (Array.isArray(serverItems)) {
        items.value = serverItems;
      }
      return items.value;
    } catch {
      return items.value;
    } finally {
      isSyncing.value = false;
    }
  }

  function setCartItems(nextItems) {
    items.value = Array.isArray(nextItems) ? nextItems : [];
  }

  function addToCart(product, quantity = 1) {
    if (!product?.id) {
      return { ok: false, message: "Sản phẩm không hợp lệ" };
    }

    const stock = Number(product.ton_kho ?? 0);
    if (stock <= 0) {
      return { ok: false, message: "Sản phẩm đã hết hàng" };
    }

    const qtyToAdd = Math.max(1, Math.floor(Number(quantity) || 1));
    const existing = items.value.find((item) => item.id === product.id);

    if (existing) {
      if (existing.quantity >= stock) {
        return {
          ok: false,
          message: `Chỉ còn ${stock} sản phẩm trong kho`,
        };
      }
      existing.quantity = Math.min(stock, existing.quantity + qtyToAdd);
      existing.ton_kho = stock;
      existing.gia = Number(product.gia ?? existing.gia);
    } else {
      items.value.push({
        id: product.id,
        ten: product.ten,
        gia: Number(product.gia || 0),
        hinh_anh: product.hinh_anh || "",
        ton_kho: stock,
        quantity: Math.min(stock, qtyToAdd),
      });
    }

    void syncCartToServer().catch(() => {});
    return { ok: true, message: `Đã thêm "${product.ten}" vào giỏ hàng` };
  }

  function updateQuantity(productId, quantity) {
    const index = items.value.findIndex((item) => item.id === productId);
    if (index === -1) return;

    const nextQty = Math.floor(Number(quantity) || 0);
    if (nextQty <= 0) {
      items.value.splice(index, 1);
    } else {
      const maxStock = Number(items.value[index].ton_kho ?? nextQty);
      items.value[index].quantity = Math.min(maxStock, nextQty);
    }
    void syncCartToServer().catch(() => {});
  }

  function removeFromCart(productId) {
    items.value = items.value.filter((item) => item.id !== productId);
    void syncCartToServer().catch(() => {});
  }

  function clearCart() {
    items.value = [];
    void syncCartToServer().catch(() => {});
  }

  function resetLocalState() {
    items.value = [];
  }

  return {
    items,
    isSyncing,
    totalItems,
    totalPrice,
    setCartItems,
    addToCart,
    updateQuantity,
    removeFromCart,
    clearCart,
    loadCartFromServer,
    syncCartToServer,
    resetLocalState,
  };
}

