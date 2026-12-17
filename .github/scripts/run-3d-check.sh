#!/bin/sh
# Runs the 3D check build on the emulator and keeps the Android log, the exit
# reasons and screenshots in diag/ (uploaded by the workflow).
set -x
mkdir -p diag
PKG=com.sciaid.app
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb logcat -c
adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1
for t in 15 35 60 90 120 150; do
  sleep 15
  adb exec-out screencap -p > diag/screen-$t.png
  adb shell pidof $PKG > diag/pid-$t.txt 2>&1 || echo "not running" > diag/pid-$t.txt
done
sleep 20
adb logcat -d -v threadtime > diag/logcat.txt
adb logcat -d -b crash -v threadtime > diag/logcat-crash.txt
adb shell dumpsys activity exit-info $PKG > diag/exit-info.txt
grep -E "DIAG3D|FATAL|F DEBUG|F libc|backtrace|#[0-9][0-9] pc|SIGSEGV|SIGABRT|AndroidRuntime|Abort message|ReactNativeJS.*(Error|rror)" diag/logcat.txt > diag/summary.txt
cat diag/summary.txt | head -150
cat diag/logcat-crash.txt | head -120
exit 0
