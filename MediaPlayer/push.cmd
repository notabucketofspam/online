@ECHO OFF
CALL build
CALL mexec "rsync --archive ./dist/ cool:/httpd/dlc/MediaPlayer/"
ECHO MediaPlayer Done
