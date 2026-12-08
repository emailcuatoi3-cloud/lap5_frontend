<script setup>
import { ref, computed } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useAuth } from "../composables/useAuth.js";

defineProps({
  title: {
    type: String,
    default: "Trang quản trị",
  },
  subtitle: {
    type: String,
    default: "Khu vực quản trị dành riêng cho Admin",
  },
  pendingOrders: {
    type: Number,
    default: 0,
  },
});

const router = useRouter();
const route = useRoute();
const { user, logout } = useAuth();

const mobileSidebarOpen = ref(false);

const adminInitials = computed(() => {
  const name = String(user.value?.name || user.value?.email || "AD").trim();
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
});

async function handleLogout() {
  await logout();
  await router.push("/login");
}
</script>

<template>
  <div class="admin-shell">
    <div
      v-if="mobileSidebarOpen"
      class="sidebar-backdrop"
      @click="mobileSidebarOpen = false"
    ></div>

    <!-- ===== ADMIN SIDEBAR RIÊNG ===== -->
    <aside class="admin-sidebar" :class="{ 'is-open': mobileSidebarOpen }">
      <div class="sidebar-brand">
        <div class="brand-logo">Shop<span>Admin</span></div>
        <small class="brand-sub">Khu vực quản trị riêng</small>
      </div>

      <p class="sidebar-group">Tổng quan</p>
      <router-link
        to="/admin/stats"
        class="sidebar-link"
        :class="{ 'is-active': route.path === '/admin/stats' }"
        @click="mobileSidebarOpen = false"
      >
        <span>📊</span>
        <span>Thống kê &amp; Báo cáo</span>
      </router-link>

      <p class="sidebar-group">Quản lý bán hàng</p>
      <router-link
        to="/admin/orders"
        class="sidebar-link"
        :class="{ 'is-active': route.path === '/admin/orders' }"
        @click="mobileSidebarOpen = false"
      >
        <span>🧾</span>
        <span>Quản lý đơn hàng</span>
        <span v-if="pendingOrders > 0" class="sidebar-badge">
          {{ pendingOrders }}
        </span>
      </router-link>
      <router-link
        to="/admin/products"
        class="sidebar-link"
        :class="{ 'is-active': route.path === '/admin/products' }"
        @click="mobileSidebarOpen = false"
      >
        <span>📦</span>
        <span>Quản lý sản phẩm</span>
      </router-link>
      <router-link to="/promotions-manage" class="sidebar-link" @click="mobileSidebarOpen = false">
        <span>🎟️</span>
        <span>Khuyến mãi</span>
      </router-link>
      <router-link to="/reviews" class="sidebar-link" @click="mobileSidebarOpen = false">
        <span>⭐</span>
        <span>Đánh giá khách hàng</span>
      </router-link>

      <div class="sidebar-foot">
        <router-link to="/" class="sidebar-link">
          <span>🌐</span>
          <span>Về trang cửa hàng</span>
        </router-link>
        <button type="button" class="sidebar-link sidebar-logout" @click="handleLogout">
          <span>🚪</span>
          <span>Đăng xuất</span>
        </button>
      </div>
    </aside>

    <!-- ===== MAIN ADMIN AREA ===== -->
    <div class="admin-main">
      <header class="admin-topbar">
        <div class="d-flex align-items-center gap-2">
          <button
            type="button"
            class="btn btn-light btn-sm d-lg-none"
            aria-label="Mở menu quản trị"
            @click="mobileSidebarOpen = !mobileSidebarOpen"
          >
            ☰
          </button>
          <div>
            <div class="fw-bold text-dark lh-sm">{{ title }}</div>
            <div class="text-muted" style="font-size: 0.75rem">{{ subtitle }}</div>
          </div>
        </div>

        <div class="d-flex align-items-center gap-2">
          <router-link
            to="/"
            class="btn btn-outline-secondary btn-sm d-none d-sm-inline-flex align-items-center gap-1"
          >
            ← Xem website
          </router-link>
          <div class="admin-user-chip">
            <span class="admin-avatar">{{ adminInitials }}</span>
            <div class="d-none d-md-block lh-sm">
              <div class="fw-semibold" style="font-size: 0.8rem">{{ user?.name || "Admin" }}</div>
              <div class="text-muted" style="font-size: 0.7rem">{{ user?.email }}</div>
            </div>
          </div>
        </div>
      </header>

      <main class="admin-content">
        <slot></slot>
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  min-height: 100vh;
  display: flex;
  background: #f1f5f9;
}

.admin-sidebar {
  width: 250px;
  flex-shrink: 0;
  background: #0f172a;
  color: #cbd5e1;
  display: flex;
  flex-direction: column;
  padding: 1.25rem 0.9rem;
  position: sticky;
  top: 0;
  height: 100vh;
  z-index: 1040;
}

.sidebar-brand {
  padding: 0.25rem 0.6rem 1.15rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  margin-bottom: 0.75rem;
}

.brand-logo {
  font-size: 1.25rem;
  font-weight: 800;
  color: #ffffff;
  letter-spacing: -0.02em;
}

.brand-logo span {
  color: #60a5fa;
}

.brand-sub {
  display: block;
  color: #94a3b8;
  font-size: 0.72rem;
}

.sidebar-group {
  font-size: 0.68rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #64748b;
  margin: 0.9rem 0.6rem 0.4rem;
}

.sidebar-link {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.6rem 0.75rem;
  border-radius: 0.65rem;
  color: #cbd5e1;
  text-decoration: none;
  font-size: 0.875rem;
  font-weight: 500;
  border: none;
  background: transparent;
  width: 100%;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.sidebar-link:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #ffffff;
}

.sidebar-link.is-active {
  background: #2563eb;
  color: #ffffff;
  font-weight: 600;
}

.sidebar-badge {
  margin-left: auto;
  background: #f59e0b;
  color: #0f172a;
  font-size: 0.7rem;
  font-weight: 700;
  padding: 0.1rem 0.45rem;
  border-radius: 9999px;
}

.sidebar-foot {
  margin-top: auto;
  padding-top: 0.75rem;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.sidebar-logout:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #fecaca;
}

.admin-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.admin-topbar {
  background: #ffffff;
  border-bottom: 1px solid #e2e8f0;
  padding: 0.85rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  position: sticky;
  top: 0;
  z-index: 1020;
}

.admin-user-chip {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.3rem 0.65rem 0.3rem 0.35rem;
  border-radius: 9999px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
}

.admin-avatar {
  width: 2rem;
  height: 2rem;
  border-radius: 9999px;
  background: #2563eb;
  color: #ffffff;
  font-weight: 700;
  font-size: 0.75rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.admin-content {
  padding: 1.5rem;
  max-width: 1420px;
  width: 100%;
  margin: 0 auto;
}

.sidebar-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  z-index: 1030;
}

@media (max-width: 991.98px) {
  .admin-sidebar {
    position: fixed;
    left: 0;
    top: 0;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }

  .admin-sidebar.is-open {
    transform: translateX(0);
  }
}
</style>
