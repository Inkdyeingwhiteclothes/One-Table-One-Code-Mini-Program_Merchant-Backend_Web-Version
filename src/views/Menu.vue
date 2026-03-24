<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAuthStore } from '../stores/auth'
import { callCloudFunction } from '../api/cloud'

const auth = useAuthStore()

const loading = ref(false)
const categories = ref<any[]>([])
const categoryOptions = ref<Array<{ categoryNo: string; name: string }>>([])
const cloudResult = ref('')

async function fetchMenu() {
  loading.value = true
  try {
    cloudResult.value = ''
    const res = await callCloudFunction('menuList', {})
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

async function fetchCategoryOptions() {
  const res = await callCloudFunction('dishCategoriesList', { onlyActive: false })
  cloudResult.value = JSON.stringify(res, null, 2)
  const list = Array.isArray(res?.categories) ? res.categories : []
  categoryOptions.value = list.map((c: any) => ({
    categoryNo: String(c?.categoryNo ?? ''),
    name: String(c?.name ?? ''),
  }))
}

// ========== 菜品 CRUD ==========
const dishDialogVisible = ref(false)
const savingDish = ref(false)
const dishEditMode = ref<'create' | 'edit'>('create')
const dishForm = ref({
  _id: '',
  dishNo: '',
  name: '',
  price: 0,
  sort: 0,
  categoryId: '',
  isActive: true,
})

function openCreateDishDialog() {
  dishEditMode.value = 'create'
  dishForm.value = {
    _id: '',
    dishNo: '',
    name: '',
    price: 0,
    sort: 0,
    categoryId: '',
    isActive: true,
  }
  dishDialogVisible.value = true
}

function openEditDishDialog(row: any, categoryNo: string) {
  dishEditMode.value = 'edit'
  dishForm.value = {
    _id: String(row?._id ?? ''),
    dishNo: String(row?.dishNo ?? ''),
    name: String(row?.name ?? ''),
    price: Number(row?.price ?? 0),
    sort: Number(row?.sort ?? 0),
    categoryId: String(row?.categoryId ?? categoryNo ?? ''),
    isActive: Boolean(row?.isActive ?? true),
  }
  dishDialogVisible.value = true
}

async function saveDish() {
  if (!dishForm.value.dishNo) {
    ElMessage.error('请填写 dishNo')
    return
  }
  if (!dishForm.value.name) {
    ElMessage.error('请填写 菜品名称')
    return
  }
  if (!dishForm.value.categoryId) {
    ElMessage.error('请选择 分类')
    return
  }
  if (dishEditMode.value === 'edit' && !dishForm.value._id) {
    ElMessage.error('缺少记录 _id，无法编辑该菜品')
    return
  }

  savingDish.value = true
  try {
    cloudResult.value = ''
    const res = await callCloudFunction('dishUpsert', {
      ...dishForm.value,
    })
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success(dishEditMode.value === 'edit' ? '修改成功' : '新增成功')
    dishDialogVisible.value = false
    await fetchMenu()
  } catch (e: any) {
    cloudResult.value = e?.message || '保存失败'
    ElMessage.error(cloudResult.value)
  } finally {
    savingDish.value = false
  }
}

async function deleteDish(dishNo: string) {
  if (!dishNo) return
  try {
    await ElMessageBox.confirm(`确认删除菜品 ${dishNo}？`, '删除菜品', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })

    cloudResult.value = ''
    const res = await callCloudFunction('dishDelete', { dishNo })
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success('删除成功')
    await fetchMenu()
  } catch (e: any) {
    if (String(e?.message || '').includes('cancel')) return
    cloudResult.value = e?.message || '删除失败'
    ElMessage.error(cloudResult.value)
  }
}

onMounted(async () => {
  if (auth.status !== 'authenticated') {
    await auth.ensureAuthenticated().catch(() => {})
  }
  if (auth.status === 'authenticated') {
    await fetchMenu()
    await fetchCategoryOptions()
  }
})
</script>

<template>
  <div class="page-wrap">
    <div class="page-header">
      <div>
        <h1 class="page-title">菜单管理</h1>
        <div class="page-subtitle">按分类维护菜品信息，支持新增、编辑和删除</div>
      </div>
      <div class="flex items-center gap-3">
        <el-button type="primary" plain :loading="loading" @click="fetchMenu">刷新</el-button>
        <el-button type="success" @click="openCreateDishDialog()">新增菜品</el-button>
      </div>
    </div>

    <div v-if="!loading && (!categories || categories.length === 0)" class="page-card p-8 text-center">
      <el-empty description="暂无菜单数据，点击右上角新增菜品开始配置">
        <el-button type="primary" @click="openCreateDishDialog()">立即新增</el-button>
      </el-empty>
    </div>

    <el-collapse v-loading="loading" v-else class="page-card menu-collapse overflow-hidden" accordion>
      <el-collapse-item
        v-for="cat in categories"
        :key="cat?.categoryNo"
      >
        <template #title>
          <div class="menu-cat-title">
            <span class="menu-cat-name">{{ cat?.name ?? '未命名分类' }}</span>
            <span class="menu-cat-count">{{ (cat?.dishes || []).length }}</span>
          </div>
        </template>
        <div class="table-shell pt-1">
          <el-table :data="cat?.dishes || []" stripe border style="width: 100%">
            <el-table-column prop="dishNo" label="序号" width="90" />
            <el-table-column prop="name" label="菜品" min-width="160" />
            <el-table-column prop="price" label="价格" width="120" />
            <el-table-column prop="sort" label="排序" width="100" />
            <el-table-column prop="isActive" label="是否启用" width="120" />
            <el-table-column label="操作" width="180">
              <template #default="{ row }">
                <div class="flex items-center gap-2">
                  <el-button
                    size="small"
                    plain
                    @click="openEditDishDialog(row, cat?.categoryNo)"
                  >
                    编辑
                  </el-button>
                  <el-button size="small" type="danger" plain @click="deleteDish(row?.dishNo)">删除</el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-collapse-item>
    </el-collapse>

    <el-collapse class="debug-panel mt-5 page-card overflow-hidden">
      <el-collapse-item title="查看云函数调用返回 (Debug)" name="debug">
        <pre>{{ cloudResult }}</pre>
      </el-collapse-item>
    </el-collapse>

    <el-dialog
      v-model="dishDialogVisible"
      :title="dishEditMode === 'edit' ? '编辑菜品' : '新增菜品'"
      width="520px"
      :close-on-click-modal="false"
    >
      <el-form :model="dishForm" label-width="90px">
        <el-form-item label="dishNo">
          <el-input
            v-model="dishForm.dishNo"
            placeholder="例如 1001"
            :disabled="dishEditMode === 'edit'"
          />
        </el-form-item>
        <el-form-item label="名称">
          <el-input v-model="dishForm.name" placeholder="菜品名称" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="dishForm.categoryId" style="width: 100%">
            <el-option v-for="c in categoryOptions" :key="c.categoryNo" :label="c.name" :value="c.categoryNo" />
          </el-select>
        </el-form-item>
        <el-form-item label="价格">
          <el-input-number v-model="dishForm.price" :min="0" :step="1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="dishForm.sort" :min="0" :step="1" style="width: 100%" />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="dishForm.isActive" />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dishDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingDish" @click="saveDish">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.menu-cat-title {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.menu-cat-name {
  color: #1f2937;
  font-size: 14px;
  font-weight: 700;
}

.menu-cat-count {
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  border: 1px solid #bfdbfe;
  background: #eaf2ff;
  color: #245ecf;
  font-size: 12px;
  line-height: 20px;
  text-align: center;
  font-weight: 700;
}

.menu-collapse :deep(.el-collapse-item__header) {
  height: 56px;
  padding: 0 16px;
  border-bottom: 1px solid #eef2f8;
  background: #fcfdff;
}

.menu-collapse :deep(.el-collapse-item__wrap) {
  border-bottom: 1px solid #eef2f8;
  background: #ffffff;
}

.menu-collapse :deep(.el-collapse-item__content) {
  padding-bottom: 12px;
}
</style>

