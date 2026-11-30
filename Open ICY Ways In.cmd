@echo off
rem Compare all the ways in (local preview, includes your drafts).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\launch-local.ps1" -Page "/experiments.html" -Mode author
