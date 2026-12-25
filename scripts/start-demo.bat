@echo off
setlocal
pushd "%~dp0.."
rem 用独立进程分享，关闭演示窗口不影响日常的本机服务。
if exist "runtime\node.exe" (
  "runtime\node.exe" server\index.mjs --demo --share
) else if exist "%LOCALAPPDATA%\nodejs\node-v26.13.0-win-x64\node.exe" (
  "%LOCALAPPDATA%\nodejs\node-v26.13.0-win-x64\node.exe" server\index.mjs --demo --share
) else (
  node server\index.mjs --demo --share
)
if errorlevel 1 pause
popd
