@ECHO OFF
REM https://ss64.com/nt/timeout.html
ping -n %1 127.0.0.1 > nul
ping -n 2 127.0.0.1 > nul
EXIT /B
