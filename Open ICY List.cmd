@echo off
rem Everything as a plain list (local preview, includes drafts).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\launch-local.ps1" -Page "/field-index.html" -Mode author
