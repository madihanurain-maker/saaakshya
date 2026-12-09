@echo off
REM Starts Saakshyaa on this computer only (http://localhost:8000).
REM Nothing is uploaded. Close this window to stop the app.
echo Starting Saakshyaa at http://localhost:8000 ...
echo Close this window to stop it.
start "" cmd /c "timeout /t 2 >/dev/null & start http://localhost:8000"
python -m http.server 8000 --bind 127.0.0.1
if errorlevel 1 (
  echo.
  echo Python was not found. Install Python 3 from https://www.python.org/downloads/ and try again.
  pause
)
