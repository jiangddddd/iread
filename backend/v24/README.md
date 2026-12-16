# 我爱阅读 · 读万卷书 — FastAPI + PostgreSQL 后端（V2.4）

真实后端：账号、内容管理、笔记、书架、原文/精读/听讲三路独立进度、同步冲突、自测闯关、分享与管理接口。业务数据持久化于 PostgreSQL，不使用内存或 mock 替代。

## 技术栈

- FastAPI + Pydantic + SQLAlchemy 2.0 + Alembic + psycopg2
- PostgreSQL
- Argon2id 密码哈希、HS256 JWT 访问令牌、30 天刷新令牌轮转

## Windows 本机启动

前提：Python 3.11+、已启动的 PostgreSQL。默认数据库为 `iread`，默认 API 地址为 `http://127.0.0.1:8100`。

在 `backend/v24` 的 PowerShell 窗口执行：

```powershell
.\start-local.ps1 -Seed
```

脚本会：

1. 在 `backend/.venv` 创建或复用虚拟环境并安装依赖；
2. 未提供 `DATABASE_URL` 时，安全提示输入 PostgreSQL 密码，仅用于当前进程，不写入文件；
3. 未提供 `JWT_SECRET` 时，为当前进程生成随机密钥；
4. 执行 `alembic upgrade head`；
5. 仅在使用 `-Seed` 时初始化种子书目与开发管理员；
6. 在 `127.0.0.1:8100` 启动 API。

后续启动可省略 `-Seed`。按 `Ctrl+C` 停止。若未自行设置持久化的 `JWT_SECRET`，重启后旧登录会话会失效，需要重新登录。

可通过 `-PostgresUser`、`-Database`、`-Port` 修改本机连接参数。不要把真实数据库密码写进源码、`.env`、前端配置或聊天记录。

健康检查：

```powershell
Invoke-RestMethod http://127.0.0.1:8100/api/health
```

预期返回 `status=ok`、`database=postgresql`。

## 数据库迁移

- `0001_initial`：完整基础表结构。
- `0002_v24_sync`：增量加入观点、同步操作、精读进度、首页活动、笔记本地 ID、修订与最远锚点，保留旧数据。
- `0003_sequence_bigint`：将原文、精读和听讲的同步序号扩为 `BIGINT`，支持浏览器毫秒级序号；仅拓宽字段，不删除或重建业务数据。

手动执行迁移时，通过当前进程环境提供连接信息：

```powershell
$env:DATABASE_URL = "postgresql+psycopg2://<用户>:<密码>@127.0.0.1:5432/iread"
..\.venv\Scripts\python.exe -m alembic -c alembic.ini upgrade head
```

## V2.4 同步契约

| 能力 | 实现 |
|---|---|
| 三路独立进度 | `PUT /me/progress/reading`、`PUT /me/progress/insights`、`POST /me/progress/listening-events` |
| lookup 禁止写入 | `mode=lookup` 返回 400 `LOOKUP_WRITE_FORBIDDEN`，不写进度或首页活动 |
| continue_here | `intent=continue_here` 更新原文位置和首页活动，保留精读位置 |
| operation_id 去重 | 同用户、同 ID、同载荷返回原结果；不同载荷返回 409 |
| 乐观锁冲突 | `expected_version` 不匹配返回 409，details 包含云端版本、锚点和可读标签 |
| 修订变更 | 修订不一致返回 409 `REVISION_CHANGED` |
| 最远位置 | 同修订内按章、块、Unicode 码点偏移比较，当前位置允许回退 |
| 首页恢复 | `GET /me/reading-home` 返回最近主动模式及其他进度；过期活动版本不回切首页 |
| 笔记去重 | 按 `client_note_id` 去重；编辑与删除校验版本；删除联动撤销分享 |
| 观点分享 | `resource_type=insight` 创建公开快照，撤销后停止交付 |
| 未取整判分 | 展示分四舍五入，通过判断使用未取整正确率；重复交卷不重复计奖 |
| 同步序号 | 原文、精读与听讲使用 64 位序号，接口接受 JavaScript 安全整数范围内的非负整数 |

旧客户端可省略 `operation_id / mode / intent`，继续使用顶层 `chapter_version_id` 和 `max_position`。

## V2.4 样书

样书 ID 为 `sunk-cost`，书名《花了钱的课，一定要学完吗？》：3 个章节、5 条精读观点、3 道情境题。观点来源锚定章节版本与 S01/S03 等文本块；样书未配置录音，`GET /api/v1/books/sunk-cost/insights` 返回 `has_audio=false`。

## 验收

API 运行后，在 `backend/v24` 执行：

```powershell
..\.venv\Scripts\python.exe -m tests.acceptance
..\.venv\Scripts\python.exe -m tests.acceptance_v24
```

本机 PostgreSQL 实测：一期 62/62、V2.4 39/39。新增用例覆盖毫秒级原文与精读序号，另覆盖 lookup 零写入、并发一胜一负、操作重放、笔记去重与越权、区间合并、判分、分享、权限和 CORS。两套脚本使用独立测试账号，可重复执行。

前端目录还提供真实 UI 双会话 32 项验收、12 页面 × 4 宽度的 48 项布局检查，以及 32 项前端 API 契约复核。

## 开发种子账号

以下只用于本机开发，可通过同名环境变量覆盖默认密码，不得用于公开部署：

| 角色 | 用户名 | 默认密码 | 环境变量 |
|---|---|---|---|
| editor | editor | Editor1234 | `ADMIN_EDITOR_PASSWORD` |
| publisher | publisher | Publisher1234 | `ADMIN_PUBLISHER_PASSWORD` |
| super_admin | superadmin | SuperAdmin1234 | `ADMIN_SUPERADMIN_PASSWORD` |

读者通过 `POST /api/v1/auth/register` 注册。

## 公开部署边界

本目录是本机 FastAPI 服务，不是静态站点。公开跨设备使用仍需要可运行 Python 服务的托管环境和托管 PostgreSQL；当前 Kimi 运行时不能执行这套服务，因此现有本机验收不代表公开部署成功。不得将本机数据库凭据上传到远端或嵌入前端。
