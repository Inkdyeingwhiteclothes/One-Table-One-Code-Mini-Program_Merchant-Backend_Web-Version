<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAuthStore } from '../stores/auth'
import { callCloudFunction } from '../api/cloud'

const auth = useAuthStore()

const loading = ref(false)
const categories = ref<any[]>([])
const dishes = ref<any[]>([])
const selectedCategoryNo = ref<string>('')

const cloudResult = ref('')
const onlyActive = ref(true)

// ========== 分类 CRUD ==========
const categoryDialogVisible = ref(false)
const savingCategory = ref(false)
const categoryEditMode = ref<'create' | 'edit'>('create')
const categoryForm = ref({
  _id: '',
  categoryNo: '',
  name: '',
  isActive: true,
})

function openCreateCategoryDialog() {
  categoryEditMode.value = 'create'
  categoryForm.value = {
    _id: '',
    categoryNo: '',
    name: '',
    isActive: true,
  }
  categoryDialogVisible.value = true
}

function openEditCategoryDialog(row: any) {
  categoryEditMode.value = 'edit'
  categoryForm.value = {
    _id: String(row?._id ?? ''),
    categoryNo: String(row?.categoryNo ?? ''),
    name: String(row?.name ?? ''),
    isActive: Boolean(row?.isActive ?? true),
  }
  categoryDialogVisible.value = true
}

async function saveCategory() {
  if (!categoryForm.value.categoryNo) {
    ElMessage.error('请填写 分类编号 categoryNo')
    return
  }
  if (!categoryForm.value.name) {
    ElMessage.error('请填写 分类名称')
    return
  }
  if (categoryEditMode.value === 'edit' && !categoryForm.value._id) {
    ElMessage.error('缺少记录 _id，无法编辑该分类')
    return
  }

  savingCategory.value = true
  try {
    cloudResult.value = ''
    const res = await callCloudFunction('dishCategoryUpsert', categoryForm.value)
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success(categoryEditMode.value === 'edit' ? '修改成功' : '新增成功')
    categoryDialogVisible.value = false
    await fetchCategories()

    // 维护当前选择的分类菜品列表
    if (selectedCategoryNo.value) await fetchDishes(selectedCategoryNo.value)
  } catch (e: any) {
    cloudResult.value = e?.message || '保存失败'
    ElMessage.error(cloudResult.value)
  } finally {
    savingCategory.value = false
  }
}

async function deleteCategory(categoryNo: string) {
  if (!categoryNo) return
  try {
    await ElMessageBox.confirm(`确认删除分类 ${categoryNo} ？（会同时删除该分类下的菜品）`, '删除分类', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })

    cloudResult.value = ''
    const res = await callCloudFunction('dishCategoryDelete', { categoryNo })
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success('删除成功')
    categoryDialogVisible.value = false

    // 如果当前展示的分类被删，清空菜品列表
    if (selectedCategoryNo.value === categoryNo) {
      dishes.value = []
      selectedCategoryNo.value = ''
    }

    await fetchCategories()
  } catch (e: any) {
    if (String(e?.message || '').includes('cancel')) return
    cloudResult.value = e?.message || '删除失败'
    ElMessage.error(cloudResult.value)
  }
}

async function fetchCategories() {
  loading.value = true
  try {
    cloudResult.value = ''
    const res = await callCloudFunction('dishCategoriesList', { onlyActive: onlyActive.value })
    cloudResult.value = JSON.stringify(res, null, 2)
    categories.value = Array.isArray(res?.categories) ? res.categories : []
  } catch (e: any) {
    cloudResult.value = e?.message || '调用失败'
    ElMessage.error(cloudResult.value)
    categories.value = []
  } finally {
    loading.value = false
  }
}

async function fetchDishes(categoryNo: string = '') {
  try {
    cloudResult.value = ''
    const payload: Record<string, any> = { onlyActive: onlyActive.value }
    if (categoryNo) payload.categoryNo = categoryNo
    const res = await callCloudFunction('dishesList', payload)
    cloudResult.value = JSON.stringify(res, null, 2)
    dishes.value = Array.isArray(res?.dishes) ? res.dishes : []
    selectedCategoryNo.value = categoryNo
  } catch (e: any) {
    cloudResult.value = e?.message || '调用失败'
    ElMessage.error(cloudResult.value)
    dishes.value = []
  }
}

