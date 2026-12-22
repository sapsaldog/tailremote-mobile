#!/usr/bin/env bash
# Build the TailRemote Android app on macOS or Linux, without Gradle.
# Same steps as build-apk.ps1 (the Windows version).
#
#   ./build-apk.sh                                      version from AndroidManifest.xml
#   ./build-apk.sh --version 1.2 --version-code 2000
#   ./build-apk.sh --debuggable                         test build, WebView inspection on
#
# Options:
#   --version NAME       versionName to put into the APK
#   --version-code N     versionCode to put into the APK
#   --debuggable         mark the app debuggable (never hand out such a build)
#   --out DIR            output folder (default: android/build)
#
# Needs a JDK (17 or newer) and the Android SDK packages "platforms;android-34" and
# "build-tools;34.0.0". Found through ANDROID_HOME and JAVA_HOME, or in their usual places.
#
# Signing: by default this computer's own Android debug key, ~/.android/debug.keystore. It is made
# if it does not exist. Android updates an app only when the new APK has the same key, so your own
# build does not install over a published release. To sign with another key, set
#   KEYSTORE=/path/to/file KEYSTORE_PASS=... KEY_ALIAS=... [KEY_PASS=...]
#
# The scripts that the app adds to the viewer come from ../shared, the iPhone app uses the same ones.
#
# Tests: every tests/*Test.java with a main() runs on the JVM, then ../shared/tests/i18n-check.js if
# Node.js is installed. Tests that need a working org.json get Android's own one: from ORG_JSON_JAR, from the
# SDK package "sources;android-NN", or from android-json-*.jar in the local Maven or Gradle cache.

set -euo pipefail

die() { echo "ERROR: $*" >&2; exit 1; }
step() { echo "[$1] $2"; }

PROJ="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SHARED="$PROJ/../shared"
API=34
BUILD_TOOLS=34.0.0
MIN_API=26

VERSION=""
VERSION_CODE=""
DEBUGGABLE=0
OUT="$PROJ/build"

while [ $# -gt 0 ]; do
    case "$1" in
        --version)      [ $# -ge 2 ] || die "--version needs a value"; VERSION="$2"; shift 2 ;;
        --version-code) [ $# -ge 2 ] || die "--version-code needs a value"; VERSION_CODE="$2"; shift 2 ;;
        --out)          [ $# -ge 2 ] || die "--out needs a folder"; OUT="$2"; shift 2 ;;
        --debuggable)   DEBUGGABLE=1; shift ;;
        -h|--help)      sed -n '2,/^$/s/^# \{0,1\}//p' "${BASH_SOURCE[0]}"; exit 0 ;;
        *)              die "unknown option: $1 (see --help)" ;;
    esac
done

# ---------------------------------------------------------------- tools

if [ -z "${ANDROID_HOME:-}" ]; then
    for d in "${ANDROID_SDK_ROOT:-}" "$HOME/Library/Android/sdk" "$HOME/Android/Sdk"; do
        if [ -n "$d" ] && [ -d "$d" ]; then ANDROID_HOME="$d"; break; fi
    done
fi
[ -n "${ANDROID_HOME:-}" ] || die "Android SDK not found, set ANDROID_HOME"

if [ -z "${JAVA_HOME:-}" ] || [ ! -x "$JAVA_HOME/bin/javac" ]; then
    if [ -x "$HOME/.sdkman/candidates/java/current/bin/javac" ]; then
        JAVA_HOME="$HOME/.sdkman/candidates/java/current"
    elif [ -x /usr/libexec/java_home ] && /usr/libexec/java_home >/dev/null 2>&1; then
        JAVA_HOME="$(/usr/libexec/java_home)"
    elif command -v javac >/dev/null 2>&1 && javac -version >/dev/null 2>&1; then
        JAVA_HOME="$(dirname "$(dirname "$(command -v javac)")")"
    else
        die "JDK not found, set JAVA_HOME"
    fi
fi
export JAVA_HOME
JAVA="$JAVA_HOME/bin/java"
JAVAC="$JAVA_HOME/bin/javac"
JAR="$JAVA_HOME/bin/jar"

BT="$ANDROID_HOME/build-tools/$BUILD_TOOLS"
ANDROID_JAR="$ANDROID_HOME/platforms/android-$API/android.jar"
for f in "$ANDROID_JAR" "$BT/aapt2" "$BT/zipalign" "$BT/lib/d8.jar" "$BT/lib/apksigner.jar"; do
    [ -e "$f" ] || die "missing $f (install \"platforms;android-$API\" and \"build-tools;$BUILD_TOOLS\")"
done

# ---------------------------------------------------------------- version, output, signing key

