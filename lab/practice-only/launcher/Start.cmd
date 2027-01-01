@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "ERRORLEVEL="
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXTRA_CA_CERTS="
set "NODE_TLS_REJECT_UNAUTHORIZED="
cd /d "%~dp0" || goto missing
if not exist ".\runtime\node.exe" goto missing
if not exist ".\lab\pilot\course.mjs" goto missing
if not exist ".\lab\pilot\bin\lab-tool.exe" goto missing
".\runtime\node.exe" ".\lab\pilot\course.mjs"
if "%errorlevel%"=="0" exit /b 0
goto failed
:missing
echo Extract the entire ZIP to a local folder before starting DAYMAYR Lab.
:failed
echo See README.txt for help. Keep this window open to read the error.
pause
exit /b 1
