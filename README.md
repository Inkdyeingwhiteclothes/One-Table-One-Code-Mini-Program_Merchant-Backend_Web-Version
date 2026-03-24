# wxcloud-web-vue（Vue3 + Vite + Element Plus + Tailwind + Pinia）

这是一个 Web 端前端工程，用「微信小程序云开发 Web SDK」接入云函数能力。

当前支持“公众号网页授权登录模式”：
- `cloud.checkLogin` 检查登录态
- 未登录会调用 `cloud.startLogin` 发起网页授权重定向
- 登录成功后：`new cloud.Cloud(...).init()` 初始化资源方云环境

## 环境变量配置

在项目根目录修改 `.env.development` / `.env.production`（Vite 会自动读取对应环境变量）：

- `VITE_OFFICIAL_ACCOUNT_APPID`：公众号 AppID
- `VITE_RESOURCE_APPID`：资源方小程序 AppID（用于访问云开发资源）
- `VITE_RESOURCE_ENV`：资源方环境 ID
- `VITE_WX_AUTH_TYPE`：`snsapi_base` 或 `snsapi_userinfo`
- `VITE_CLOUD_REDIRECT_URI`：网页授权回调 URL（可选；留空则默认使用当前页面 `window.location.href`）

## 公众号/云开发侧需要完成的准备

1. 配置“公众号网页授权登录”的回调域名/回调 URL（与 `VITE_CLOUD_REDIRECT_URI` 或当前页面一致）
2. 配置云开发授权关系（资源方环境授权给公众号）
3. 部署你要联调的云函数（示例页面里会调用各云函数按钮）

## 本地运行

1. `npm install`
2. `npm run dev`

访问：
- `/` 查看登录状态
- `/dashboard` 会先做登录态校验，通过后可调用云函数
"# One-Table-One-Code-Mini-Program_QR-Code-Generation-End" 
"# One-Table-One-Code-Mini-Program_Merchant-Backend_Web-Version" 
