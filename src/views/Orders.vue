<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAuthStore } from '../stores/auth'
import { callCloudFunction } from '../api/cloud'

const auth = useAuthStore()

const loading = ref(false)
const orders = ref<any[]>([])
const cloudResult = ref('')
const dishOptions = ref<any[]>([])

// 每行的状态选择：按 orderId 缓存，避免直接改云函数返回对象导致难以追踪
const payStatusMap = ref<Record<string, string>>({})
const orderStatusMap = ref<Record<string, string>>({})
const updatingOrderId = ref<string>('')

const rows = computed(() => orders.value || [])
const detailDialogVisible = ref(false)
const currentOrder = ref<any>(null)

const ORDER_STATUS_OPTIONS = [
  { label: '已创建', value: 'CREATED' },
  { label: '已取消', value: 'CANCELLED' },
  { label: '等待配餐', value: 'PREPARING' },
  { label: '等待配送', value: 'DELIVERING' },
  { label: '已完成', value: 'COMPLETED' },
]

function normalizeOrderStatus(v: any) {
  const s = String(v ?? '').trim().toUpperCase()
  if (!s) return 'CREATED'
  if (s === 'CANCEL') return 'CANCELLED'
  if (s === 'COMPLETE') return 'COMPLETED'
  return s
}

function getOrderId(row: any) {
  return row?._id || row?.orderId || ''
}

