@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul 2>nul
if not exist "%~dp0runtime\node.exe" (
  echo Распакуй архив курса для Windows целиком. В папке runtime должен быть node.exe.
  pause
  exit /b 1
)
if not exist "%~dp0lab\pilot\course.mjs" (
  echo Открой Start.cmd из полностью распакованной папки DAYMAYR.
  pause
  exit /b 1
)
"%~dp0runtime\node.exe" "%~dp0lab\pilot\course.mjs"
if errorlevel 1 (
  pause
  exit /b 1
)
