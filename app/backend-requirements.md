# 我爱阅读-读万卷书：后端第一阶段契约

## 目标与现有客户端

为现有本地浏览器应用开发真实后端，不要重建 UI。现有前端是 React + TypeScript + Vite，当前使用 localStorage；本阶段改为调用真实 API，实现账号、内容管理与跨端持久化。

必须使用 FastAPI + Pydantic + SQLAlchemy + Alembic + PostgreSQL。数据需要真实持久化，禁止用内存、localStorage 或 SQLite 冒充 PostgreSQL。若运行平台无法提供 PostgreSQL 或无法运行 FastAPI，请明确指出，不要静默替换。

本地前端来源：`http://localhost:7100`、`http://127.0.0.1:7100`。生产前端来源通过 `FRONTEND_ORIGINS` 环境变量配置。必须支持跨域 OPTIONS、Authorization、Content-Type，以及 GET/POST/PUT/PATCH/DELETE。不要把 CLI 凭证写入应用。

统一前缀 `/api/v1`，管理接口 `/api/v1/admin`。成功返回资源 JSON；列表返回 `items,total,page,page_size`。错误返回：

```json
{"code":"VALIDATION_ERROR","message":"请求参数不正确","details":{},"request_id":"uuid"}
```

状态码：400 业务错误、401 未登录/凭证失效、403 权限不足、404 不存在或私人资源越权、409 版本/状态冲突、422 字段校验、429 限流。私人对象越权统一 404。

## 认证与权限

实现两类身份：普通用户与管理员。管理员角色至少区分 `editor`、`publisher`、`super_admin`。普通用户不能调用后台；editor 可编辑内容但不能发布；publisher 可发布；super_admin 可管理角色。

网页接口使用 Bearer access token + 可撤销 refresh token。access token 15 分钟，refresh token 30 天，数据库只保存 refresh token 哈希。密码使用 Argon2 或 bcrypt 哈希。刷新轮换旧 refresh token，退出撤销会话。生产环境必须配置 `JWT_SECRET`，通过平台 Secret 配置，不要在聊天中索要真实值。

### 接口

- `POST /auth/register`：body `{username,password,nickname}`；username 3—32 位，password 至少 8 位且含字母和数字；重复用户名 409。
- `POST /auth/login`：body `{username,password}`；错误凭证统一 401，不暴露账号是否存在。
- `POST /auth/refresh`：body `{refresh_token}`；轮换并返回新令牌对。
- `POST /auth/logout`：body `{refresh_token}`；撤销当前会话，幂等。
- `GET /me`、`PATCH /me`：读取/修改 nickname、avatar_url；PATCH 支持 `expected_version`，冲突 409。
- `POST /admin/auth/login`：独立管理员会话，不能使用普通用户 token 替代。

认证成功响应：

```json
{
  "user":{"id":"uuid","username":"reader01","nickname":"林阅","avatar_url":null,"version":1},
  "access_token":"jwt",
  "refresh_token":"opaque-random-token",
  "token_type":"bearer",
  "expires_in":900
}
```

## 公开内容

- `GET /categories`：启用分类，支持两级。
- `GET /books?search=&category=&sort=recommend|latest&page=1&page_size=20`：仅 published；page_size 最大 100；数据库模糊匹配书名/作者。
- `GET /books/{id}`：书籍详情、章节数、精读数；无精读不返回误导性标记。
- `GET /books/{id}/chapters`：已发布章节的 id、title、order、unit、estimated_minutes。
- `GET /books/{id}/map`：单元与节点，节点关联阅读/课时/关卡。
- `GET /books/{id}/outline`：最多三层的大纲树。
- `GET /chapters/{id}?revision_id=...`：正文块。正文响应 `{id,revision_id,title,blocks:[{id,type:"paragraph",text:"..."}]}`。
- `GET /lessons/{id}`：课时、讲解稿、大纲、真实音频时长、已发布媒体 URL。样例音频必须真实可播放。
- `POST /lessons/{id}/playback-ticket`：登录或游客试听均可，返回最长 5 分钟有效的媒体 URL。

书籍字段：

```json
{
  "id":"awakening","title":"认知觉醒","author":"周岭","category":"自我成长",
  "categories":["自我成长","思维科学"],"description":"...","long_description":"...",
  "chapters":12,"lessons":6,"rating":"8.8","readers":"12,640",
  "color":"#173f35","accent":"#d6e5a8","mark":"觉",
  "tags":["编辑推荐","含精读","可闯关"],"new":false,
  "status":"published","published_revision_id":"uuid"
}
```

至少 seed 当前前端使用的 6 本书 ID：`awakening`、`how-to-read`、`courage`、`sapiens`、`thinking`、`naval`。`awakening` 至少包含 6 个正文节点、3 个地图单元节点、3 节课时、1 份大纲和 1 个 3 题关卡；样例正文和讲解稿须原创，不能复制受版权保护书籍正文。其他书可以只有基础信息和原创演示正文。

## 书架、笔记与跨端进度

- `GET /me/shelf`
- `PUT /me/shelf/{book_id}`：body `{status:"want|reading|done"}`；同一 user/book 唯一，重复加入幂等。
- `DELETE /me/shelf/{book_id}`：移出书架但保留笔记和历史进度。
- `GET /me/notes?book_id=&page=1&page_size=20`
- `POST /me/notes`：`{book_id,type:"highlight|reading|lesson|official|free",content,quote?,chapter_id?,chapter_version_id?,block_id?,anchor_start?,anchor_end?,lesson_id?}`。
- `PATCH /me/notes/{id}`：body `{content,expected_version}`。
- `DELETE /me/notes/{id}`：删除自己的笔记并撤销关联分享。
- `GET /me/progress`：分别返回阅读、听讲和闯关，不合并成单一百分比。
- `PUT /me/progress/reading`：

