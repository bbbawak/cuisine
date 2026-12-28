#!/usr/bin/env bash
# Installs the release app on a running emulator, opens it, and scrolls Home. Fails if it crashes or a screen is missing.
set -u
apk="$1"; out="$2"; app=org.name.ChefBuddy
mkdir -p "$out"
fail() {
  adb exec-out screencap -p > "$out/failed.png"
  adb logcat -d > "$out/log.txt"
  reason=$(grep -E 'FATAL EXCEPTION|ReactNativeJS.*(Error|error)|AndroidRuntime: (Caused|java)' "$out/log.txt" | tail -6 | cut -c1-220 | tr '\n' '|')
  words=$(tesseract "$out/failed.png" - 2>/dev/null | tr -s '\n ' ' ' | cut -c1-500)
  echo "::error title=Android app check::$1 Log: $reason On screen: $words"
  exit 1
}
# An old copy must never pass for the current screen.
look() { rm -f "$out/screen.xml"; adb shell uiautomator dump /sdcard/screen.xml > /dev/null 2>&1 && adb pull /sdcard/screen.xml "$out/screen.xml" > /dev/null 2>&1; }
running() { adb shell pidof "$app" > /dev/null || fail "The app closed by itself while $1."; }
wait_for() {
  for _ in $(seq 1 "$2"); do
    look && grep -q "$1" "$out/screen.xml" && return 0
    sleep 3
  done
  return 1
}
# Reads the words in a picture of the screen. The other way of reading waits for a screen that never moves.
see() {
  adb exec-out screencap -p > "$out/$1.png"
  tesseract "$out/$1.png" "$out/$1" > /dev/null 2>&1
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
home=""
for try in $(seq 1 25); do
  # A slow emulator can miss a tap, so it is repeated while the button is still there.
  if [ $((try % 5)) = 1 ] && look && grep -q 'text="Skip"' "$out/screen.xml"; then tap Skip; fi
  sleep 3
  see 2-home
  grep -qi 'your daily' "$out/2-home.txt" && home=yes && break
done
[ -n "$home" ] || fail "Home did not appear."
running "opening Home"
sleep 4
see 2-home
read -r wide high < <(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1 | tr 'x' ' ')
found=""
for step in $(seq 1 16); do
  adb shell input swipe $((wide / 2)) $((high * 7 / 10)) $((wide / 2)) $((high * 4 / 10)) 500
  sleep 1
  see "3-scroll-$step"
  running "scrolling Home"
  grep -qi 'make it happen' "$out/3-scroll-$step.txt" && found="$found tools"
  grep -qi 'hands-free' "$out/3-scroll-$step.txt" && found="$found chloe" && break
done
case "$found" in *tools*chloe*) ;; *) fail "Scrolling Home did not reach every section (found:$found).";; esac
echo "::notice title=Android app check::Installed, opened Home and scrolled through its sections without a crash."
