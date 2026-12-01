<script setup>
  import { useRoute } from 'vue-router';
  import { ref, onMounted } from 'vue';
  import apiService from '../api/api.js';
  import { useCartStore, formatCurrency } from '../stores/cart.js';

  const route = useRoute();
  const productId = route.params.id;
  const cartStore = useCartStore();
  const quantity = ref(1);
  const cartFeedback = ref(null);

  const handleAddToCart = () => {
    if (!productDetails.value) return;
    cartFeedback.value = cartStore.addToCart(productDetails.value, quantity.value);
  };
  // lay chi tiet san pham tu productId
  // show len giao dien
 onMounted(() => {
    console.log('Product ID:', productId);
    fetchProductDetails();
  });
  const productDetails = ref(null);
  const fetchProductDetails = async () => {
  // isLoading.value = true;
  try {
    const response = await apiService.get(`products/${productId}`);
    productDetails.value = response.data;
    console.log('Product details fetched:', productDetails.value);
  } catch (error) {
    console.error('Error fetching product details:', error);
  } finally {
  
  }
};
   
</script>
  // Fetch product details based on the productId
  // You can use an API call or any other method to get the product details
<template>
  <p>Product ID: {{ productId }}</p>
  <div v-if="productDetails" class="card border-0 shadow-sm p-4 my-3">
    <div class="row g-4 align-items-center">
      <div class="col-md-5 text-center">
        <img :src="productDetails.hinh_anh" alt="Product Image" class="img-fluid rounded" />
      </div>
      <div class="col-md-7">
        <h2 class="fw-bold">{{ productDetails.ten }}</h2>
        <p class="text-muted">{{ productDetails.mo_ta }}</p>
        <p class="fs-4 fw-bold text-primary mb-2">{{ formatCurrency(productDetails.gia) }}</p>
        <p class="mb-3">Tồn kho: <strong>{{ productDetails.ton_kho }}</strong></p>

        <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
          <input
            v-model.number="quantity"
            type="number"
            class="form-control"
            style="width: 90px"
            min="1"
            :max="productDetails.ton_kho"
            :disabled="productDetails.ton_kho <= 0"
          />
          <button
            type="button"
            class="btn btn-primary px-4"
            :disabled="productDetails.ton_kho <= 0"
            @click="handleAddToCart"
          >
            {{ productDetails.ton_kho > 0 ? "Thêm vào giỏ" : "Hết hàng" }}
          </button>
        </div>

        <div
          v-if="cartFeedback"
          class="alert py-2 d-flex justify-content-between align-items-center"
          :class="cartFeedback.ok ? 'alert-success' : 'alert-warning'"
          role="alert"
        >
          <span>{{ cartFeedback.message }}</span>
          <router-link v-if="cartFeedback.ok" to="/cart" class="btn btn-sm btn-success">
            Xem giỏ hàng
          </router-link>
        </div>
      </div>
    </div>
  </div>
</template>