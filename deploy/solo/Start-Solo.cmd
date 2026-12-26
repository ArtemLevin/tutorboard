@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 serve.py --open
) else (
  python serve.py --open
)
if errorlevel 1 (
  echo.
  echo TutorBoard Solo could not start. Install Python 3 or check port 4178.
  pause
)
