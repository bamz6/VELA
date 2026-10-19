@echo off
setlocal
title Launching VELA Desktop PDF Reader...
cls
echo [VELA] Starting VELA Desktop Application...
call npm install
call npm run dev
