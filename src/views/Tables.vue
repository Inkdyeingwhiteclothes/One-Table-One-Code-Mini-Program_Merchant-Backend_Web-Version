<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useAuthStore } from '../stores/auth'
import { callCloudFunction } from '../api/cloud'

const auth = useAuthStore()

const loading = ref(false)
const tables = ref<any[]>([])
const cloudResult = ref('')

const tableNoInput = ref<string>('')
const qrImageUrl = ref<string>('')
const qrError = ref<string>('')

async function fetchTables() {
  loading.value = true
  try {
    cloudResult.value = ''
    const res = await callCloudFunction('tablesList', {})
    cloudResult.value = JSON.stringify(res, null, 2)
    tables.value = Array.isArray(res?.data) ? res.data : []
  } catch (e: any) {
    cloudResult.value = e?.message || '调用失败'
    ElMessage.error(cloudResult.value)
    tables.value = []
  } finally {
    loading.value = false
  }
}

async function downloadQrPreview(tableNo: string) {
  qrImageUrl.value = ''
  qrError.value = ''

  try {
    const res = await callCloudFunction('downloadTableQr', { tableNo })
    cloudResult.value = JSON.stringify(res, null, 2)

    const fileID = res?.fileID
    if (res?.success && fileID) {
      const tempRes = await (auth.cloudInstance as any).getTempFileURL({
        fileList: [{ fileID, maxAge: 7200 }],
      })

      const fileItem = tempRes?.fileList?.[0]
      if (fileItem?.status === 0 && fileItem?.tempFileURL) {
        qrImageUrl.value = fileItem.tempFileURL
      } else {
        qrError.value = '获取临时二维码 URL 失败'
      }
    } else if (res?.success === false) {
      qrError.value = res?.errorMessage || 'downloadTableQr 失败'
    } else {
      qrError.value = '二维码生成结果异常'
    }
  } catch (e: any) {
    cloudResult.value = e?.message || '调用失败'
    qrError.value = e?.message || '获取二维码失败'
  }
}

// 创建/更新桌号二维码（通过 quickstartFunctions.generateTableQr 实现）
async function generateQrForTable(tableNo: string) {
  qrImageUrl.value = ''
  qrError.value = ''
  tableNoInput.value = tableNo

  try {
    cloudResult.value = ''
    // upsert：如果已存在则更新二维码文件与数据库记录
    const genRes = await callCloudFunction('quickstartFunctions', {
      type: 'generateTableQr',
      tableNo,
      envVersion: 'release',
      checkPath: false,
    })
    cloudResult.value = JSON.stringify(genRes, null, 2)

    // 再拉取文件并预览
    await downloadQrPreview(tableNo)
  } catch (e: any) {
    cloudResult.value = e?.message || '调用失败'
    qrError.value = e?.message || '生成二维码失败'
  }
}

async function deleteTable(tableNo: string) {
  if (!tableNo) return
  try {
    await ElMessageBox.confirm(`确认删除桌号 ${tableNo} 及其二维码？`, '删除桌号', {
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      type: 'warning',
    })

    cloudResult.value = ''
    const res = await callCloudFunction('tablesDelete', { tableNo })
    cloudResult.value = JSON.stringify(res, null, 2)
    ElMessage.success('删除成功')

    // 如果当前预览对应桌号，清空预览
    if (tableNoInput.value === tableNo) {
      qrImageUrl.value = ''
      qrError.value = ''
    }
    await fetchTables()
  } catch (e: any) {
    // confirm 取消会抛错，这里忽略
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
    await fetchTables()
  }
})
</script>

<template>
  <div class="p-6">
    <div class="mb-4 flex items-center justify-between gap-3">
      <h1 class="text-2xl font-bold text-gray-800">桌号管理</h1>
      <el-button type="primary" :loading="loading" @click="fetchTables">刷新</el-button>
    </div>

    <el-card class="mb-6" header="桌号列表">
      <el-table v-loading="loading" :data="tables" stripe border style="width: 100%">
        <el-table-column prop="tableNo" label="桌号" width="120" />
        <el-table-column prop="scene" label="Scene" width="160" />
        <el-table-column label="是否已生成二维码" width="170">
          <template #default="{ row }">
            <el-tag :type="row?.qrCodeFileId ? 'success' : 'info'">
              {{ row?.qrCodeFileId ? '已生成' : '未生成' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180">
          <template #default="{ row }">
            <el-button size="small" type="primary" @click="generateQrForTable(row?.tableNo)">生成/更新</el-button>
            <el-button size="small" type="danger" class="ml-2" @click="deleteTable(row?.tableNo)">
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card header="二维码预览（按桌号生成）">
      <div class="flex items-center gap-3 mb-4">
        <el-input v-model="tableNoInput" placeholder="请输入 tableNo" class="!w-56" />
        <el-button type="primary" @click="generateQrForTable(tableNoInput)">生成</el-button>
      </div>

      <div v-if="qrImageUrl" class="flex items-center justify-center">
        <el-image :src="qrImageUrl" class="w-24 h-24 rounded border bg-white" :preview-src-list="[qrImageUrl]" />
      </div>
      <div v-else-if="qrError" class="text-sm text-red-500">{{ qrError }}</div>
      <div v-else class="text-sm text-gray-500">未生成</div>
    </el-card>

    <el-collapse class="mt-6 border-none bg-transparent">
      <el-collapse-item title="查看云函数调用返回 (Debug)" name="debug">
        <pre class="p-4 rounded bg-gray-900 text-green-400 text-xs overflow-auto max-h-60">{{ cloudResult }}</pre>
      </el-collapse-item>
    </el-collapse>
  </div>
</template>