onMounted(async () => {
  if (auth.status !== 'authenticated') {
    await auth.ensureAuthenticated().catch(() => {})
  }
  if (auth.status === 'authenticated') {
    await fetchCategories()
    // 默认加载全部菜品
    await fetchDishes('')
  }
})
</script>

<template>
  <div class="page-wrap">
    <div class="page-header">
      <div>
        <h1 class="page-title">菜品分类</h1>
        <div class="page-subtitle">维护分类并查看分类下菜品明细</div>
      </div>
      <div class="flex items-center gap-3">
        <div class="text-sm text-slate-500">全部</div>
        <el-switch v-model="onlyActive" active-text="仅启用" inactive-text="" />
        <el-button type="primary" plain :loading="loading" @click="fetchCategories">刷新分类</el-button>
        <el-button type="success" @click="openCreateCategoryDialog()">新增分类</el-button>
      </div>
    </div>

    <div class="grid grid-cols-1 gap-4">
      <div class="page-card table-shell">
        <div class="section-title mb-3">分类列表</div>
        <el-table v-loading="loading" :data="categories" stripe border style="width: 100%">
          <el-table-column prop="categoryNo" label="分类编号" width="100" />
          <el-table-column prop="name" label="分类名称" width="180" align="center" header-align="center">
            <template #default="{ row }">
              <el-tooltip :content="row?.name || ''" placement="top" :show-after="300">
                <div class="mx-auto max-w-[120px] truncate text-center">{{ row?.name || '-' }}</div>
              </el-tooltip>
            </template>
          </el-table-column>
          <el-table-column label="操作" min-width="220" align="right" header-align="right">
            <template #default="{ row }">
              <div class="flex items-center justify-end gap-2 flex-wrap">
                <el-button size="small" text @click="fetchDishes(row?.categoryNo)">查看</el-button>
                <el-button size="small" text @click="openEditCategoryDialog(row)">编辑</el-button>
                <el-button size="small" text type="danger" @click="deleteCategory(row?.categoryNo)">删除</el-button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="page-card table-shell">
        <div class="flex items-center justify-between mb-3">
          <div class="section-title">菜品列表</div>
          <div class="flex items-center gap-3">
            <div class="text-xs text-slate-400">当前分类：{{ selectedCategoryNo || '全部' }}</div>
            <el-button size="small" text @click="fetchDishes('')">查看全部</el-button>
          </div>
        </div>
        <el-alert
          v-if="!dishes || dishes.length === 0"
          type="info"
          show-icon
          :closable="false"
          class="mb-3"
        >
          暂无菜品（{{ selectedCategoryNo || '未选择分类' }}）
        </el-alert>

        <el-table v-else :data="dishes" stripe border style="width: 100%">
          <el-table-column prop="dishNo" label="序号" width="90" />
          <el-table-column prop="name" label="菜品" min-width="160" />
          <el-table-column prop="price" label="价格" width="120" />
          <el-table-column prop="sort" label="排序" width="100" />
          <el-table-column prop="isActive" label="是否启用" width="120" />
        </el-table>
      </div>
    </div>

    <el-collapse class="debug-panel mt-5 page-card overflow-hidden">
      <el-collapse-item title="查看云函数调用返回 (Debug)" name="debug">
        <pre>{{ cloudResult }}</pre>
      </el-collapse-item>
    </el-collapse>

    <el-dialog
      v-model="categoryDialogVisible"
      :title="categoryEditMode === 'edit' ? '编辑分类' : '新增分类'"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form :model="categoryForm" label-width="90px">
        <el-form-item label="categoryNo">
          <el-input
            v-model="categoryForm.categoryNo"
            placeholder="例如 1"
            :disabled="categoryEditMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="分类名称">
          <el-input v-model="categoryForm.name" placeholder="例如 热菜" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="categoryForm.isActive" />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="categoryDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingCategory" @click="saveCategory">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

