# magpie-openviking（lambxk fork）

上游：[`@openviking/magpie-plugin`](https://github.com/volcengine/OpenViking/tree/main/examples/magpie-memory-plugin)（npm 包 0.2.9，Apache-2.0）。
本仓库是 **0.2.9 的本地 fork**，只做下面这几处改动，方便以后按上游 diff 合并。

## 与上游的差异

1. **origin 白名单**：Magpie 新版把网关密钥请求标为 `gateway-key`，上游只认 `local` / `magpie-key`，导致召回直接返回 `unbound`。
   本 fork 在 `runtime.mjs`（召回）与 `capture.mjs`（采集）的白名单里加了 `"gateway-key"`。
2. **允许 http 连接（模型管理）**：`models/lib/config.mjs` 的 `normalizeURL` 上游只允许 loopback 用 http，
   本 fork 放开为任意主机可用 http（局域网 OpenViking 是 `http://10.10.4.6:1933`）。
3. **连接参数可在网页（Magpie 插件 Options）里直接设置**：除原有行为开关外，Options 还支持
   `url`、`apiKey`、`account`、`user`、`authMode`（也接受 `baseUrl` / `api_key` 等别名），以及 `connectionFile`。
   连接要素的优先级：**网页 Options > connection.json > ovcli.conf**。
   注意：`modelsEnabled` 要开启必须先把 Root Key 等模型管理参数配好（见下面「模型管理」一节）。
   另外模型管理的 agent id 从 `openviking-models` 改成 `openviking-models-local`，避免和原版
   `@openviking/magpie-plugin` 同时安装时冲突。
4. **配置固化在目录**：只要在网页 Options 里填了连接字段，插件会把它们写到
   `~/.openviking/magpie/connection.json`（容器内 `/config/home/.openviking/magpie/connection.json`，
   宿主机 `/root/magpie/config/home/.openviking/magpie/connection.json`，权限 0600）。之后即使 Options 清掉，
   连接仍从该文件读。也可以直接手写这个文件。
5. **上游更新检测（只提醒，不更新）**：`upstream.mjs` 会查 npm `@openviking/magpie-plugin` 最新版本，
   与 fork 基线 `FORK_BASE = "0.2.9"` 比较，结果缓存在 `~/.openviking/magpie/upstream.json`（6 小时）。
   新版本出现时仅会在 Magpie 插件日志里打一条 warn 并在 `status` 工具里报 `upstream.updateAvailable`。
   手动检查：`node scripts/check-upstream.mjs`。
6. **无 session 头客户端要显式开启自动采集**（配置项，非代码改动）：Alma 走 Magpie 网关时不发送稳定的会话头，
   上游默认直接跳过采集并在 Magpie 日志里打 `OpenViking capture: no-session`（凭此日志即可判断）。
   在 `/config/home/.openviking/ovcli.conf`（宿主机 `/root/magpie/config/home/.openviking/ovcli.conf`）的
   `plugin.magpie` 里加上 `"captureWithoutSession": true`，或在网页 Options 里加同名键即可。
   开启后插件用 `derived-<hash(agent, cwd, protocol, 首条用户消息)>` 派生会话 ID 来采集；只对新建对话生效
   （老对话的 start 绑定已经错过，不会回填），同一作用域内开场白相同的独立对话可能被合并。

## 网页设置示例（Magpie → 插件 → OpenViking (自建) → 选项）

```json
{
  "modelsEnabled": false,
  "url": "http://10.10.4.6:1933",
  "apiKey": "你的 OpenViking API Key",
  "account": "default",
  "user": "lambxk",
  "autoRecall": true,
  "autoCapture": true,
  "captureWithoutSession": true
}
```

不填连接字段时仍从 `/config/home/.openviking/ovcli.conf` 读取，与上游行为一致。
（`modelsEnabled` 按「模型管理」一节配好 Root Key 后可以设为 `true`，本机现在是 `true`。）

## 模型管理（modelsEnabled）怎么配

`modelsEnabled: true` 时插件每 2s 轮询 `~/.config/magpie-openviking-models/selection.json`，
把模型写进 OV 启动文件并自动重启 OV。需要的文件（宿主机 `/root/magpie/config/home/.config/magpie-openviking-models/`，
容器内 `/config/home/.config/magpie-openviking-models/`，目录 0700、文件 0600）：

- `root.key`：OV 的 `server.root_api_key`（`/root/openviking/data/ov.conf`）。
- `adapter.json`：`{"serverUrl":"http://10.10.4.6:1933","rootApiKeyFile":"~/.config/magpie-openviking-models/root.key"}`。
- `selection.json`：`{"model":"group/free","gateway":{"baseURL":"http://10.10.4.8:3425/v1","key":"<Magpie 的 OV caller key>"}}`；
  平时由 Magpie 的 **Agents → OpenViking (自建)** 那一行写入，也可以手写。

⚠️ 这几个文件必须归 Magpie 容器里的运行用户所有（本机 uid 65532 / nonroot），否则插件读不到，
日志只会打一条 `[openviking-models] OpenViking models: invalid_json_or_file`（实际是 EACCES）。

插件写入的字段（`models/lib/plan.mjs` 的 `desiredSettings()` → `bind()`）：
`vlm.model = selection.model`、`vlm.provider = "openai"`、`vlm.api_key = gateway.key`、
`vlm.api_base = gateway.baseURL`，并清空 `vlm.credentials`。**模型名没有硬编码默认值**，
完全取自 `selection.json`；文件不存在时插件停在 `disconnected`，不会动 OV。

本机现在选的是 `group/free`。之前用的 `auto/deepseek-v4.1-flash` 已从 Magpie 网关的模型列表消失
（只剩 `-1214` / `-1017`），请求会落到 officeace 上游并报 `401 AppKey or AppSecret is invalid`。

## 记忆提炼依赖（排障备忘）

- 记忆提炼的 embedding 走硅基流动 `BAAI/bge-m3`（1024 维，`https://api.siliconflow.cn/v1`）。
  账户余额不足时连免费模型也返回 `402 30001`，表现是 `GET /api/v1/tasks` 里 `session_commit` 全失败、
  archive 状态 `failed`、`/api/v1/stats/memories` 总数不再增长（召回不受影响）。
  充值后重试：`POST /api/v1/sessions/{sid}/archives/{aid}/retry`，body 带该 archive 的
  `expected_messages_sha256`（从 `GET /api/v1/sessions/{sid}/archives/{aid}` 拿）。
- 提炼用的 VLM 模型同样要选网关里存在的 id；带 thinking 的模型单个 archive 约 5–7 分钟。

## 合并上游更新

1. 取上游新版本（`npm view @openviking/magpie-plugin version` / 上游仓库 `examples/magpie-memory-plugin`）。
2. 对照本仓库的改动点合并（改动很小：`runtime.mjs`、`capture.mjs`、`models/lib/config.mjs`、`config.mjs`、
   `hooks.mjs`、`index.mjs`、`upstream.mjs`、`package.json`）。
3. 改 `upstream.mjs` 里的 `FORK_BASE` 为新基线版本。

安装（Magpie 本地目录安装）：

```sh
# 容器内路径（/root/magpie/config 绑定挂载到 /config）
docker exec magpie magpie plugin add /config/magpie/plugins-local/magpie-openviking
```