manifest_attr() { sed -n "s/.*android:$1=\"\([^\"]*\)\".*/\1/p" "$PROJ/AndroidManifest.xml" | head -n 1; }
[ -n "$VERSION" ] || VERSION="$(manifest_attr versionName)"
[ -n "$VERSION_CODE" ] || VERSION_CODE="$(manifest_attr versionCode)"
case "$VERSION" in ''|*[!A-Za-z0-9._+-]*) die "bad version name: '$VERSION'" ;; esac
case "$VERSION_CODE" in ''|*[!0-9]*) die "bad version code: '$VERSION_CODE'" ;; esac

mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
if [ "$DEBUGGABLE" = 1 ]; then APK="$OUT/TailRemote-$VERSION-debug.apk"; else APK="$OUT/TailRemote-$VERSION.apk"; fi

if [ -z "${KEYSTORE:-}" ]; then
    KEYSTORE="$HOME/.android/debug.keystore"
    if [ ! -f "$KEYSTORE" ]; then
        # Same name, password and alias as the key that Android's own tools make.
        mkdir -p "$HOME/.android"
        "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEYSTORE" -alias androiddebugkey \
            -storepass android -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
            -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1 || die "could not create $KEYSTORE"
        echo "Created $KEYSTORE"
    fi
fi
[ -f "$KEYSTORE" ] || die "signing key not found: $KEYSTORE"
export TR_KS_PASS="${KEYSTORE_PASS:-android}"
export TR_KEY_PASS="${KEY_PASS:-$TR_KS_PASS}"
KEY_ALIAS="${KEY_ALIAS:-androiddebugkey}"

WORK="$(mktemp -d "${TMPDIR:-/tmp}/tailremote-build.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/gen" "$WORK/classes" "$WORK/test-classes" "$WORK/json-classes" "$WORK/dex" "$WORK/assets"
cp -R "$PROJ/assets/." "$SHARED"/*.js "$SHARED"/*.json "$WORK/assets/"

# ---------------------------------------------------------------- resources

step 1/9 "aapt2 compile (all res/ folders)"
"$BT/aapt2" compile --dir "$PROJ/res" -o "$WORK/res.zip"

step 2/9 "aapt2 link ($VERSION, code $VERSION_CODE)"
LINK_ARGS=(-o "$WORK/app.apk" -I "$ANDROID_JAR" --manifest "$PROJ/AndroidManifest.xml"
    --version-name "$VERSION" --version-code "$VERSION_CODE" --replace-version
    --java "$WORK/gen" -A "$WORK/assets")
if [ "$DEBUGGABLE" = 1 ]; then LINK_ARGS+=(--debug-mode); fi
"$BT/aapt2" link "${LINK_ARGS[@]}" "$WORK/res.zip"

# ---------------------------------------------------------------- code

step 3/9 "javac"
CP="$ANDROID_JAR"
LIBS=()
for j in "$PROJ"/libs/*.jar; do
    if [ -f "$j" ]; then LIBS+=("$j"); CP="$CP:$j"; fi
done
# Only needed when the code uses lambdas.
if [ -f "$BT/core-lambda-stubs.jar" ]; then CP="$CP:$BT/core-lambda-stubs.jar"; fi
find "$PROJ/src" "$WORK/gen" -name '*.java' > "$WORK/sources.txt"
sed -i.bak 's/.*/"&"/' "$WORK/sources.txt"
"$JAVAC" -source 1.8 -target 1.8 -Xlint:-options -Xlint:deprecation -bootclasspath "$ANDROID_JAR" \
    -classpath "$CP" -encoding UTF-8 -d "$WORK/classes" @"$WORK/sources.txt" 2>"$WORK/javac.log" \
    || { cat "$WORK/javac.log" >&2; die "javac failed"; }
if grep -q 'error:' "$WORK/javac.log"; then cat "$WORK/javac.log" >&2; fi

# ---------------------------------------------------------------- tests

step 4/9 "tests"

