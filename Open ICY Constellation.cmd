@echo off
rem Constellation - by connection (local preview, includes drafts).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\launch-local.ps1" -Page "/constellation.html" -Mode author
