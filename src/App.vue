<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter, useRoute } from 'vue-router';
import ListProduct from './components/ProductList.vue';
import ProductListAPI from './components/ProductListAPI.vue';
import { useAuth } from './composables/useAuth.js';
import { useCart } from './composables/useCart.js';

const router = useRouter();
const route = useRoute();
const isStandaloneLayout = computed(() => Boolean(route.meta.standaloneLayout));
const { user, isAuthenticated, isAdmin, logout, fetchMe } = useAuth();
const { totalItems } = useCart();

onMounted(() => {
  fetchMe();
});

const handleLogout = async () => {
  await logout();
  await router.push('/login');
};
const name = ref('');
const email = ref('');
const ktemail = ref(true);
const toan = ref (0);
const ly = ref (0);
const hoa = ref (0);
const hinh = ref('https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT6dvRhsiLCzySTyky6kTqqScDi4pWzLjDZsKsjcXP6hMZ0aQ690gv6bkw&s=10');
//buoi: https://img.magnific.com/premium-photo/sad-person-sitting-alone-feeling-depressed-lonely_53419-21859.jpg?semt=ais_hybrid&w=740&q=80
// const dtb = (toan.value + ly.value + hoa.value) / 3;
const dtb = computed(() => (Number(toan.value) + Number(ly.value) + Number(hoa.value)) / 3);
const doihinhVUI = () => {
    hinh.value = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcT6dvRhsiLCzySTyky6kTqqScDi4pWzLjDZsKsjcXP6hMZ0aQ690gv6bkw&s=10';
};
const doihinhBUON = () => {
    hinh.value = 'https://img.magnific.com/premium-photo/sad-person-sitting-alone-feeling-depressed-lonely_53419-21859.jpg?semt=ais_hybrid&w=740&q=80';
};

function isValidEmail(email) {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailRegex.test(email);
}
const chageEmail = (event) => {
  if (!isValidEmail(event.target.value)) {
    ktemail.value = true;
  } else {
    ktemail.value = false;
  }
};

</script>

<template>
  <router-view v-if="isStandaloneLayout"></router-view>
  <div v-else class="container">
    <nav class="navbar navbar-expand-lg navbar-light bg-light rounded px-3 my-3">
      <div class="navbar-nav me-auto gap-2 flex-row flex-wrap">
        <router-link class="nav-link" to="/">Home</router-link>
        <router-link class="nav-link" to="/collection">Collection</router-link>
        <router-link class="nav-link" to="/reviews">Đánh giá</router-link>
        <router-link v-if="isAuthenticated" class="nav-link" to="/my-orders">
          Đơn hàng của tôi
        </router-link>
        <router-link v-if="isAdmin" class="nav-link" to="/promotions-manage">
          Khuyến mãi
        </router-link>
      </div>
      <div class="d-flex align-items-center gap-2">
        <router-link
          to="/cart"
          class="btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-1 text-nowrap"
        >
          <span>🛒</span>
          <span>Giỏ hàng</span>
          <span v-if="totalItems > 0" class="badge rounded-pill bg-primary">
            {{ totalItems }}
          </span>
        </router-link>
        <template v-if="isAuthenticated">
          <router-link
            v-if="isAdmin"
            to="/admin/stats"
            class="btn btn-dark btn-sm text-nowrap"
          >
            Quản trị
          </router-link>
          <span class="text-secondary small ms-1">
            Xin chào, <strong>{{ user?.name || user?.email }}</strong>
          </span>
          <button type="button" class="btn btn-outline-danger btn-sm w-auto" @click="handleLogout">
            Đăng xuất
          </button>
        </template>
        <div v-else class="d-flex align-items-center gap-2">
          <router-link class="btn btn-outline-primary btn-sm" to="/login">
            Đăng nhập
          </router-link>
          <router-link class="btn btn-primary btn-sm" to="/register">
            Đăng ký
          </router-link>
        </div>
      </div>
    </nav>

    <router-view></router-view>
  <!-- <ProductListAPI /> -->
   <!-- <div class="toan-ly-hoa">
<div class="toan">
        <label for="toan">toan:</label>
        <input type="text" id="toan" name="toan" v-model="toan" required placeholder="Nhập tên của bạn">
      </div>
      <div class="ly">
        <label for="ly">ly:</label>
        <input type="text" id="ly" name="ly"
        v-model="ly" required placeholder="Nhập tên của bạn">
      </div>
      <div class="hoa">
        <label for="hoa">hoa:</label>
        <input type="text" id="hoa" name="hoa" v-model="hoa" required placeholder="Nhập tên của bạn">
      </div>
      <p>{{ dtb.toFixed(2) }}</p>

    <form action="#" method="POST">
      <div class="form-group">
        <label for="name">Tên:</label>
        <input type="text" id="name" name="name" v-model="name" required placeholder="Nhập tên của bạn">
      </div>

      <div class="form-group">
        <label for="email">Email:</label>
        <input type="email" @input="chageEmail" id="email" name="email" v-model="email" required
          placeholder="Nhập email của bạn">
        <span v-if="ktemail" class="error">email invalid format</span>
        <span v-else class="success">email valid format</span>
      </div>

      <div class="form-group">
        <label for="note">Note (Ghi chú):</label>
        <textarea id="note" name="note" v-model="note" placeholder="Nhập ghi chú của bạn"></textarea>
      </div>

      <button type="submit">Gửi</button>
    </form>
    <p> Name: {{ name }}</p>
    <p> Email: {{ email }}</p>
    <p> Note: {{ note }}</p> -->
  <!-- </div>
   <img :src="hinh" alt="Hình ảnh" width="300" height="300">
  <button type="submit" @click="doihinhVUI">Vui</button>
  <button type="submit" @click="doihinhBUON">Buon</button> -->
  </div> 
</template>

<style scoped>
/* Bootstrap 5 ghi đè & tinh chỉnh siêu nhỏ */

body {
  font-family: Arial, sans-serif;
  margin: 20px;
}

.error {
  color: red;
  font-size: 12px;
  display: block;
  margin-top: 5px;
}

.success {
  color: green;
  font-size: 12px;
  display: block;
  margin-top: 5px;
}

.form-container {
  max-width: 400px;
  padding: 20px;
  border: 1px solid #ccc;
  border-radius: 8px;
  background-color: #f9f9f9;
}

.form-group {
  margin-bottom: 15px;
}

.form-group label {
  display: block;
  margin-bottom: 5px;
  font-weight: bold;
}

.form-group input,
.form-group textarea {
  width: 100%;
  padding: 8px;
  box-sizing: border-box;
  border: 1px solid #ccc;
  border-radius: 4px;
}

.form-group textarea {
  resize: vertical;
  height: 100px;
}

button {
  padding: 10px 15px;
  background-color: #007BFF;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  width: 100%;
  font-size: 16px;
}

button:hover {
  background-color: #0056b3;
}
</style>
