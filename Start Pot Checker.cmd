@echo off
title MSClassic Pot Checker and Thief Planner
cd /d "%~dp0"
if /i not "%~1"=="/noopen" start "" http://localhost:8765/planner.html
node server.mjs
pause
