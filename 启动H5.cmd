@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24 and try again.
  pause
  exit /b 1
)
if not defined PORT set "PORT=17865"
node -e "const p=Number(process.env.PORT);if(!Number.isInteger(p)||p<1||p>65535)process.exit(2);fetch('http://127.0.0.1:'+p+'/api/local-info').then(x=>x.json()).then(info=>{if(!Array.isArray(info.urls))throw Error();require('./server').showAddresses(p,info)}).catch(()=>process.exit(1))"
if errorlevel 2 exit /b 2
if not errorlevel 1 (
  start "" "http://127.0.0.1:%PORT%/"
  pause
  exit /b 0
)
start "" "http://127.0.0.1:%PORT%/"
node server.js
if errorlevel 1 pause
