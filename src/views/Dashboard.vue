<script setup lang="ts">
import { onBeforeUnmount, onMounted, nextTick, ref } from 'vue'
import * as echarts from 'echarts'
import { Loading } from '@element-plus/icons-vue'
import { useAuthStore } from '../stores/auth'
import { callCloudFunction } from '../api/cloud'

const auth = useAuthStore()

const cloudResult = ref('')

const tablesData = ref<any[]>([])
const chartBarEl = ref<HTMLDivElement | null>(null)
const chartPieEl = ref<HTMLDivElement | null>(null)
let chartBar: echarts.ECharts | null = null
let chartPie: echarts.ECharts | null = null

function safeNumber(v: unknown): number | null {
  const s = String(v ?? '').trim()
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function buildBarSeries(data: any[]) {
  const counts = new Map<number, number>()
  for (const row of data) {
    const n = safeNumber(row?.tableNo)
    if (n === null) continue
    // 直接使用 tables 表中的 ordercout 字段值（匹配数据库实际拼写）
    const count = safeNumber(row?.ordercout)
    counts.set(n, count === null ? 0 : count)
  }
  const sorted = [...counts.entries()].sort((a, b) => a[0] - b[0]).slice(0, 20)
  return {
    xAxis: sorted.map(([k]) => String(k)),
    yAxis: sorted.map(([, v]) => v),
  }
}

function buildPieSeries(data: any[]) {
  let withQr = 0
  let withoutQr = 0
  for (const row of data) {
    const has = Boolean(row?.qrCodeFileId)
    if (has) withQr++
    else withoutQr++
  }
  return [
    { name: '有二维码', value: withQr },
    { name: '未生成', value: withoutQr },
  ]
}

function initCharts() {
  if (chartBarEl.value && !chartBar) chartBar = echarts.init(chartBarEl.value)
  if (chartPieEl.value && !chartPie) chartPie = echarts.init(chartPieEl.value)
}

function renderCharts() {
  const list = tablesData.value || []
  initCharts()
  if (chartBar) {
    const bar = buildBarSeries(list)
    chartBar.setOption({
      title: { text: '桌号分布', left: 'center' },
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 55, bottom: 40 },
      xAxis: {
        type: 'category',
        data: bar.xAxis,
        axisLabel: { interval: 0, rotate: 0 },
      },
      yAxis: { type: 'value' },
      series: [
        {
          name: '数量',
          type: 'bar',
          data: bar.yAxis,
          itemStyle: { borderRadius: [6, 6, 0, 0] },
        },
      ],
    })
  }

  if (chartPie) {
    const pie = buildPieSeries(list)
    chartPie.setOption({
      title: { text: '二维码状态', left: 'center' },
      tooltip: { trigger: 'item' },
      legend: { bottom: 0 },
      series: [
        {
          name: '数量',
          type: 'pie',
          radius: ['35%', '65%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 8, borderColor: '#fff', borderWidth: 2 },
          data: pie,
        },
      ],
    })
  }
}

async function callQueryTables() {
  cloudResult.value = ''
  try {
    const res = await callCloudFunction('queryTables', {})
    cloudResult.value = JSON.stringify(res, null, 2)

    if (res?.success && Array.isArray(res.data)) {
      tablesData.value = res.data
      await nextTick()
      renderCharts()
    } else {
      tablesData.value = []
    }
  } catch (e: any) {
    cloudResult.value = e?.message || '调用失败'
  }
}

async function loadChartsOnMount() {
  if (auth.status !== 'authenticated') return
  await callQueryTables()
}

// 图表容器尺寸变化时重新适配
const onResize = () => {
  chartBar?.resize()
  chartPie?.resize()
}

onMounted(() => {
  loadChartsOnMount().catch(() => {})
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  chartBar?.dispose()
  chartPie?.dispose()
  chartBar = null
  chartPie = null
})
</script>

<template>
  <div class="page-wrap">
    <div class="page-header">
      <div>
        <h1 class="page-title">控制台首页</h1>
        <div class="page-subtitle">查看桌号数据概览、二维码状态和快捷操作</div>
      </div>
      <div v-if="auth.status === 'authenticated'" class="flex items-center gap-2">
        <el-tag :type="auth.loggedIn ? 'success' : 'info'" effect="dark">
          {{ auth.loggedIn ? '已登录' : '游客模式' }}
        </el-tag>
        <span class="text-xs text-slate-500">ID: {{ auth.loggedIn ? auth.cloudID : 'N/A' }}</span>
      </div>
    </div>

    <div v-if="auth.error" class="mb-4 p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
      初始化错误：{{ auth.error }}
      <el-button size="small" type="danger" plain class="ml-4" @click="auth.reset()">重置</el-button>
    </div>

    <div v-if="auth.status === 'authenticated'">
      <div class="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-5">
        <el-card shadow="hover" class="panel-muted">
          <template #header>
            <div>
              <div class="section-title">快捷功能</div>
              <div class="section-tip">常用云函数调试入口</div>
            </div>
          </template>
          <div class="flex flex-col gap-2">
            <el-button type="primary" plain @click="callQueryTables">刷新图表数据</el-button>
          </div>
        </el-card>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <el-card shadow="hover">
          <template #header>
            <div>
              <div class="section-title">桌号分布详情</div>
              <div class="section-tip">展示 tables 表中各桌号的已创建订单数量</div>
            </div>
          </template>
          <div class="rounded-xl border border-slate-200 bg-slate-50 p-2">
            <div ref="chartBarEl" class="w-full h-80" />
          </div>
        </el-card>
        <el-card shadow="hover">
          <template #header>
            <div>
              <div class="section-title">二维码生成状态统计</div>
              <div class="section-tip">区分已生成与待生成的占比</div>
            </div>
          </template>
          <div class="rounded-xl border border-slate-200 bg-slate-50 p-2">
            <div ref="chartPieEl" class="w-full h-80" />
          </div>
        </el-card>
      </div>

      <el-collapse class="debug-panel mt-5 page-card overflow-hidden">
        <el-collapse-item title="查看云函数调用原始返回 (Debug)" name="debug">
          <pre>{{ cloudResult }}</pre>
        </el-collapse-item>
      </el-collapse>
    </div>

    <div v-else class="page-card flex flex-col items-center justify-center py-20 text-slate-400">
      <el-icon class="is-loading text-4xl mb-4"><Loading /></el-icon>
      <p>{{ auth.status === 'initializing' ? '正在连接云开发环境...' : '环境未准备就绪' }}</p>
    </div>
  </div>
</template>