function safeNumber(v: any, fallback = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

const currentOrderItems = computed(() => {
  const items = currentOrder.value?.items
  if (!Array.isArray(items) || items.length === 0) return []

  // 兼容数组结构：[dishNo, name, unitPrice, qty, _, amount, remark]
  if (Array.isArray(items[0])) {
    return items.map((it: any[]) => {
      const dishNo = String(it?.[0] ?? '')
      const dishName = String(it?.[1] ?? '')
      const unitPrice = safeNumber(it?.[2], 0)
      const qty = safeNumber(it?.[3], 0)
      const amount = safeNumber(it?.[5], unitPrice * qty)
      const remark = String(it?.[6] ?? '')
      return { dishNo, dishName, unitPrice, qty, amount, remark }
    })
  }

  // 兼容对象结构：{ dishNo, dishName, unitPrice, qty, amount, remark }
  return items.map((it: any) => {
    const dishNo = String(it?.dishNo ?? it?.dishId ?? '')
    const dishName = String(it?.dishName ?? it?.name ?? '')
    const unitPrice = safeNumber(it?.unitPrice ?? it?.price, 0)
    const qty = safeNumber(it?.qty, 0)
    const amount = safeNumber(it?.amount, unitPrice * qty)
    const remark = String(it?.remark ?? '')
    return { dishNo, dishName, unitPrice, qty, amount, remark }
  })
})

function openOrderDetail(row: any) {
  currentOrder.value = row || null
  detailDialogVisible.value = true
}

// ========== 创建订单（ordersCreate） ==========
const createDialogVisible = ref(false)
const creating = ref(false)

const createForm = ref({
  tableNo: '',
  orderType: 'DINE_IN',
  payStatus: 'UNPAID',
  orderStatus: 'CREATED',
  scene: '',
  discountAmount: 0,
  totalAmount: '',
  selectedDishNos: [] as string[],
})
const dishQtyMap = ref<Record<string, number>>({})

const selectedDishes = computed(() => {
  const selected = createForm.value.selectedDishNos || []
  return selected
    .map((dishNo) => dishOptions.value.find((d: any) => String(d?.dishNo ?? '') === String(dishNo)))
    .filter(Boolean)
})

const selectedTotalAmount = computed(() => {
  return selectedDishes.value.reduce((sum: number, d: any) => {
    const dishNo = String(d?.dishNo ?? '')
    const qty = Number(dishQtyMap.value[dishNo] ?? 1)
    const price = Number(d?.price ?? 0)
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1
    const safePrice = Number.isFinite(price) ? price : 0
    return sum + safePrice * safeQty
  }, 0)
})

watch(
  () => createForm.value.selectedDishNos.slice(),
  (next) => {
    const nextMap: Record<string, number> = {}
    for (const dishNo of next) {
      const key = String(dishNo)
      const oldQty = Number(dishQtyMap.value[key] ?? 1)
      nextMap[key] = Number.isFinite(oldQty) && oldQty > 0 ? oldQty : 1
    }
    dishQtyMap.value = nextMap
  },
  { immediate: true },
)

function closeCreateDialog() {
  createDialogVisible.value = false
}

async function createOrder() {
  if (!createForm.value.tableNo) {
    ElMessage.error('请填写 tableNo')
    return
  }

  const selected = createForm.value.selectedDishNos || []
  if (!Array.isArray(selected) || selected.length === 0) {
    ElMessage.error('请至少选择 1 个菜品')
    return
  }

  const selectedItems = selectedDishes.value

  if (selectedItems.length === 0) {
    ElMessage.error('未匹配到有效菜品，请重新选择')
    return
  }

  // 按 ordersCreate 现有约定，组装 7 位数组，索引 5 为 amount
  const items = selectedItems.map((d: any) => {
    const dishNo = String(d?.dishNo ?? '')
    const price = Number(d?.price ?? 0)
    const rawQty = Number(dishQtyMap.value[dishNo] ?? 1)
    const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1
    const amount = Number.isFinite(price) ? price * qty : 0
    return [
      dishNo,
      String(d?.name ?? ''),
      price,
      qty,
      0,
      amount,
      '',
    ]
  })

  creating.value = true
  try {
    const payload: Record<string, any> = {
      tableNo: createForm.value.tableNo,
      orderType: createForm.value.orderType,
      payStatus: createForm.value.payStatus,
      orderStatus: createForm.value.orderStatus,
      scene: createForm.value.scene,
      items,
      discountAmount: createForm.value.discountAmount,
    }

    if (createForm.value.totalAmount !== '') payload.totalAmount = createForm.value.totalAmount

    cloudResult.value = ''
    const res = await callCloudFunction('ordersCreate', payload)
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success('创建成功')
    closeCreateDialog()
    await fetchOrders()
  } catch (e: any) {
    cloudResult.value = e?.message || '创建失败'
    ElMessage.error(cloudResult.value)
  } finally {
    creating.value = false
  }
}

async function fetchDishOptions() {
  try {
    const res = await callCloudFunction('dishesList', { onlyActive: true })
    dishOptions.value = Array.isArray(res?.dishes) ? res.dishes : []
  } catch {
    dishOptions.value = []
  }
}

// ========== 删除订单（ordersDelete） ==========
async function deleteOrder(orderId: string) {
  if (!orderId) return
  try {
    await ElMessageBox.confirm(`确认删除订单 ${orderId}？`, '删除订单', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })

    cloudResult.value = ''
    const res = await callCloudFunction('ordersDelete', { orderId })
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success('删除成功')
    await fetchOrders()
  } catch (e: any) {
    if (String(e?.message || '').includes('cancel')) return
    cloudResult.value = e?.message || '删除失败'
    ElMessage.error(cloudResult.value)
  }
}

async function fetchOrders() {
  loading.value = true
  try {
    cloudResult.value = ''
    const res = await callCloudFunction('ordersList', { page: 1, pageSize: 20 })
    cloudResult.value = JSON.stringify(res, null, 2)
    orders.value = Array.isArray(res?.data) ? res.data : []

    // 初始化选择项（如果之前有缓存就保留）
    const nextPay: Record<string, string> = {}
    const nextOrder: Record<string, string> = {}
    for (const row of orders.value) {
      const id = row?._id || row?.orderId
      if (!id) continue
      nextPay[id] = payStatusMap.value[id] ?? row?.payStatus ?? 'UNPAID'
      const currentStatus = orderStatusMap.value[id] ?? row?.orderStatus ?? 'CREATED'
      nextOrder[id] = normalizeOrderStatus(currentStatus)
    }
    payStatusMap.value = { ...payStatusMap.value, ...nextPay }
    orderStatusMap.value = { ...orderStatusMap.value, ...nextOrder }
  } catch (e: any) {
    cloudResult.value = e?.message || '调用失败'
    ElMessage.error(cloudResult.value)
    orders.value = []
  } finally {
    loading.value = false
  }
}

