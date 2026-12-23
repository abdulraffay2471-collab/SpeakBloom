@echo off
cd /d "%~dp0"
title SpeakBloom - Private AI
where py >nul 2>nul
if errorlevel 1 goto fallback
py -3.12 -c "import sys" >nul 2>nul
if not errorlevel 1 (
  py -3.12 setup_ai.py
  goto finish
)
py -3.11 -c "import sys" >nul 2>nul
if not errorlevel 1 (
  py -3.11 setup_ai.py
  goto finish
)
py -3 setup_ai.py
goto finish
:fallback
python setup_ai.py
:finish
pause
