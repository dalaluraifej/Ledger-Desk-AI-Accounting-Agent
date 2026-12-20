@echo off
cd /d "%~dp0"
python agent.py
if errorlevel 1 pause
