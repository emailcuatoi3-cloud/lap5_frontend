import { ref, computed } from "vue";
import { defineStore } from "pinia";
import apiService from "../api/api.js";

const CART_STORAGE_KEY = "cart_items";

const DEFAULT_CART_ITEMS = [
  {
    id: 1,
    ten: "Áo Thun Cotton Basic",
    danh_muc: "Thời trang",
    gia: 199000,
    ton_kho: 15,
    hinh_anh: "https://placehold.co/120x120?text=Ao+Thun",
    quantity: 1,
  },
  {
    id: 2,
    ten: "Quần Jeans Slim Fit",
    danh_muc: "Thời trang",
    gia: 450000,
    ton_kho: 10,
    hinh_anh: "https://placehold.co/120x120?text=Quan+Jeans",
    quantity: 2,
  },
];

function hasAuthToken() {
  return Boolean(localStorage.getItem("token"));
}

function readStoredCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (raw === null) {
      if (hasAuthToken()) {
        return [];
      }
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(DEFAULT_CART_ITEMS));
      return [...DEFAULT_CART_ITEMS];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function formatCurrency(amount) {
  return Number(amount || 0).toLocaleString("vi-VN", {
    style: "currency",
    currency: "VND",
  });
}

export const useCartStore = defineStore("cart", () => {
  const items = ref(readStoredCart());
  const isSyncing = ref(false);

  const totalItems = computed(() =>
    items.value.reduce((sum, item) => sum + item.quantity, 0)
  );

  const totalPrice = computed(() =>
    items.value.reduce((sum, item) => sum + item.gia * item.quantity, 0)
  );

  function saveLocalCart() {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items.value));
  }

  async function syncCartToServer() {
    if (!hasAuthToken()) return;
    isSyncing.value = true;
    try {
      const response = await apiService.put("/api/cart", { items: items.value });
      const serverItems = response.data?.data?.items;
      if (Array.isArray(serverItems)) {
        items.value = serverItems;
        saveLocalCart();
      }
    } catch {
      // Giữ cache localStorage nếu tạm thời mất kết nối server
    } finally {
      isSyncing.value = false;
    }
  }

  async function loadCartFromServer() {
    if (!hasAuthToken()) return items.value;
    isSyncing.value = true;
    try {
      const response = await apiService.get("/api/cart");
      const serverItems = response.data?.data?.items;
      if (Array.isArray(serverItems)) {
        items.value = serverItems;
        saveLocalCart();
      }
      return items.value;
    } catch {
      return items.value;
    } finally {
      isSyncing.value = false;
    }
  }

  function saveCart() {
    saveLocalCart();
    void syncCartToServer();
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

    saveCart();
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
    saveCart();
  }

  function removeFromCart(productId) {
    items.value = items.value.filter((item) => item.id !== productId);
    saveCart();
  }

  function clearCart() {
    items.value = [];
    saveCart();
  }

  function resetLocalCart() {
    items.value = [];
    saveLocalCart();
  }

  return {
    items,
    isSyncing,
    totalItems,
    totalPrice,
    addToCart,
    updateQuantity,
    removeFromCart,
    clearCart,
    resetLocalCart,
    loadCartFromServer,
    syncCartToServer,
  };
});
