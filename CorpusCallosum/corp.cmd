@ECHO OFF
CALL build.cmd
SETLOCAL

IF [%1] == [] (
  SET /P "TARGET_PATH=where do you wanna search? "
) ELSE (
  SET "TARGET_PATH=%~f1"
)

CALL node . %TARGET_PATH%

REM CALL WAIT 2
ECHO OK

ENDLOCAL
