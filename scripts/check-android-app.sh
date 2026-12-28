#!/usr/bin/env bash
# Installs the release app on a running emulator, opens it, and scrolls Home. Fails if it crashes or a screen is missing.
set -u
apk="$1"; out="$2"; app=org.name.ChefBuddy
mkdir -p "$out"
fail() {
  adb exec-out screencap -p > "$out/failed.png"
  adb logcat -d > "$out/log.txt"
  reason=$(grep -E 'FATAL EXCEPTION|ReactNativeJS.*(Error|error)|AndroidRuntime: (Caused|java)' "$out/log.txt" | tail -6 | cut -c1-220 | tr '\n' '|')
  words=$(grep -oE 'text="[^"]+"' "$out/screen.xml" 2>/dev/null | head -12 | tr '\n' ' ')
  echo "::error title=Android app check::$1 Log: $reason On screen: $words"
  exit 1
}
look() { adb shell uiautomator dump /sdcard/screen.xml > /dev/null 2>&1 && adb pull /sdcard/screen.xml "$out/screen.xml" > /dev/null 2>&1; }
running() { adb shell pidof "$app" > /dev/null || fail "The app closed by itself while $1."; }
wait_for() {
  for _ in $(seq 1 "$2"); do
    look && grep -q "$1" "$out/screen.xml" && return 0
    sleep 3
  done
  return 1
}
tap() {
  read -r x y < <(grep -oE "text=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" "$out/screen.xml" | head -1 | grep -oE '[0-9]+,[0-9]+' | tail -2 | tr ',\n' '  ' | awk '{print int(($1+$3)/2), int(($2+$4)/2)}')
  adb shell input tap "$x" "$y"
}

adb install -r "$apk" || { echo "::error title=Android app check::The app could not be installed."; exit 1; }
adb logcat -c
adb shell monkey -p "$app" -c android.intent.category.LAUNCHER 1 > /dev/null
wait_for 'text="Skip"' 40 || fail "The first screen did not appear."
adb exec-out screencap -p > "$out/1-welcome.png"
tap Skip
wait_for 'Your daily' 30 || fail "Home did not appear."
running "opening Home"
sleep 4
adb exec-out screencap -p > "$out/2-home.png"
read -r wide high < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr 'x' ' ')
found=""
for step in $(seq 1 14); do
  adb shell input swipe $((wide / 2)) $((high * 7 / 10)) $((wide / 2)) $((high * 4 / 10)) 500
  sleep 1
  adb exec-out screencap -p > "$out/3-scroll-$step.png"
  running "scrolling Home"
  look
  grep -q 'Make it happen' "$out/screen.xml" && found="$found tools"
  grep -q 'Cook hands-free' "$out/screen.xml" && found="$found chloe" && break
done
case "$found" in *tools*chloe*) ;; *) fail "Scrolling Home did not reach every section (found:$found).";; esac
echo "::notice title=Android app check::Installed, opened Home and scrolled through its sections without a crash."
