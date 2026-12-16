@echo off
setlocal
REM 在另一个终端先运行 run_dev.bat 启动服务后，再运行本脚本执行验收。
cd /d %~dp0
if exist .venv call .venv\Scripts\activate.bat
set BASE_URL=http://127.0.0.1:8100
python -m tests.acceptance || exit /b 1
python -m tests.acceptance_v24 || exit /b 1
echo.
echo 全部验收通过：一期 62 项 + V2.4 37 项。
