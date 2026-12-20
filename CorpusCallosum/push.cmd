@ECHO off
CALL autocorp.cmd
CALL mexec "rsync -a ./data/combined.jsonl cool:/httpd/dlc/virus/corpo.jsonl"
ECHO rsync OK
