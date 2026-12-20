@echo off
setlocal EnableDelayedExpansion

CALL build.cmd

set "args="
for /f "usebackq delims=" %%L in ("list_input.txt") do (
  set "args=!args! "%%L""
)

CALL node . %args%
ECHO autocorp OK
REM CALL WAIT 2
