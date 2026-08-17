@echo off
REM ===========================================================================
REM  Baby Beats - deploy to IIS on the production VM.
REM
REM    deploy.bat            publish and deploy
REM    deploy.bat -WhatIf    ask the server what would change, change nothing
REM
REM  Prompts for the deployment password. The password is never stored, never
REM  echoed, and never written to disk.
REM
REM  NOTE: delayed expansion is deliberately NOT enabled. The deployment
REM  password contains "!", which cmd.exe would silently eat.
REM ===========================================================================

setlocal

echo.
echo   Baby Beats deployment
echo   ---------------------

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy.ps1" %*
set DEPLOY_EXIT=%ERRORLEVEL%

echo.
if %DEPLOY_EXIT% NEQ 0 (
    echo   Deployment did not complete. Exit code %DEPLOY_EXIT%.
) else (
    echo   Done.
)

REM Keep the window open when double-clicked from Explorer, which shows up as a
REM "cmd /c" invocation. Automation looks identical, so set BABYBEATS_NOPAUSE=1
REM (or call deploy.ps1 directly) to avoid waiting forever on a prompt.
if defined BABYBEATS_NOPAUSE goto :finish
echo %CMDCMDLINE% | find /i "/c" >nul
if not errorlevel 1 pause

:finish
endlocal & exit /b %DEPLOY_EXIT%
