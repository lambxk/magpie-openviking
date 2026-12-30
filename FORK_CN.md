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
   注意：`modelsEnabled` 仍应保持 `false`（除非你已配好 Root Key 等模型管理参数）。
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

> 另：OpenViking 的记忆提炼（`vlm.credentials`）不能指到已经停用的网关；本机现在指向 Magpie 网关
> `http://10.10.4.8:3425/v1`（用 Magpie 的 `OV` caller key），模型 `auto/deepseek-v4.1-flash`。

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
