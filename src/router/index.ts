import { createRouter, createWebHistory } from 'vue-router'
import Home from '../views/Home.vue'
import Dashboard from '../views/Dashboard.vue'
import Orders from '../views/Orders.vue'
import Menu from '../views/Menu.vue'
import Categories from '../views/Categories.vue'
import Tables from '../views/Tables.vue'
import { useAuthStore } from '../stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: Home },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: Dashboard,
      meta: { requiresAuth: true },
    },
    {
      path: '/orders',
      name: 'orders',
      component: Orders,
      meta: { requiresAuth: true },
    },
    {
      path: '/menu',
      name: 'menu',
      component: Menu,
      meta: { requiresAuth: true },
    },
    {
      path: '/categories',
      name: 'categories',
      component: Categories,
      meta: { requiresAuth: true },
    },
    {
      path: '/tables',
      name: 'tables',
      component: Tables,
      meta: { requiresAuth: true },
    },
  ],
})

router.beforeEach(async (to) => {
  const requiresAuth = Boolean((to.meta as any)?.requiresAuth)
  if (!requiresAuth) return true

  const auth = useAuthStore()
  return await auth.ensureAuthenticated()
})

export default router

