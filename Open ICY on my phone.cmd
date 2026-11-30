@echo off
rem Public preview on your phone over Tailscale, via HTTPS reports.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\launch-local.ps1" -Page "/experiments.html" -Mode phone
