<script setup>
import { ref, onMounted } from 'vue';
import apiService from '../api/api.js';
import { useCartStore } from '../stores/cart.js';

const cartStore = useCartStore();
const cartNotice = ref('');

const handleAddToCart = (item) => {
  const result = cartStore.addToCart(item, 1);
  cartNotice.value = result.message;
};

const isLoading = ref(false);
const products = ref([]);

onMounted(() => {
  fetchProducts();
});

const fetchProducts = async () => {
  isLoading.value = true;
  try {
    const response = await apiService.get('products?_sort=-gia');
    products.value = response.data;
  } catch (error) {
    console.error('Error fetching products:', error);
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <div class="row">
    <h2 class="mb-3">Danh sách sản phẩm</h2>

    <div v-if="cartNotice" class="alert alert-info py-2 d-flex justify-content-between align-items-center" role="alert">
      <span>{{ cartNotice }}</span>
      <router-link to="/cart" class="btn btn-sm btn-primary">Xem giỏ hàng</router-link>
    </div>

    <div v-show="isLoading" class="spinner-border" role="status"></div>

    <div class="col-md-3 mb-3" v-for="product in products" :key="product.id">
      <div class="card h-100">
        <img :src="product.hinh_anh" class="card-img-top" alt="Hình ảnh sản phẩm">
        <div class="card-body d-flex flex-column justify-content-between">
          <div>
            <router-link :to="`/product/${product.id}`">
              <h5 class="card-title">{{ product.ten }}</h5>
            </router-link>
            <p class="card-text">{{ product.mo_ta }}</p>
            <p class="card-text">
              <strong>Giá:</strong>
              {{ Number(product.gia || 0).toLocaleString('vi-VN', { style: 'currency', currency: 'VND' }) }}
            </p>
            <p class="card-text">
              <strong :class="{ blinksmooth: product.ton_kho < 20 }">Tồn kho: {{ product.ton_kho }}</strong>
            </p>
          </div>
          <div class="mt-2">
            <button
              type="button"
              class="btn btn-primary btn-sm w-100"
              :disabled="product.ton_kho <= 0"
              @click="handleAddToCart(product)"
            >
              {{ product.ton_kho > 0 ? "Thêm vào giỏ" : "Hết hàng" }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.blinksmooth {
  color: red;
  animation: pulse 1.5s ease-in-out infinite alternate;
}

@keyframes pulse {
  from {
    transform: scale(1.8);
    opacity: 1;
  }

  to {
    transform: scale(1.5);
    opacity: 0.1;
  }
}
</style>
