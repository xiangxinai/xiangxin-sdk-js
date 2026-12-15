# 象信 AI JavaScript / TypeScript SDK

`@xiangxinai/sdk` 是 [象信 AI](https://xiangxinai.cn) 的官方 JavaScript / TypeScript SDK，用于调用系统一模型**象信（xiangxin）**。

象信不生成文本：你给它一段**状态（state）**和一组**带类型的问题**，它一次前向就返回带校准概率的结构化答案。

| 题型 | 辅助函数 | 答案字段 |
|---|---|---|
| Noul 是非题 | `noul(instructions, criteria?)` | `.noul`：成立的概率 0–1 |
| Choice 单选题（≤ 255 个选项） | `choice(instructions, criteria)` | `.choice`、`.probabilities`、`.confidence` |
| Score 打分题（2–10 档） | `score(instructions, criteria)` | `.score`、`.legend`、`.probabilities`、`.confidence` |
| Box 图片定位 | `box(instructions)` | `.box`、`.confidence` |
| Span 文本提取 | `span(instructions)` | `.spans`、`.confidence` |

- 答案类型从问题自动推断：`answers.dept.choice` 的类型就是你写的选项名联合，例如 `'billing' | 'technical'`。
- 零运行时依赖，基于全局 `fetch`：Node.js ≥ 18、Deno、Bun、Cloudflare Workers 等均可使用，也可以传入自定义 `fetch`。
- 同时提供 ESM、CommonJS 与类型声明。
- 自动重试（429 / 529 / 5xx / 连接错误，指数退避加抖动，遵守 `retry-after`）、超时与 `AbortSignal` 取消。

完整文档：<https://docs.xiangxinai.cn/sdk/javascript>

## 安装

```bash
npm install @xiangxinai/sdk
# 或
pnpm add @xiangxinai/sdk
# 或
yarn add @xiangxinai/sdk
```

## 图片定位、文本提取与音视频联合判断

以下示例需要 0.4.0 或更高版本。设置 `XIANGXIN_API_KEY` 并准备示例中的本地文件。Node.js 的 `asset` 接受 Buffer 或 Uint8Array 及文件格式。

~~~ts
import { readFile } from 'node:fs/promises'
import { XiangxinClient, asset, box, span, noul } from '@xiangxinai/sdk'

const client = new XiangxinClient()
const result = await client.systemOne({
  state: { photo: '<pic>', text: '联系人张伟' },
  assets: { '<pic>': asset(await readFile('parcel.jpg'), 'jpg') },
  questions: { label: box('快递标签'), names: span('人名') },
})
console.log(result.answers.label.box, result.answers.names.spans)

const check = await client.systemOne({
  state: { clip: '<video>', call: '<audio>', listing: '蓝色手机' },
  assets: {
    '<video>': asset(await readFile('clip.mp4'), 'mp4'),
    '<audio>': asset(await readFile('call.wav'), 'wav'),
  },
  questions: { match: noul('画面、客服录音和商品描述中的手机颜色是否一致？') },
})
console.log(check.answers.match.noul)
~~~

`asset` 使用 base64 JSON 上传，编码后的整个请求不能超过 32 MiB。更大的请求可参考 [multipart 上传](https://docs.xiangxinai.cn/video#upload)。音频和视频标记只能放在 `state` 值中，含音视频的请求只支持 Choice、Score 和 Noul。视频自带同期声时直接上传视频即可，无需另传同一音轨。

## 快速开始

在 [控制台 → API 密钥](https://console.xiangxinai.cn/keys) 创建密钥，并设置环境变量：

```bash
export XIANGXIN_API_KEY="sk-xx-..."
```

```ts
import { XiangxinClient, choice, noul, score } from '@xiangxinai/sdk'

const client = new XiangxinClient() // 自动读取 XIANGXIN_API_KEY

const { answers, usage, model } = await client.systemOne({
  state: '我这个月被重复扣费了两次，客服三天都没回复，请尽快处理！',
  questions: {
    is_urgent: noul('这张工单是否需要当天处理？'),
    department: choice('应分派到哪个部门？', {
      billing: '扣费、发票、退款',
      technical: '报错、故障、无法登录',
      sales: '购买咨询、套餐升级',
    }),
    frustration: score('用户的情绪有多激动？', ['平静', '不满', '非常愤怒']),
  },
})

answers.is_urgent.noul          // 0.95
answers.department.choice       // 'billing'，类型为 'billing' | 'technical' | 'sales'
answers.department.confidence   // 0.81
answers.frustration.score       // 1.05
answers.frustration.legend['2'] // '非常愤怒'
console.log(model, usage.input_tokens) // xiangxin 296
```

CommonJS 同样可用：

```js
const { XiangxinClient, noul } = require('@xiangxinai/sdk')
```

问题也可以直接写成对象，与辅助函数完全等价：

```ts
await client.systemOne({
  state: { 标题: '无法登录', 正文: '输入验证码后一直转圈' },
  questions: {
    is_bug: { type: 'noul', instructions: '这是产品缺陷吗？' },
    severity: { type: 'score', instructions: '严重程度', criteria: ['轻微', '一般', '严重'] },
  },
})
```

## 模型

```ts
const models = await client.models.list()
for (const m of models) console.log(m.name, m.release_date, m.description)
```

只有一个模型：象信（xiangxin）。`models.list()` 列出可在 `model` 中使用的别名：

| 模型 | 说明 |
|---|---|
| `xiangxin` | 最新正式版，SDK 默认值 |

响应的 `model` 字段可能省略。可以用 `new XiangxinClient({ defaultModel })` 或单次调用的 `model` 覆盖。

## 读取响应头

```ts
const { data, response, requestId } = await client.systemOne({ state, questions }).withResponse()
response.headers.get('x-xiangxin-model-ms') // 模型耗时（毫秒）
```

## 错误处理

所有错误都继承自 `XiangxinError`：

| 错误类 | 状态码 | 场景 |
|---|---|---|
| `AuthenticationError` | 401 | API 密钥缺失、无效或已禁用 |
| `InsufficientBalanceError` | 402 | 余额不足，请到控制台充值 |
| `PermissionDeniedError` | 403 | 无权访问 |
| `NotFoundError` | 404 | 模型不存在（`model_not_found`） |
| `RequestTooLargeError` | 413 | 请求体过大 |
| `UnprocessableEntityError` | 422 | 请求校验失败（选项过多、超出 token 上限等） |
| `RateLimitError` | 429 | 超出速率限制（`.retryAfter` 为建议等待秒数） |
| `OverloadedError` | 529 | 服务过载，稍后重试 |
| `InternalServerError` | 其他 5xx | 服务端错误 |
| `APIConnectionError` / `APITimeoutError` | — | 网络错误 / 超时 |
| `APIUserAbortError` | — | 调用方通过 `AbortSignal` 取消 |

```ts
import { APIError, InsufficientBalanceError } from '@xiangxinai/sdk'

try {
  await client.systemOne({ state, questions })
} catch (err) {
  if (err instanceof InsufficientBalanceError) console.log('余额不足，请充值')
  else if (err instanceof APIError) console.log(err.status, err.detail, err.requestId)
  else throw err
}
```

## 重试、超时与取消

默认对 408、429、所有 5xx（含 529）以及连接错误 / 超时重试 2 次，指数退避（0.5 秒起翻倍，单次不超过 5 秒）加抖动；服务端返回 `retry-after-ms` / `retry-after` 时按其等待（超过 60 秒则改按退避）。重试请求带 `x-xiangxin-retry-count`。422 等客户端错误不会重试。

```ts
const client = new XiangxinClient({
  timeout: 10_000,                              // 每次尝试的超时（毫秒），默认 120000
  retry: { maxRetries: 4, backoffMaxMs: 4_000 },
})

const controller = new AbortController()
await client.systemOne({ state, questions }, { timeout: 5_000, retry: { maxRetries: 0 }, signal: controller.signal })
```

## 日志

`logLevel` 或环境变量 `XIANGXIN_LOG` 设为 `debug` / `info` / `warn`（默认）/ `error` / `off`。`info` 每个请求输出一行摘要，`debug` 额外输出请求头与正文。`Authorization` 等鉴权头会被隐去，SDK 任何情况下都不会记录 API 密钥。

```ts
const client = new XiangxinClient({ logLevel: 'info', logger: myLogger }) // logger 兼容 console
```

## 环境变量

| 变量 | 作用 | 默认值 |
|---|---|---|
| `XIANGXIN_API_KEY` | API 密钥（必填） | — |
| `XIANGXIN_BASE_URL` | API 根地址 | `https://api.xiangxinai.cn` |
| `XIANGXIN_DEFAULT_MODEL` | 默认模型 | `xiangxin` |
| `XIANGXIN_LOG` | 日志级别 | `warn` |

显式传入的参数优先于环境变量。

> [!WARNING]
> **不要把 API 密钥下发到浏览器。** 密钥属于组织，任何拿到它的人都能以你的组织身份调用并产生费用。请在你自己的服务端（Node.js、边缘函数等）调用象信，再由前端请求你的服务端代理。SDK 检测到浏览器环境时默认拒绝创建客户端；`dangerouslyAllowBrowser: true` 仅适用于内部工具等密钥不会外泄的场景。

## 开发

```bash
pnpm install
pnpm typecheck && pnpm test && pnpm build
```

## 许可证

Apache-2.0，见 [LICENSE](./LICENSE)。
