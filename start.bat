@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title 遗迹图书馆 - Reliquiarum to Library 启动器

echo ==========================================
echo   遗迹图书馆 - Reliquiarum to Library
echo ==========================================
echo.

rem ---------------------------------------------------------------
rem [0/3] 选择 Node 22：后端的 better-sqlite3 / sharp 是原生模块，
rem 二进制绑定编译时的 Node ABI。迁移到新设备后若默认 node 不是 22.x，
rem 进程能起来但每次读库都 500（ERR_DLOPEN_FAILED），前端显示「本机服务未连接」。
rem ---------------------------------------------------------------
set "NODE_VER="
for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
set "NODE_MAJOR="
if defined NODE_VER for /f "tokens=1 delims=." %%a in ("!NODE_VER!") do set "NODE_MAJOR=%%a"

set "NODE_DIR="
if /i "!NODE_MAJOR!"=="v22" (
  echo [env] 当前 node !NODE_VER! 符合要求 22.x
) else (
  if defined NODE_VER (
    echo [env] 当前 node !NODE_VER! 不是项目要求的 22.x，正在查找本机 Node 22 ...
  ) else (
    echo [env] 未检测到 node，正在查找本机 Node 22 ...
  )
  for %%r in ("%LOCALAPPDATA%\nvm" "%NVM_HOME%" "%USERPROFILE%\AppData\Local\nvm") do (
    if exist "%%~r" (
      for /f "delims=" %%d in ('dir /b /ad /o-n "%%~r\v22.*" 2^>nul') do (
        if not defined NODE_DIR set "NODE_DIR=%%~r\%%d"
      )
    )
  )
  if defined NODE_DIR (
    set "PATH=!NODE_DIR!;!PATH!"
    echo [env] 已改用 !NODE_DIR!
  )
)

set "NODE_VER="
for /f "delims=" %%v in ('node -v 2^>nul') do set "NODE_VER=%%v"
set "NODE_MAJOR="
if defined NODE_VER for /f "tokens=1 delims=." %%a in ("!NODE_VER!") do set "NODE_MAJOR=%%a"

if /i not "!NODE_MAJOR!"=="v22" (
  echo.
  echo [错误] 没找到 Node 22.x，当前可用: !NODE_VER!
  echo        后端原生模块无法在当前 Node 上加载，服务会持续返回 500。
  echo.
  echo        安装方式（任选其一）：
  echo          1^) nvm-windows:  nvm install 22.20.0  然后  nvm use 22.20.0
  echo          2^) 官网下载 Node 22.x LTS 安装包，安装后重新运行本脚本
  echo.
  echo        也可以直接改跑: npm rebuild better-sqlite3 --build-from-source
  echo        （需要 MSVC 编译环境 ^+ 网络）
  echo.
  pause
  exit /b 1
)

rem 统一环境自检（原生模块能否 dlopen + 版本是否匹配）
node scripts\node-guard.mjs
if errorlevel 1 (
  echo [错误] 环境检查未通过，已中止启动。
  pause
  exit /b 1
)
echo [env] 环境检查通过: node !NODE_VER!
echo.

rem ---------------------------------------------------------------
rem [1/3] 依赖
rem ---------------------------------------------------------------
if not exist "node_modules\" (
  echo [1/3] 首次运行：正在安装依赖 ...
  call npm install
  if errorlevel 1 (
    echo.
    echo [错误] 依赖安装失败。请确认 Node 22.x 与网络/镜像可用。
    pause
    exit /b 1
  )
) else (
  echo [1/3] 依赖已就绪
)

rem 迁移过 node_modules 时，原生模块可能还是旧架构/旧 ABI 的产物；缺了就补装
if not exist "node_modules\better-sqlite3\build\Release\better_sqlite3.node" (
  echo [1/3] better-sqlite3 原生二进制缺失，正在重装 ...
  call npm rebuild better-sqlite3
  if errorlevel 1 (
    echo [警告] better-sqlite3 重装失败，后端可能无法读库。
  )
)

echo.
echo [2/3] 启动后端...
start /min "RTL Backend" cmd /k "npm run dev:backend"

echo [3/3] 启动前端...
ping -n 4 127.0.0.1 >nul
start /min "RTL Frontend" cmd /k "npm run dev:frontend"

set "PS=pwsh"
where pwsh >nul 2>nul || set "PS=powershell"

echo.
echo 等待服务就绪并自检 ...
ping -n 9 127.0.0.1 >nul
"%PS%" -NoProfile -Command "function P($u){try{$r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 8 $u; return $r.StatusCode}catch{if($_.Exception.Response){return [int]$_.Exception.Response.StatusCode}else{return 0}}}; $h=P 'http://127.0.0.1:3000/api/health'; $d=P 'http://127.0.0.1:3000/api/term_sections'; $f=P 'http://127.0.0.1:4290/api/health'; Write-Host ('  后端 /api/health        -> ' + $h); Write-Host ('  后端 读库 /api/term_sections -> ' + $d); Write-Host ('  前端代理 /api/health   -> ' + $f); if($h -ne 200){Write-Host '  [!] 后端未就绪，请查看 RTL Backend 窗口日志' -ForegroundColor Yellow} elseif($d -ne 200){Write-Host '  [!] 后端在跑但读库失败（原生模块/数据库问题），见 RTL Backend 日志' -ForegroundColor Yellow} else {Write-Host '  [ok] 前后端连通、数据库可用' -ForegroundColor Green}"

echo.
echo 访问地址
echo   前端  http://localhost:4290
echo   后端  http://127.0.0.1:3000
echo   LAN address:
"%PS%" -NoProfile -Command "$c = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway }; if ($c) { $c | ForEach-Object { Write-Host ('     http://' + $_.IPv4Address.IPAddress + ':4290') } } else { Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.*' } | ForEach-Object { Write-Host ('     http://' + $_.IPAddress + ':4290') } }"
echo.
echo 两个服务窗口已在最小化运行（任务栏查看）。
echo 本窗口 30 秒后自动关闭。
echo.
ping -n 31 127.0.0.1 >nul
