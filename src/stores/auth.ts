import { defineStore } from 'pinia'
import { initCloud } from '@wxcloud/cloud-sdk'

type AuthStatus = 'idle' | 'initializing' | 'authenticated' | 'error'

const cloudClient = initCloud()

export const useAuthStore = defineStore('auth', {
  state: () => ({
    status: 'idle' as AuthStatus,
    error: '' as string,
    loggedIn: false,
    cloudID: '' as string,
    // 微信云开发 Web SDK 初始化后的实例对象（类型在接入 SDK 后再补齐）
    cloudInstance: null as any,
  }),
  actions: {
    async ensureAuthenticated(): Promise<boolean> {
      if (this.status === 'authenticated' && this.cloudInstance) return true

      this.status = 'initializing'
      this.error = ''

      const officialAppid = import.meta.env.VITE_OFFICIAL_ACCOUNT_APPID as string | undefined
      const resourceAppid = import.meta.env.VITE_RESOURCE_APPID as string | undefined
      const resourceEnv = import.meta.env.VITE_RESOURCE_ENV as string | undefined

      if (!officialAppid || !resourceAppid || !resourceEnv) {
        this.setError(
          '缺少环境变量：VITE_OFFICIAL_ACCOUNT_APPID / VITE_RESOURCE_APPID / VITE_RESOURCE_ENV',
        )
        return false
      }

      try {
        const url = new URL(window.location.href)
        const oauthredirect = url.searchParams.get('oauthredirect')
        const accessToken = url.searchParams.get('access_token')
        const refreshToken = url.searchParams.get('refresh_token')

        // 公众号网页授权登录态校验
        const checkLoginOptions: any = {
          provider: 'OfficialAccount',
          appid: officialAppid,
          resourceAppid, // 明确指定资源方 AppID
        }

        // 登录回调后可从 URL 拿到 token（极简示例约定 oauthredirect=1）
        if (oauthredirect === '1' && accessToken && refreshToken) {
          checkLoginOptions.accessToken = accessToken
          checkLoginOptions.refreshToken = refreshToken
        }

        const result = await cloudClient.checkLogin(checkLoginOptions)
        const isLoggedIn = result?.errCode === 0 && result?.loggedIn

        // 未登录也允许初始化：走 identityless（不依赖公众号登录态）
        const instance = new (cloudClient as any).Cloud({
          appid: officialAppid,
          resourceAppid,
          resourceEnv,
          identityless: !isLoggedIn,
        })

        await instance.init()

        this.loggedIn = Boolean(isLoggedIn)
        this.status = 'authenticated'
        this.cloudInstance = instance
        this.cloudID = isLoggedIn ? result?.cloudID || '' : ''
        return true
      } catch (e: any) {
        // checkLogin 失败时也尝试 identityless 初始化，保证“未认证状态登录”可用
        try {
          const instance = new (cloudClient as any).Cloud({
            appid: officialAppid,
            resourceAppid,
            resourceEnv,
            identityless: true,
          })

          await instance.init()

          this.loggedIn = false
          this.status = 'authenticated'
          this.cloudInstance = instance
          this.cloudID = ''
          return true
        } catch (e2: any) {
          this.setError(e2?.message || e?.message || '认证初始化失败')
          return false
        }
      }
    },
    setError(message: string) {
      this.error = message
      this.status = 'error'
    },
    reset() {
      this.status = 'idle'
      this.error = ''
      this.loggedIn = false
      this.cloudID = ''
      this.cloudInstance = null
    },
  },
})

