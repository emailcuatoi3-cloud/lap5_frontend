import { createRouter, createWebHistory } from 'vue-router'
import Home from './views/Home.vue'
import Collection from './views/Collection.vue'
import ProductDetail from './views/ProductDetail.vue'
import Login from './views/login.vue'
import Register from './views/Register.vue'
import ForgotPassword from './views/ForgotPassword.vue'
import Cart from './views/Cart.vue'
import ProductAdmin from './views/ProductAdmin.vue'
import Payment from './views/Payment.vue'
import ProductReview from './views/ProductReview.vue'
import AdminDashboard from './views/AdminDashboard.vue'
import { useAuth } from './composables/useAuth.js'

// Định nghĩa các routes
const routes = [
  { path: '/', component: Home },
  { path: '/collection', component: Collection },
  { path: '/reviews', component: ProductReview },
  { path: '/product/:id', component: ProductDetail },
  { path: '/cart', component: Cart },
  { path: '/products-manage', component: ProductAdmin },
  { path: '/admin/stats', component: AdminDashboard, meta: { requiresAuth: true, roles: ['admin'] } },
  { path: '/payment/:code', component: Payment, meta: { requiresAuth: true } },
  { path: '/login', component: Login, meta: { guestOnly: true } },
  { path: '/register', component: Register, meta: { guestOnly: true } },
  { path: '/forgot-password', component: ForgotPassword, meta: { guestOnly: true } }
]

// Khởi tạo router
const router = createRouter({
  history: createWebHistory(), // Sử dụng HTML5 history mode (không có dấu # trên URL)
  routes,
})

router.beforeEach((to) => {
  const { isAuthenticated, user } = useAuth()
  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.guestOnly && isAuthenticated.value) {
    return '/'
  }
  if (to.meta.roles && !to.meta.roles.includes(user.value?.role)) {
    return '/'
  }
})

export default router
