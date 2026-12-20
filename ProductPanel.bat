@echo off
setlocal
pushd "%~dp0" || exit /b 1
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)" 2>nul
if errorlevel 1 (
    echo O Painel de Produtos precisa do Node.js 22 ou superior.
    if /i not "%~1"=="--check" pause
    popd
    exit /b 1
)
if /i "%~1"=="--check" goto check
node server.js
set "APP_STATUS=%ERRORLEVEL%"
if not "%APP_STATUS%"=="0" pause
popd
exit /b %APP_STATUS%

:check
node server.js --check
set "APP_STATUS=%ERRORLEVEL%"
popd
exit /b %APP_STATUS%
