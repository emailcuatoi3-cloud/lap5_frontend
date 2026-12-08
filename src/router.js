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
import Orders from './views/Orders.vue'
import MyOrders from './views/MyOrders.vue'
import PromotionsAdmin from './views/PromotionsAdmin.vue'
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
  { path: '/products-manage', redirect: '/admin/products' },
  { path: '/my-orders', component: MyOrders, meta: { requiresAuth: true } },
  { path: '/orders', redirect: '/admin/orders' },
  { path: '/promotions-manage', component: PromotionsAdmin, meta: { requiresAuth: true, requiresAdmin: true } },
  { path: '/admin/stats', component: AdminDashboard, meta: { requiresAuth: true, requiresAdmin: true, standaloneLayout: true } },
  { path: '/admin/orders', component: Orders, meta: { requiresAuth: true, requiresAdmin: true, standaloneLayout: true } },
  { path: '/admin/products', component: ProductAdmin, meta: { requiresAuth: true, requiresAdmin: true, standaloneLayout: true } },
  { path: '/payment/:code', component: Payment, meta: { requiresAuth: true } },
  { path: '/login', component: Login, meta: { guestOnly: true } },
  { path: '/register', component: Register, meta: { guestOnly: true } },
  { path: '/forgot-password', component: ForgotPassword, meta: { guestOnly: true } }
]

// Khởi tạo router
const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async (to) => {
  const { isAuthenticated, isAdmin, user, ensureAuthChecked } = useAuth()
  await ensureAuthChecked()
  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.requiresAdmin && !isAdmin.value) {
    return '/'
  }
  if (to.meta.guestOnly && isAuthenticated.value) {
    return '/'
  }
  if (to.meta.roles && !to.meta.roles.includes(user.value?.role)) {
    return '/'
  }
})

export default router
