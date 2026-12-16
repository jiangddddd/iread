@echo off
setlocal
REM ============================================================
REM  我爱阅读 - 读万卷书 后端：Windows 本机一键启动
REM  无需 Docker、无需 psql。前提：
REM    1. 已安装 Python 3.11+（py 启动器或 python 在 PATH 中）
REM    2. 已安装并启动 PostgreSQL（安装时记住 postgres 用户密码）
REM    3. 首次运行会生成 .env，请按提示填写后重新运行本脚本
REM ============================================================
cd /d %~dp0

where py >nul 2>nul
if %errorlevel%==0 (set "PY=py -3") else (set "PY=python")

if not exist .venv (
  echo [1/5] 创建虚拟环境 .venv ...
  %PY% -m venv .venv || goto :fail
)
call .venv\Scripts\activate.bat

echo [2/5] 安装依赖 ...
python -m pip install -r requirements.txt || goto :fail

if not exist .env (
  copy .env.example .env >nul
  echo.
  echo 已生成 .env 模板。请先填写其中的 DATABASE_URL（本机 PostgreSQL 密码）
  echo 和 JWT_SECRET（任意长随机字符串），然后重新运行本脚本：
  echo     notepad .env
  echo     run_dev.bat
  exit /b 0
)

echo [3/5] 创建数据库（如不存在）...
python scripts\create_db.py || goto :fail

echo [4/5] 执行迁移并灌入种子数据 ...
python -m alembic upgrade head || goto :fail
python -m app.seed || goto :fail

echo [5/5] 启动服务：http://127.0.0.1:8100  （前端默认连 http://127.0.0.1:8100/api/v1）
python -m uvicorn app.main:app --host 127.0.0.1 --port 8100
goto :eof

:fail
echo.
echo 启动失败。常见原因：PostgreSQL 服务未启动；.env 中 DATABASE_URL 密码错误；
echo 或 Python 版本低于 3.11。详见上方错误信息。
exit /b 1
