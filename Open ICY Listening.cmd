@echo off
rem Listening - by sound (local preview, includes drafts).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\launch-local.ps1" -Page "/listen.html" -Mode author