async function updateOrderStatus(orderId: string) {
  if (!orderId) return
  updatingOrderId.value = orderId
  try {
    const payStatus = payStatusMap.value[orderId] ?? 'UNPAID'
    const orderStatus = normalizeOrderStatus(orderStatusMap.value[orderId] ?? 'CREATED')
    const res = await callCloudFunction('ordersUpdateStatus', { orderId, payStatus, orderStatus })
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success('状态更新成功')
    await fetchOrders()
  } catch (e: any) {
    cloudResult.value = e?.message || '更新失败'
    ElMessage.error(cloudResult.value)
  } finally {
    updatingOrderId.value = ''
  }
}

onMounted(async () => {
  if (auth.status !== 'authenticated') {
    await auth.ensureAuthenticated().catch(() => {})
  }
  if (auth.status === 'authenticated') {
    await fetchDishOptions()
    await fetchOrders()
  }
})
</script>

<template>
  <div class="page-wrap">
    <div class="page-header">
      <div>
        <h1 class="page-title">订单管理</h1>
        <div class="page-subtitle">查看订单列表、修改状态并维护订单记录</div>
      </div>
      <div class="flex items-center gap-3">
        <el-button type="primary" plain :loading="loading" @click="fetchOrders">刷新</el-button>
        <el-button type="success" @click="createDialogVisible = true">创建订单</el-button>
      </div>
    </div>

    <div class="page-card table-shell">
      <el-table v-loading="loading" :data="rows" stripe border style="width: 100%" @row-click="openOrderDetail">
        <el-table-column prop="tableNo" label="桌号" width="90" />
        <el-table-column prop="totalAmount" label="总金额" width="120" />
        <el-table-column prop="payStatus" label="支付状态" width="140">
          <template #default="{ row }">
            <el-select
              v-model="payStatusMap[getOrderId(row)]"
              size="small"
              class="w-28"
              @click.stop
            >
              <el-option label="UNPAID" value="UNPAID" />
              <el-option label="PAID" value="PAID" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column prop="orderStatus" label="订单状态" width="160">
          <template #default="{ row }">
            <el-select
              v-model="orderStatusMap[getOrderId(row)]"
              size="small"
              class="w-36"
              @click.stop
            >
              <el-option
                v-for="item in ORDER_STATUS_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column prop="orderType" label="类型" width="120" />
        <el-table-column prop="createdAt" label="创建时间" />
        <el-table-column label="操作" width="250">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <el-button size="small" plain @click.stop="openOrderDetail(row)">
                详情
              </el-button>
              <el-button
                size="small"
                type="success"
                plain
                :loading="updatingOrderId === getOrderId(row)"
                @click="updateOrderStatus(getOrderId(row))"
              >
                更新状态
              </el-button>
              <el-button size="small" type="danger" plain @click="deleteOrder(getOrderId(row))">
                删除
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="createDialogVisible" title="创建订单" width="640px" :close-on-click-modal="false">
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="桌号">
          <el-input v-model="createForm.tableNo" placeholder="例如 1" />
        </el-form-item>
        <el-form-item label="订单类型">
          <el-select v-model="createForm.orderType" placeholder="请选择类型" style="width: 100%">
            <el-option label="DINE_IN" value="DINE_IN" />
            <el-option label="TAKEOUT" value="TAKEOUT" />
          </el-select>
        </el-form-item>
        <el-form-item label="支付状态">
          <el-select v-model="createForm.payStatus" style="width: 100%">
            <el-option label="UNPAID" value="UNPAID" />
            <el-option label="PAID" value="PAID" />
          </el-select>
        </el-form-item>
        <el-form-item label="订单状态">
          <el-select v-model="createForm.orderStatus" style="width: 100%">
            <el-option
              v-for="item in ORDER_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="Scene">
          <el-input v-model="createForm.scene" placeholder="可选" />
        </el-form-item>
        <el-form-item label="折扣金额">
          <el-input-number v-model="createForm.discountAmount" :min="0" :step="1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="总金额(可选)">
          <el-input v-model="createForm.totalAmount" placeholder="留空则由 items 计算" />
        </el-form-item>
        <el-form-item label="菜品选择">
          <el-select
            v-model="createForm.selectedDishNos"
            multiple
            filterable
            collapse-tags
            collapse-tags-tooltip
            placeholder="请选择菜品（可多选）"
            style="width: 100%"
          >
            <el-option
              v-for="dish in dishOptions"
              :key="dish?._id || dish?.dishNo"
              :label="`${dish?.name || '未命名'}（${dish?.dishNo || '-'}）¥${dish?.price ?? 0}`"
              :value="String(dish?.dishNo ?? '')"
            />
          </el-select>
          <div class="text-xs text-gray-500 mt-2">
            勾选式多选；勾选后可在下方单独调整每个菜品数量。
          </div>
        </el-form-item>
        <el-form-item label="已选菜品" v-if="selectedDishes.length > 0">
          <div class="w-full rounded border border-slate-200 bg-slate-50 p-2 text-sm">
            <div v-for="d in selectedDishes" :key="d?.dishNo || d?._id" class="flex items-center gap-3 py-1">
              <div class="flex-1 text-slate-700">
                {{ `${d?.name || '未命名'}（${d?.dishNo || '-'}）¥${d?.price ?? 0}` }}
              </div>
              <el-input-number
                v-model="dishQtyMap[String(d?.dishNo ?? '')]"
                :min="1"
                :step="1"
                controls-position="right"
                size="small"
              />
            </div>
            <div class="mt-2 border-t border-slate-200 pt-2 text-right font-medium text-slate-700">
              预计总额：¥{{ selectedTotalAmount }}
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="closeCreateDialog">取消</el-button>
        <el-button type="primary" :loading="creating" @click="createOrder">提交</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="detailDialogVisible"
      title="订单详情"
      width="760px"
      :close-on-click-modal="false"
    >
      <div class="mb-3 text-sm text-slate-600">
        <span class="mr-4">订单ID：{{ getOrderId(currentOrder) || '-' }}</span>
        <span class="mr-4">桌号：{{ currentOrder?.tableNo ?? '-' }}</span>
        <span class="mr-4">状态：{{ currentOrder?.orderStatus ?? '-' }}</span>
      </div>
      <el-table :data="currentOrderItems" stripe border style="width: 100%">
        <el-table-column prop="dishNo" label="菜品编号" width="120" />
        <el-table-column prop="dishName" label="菜品名称" min-width="160" />
        <el-table-column prop="unitPrice" label="单价" width="100" />
        <el-table-column prop="qty" label="数量" width="90" />
        <el-table-column prop="amount" label="小计" width="100" />
        <el-table-column prop="remark" label="备注" min-width="140" />
      </el-table>
      <div class="mt-3 text-right text-sm font-medium text-slate-700">
        菜品合计：¥{{
          currentOrderItems.reduce((sum: number, it: any) => sum + safeNumber(it?.amount, 0), 0)
        }}
      </div>
      <template #footer>
        <el-button @click="detailDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <el-collapse class="debug-panel mt-5 page-card overflow-hidden">
      <el-collapse-item title="查看云函数调用返回 (Debug)" name="debug">
        <pre>{{ cloudResult }}</pre>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

