import { createRouter, createWebHistory } from 'vue-router'
import Home from './views/Home.vue'
import Collection from './views/Collection.vue'
import ProductDetail from './views/ProductDetail.vue'
import Login from './views/login.vue'
import { useAuth } from './composables/useAuth.js'

// Định nghĩa các routes
const routes = [
  { path: '/', component: Home },
  { path: '/collection', component: Collection },
  { path: '/product/:id', component: ProductDetail },
<<<<<<< HEAD
  { path: '/login', component: Login, meta: { guestOnly: true } },
  { path: '/register', component: Login, meta: { guestOnly: true } },
=======
  { path: '/login', component: Login, meta: { guestOnly: true } }
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
]

// Khởi tạo router
const router = createRouter({
  history: createWebHistory(), // Sử dụng HTML5 history mode (không có dấu # trên URL)
  routes,
})

router.beforeEach((to) => {
  const { isAuthenticated } = useAuth()
  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (to.meta.guestOnly && isAuthenticated.value) {
    return '/'
  }
})

<<<<<<< HEAD
export default router
=======
export default router
>>>>>>> 094b7d2e8e304231d2c4fd7364d309b410cd2064
