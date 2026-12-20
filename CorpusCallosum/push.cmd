@ECHO off
CALL autocorp.cmd
CALL mexec "rsync -a ./data/combined.jsonl ../base/keys/corpo.jsonl"
ECHO rsync OK
