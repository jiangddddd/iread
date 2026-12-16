# 交付报告 — 我爱阅读后端 V2.4（FastAPI + PostgreSQL，Windows 本机源码交付）

日期：2026-12-15

## 交付形态

按你的明确决定：技术栈保持 **FastAPI + PostgreSQL**（不改为 Node/MySQL），
交付物为**可在 Windows 本机运行的完整后端源码**，不做公开部署。
此前的平台诊断应答器已移除；仓库根部的 `dist/boot.js` 现在只是一个
静态说明页服务器（版本保存流程的形式要求），并在 `/api/*` 明确回答
「不在此托管」，不再伪装成健康服务。

## 包内容

```
backend/
  app/                  # FastAPI 应用（main/config/db/models/schemas/security/deps/errors）
    routers/            # auth / me / public / quiz / shares / admin
    seed.py             # 7 本书（旧 6 本 + V2.4 样书 paid-course）、3 个管理员
  alembic/              # 0001_initial + 0002_v24_sync（只增不删，兼容一期旧库）
  scripts/
    create_db.py        # 免 psql 建库：Python 直连维护库 CREATE DATABASE
    db_bootstrap.py     # 沙箱/开发用 root-less 内置 PostgreSQL（可选）
  tests/
    acceptance.py       # 一期契约 62 项（可重复执行）
    acceptance_v24.py   # V2.4 契约 37 项（可重复执行）
  media_private/        # 3 个真实示例音频（随源码分发，无需 ffmpeg）
  requirements.txt
  .env.example          # 只有变量名与占位符，无真实凭据
  run_dev.bat           # Windows 一键启动（无需 Docker、无需 psql）
  run_acceptance.bat    # Windows 一键验收
  README.md
```

## Windows 启动步骤

1. 安装 Python 3.11+ 与 PostgreSQL（服务保持启动）。
2. 运行 `run_dev.bat` → 首次生成 `.env` 后退出。
3. 编辑 `.env`：填 `DATABASE_URL`（本机 PostgreSQL 密码）与 `JWT_SECRET`。
4. 再次运行 `run_dev.bat` → 自动建库、迁移、播种、启动 `http://127.0.0.1:8100`。
5. 另开终端运行 `run_acceptance.bat` 执行验收。

## V2.4 契约实现清单

- 原文 / 精读 / 听讲三路独立进度（reading & insights 按用户+书，listening 按用户+课时版本）
- `mode=lookup` 一律拒绝写入（400 `LOOKUP_WRITE_FORBIDDEN`），首页活动同样不写
- `intent=continue_here` 立即提交一次：更新原文位置与首页活动，保留精读位置
- `operation_id` 去重：同 ID 同载荷返回原结果（版本不增加）；同 ID 不同载荷 409 `OPERATION_ID_MISMATCH`
- 条件写入：首次 `expected_version=0` 插入，后续按版本更新；冲突返回 409 `PROGRESS_CONFLICT`
  并携带云端 `{version, revision_id, anchor, label}`
- `revision_id` 不一致返回 409 `REVISION_CHANGED`
- `max_anchor` 仅在同修订内按（章序、块序、码点偏移）比较，当前位置允许回退
- `GET /me/reading-home`：最近主动模式、目标、摘要、其他进度、活动版本；
  `expected_activity_version` 过期时只更新进度、不回切首页
- 笔记按 `client_note_id` 去重（重试返回原笔记 200；并发靠唯一约束兜底）；
  编辑/删除校验版本，删除联动撤销分享
- 分享新增 `resource_type=insight`：公开观点快照直达，撤销即失效
- 自测判分：展示分四舍五入，通过按未取整正确率（整数比较 ≥80%）；
  交卷锁定答题记录，重复交卷返回原结果不重复计奖
- 旧客户端兼容：无 `operation_id/mode/intent` 的一期载荷原路径可用，
  设备序号去重与旧序号拒绝行为不变；旧书、旧笔记、旧接口全部保留

## 验收结果（沙箱 PostgreSQL 16 实测）

- `tests/acceptance.py`：62/62 通过（连续 3 轮）
- `tests/acceptance_v24.py`：37/37 通过（连续 2 轮）
- 覆盖 D03（查证期间原文写入 0 次）、D04（并发一次成功一次 409、重放不增版本）、
  D05（同 client_note_id 仅一条笔记、他账号 404）、D06（区间并集 50% 未达 90%）、
  T09（B,A,A 得 67 未通过；B,A,C 满分通过并发奖；重交不重复计奖）

以上为本机/沙箱测试结果，不代表公开部署成功。

## 密钥与环境变量

只从环境变量或 `.env` 读取，代码与聊天中均无真实凭据：
`DATABASE_URL`、`JWT_SECRET`、`APP_ENV`、`FRONTEND_ORIGINS`、
`ADMIN_EDITOR_PASSWORD` / `ADMIN_PUBLISHER_PASSWORD` / `ADMIN_SUPERADMIN_PASSWORD`（可选）、
`ACCESS_TOKEN_TTL_SECONDS`、`REFRESH_TOKEN_TTL_SECONDS`、`MEDIA_TICKET_TTL_SECONDS`、
`RATE_LIMIT_ENABLED`、`MAINTENANCE_DB`（可选）。

## 迁移步骤

- 全新库：`alembic upgrade head`（0001 按当前模型建全部表，0002 自动跳过）
- 一期旧库：`alembic upgrade head`（0002 只增不删：4 张新表、3 个新列、1 个唯一约束，
  历史书/笔记/进度保留；PostgreSQL 唯一约束中多个 NULL 互不冲突）
- 绝无删表回退；降级 `alembic downgrade 0001` 也只删除 0002 新增对象

## 不支持 / 边界说明

- 本平台（Kimi 网站托管）只运行 Node 入口且仅提供托管 MySQL/TiDB，
  **没有托管 PostgreSQL**，因此 FastAPI 后端无法在此公开部署 —— 这是交付形态
  改为本机源码的原因，不是后端缺陷。
- 观点级音频片段（lesson_segments）与 PDF 原页映射（source_block_mappings）
  属 V2.4 后续批次，样书未配置录音，`has_audio=false`，不签发播放票据。
- 导入任务（/admin/books/{id}/imports，Celery 队列）未包含在一期契约内，
  本期不实现；接口表面未暴露该路由。