# android.jar holds only stubs that throw, so tests need a real org.json from somewhere else.
JSON_CP=""
find_org_json() {
    local f d
    if [ -n "${ORG_JSON_JAR:-}" ]; then
        [ -f "$ORG_JSON_JAR" ] || die "ORG_JSON_JAR not found: $ORG_JSON_JAR"
        JSON_CP="$ORG_JSON_JAR"; return
    fi
    for d in $(ls -d "$ANDROID_HOME"/sources/android-* 2>/dev/null | sort -r); do
        [ -f "$d/org/json/JSONObject.java" ] || continue
        # Android's own implementation, minus annotations that exist only inside the platform.
        mkdir -p "$WORK/json-src/org/json"
        for f in "$d"/org/json/*.java; do
            sed -E -e '/^import (static )?(android|dalvik|libcore)\./d' \
                -e 's/@(UnsupportedAppUsage|SystemApi|NonNull|Nullable)(\([^)]*\))?//g' "$f" \
                > "$WORK/json-src/org/json/$(basename "$f")"
        done
        if "$JAVAC" -nowarn -encoding UTF-8 -d "$WORK/json-classes" "$WORK"/json-src/org/json/*.java \
                >"$WORK/json.log" 2>&1; then
            JSON_CP="$WORK/json-classes"; return
        fi
    done
    for d in "$HOME/.m2/repository" "$HOME/.gradle/caches/modules-2"; do
        [ -d "$d" ] || continue
        # android-json is Android's code. The other org.json jars treat null values differently.
        f="$(find "$d" -name 'android-json-*.jar' ! -name '*sources*' 2>/dev/null | head -n 1)"
        if [ -n "$f" ]; then JSON_CP="$f"; return; fi
    done
}

if [ -d "$PROJ/tests" ]; then
    find_org_json
    # Order matters: replacements in tests/ first, android.jar (stubs) last.
    TEST_CP="$WORK/test-classes"
    if [ -n "$JSON_CP" ]; then TEST_CP="$TEST_CP:$JSON_CP"; fi
    TEST_CP="$TEST_CP:$WORK/classes"
    for j in ${LIBS[@]+"${LIBS[@]}"}; do TEST_CP="$TEST_CP:$j"; done
    TEST_CP="$TEST_CP:$ANDROID_JAR"

    find "$PROJ/tests" -name '*.java' > "$WORK/tests.txt"
    if [ -s "$WORK/tests.txt" ]; then
        sed -i.bak 's/.*/"&"/' "$WORK/tests.txt"
        "$JAVAC" -Xlint:-options -encoding UTF-8 -cp "$TEST_CP" -d "$WORK/test-classes" @"$WORK/tests.txt" \
            || die "test compile failed"
        while IFS= read -r f; do
            grep -q 'static void main(' "$f" || continue
            pkg="$(sed -n 's/^[[:space:]]*package[[:space:]]*\([A-Za-z0-9_.]*\).*/\1/p' "$f" | head -n 1)"
            cls="$(basename "$f" .java)"
            if ! (cd "$PROJ" && "$JAVA" -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$TEST_CP" "${pkg:+$pkg.}$cls"); then
                if [ -z "$JSON_CP" ]; then
                    echo "Note: no org.json found for the tests. Set ORG_JSON_JAR or install \"sources;android-$API\"." >&2
                fi
                die "$cls failed"
            fi
        done < <(find "$PROJ/tests" -name '*Test.java' | sort)
    fi
fi

if command -v node >/dev/null 2>&1; then
    node "$SHARED/tests/i18n-check.js" || die "i18n-check failed"
else
    echo "SKIPPED: shared/tests/i18n-check.js (Node.js is not installed)" >&2
fi

# ---------------------------------------------------------------- package

step 5/9 "d8 (dex)"
"$JAR" cf "$WORK/classes.jar" -C "$WORK/classes" .
if [ "$DEBUGGABLE" = 1 ]; then D8_MODE=--debug; else D8_MODE=--release; fi
"$JAVA" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 "$D8_MODE" --min-api "$MIN_API" --lib "$ANDROID_JAR" \
    --output "$WORK/dex" "$WORK/classes.jar" ${LIBS[@]+"${LIBS[@]}"}

step 6/9 "add classes.dex"
(cd "$WORK/dex" && "$JAR" uf "$WORK/app.apk" ./*.dex)

step 7/9 "zipalign"
"$BT/zipalign" -f 4 "$WORK/app.apk" "$WORK/aligned.apk"

step 8/9 "sign"
"$JAVA" -jar "$BT/lib/apksigner.jar" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" \
    --ks-pass env:TR_KS_PASS --key-pass env:TR_KEY_PASS --out "$WORK/signed.apk" "$WORK/aligned.apk"

step 9/9 "verify"
"$JAVA" -jar "$BT/lib/apksigner.jar" verify --print-certs "$WORK/signed.apk" | grep -E 'DN|SHA-256'
"$BT/zipalign" -c 4 "$WORK/signed.apk" || die "APK is not aligned"

mv -f "$WORK/signed.apk" "$APK"
if command -v sha256sum >/dev/null 2>&1; then SUM="$(sha256sum "$APK")"; else SUM="$(shasum -a 256 "$APK")"; fi
echo "SHA-256: ${SUM%% *}"
echo "Size:    $(($(wc -c < "$APK") / 1024)) KB"
echo "OK: $APK"
