<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  HomeFilled,
  List,
  Bell,
  Menu,
  FullScreen,
  Ticket,
  User,
  Printer,
  Setting,
  WarnTriangleFilled,
  ArrowDown
} from '@element-plus/icons-vue'

const router = useRouter()
const route = useRoute()

const activeMenu = computed(() => {
  const path = route.path
  if (path === '/orders') return 'orders'
  if (path === '/menu') return 'menu'
  if (path === '/categories') return 'categories'
  if (path === '/tables') return 'tables'
  // 默认高亮控制台首页
  return 'dashboard'
})

function onMenuClick(item: any) {
  const id = item?.id
  const pathMap: Record<string, string> = {
    dashboard: '/dashboard',
    orders: '/orders',
    menu: '/menu',
    categories: '/categories',
    tables: '/tables',
  }

  const target = pathMap[id]
  if (target) router.push(target)
}

const menuItems = [
  { id: 'dashboard', label: '首页', icon: HomeFilled },
  { id: 'orders', label: '订单管理', icon: List },
  { id: 'menu', label: '菜单管理', icon: Bell },
  { id: 'categories', label: '菜品分类', icon: Menu },
  { id: 'tables', label: '桌号管理', icon: FullScreen },
  { id: 'coupons', label: '优惠券管理', icon: Ticket },
  { id: 'members', label: '会员管理', icon: User },
  { id: 'printer', label: '小票打印机', icon: Printer },
  { id: 'system', label: '系统管理', icon: Setting, hasChildren: true },
  { id: 'security', label: '安全审计', icon: WarnTriangleFilled, hasChildren: true },
]
</script>

<template>
  <aside class="sidebar-container h-screen w-68 shrink-0">
    <div class="h-full flex flex-col">
      <div class="px-6 py-5 border-b border-white/10">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-xl overflow-hidden border border-blue-400/40 bg-white/10">
            <img src="https://cube.elemecdn.com/0/88/03b0d39583f48206768a7534e55bcpng.png" alt="Avatar" class="w-full h-full object-cover">
          </div>
          <div>
            <div class="text-white font-semibold text-base leading-5">后餐后台</div>
            <div class="text-xs text-slate-400 mt-1">Business Control Panel</div>
          </div>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto py-4 px-3 custom-scrollbar">
        <div
          v-for="item in menuItems"
          :key="item.id"
          class="group mb-1"
        >
          <div
            class="nav-item flex items-center justify-between px-4 py-3 cursor-pointer transition-all duration-200"
            :class="{ 'nav-item-active': activeMenu === item.id }"
            @click="onMenuClick(item)"
          >
            <div class="flex items-center gap-3.5">
              <component :is="item.icon" class="w-5 h-5 transition-transform duration-200 group-hover:scale-110" />
              <span class="text-sm font-medium">{{ item.label }}</span>
            </div>
            <el-icon v-if="item.hasChildren" class="text-xs opacity-50"><ArrowDown /></el-icon>
          </div>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar-container {
  background: linear-gradient(180deg, #121826 0%, #0f172a 100%);
  border-right: 1px solid rgba(148, 163, 184, 0.2);
  box-shadow: 10px 0 40px rgba(2, 6, 23, 0.28);
}

.nav-item {
  position: relative;
  border-radius: 12px;
  color: #94a3b8;
}

.nav-item:hover {
  background: rgba(148, 163, 184, 0.1);
  color: #e2e8f0;
}

.nav-item-active {
  background: linear-gradient(90deg, rgba(59, 130, 246, 0.24) 0%, rgba(59, 130, 246, 0.1) 100%);
  color: #dbeafe;
  box-shadow: inset 0 0 0 1px rgba(96, 165, 250, 0.25);
}

.nav-item-active::before {
  content: '';
  position: absolute;
  left: -4px;
  top: 7px;
  bottom: 7px;
  width: 3px;
  border-radius: 999px;
  background: #60a5fa;
}

.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}

.custom-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 10px;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.2);
}
</style>
