@ECHO off
RD /S /Q dist
CALL tsc --build
ECHO build OK
