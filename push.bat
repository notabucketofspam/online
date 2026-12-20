@ECHO off
TITLE %~nx0

ECHO Pushing MediaPlayer...
cd MediaPlayer
CALL push
ECHO.
CD ..

ECHO Pushing chat...
cd chat
CALL #push
ECHO.
CD ..

ECHO Pushing CorpusCallosum...
cd CorpusCallosum
CALL push
ECHO.
CD ..

ECHO Pushing base...
CD base
CALL #push
ECHO.
CD ..

ECHO Pushing opm...
CD opm
CALL __push.bat
ECHO.
CD ..

ECHO Pushing copium...
CD copium
CALL __push.bat
ECHO.
CD ..

ECHO Checking brick...
CALL mexec "./u_rubric.sh"

timeout /t 10
