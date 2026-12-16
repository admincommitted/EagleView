@echo off
REM Lets other PCs / phones on the office network open EagleView (PORT in node-backend\.env, default 5001).
REM Right-click -> "Run as administrator". Run once per PC, and again after changing the port.
setlocal
set "APIPORT=5001"
for /f "tokens=1,* delims==" %%a in ('findstr /b /c:"PORT=" "%~dp0..\node-backend\.env" 2^>nul') do set "APIPORT=%%b"

netsh advfirewall firewall delete rule name="EagleView %APIPORT%" >nul 2>nul
netsh advfirewall firewall add rule name="EagleView %APIPORT%" dir=in action=allow protocol=TCP localport=%APIPORT% profile=private,domain
if errorlevel 1 (echo Could not add the rule. Run this as administrator. & pause & exit /b 1)
echo Port %APIPORT% is open on the office network. Other devices use: http://^<this-pc-ip^>:%APIPORT%
ipconfig | findstr /i "IPv4"
pause