```json
{
  "book_id":"awakening","chapter_version_id":"uuid","anchor":{"block_id":"b1","offset":20},
  "max_position":36,"marked_complete":false,"device_id":"web-device-uuid",
  "sequence":12,"expected_version":3
}
```

最高进度取最大值；device_id + sequence 去重；旧设备/低 sequence 不能覆盖新位置，冲突 409 并返回云端位置和版本。位置同步需要可跨设备读取。

- `POST /me/progress/listening-events`：

```json
{
  "lesson_id":"lesson-2","lesson_version_id":"uuid","event_id":"uuid",
  "intervals":[[12.5,30.0]],"last_position":30.0,"device_id":"web-device-uuid","sequence":8
}
```

事件幂等；区间按音频时间合并，重叠只算一次；达到真实时长 90% 才 `marked_listened=true`。替换音频版本后不能继承旧版本完成状态。

## 闯关

- `POST /quizzes/{id}/attempts`：创建 attempt，固定题目版本；响应不含答案与解析。
- `GET /me/attempts/{id}`：恢复题目快照与草稿答案，不含答案。
- `PUT /me/attempts/{id}/answers`：保存未提交答案。
- `POST /me/attempts/{id}/submit`：body `{answers:{"q1":1,"q2":1,"q3":2},idempotency_key:"uuid"}`；服务端评分，80 分通过；同一 attempt 只结算一次，重复请求返回同一结果。
- 首次通过每关奖励 10 经验，重复通关不重复奖励；`GET /me/achievements` 返回经验、通过关卡与徽章。

## 分享

- `POST /shares`：登录用户创建不可预测 token；body `{resource_type:"book|lesson|note|quiz_result",resource_id:"..."}`。笔记分享保存当时公开快照。
- `GET /shares/{token}`：公开落地数据，不包含账号 token、OpenID 或其他私人字段；撤销、过期、下架返回清晰状态。
- `DELETE /me/shares/{id}`：撤销自己的分享。
- 分享事件区分 created/opened/started，点击创建不能统计成已发送。

## 内容管理后台 API

- `GET/POST /admin/categories`，`PATCH/DELETE /admin/categories/{id}`：同级名称唯一、slug 全局唯一、最多 2 级；有子分类或关联书籍时禁止删除，409；停用分类不自动下架书籍。
- `GET/POST /admin/books`，`GET/PATCH /admin/books/{id}`：创建草稿、编辑元数据；PATCH 必须 `expected_version`。
- `POST /admin/books/{id}/chapters`，`PATCH /admin/chapters/{id}`：编辑草稿章节与正文块，不原地覆盖已发布版本。
- `PUT /admin/books/{id}/map`、`PUT /admin/books/{id}/outline`：编辑地图与大纲，校验同书引用。
- `GET/POST /admin/lessons`，`PATCH /admin/lessons/{id}`：讲解稿与媒体元数据；无 ready 音频或空讲解稿不能发布。
- `GET /admin/books/{id}/publish-check`：返回阻断项与提示项。
- `POST /admin/books/{id}/publish`：body `{revision_id,idempotency_key}`；提交时重新校验并原子切换 `published_revision_id`，失败保留旧版；重复发布幂等。
- `POST /admin/books/{id}/offline`：下架后公共列表、详情和正文停止暴露；用户私人笔记快照仍保留。
- `GET /admin/users`：仅汇总，不返回私人笔记正文。
- `GET /admin/audit-logs`：发布、下架、角色变更、禁用等记录操作者、对象、时间和摘要，不记录密码/token/私密正文。

## 数据与安全要求

UUID 主键（书目稳定 slug 可作为公共 ID），TIMESTAMPTZ，UTC 保存；关键外键和索引；可编辑对象 version 乐观锁。正文、笔记、大纲、题目与分享保留版本/快照。禁用用户立即撤销会话。登录、注册、刷新和分享创建限流。公开接口不得泄露答案、密码哈希、refresh token 哈希、后台字段和永久私有媒体地址。

## 必须实际运行的验收用例

1. 健康检查 `GET /api/health` 返回 `{status:"ok",database:"postgresql"}`，并真实检查数据库连接。
2. 注册 readerA → 登录 → GET /me；弱密码 422；重复用户名 409；无 token GET /me 为 401。
3. readerA 创建笔记 → 按 ID/列表读回 → 修改读回 → readerB 修改或读取该笔记为 404 → readerA 删除后读回 404。
4. 加入书架重复调用只有一条；移出书架后笔记和进度仍存在。
5. readerA 在 device1 同步阅读位置；device2 读取一致；旧 sequence 返回 409 且云端正文位置不被覆盖。
6. 音频重叠区间只计一次，重复 event_id 不重复计算；90% 才标记已听。
7. 取题响应没有答案；错误答案评分正确；并发重复提交仅一次结算和一次经验奖励。
8. 普通用户访问 `/admin/books` 为 403；editor 可建草稿但发布 403；publisher 可发布；发布失败保留旧版。
9. 含关联书籍的分类删除 409，迁移后可删且书籍保留。
10. 从 `Origin: http://localhost:7100` 对登录、PUT 进度、PATCH 笔记、DELETE 分享分别做 OPTIONS 预检，并实际调用对应方法；不得只有 OPTIONS 成功而业务方法被托管层拒绝。

完成后保存一个可发布版本，返回版本信息、实际 API 路径与示例、认证契约、所需环境变量名称、数据库迁移方式、验收结果和任何未支持项。不要声称已经公开部署；本地代理将在获得用户授权后发布并重新验证。
