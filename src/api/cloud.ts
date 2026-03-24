import { useAuthStore } from '../stores/auth'

/**
 * 统一封装云函数调用，减少页面重复判断：
 * - 未初始化：抛出错误
 * - 未登录：允许 identityless 模式调用（具体权限由云函数自身决定）
 */
export async function callCloudFunction<T = any>(
  name: string,
  data: Record<string, any> = {},
): Promise<T> {
  const auth = useAuthStore()

  if (!auth.cloudInstance) {
    throw new Error('云实例未初始化：请先完成云开发登录态校验')
  }

  const res = await auth.cloudInstance.callFunction({
    name,
    data,
  })

  // 云函数返回结构：{ result: ... }
  return res?.result as T
}

