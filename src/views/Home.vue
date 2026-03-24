<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()

const loggedInText = computed(() => (auth.loggedIn ? '已登录' : '未登录'))
const statusText = computed(() => {
  switch (auth.status) {
    case 'idle':
      return '空闲'
    case 'initializing':
      return '初始化中'
    case 'authenticated':
      return '已初始化'
    case 'error':
      return '错误'
    default:
      return auth.status
  }
})
const goDashboard = async () => {
  await router.push('/dashboard')
}
</script>

<template>
  <div class="min-h-screen flex flex-col items-center justify-center p-6">
    <div class="w-full max-w-xl">
      <h1 class="text-3xl font-bold mb-4">主页</h1>

      <el-card>
        <div class="flex items-center justify-between">
          <div>
            <div class="text-sm text-gray-500">登录状态</div>
            <div class="text-lg font-semibold mt-1">{{ loggedInText }}</div>
          </div>

          <el-tag :type="auth.loggedIn ? 'success' : 'info'">
            {{ auth.loggedIn ? 'OK' : 'CHECK' }}
          </el-tag>
        </div>

        <p v-if="auth.error" class="text-sm mt-3" style="color: #d00">
          错误：{{ auth.error }}
        </p>

        <p v-if="!auth.error" class="text-sm mt-3 text-gray-500">
          当前状态：{{ statusText }}
        </p>

        <div class="mt-6 flex gap-3">
          <el-button type="primary" @click="goDashboard">进入控制台</el-button>
          <el-button @click="auth.reset()">重置</el-button>
        </div>
      </el-card>
    </div>
  </div>
</template>

