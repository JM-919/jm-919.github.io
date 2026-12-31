---
order: -13
title: "Six AIDE Keygen Projects: FastStone Capture, QB Robot Point Cards, WinZip 77, WinZip Mac 12, Notification Filter Box, and Keygen2023"
desc: "Six Android keygen projects built as AIDE Pro projects with no Gradle: a native-UI FastStone Capture port (Blowfish + IDEA), the QB smart robot iterated-MD5 point/recharge card system, WinZip 77 Crockford Base32 serials, WinZip Mac 12 RSA-120 registration codes, the Notification Filter Box order-number/MMKV tool, and the minimal Keygen2023 project."
date: 2026-12-31
category: "Licensing Algorithms"
tags: ["Android", "AIDE", "Keygen", "Licensing"]
words: 5995
readMins: 30
slug: "p-23-aide-keygen-projects"
---

This post merges the READMEs of all six projects under `10_AIDE工程/`, one section per project. They share a common shape: AIDE Pro project layout (`src/` + `res/` + `AndroidManifest.xml` + `project.properties`), no Gradle, pure Android standard library, and a local `build_apk.sh` that packages an APK directly.

## 1. FastStone Capture Keygen (AIDE Pro project, pure native UI)

The Win32 native `faststone_keygen.exe` ported to an Android app; **open this directory in AIDE Pro and run it directly**.

- Package `com.dsh.faststone.keygen` · minSdk 21 · targetSdk 28
- Pure Android standard library (no third-party dependencies, no network permission), **no WebView**
- AIDE Pro project layout (`src/` + `res/` + `AndroidManifest.xml` + `project.properties`), no Gradle
- Local packaging: `bash build_apk.sh` → `dist/FastStoneCaptureKeygen.apk`

### Visuals: native controls + template palette (no WebView)

**Architectural principle: write no drawing math at all.** Backgrounds/cards/buttons/inputs are all drawn by the framework `GradientDrawable` (Skia native rendering); stacking order is left to FrameLayout declaration order; colors are taken value-by-value from the template CSS variables.

| Template element | Native implementation |
|---|---|
| `--bg-grad` three-layer radial glow | 3 full-screen Views, `GradientDrawable` OVAL+RADIAL (`setGradientCenter`/`setGradientRadius`), later-declared FrameLayout children on top |
| `linear-gradient(160deg)` base | Root layout `GradientDrawable` TL_BR two-color |
| `--stars` starlight | `StarView` dot array (no gradient math whatsoever) |
| `.card` frosted-glass card | `LinearLayout` + translucent rounded-corner stroked drawable + elevation |
| `button` (--btn-grad) | `GradientDrawable` linear gradient + white text shadow |
| `input` rounded stroke | `EditText` + `GradientDrawable`, stroke switches to `--accent` on focus |
| Version dropdown | **Capsule button group** (horizontal scroll, tap to highlight) — no system Spinner (its item colors are locked) |
| Theme toggle | Header button cycles 🌙 night dream / ☀ day dream (aligned with the template's btnTheme) |

#### Color consistency (objective evidence)

`css_parity_check.py` parses the template CSS variables and the Java constants and compares them value by value (including alpha): **20/20 items match** (bg/fg/sub/accent/field/border/card-bg/card-border/glow/btn-shadow × two themes).

#### Key fixes versus the first two versions

1. **No more hand-written Canvas gradient formulas** (v1/v2 copying CSS gradient semantics wrongly was the root of failure); all drawing goes to the framework `GradientDrawable`;
2. **No system Spinner/EditText default appearance** (v1 was white background, black text); everything is colored programmatically;
3. **No more WebView** (v3 "opened as a web page" and behaved uncontrollably under file://); pure native.

### Origin

Ported from `/storage/emulated/0/KB/01_Windows_PE程序/FastStoneCapture/faststone_Capture_keyGen/`: algorithm core `faststone_core.h` (C++17) → `FsKeygen.java`; icon `faststone.ico` → mipmap.

### Algorithm (bit-identical with the C++ / Python versions)

A 20-character registration code = `version prefix (8)` + `first (8)` + `second (4)`:

```
first(8)  = Blowfish stream encryption -> base64 -> then IDEA -> base64 -> first 8 uppercase letters
second(4) = IDEA + Blowfish stream encryption -> base64 -> first 4 uppercase letters
final code = prefix + first + second
```

- Key derivation: SHA1/SHA512 → Blowfish key / IDEA key (16 bytes)
- IDEA `mul_mod` may return `0x10000` (must not be truncated with `uint16_t`; Java computes with `long`)
- Username to bytes: code points `<= 0xFF` use the raw code point, otherwise UTF-8 (consistent with the old latin-1 behavior)
- `str.upper()` special mappings: `ß → SS`, `ÿ → Ÿ` (Latin-1 `à-þ` minus `÷`)
- `check()`: the concatenation of the 4 check-position differences must not contain `'-'`

#### Version prefixes (FastStone official S01..S07)

| Index | License | Prefix format | Prefix length | Total length |
|---|---|---|---|---|
| 0 | Lifetime (single user) | `?S?M?K?E` | 8 | 20 |
| 1 | Family (5 machines) | `?P?N?K?E` | 8 | 20 |
| 2 | Education site | `?V?Q?R?M` | 8 | 20 |
| 3 | Education worldwide | `?W?Q` + 10 random + `?R?M` | **17** | **29** |
| 4 | Enterprise site | `?X?Q?R?M` | 8 | 20 |
| 5 | Enterprise worldwide | `?T?R?K?E` | 8 | 20 |

> The education worldwide edition is 29 characters total — **consistent with the C++/Python source implementation** (`makeRegCode` case 3 uses `r(10)`), not a porting defect.

### Verification

```bash
export JAVA_HOME="$HOME/toolchain/jdk"

# 1) Algorithm cross-check: Java vs Python (bitwise comparison + 60 random fuzz groups)
javac -encoding UTF-8 -d java/classes src/com/dsh/faststone/keygen/FsKeygen.java java/Probe.java
FS_CLASSES=$PWD/java/classes python3 crosscheck.py

# 2) CSS variable consistency (against the web template)
python3 css_parity_check.py

# 3) Render simulation (per-pixel background colors for both themes)
javac -encoding UTF-8 -cp .build/classes -d .build/classes java/RenderTest.java
java -cp .build/classes RenderTest
```

Render simulation results:

```
=== Night dream ===        === Day dream ===
top-left purple glow #24274E   top-left purple glow #F0E1F7
page center          #10142B   page center          #EFF1FF
top-right cyan glow  #1E3050   top-right cyan glow  #D4E9FE
bottom green glow    #152539   bottom green glow    #DFF5EE
```

### Notes

- This project is an algorithm-porting teaching/personal-use exercise; registration codes are only for software you own or are licensed to use.
- Generation runs on a background thread and does not block the UI; `maxTries=400000`, same as the C++ version.

## 2. QBRegKeygen — QB Smart Robot 3.2.5.76 Point-Card Keygen (Android)

Template origin: `/storage/emulated/0/KB/10_AIDE工程/BigasoftRegKeygen/` (Xuanao Zhouyi-style UI: dark gradient + starfield + cards, three themes DARK/LIGHT/RETRO)

Artifact: `dist/QBRegKeygen.apk` (268,198 B, V1+V2+V3 signed, minSdk 21 / targetSdk 28), package `com.qb.keygen`, SHA256 `ad8e52e49df47e798d5332f761a8643373cae2b39be7a50114a8ae049c49eb13`

### 2.0 Semantic clarification (what the first version got wrong)

The first version treated the check function's two inputs as "machine code + registration code". Re-reading the code confirms: **they are the point-card number and the point-card password.**

Evidence (point-card login dialog, call site 0x431D2B):

| Address | Instruction | Corresponding text |
|---|---|---|
| 0x431BAD | cmp edx,1 | Card number non-empty |
| 0x431BC3 / 0x431BC8 | cmp edx,0x20 / cmp edx,0x1A | 0x775DB0 "Card number length incorrect, should be 32 or 26 characters!!" |
| 0x431C0F / 0x431C14 | cmp ecx,0x20 / cmp ecx,0x1A | 0x775DE4 "Password length incorrect, should be 32 or 26 characters!!" |
| 0x431C2C | cmp edx,ecx | 0x775E08 "Card number and password lengths differ!!" |
| 0x431D2B | call 0x4C5D30 | Check(card, password) |
| 0x431D41 | push 0x7759DC | "Point card passed verification" |
| 0x431D89 | push 0x7759EC | "The trial card number entered is not activated, please activate the trial point card" |

The other call site, **0x434938, is the recharge-card** dialog (0x776808 "Please enter the recharge card number!!"); it reuses the same 0x4C5D30 with the same acceptance domain.

### 2.1 Algorithm

#### 2.1.1 Check FUN_004C5D30(char *card, char *pwd)

It is not "compute a password and compare"; it is an **iterative search that reverse-derives the password from the card number**:

```c
int Check(char *card, char *pwd) {
    lc = strlen(card); lk = strlen(pwd);
    if (lc != 32 && lc != 26) return 0;
    if (lk != 32 && lk != 26) return 0;
    if (lc != lk)          return 0;
    MD5(digest, card, lc);                   // 0x44AF70 standard MD5
    n = lc / 2;
    for (i=0;i<n;i++) buf[i] = sscanf(pwd+2*i,"%02X");   // 0x413C00
    r = 0;
    do { r++;
         MD5(digest, digest, 16);
         if (memcmp(digest, buf, n) == 0) return r; }     // hit -> iteration index
    while (r < 0x2170A7);
    return 0;
}
```

#### 2.1.2 Acceptance domain

| Call site | Test | Conclusion |
|---|---|---|
| 0x431D30 | add eax,-0xA ; cmp eax,0x216CB5 ; ja reject | ret ∈ [10, 0x216CBF] |
| 0x434940 | cmp eax,0xA ; jl reject ; cmp eax,0x216CBF ; jg reject | same |

⇒ **password = HEX_UPPER( MD5^m(card)[0 : len(card)/2] ), m = ret+1 ≥ 11**

#### 2.1.3 Native derivation FUN_0044B750 (the version the client generates locally)

Called at 0x450EC1 to write the global 0x42A79E4 (point-card password buffer):

```
MD5(card, 26) -> digest              // 0x44AF70(buf, card, 0x1A)
for (edi=1; edi<=0x8AC; edi++)        // 1 + 0x8AC = 2221 MD5 rounds total
    MD5(digest)                      // 0x44AF70(buf, buf, 0x10)
output digest[0..12] as %02X x13       // 26 characters
```

Measured: feeding that output back into 0x4C5D30 → **ret = 2220** (= 2221-1), inside the acceptance domain.

#### 2.1.4 Where the card number comes from (not an algorithm constant)

FUN_0044B3A0 derives it from the **local environment**:

```
GetVolumeInformationA("%c:\\") volume serial + drive letter   -> "HDisk_C_XXXXXXXX_ok_"
+ "_" + "_sntime_<time>_" + "_" + "qb<version letter>" + "_"
+ fixed salt "abcdefghijklmnopqrstuvw"
-> MD5 -> %02X x13 -> overwrite first two chars with "MC"    => "MC" + 24 uppercase HEX (26 chars)
```

⇒ The card number is **machine-bound**; the keygen only computes the password from the card number. For use on another machine you must take that machine's card number too (copyable from "Your point-card number" in the software UI).

### 2.2 Three empirical conclusions (unchanged)

#### 2.2.1 All robots share one algorithm and one set of constants

| Evidence | Location | Conclusion |
|---|---|---|
| Iteration cap 0x2170A7 | Appears **only once** in the whole 7,095,296-byte image (0x4C5E48) | Only one check loop in the whole program |
| MD5 routine 0x44AF70 call sites | Only 8 in the whole image; the ones belonging to this check are 0x4C5DA4/0x4C5DED | No second algorithm |
| Robot login state | Single global flag dword_42A7560 | One login unlocks all robots |

Flag writes: set 1 at 0x4322BA, clear 0 at 0x437955; reads: 0x4B523A, 0x4C5CB3, 0x4C7B92. Robot ids (011/025/026/028/032…) are only feature-switch bits and take part in no algorithm constant.

> Note: the 0x8AC cap belongs to 0x44B750 (client-local password derivation), **not on the check path**; it is easy to mistake for "another set of constants". It determines the native version's iteration count.

#### 2.2.2 Comparison is byte-level, not string-level

```
password --sscanf("%02X")--> n bytes   (n = len/2)
digest[0..n-1] compared memcmp-style: 4 bytes at a time @0x4C5E03, tail byte by byte @0x4C5E19
```

| Input | Result |
|---|---|
| Standard uppercase password | ret hit |
| **All lowercase / first character lowercase** | **also hits** |
| Z inserted at position 0 / 5 / 25 | no hit |
| Space inserted at position 2 | no hit |
| Length +2 | ret=0 |

⇒ "Case-insensitivity" comes from %02X parsing folding both spellings into the same byte value, not from an insensitive string comparison.

#### 2.2.3 Only the first n bytes are compared

The 26-char tier compares digest[0..12]; digest[13..15] are unconstrained; the 32-char tier constrains all 16 bytes.

The freedom is not in the characters: m ∈ [11, 0x216CC0] ⇒ one card number has **2,190,518** valid passwords.

### 2.3 Usage

```bash
# Single card number (default m=11, minimum valid)
python3 keygen.py MCABCDEF0123456789ABCDEF01
#  -> 958B2B8829105143E5F67577C6

# Native version (identical to the software's local FUN_0044B750 derivation, m=2221)
python3 keygen.py -n MCABCDEF0123456789ABCDEF01
#  -> F991E2AA2186B4A4AC0ED3AB0B

# Both versions at once
python3 keygen.py -b MCABCDEF0123456789ABCDEF01

# Batch
python3 keygen.py -f list.txt

# Built-in verified-vector self-test
python3 keygen.py --selftest

# Verify by really running the binary's 0x4C5D30 under Unicorn
python3 keygen.py MCABCDEF0123456789ABCDEF01 --verify
```

C single-file version:

```bash
gcc -O2 -o keygen keygen.c        # Windows: cl /O2 keygen.c
./keygen MCABCDEF0123456789ABCDEF01          # native 2221 rounds
./keygen MCABCDEF0123456789ABCDEF01 11       # minimum valid 11 rounds
./keygen MCABCDEF0123456789ABCDEF01 0        # equivalent to 11 rounds
```

Android app: install `dist/QBRegKeygen.apk`, paste the card number → generate the point-card password → fill it back into the software's "point-card password" box.

### 2.4 Verified vectors (ret obtained by executing the binary's own 0x4C5D30 under Unicorn)

| Card number | Password | m | ret | Verdict |
|---|---|---|---|---|
| MCABCDEF0123456789ABCDEF01 | F991E2AA2186B4A4AC0ED3AB0B | 2221 | 2220 | ACCEPT |
| MC0123456789ABCDEF12345678 | ABBE785854DF8587F638CDF9F7 | 2221 | 2220 | ACCEPT |
| MC111111111111111111111111 | 155A67008E033BD6FC454F2B5E | 2221 | 2220 | ACCEPT |
| M1ABCDEF0123456789ABCDEF01 | 85381CC20EA95122B6A8B105E9 | 2221 | 2220 | ACCEPT |
| MC0123456789ABCDEF0123456789ABCD | 3E691C99B1A24E1663487AC6E7F12317 | 2221 | 2220 | ACCEPT |
| MCABCDEF0123456789ABCDEF01 | 958B2B8829105143E5F67577C6 | 11 | 10 | ACCEPT |
| MCABCDEF0123456789ABCDEF01 | A1A6F6CE3597B3BAEA314B65E7 | 12 | 11 | ACCEPT |
| MCABCDEF0123456789ABCDEF01 | D237FF07D9D131AF323E4CF8E9 | 13 | 12 | ACCEPT |

Negative cases: m=10 → ret=9 (hits but is rejected by the call site); length 28 → ret=0; password containing non-HEX characters → no hit.

RegAlgo self-test: **29 PASS / 0 FAIL**.

### 2.5 Build

```sh
SDK=/data/data/com.dsharnessmobile.shell/files/home/opt/android-sdk
JAVA=/data/data/com.dsharnessmobile.shell/files/home/opt/jdk/bin
BT=$SDK/build-tools/35.0.0
export PATH=$JAVA:$BT:/system/bin:/data/data/com.dsharnessmobile.shell/files/usr/bin

$JAVA/javac -encoding UTF-8 -source 8 -target 8 \
  -bootclasspath $SDK/platforms/android-34/android.jar -d classes src/com/qb/keygen/*.java
java -cp $BT/lib/d8.jar com.android.tools.r8.D8 --min-api 21 \
  --lib $SDK/platforms/android-34/android.jar --output dexout classes/com/qb/keygen/*.class
$BT/aapt2 compile --dir res -o resc
$BT/aapt2 link -o unsigned.apk -I $SDK/platforms/android-34/android.jar \
  --manifest AndroidManifest.xml --min-sdk-version 21 --target-sdk-version 28 resc/*.flat
jar uf unsigned.apk dexout/classes.dex
$BT/zipalign -f 4 unsigned.apk aligned.apk
$BT/apksigner sign --ks dist/debug.keystore --ks-pass pass:redacted \
  --key-pass pass:redacted --out dist/QBRegKeygen.apk aligned.apk
```

#### Build pitfalls (this aarch64 machine)

1. `aapt2`/`zipalign` are **arm64 native ELFs** (NDK r26b) and run directly — don't use `java -cp aapt2.jar …Aapt2Cmd` (that class does not exist).
2. `apksigner` is a `#!/bin/bash` script that internally does `exec java`; when the JDK is not on the default PATH it reports `line 97: exec: java: not found` **but the exit code is still 0** (silent failure). The JDK must be put on PATH.
3. `lib/apksigner.jar` is only the `com.android.apksig` library; it has **no CLI Main class**.
4. The `/storage` partition is **noexec**: build outputs must live under `$PREFIX`/`~/tmp` to be executable.
5. javac needs `-encoding UTF-8` (the sources contain Chinese comments), plus `-Duser.home` to work around bionic's unwritable `user.home=/data`.

### 2.6 Icon: extracted from the exe, full Android set generated

Generator `tools/gen_icons.py` (pure standard library, no Pillow), depending on `tools/imglib.py`. Original material archived in `tools/source/`.

Icon source: RT_GROUP_ICON id=133 (the smallest GROUP_ICON id in the whole image, i.e. the Windows app's main icon), sole entry 48x48 32bpp, BITMAPINFOHEADER biSize=40 / biHeight=96 (48 XOR + 48 AND double height). This exe contains no 256px entry and no PNG-compressed RT_ICON (measured 0), so 48x48 is the original maximum resolution.

The other GROUPs (163/246/277) are material images the software scanned (photos, a xiangqi "kill" character, an IE icon), not icons; excluded.

Extraction points:
1. XOR data offset = header start + **biSize** (not biSizeImage, which is 0 in these resources).
2. **At 32bpp the alpha channel is authoritative**; the AND mask does not participate (measured zero conflict between the two).
3. The XOR bitmap is bottom-up; row order must be flipped.

Resampling uses **Lanczos3 + premultiplied alpha** (89.7% of icon pixels are near-white; non-premultiplied would produce gray fringes on transparent edges); identity-transform check L1 error 0. The rounded-corner mask's center must be judged relative to the pixel center, otherwise three corners get cut wrongly.

### 2.7 Correspondence with the template

| Template (Bigasoft) | This project (QB) | Change |
|---|---|---|
| `ThemeSpec.java` | same name | package only |
| `StarView.java` | same name | package only |
| `MainActivity.java` | same name | prefix/free-bit inputs → **card number + m inputs**; added reverse-check card and algorithm-notes card |
| `RegAlgo.java` | same name | interleaved-permutation + check-bit algorithm → **iterated MD5**; `Target` semantics changed from "different product seeds" to "card-number length tier 26/32" |
| Package `me.bigasoft.keygen` | `com.qb.keygen` | — |
| Self-test 24 items | Self-test **29 items** | Added native-version replica, byte-level case/non-HEX, m boundaries, ret reverse lookup |

Reason for the `Target` semantics change: in the template the two Targets have **different seed strings** (a real difference); in this project the two Targets differ **only in length**, with identical algorithm and constants — proven by the constant-uniqueness evidence.

### 2.13 Android version: one APK, three switchable card types (updated 2026-11-21)

Artifact `dist/QBRegKeygen.apk` (268,198 B, V1+V2+V3 signed, minSdk 21), SHA256 `ad8e52e49df47e798d5332f761a8643373cae2b39be7a50114a8ae049c49eb13`, package `com.qb.keygen`.

#### 2.13.1 UI

* Card-type dropdown (top): C1 annual card 100 yuan / 1 year, C2 annual card 100 yuan / 1 year, C3 permanent card 200 yuan / 80 years; switching rewrites the machine-code prefix
* Machine code: prefilled by default with C1/C2/C3 + the body of the user's measured card (redacted), any card number can also be typed manually
* m iteration count: default 11, adjustable [11, 0x216CC0]
* Generate point-card password / copy / algorithm self-test (33 items) / verify this card-password pair
* Start local card service: built-in mini HTTP server (:8080) playing exist.php / read.php / kx.cfg, response format byte-isomorphic with the real server (including tryflag / trypercent / trypercentend overrides), for letting the client log in offline and show validity now that the purchase channel is dead

#### 2.13.2 Measured card numbers/passwords for the three card types (real binary 0x4C5D30 ret=2220 ACCEPT)

| Card type | Card number | Password | Validity |
|---|---|---|---|
| Annual C1 | C1 + redacted body | redacted | 1 year |
| Annual C2 | C2 + redacted body | redacted | 1 year |
| Permanent C3 | C3 + redacted body | redacted | 80 years |

RegAlgo self-test 33 PASS / 0 FAIL, all 15 classes present in the dex.

### 2.15 Point-card recharge system (added 2026-11-21)

#### 2.15.1 Prefix distinction between the two card families (key)

The client distinguishes point cards from recharge cards by the **first character of the card number**:

| Flow | First char | Second char | Test location |
|---|---|---|---|
| Point-card login | `C` (0x43) | 1 / 2 / 3 | 0x431C7D |
| **Recharge card** | `M` (0x4D) | 1 / 2 / 3 | **0x434907** |

Second-character branches: point card C1→0x431CEB, C2→0x431CFF, C3→0x431CFB (each calls 0x4C8280 to set card-type code 1/2/3); recharge card M1→0x43491A, M2→0x43491E, M3→0x434922.

#### 2.15.2 Recharge-card local check: exactly the same algorithm as point cards

```
FUN_004C5D30(card, password)  ← only two callers in the whole image
  0x431D2B  point-card login
  0x434938  recharge card (0x43492A calls Check, 0x43493D tests ret∈[10,0x216CBF])
```

⇒ Recharge-card password = `HEX_UPPER(MD5^m(card)[0 : len/2])`, same as point cards.

#### 2.15.3 Where denomination and quantity come from: the server's M1/M2/M3 fields

Recharge flow 0x434220:

```
existmc.php?id=<recharge card number>   -> "<br>OK</br>" if present, else "<br>NULL</br>" (retry up to 20 times switching servers)
itemc.php / c.php?id=...    -> "<br>M1<quantity>M2<denomination>M3<total></br>"
```

Client parsing (from 0x434A03, three sscanf passes over the same string):

| Field | Location | Parse-failure fallback |
|---|---|---|
| M1 | 0x434A12 | 0x64 = **100** (0x434A31) |
| M2 | 0x434A4B | 0xC8 = **200** (0x434A6A) |
| M3 | 0x434A86 | 0x12C = **300** (0x434AA3) |

Balance accumulation at 0x434AC0: `balance += M3`; `if balance == 300/400/500 then dec 1` (0x434ADC, first-use threshold deduction); balance threshold 0x12B=299 (0x4C8226, above that counts as already recharged).

#### 2.15.4 Usage

```bash
# CLI
python3 qb_local.py recharge --type m1 --qty 5
python3 qb_local.py recharge --type m2 --money 200 --qty 2
python3 qb_local.py recharge --type m3 --qty 2

# GUI (Tk UI gains a "Recharge card, M prefix" card)
python3 qb_gui.py

# Web GUI
python3 qb_gui.py --web --port 8080
#   GET /api/recharge?type=m3&qty=2
```

Example output (body = redacted):

```
Recharge card : M3 + redacted body
Password      : redacted      (native 2221-round MD5)
Denomination  : 300 yuan   Quantity: 2   Total: 600 yuan
Response      : M12M2300M3600                      (M1 quantity / M2 denomination / M3 total)
```

#### 2.15.5 Verified

| Item | Result |
|---|---|
| M1/M2/M3 passwords (real binary 0x4C5D30) | all ret=2220 ACCEPT |
| RegAlgo self-test | **37 PASS / 0 FAIL** (4 new) |
| qb_core self-test | **47 PASS / 0 FAIL** (10 new) |
| fuzz (8000 random inputs × 8 recharge-related entry points) | **0 crash points** |
| Local server existmc/itemc endpoints | OK / M1..M2..M3.. correct |

#### 2.15.6 Still needs your on-Windows test

Two points about recharge cards I cannot verify:

1. **The M1/M2/M3 ↔ denomination mapping** — the client only parses the server-supplied M1/M2/M3 and makes no local denomination judgment, so M1=100/M2=200/M3=300 is reverse-inferred from the client defaults (0x64/0xC8/0x12C). If an M3 recharge card in the software actually credits something other than 300 yuan, tell me the actual behavior and I'll change the mapping.
2. **The local service must return M1/M2/M3** — implemented, but if the software queries other endpoints too, check the in-app service log (qb_local.log) for paths I haven't implemented.

### 2.16 Batch recharge cards + removing all feature limits + 100% activation

#### 2.16.1 The "remove all feature limits" switch: r_mytestcard

The client-local config `kx.cfg` has 4 business tags, two of which directly control feature limits:

| Tag | Global written | Meaning | Evidence |
|---|---|---|---|
| `r_mytestcard` | `0x4171F90` | **Remove all feature limits** (value 1) | 0x4C802D reads the tag → non-empty sets 1; 0x43251D `cmp dword ptr [0x4171F90], 1` |
| `r_savecardflag` | `0x44FE66C` | **Activated / 100%** (value "yes") | 0x4C807D reads the tag → writes 0x44FE66C; 0x4319CA `strcmp(0x44FE66C, "yes")` |

The other two: `r_card_id` / `r_card_code` (point-card number/password).

Corroborating client text:

```
0x76E746  You can only use this feature after activating your point card!!
0x76E83C  Because your point card is not activated, some features are limited. Activate your point card?
0x76E7B8  Because your point-card balance is insufficient, some features are limited. Recharge your point card?
0x76E7F8  Because your point-card balance is under 300, some features are limited. Recharge your point card?
```

⇒ **Removing limits, login, and recharge are three independent gates**:

* Login → `0x4C5D30` card/password byte-level check (+ trial window 0x49D820)
* Activation → `r_savecardflag=yes` (0x44FE66C)
* Removing limits → `r_mytestcard=1` (0x4171F90)
* Recharge → balance > 300 (0x12C), threshold 0x12B=299 at 0x4C8226

#### 2.16.2 The real activation-percentage algorithm

Client at `0x413FA5` (float arithmetic):

```
xmm1 = [0x44FE668]              ; number of distinct IPs that have visited
xmm0 = xmm1 * 100.0             ; [0x76B380]
xmm1 = xmm1 + 36.0              ; [0x76CDE8]
xmm1 = xmm1 - 1.0               ; [0x76C2C4]
percentage = xmm0 / xmm1            ; 0x413FD4 divss
```

Text: 0x76C518 "The activation method is to share the promotional URL below; if more than 36 people click your promotional URL, your point card completes activation", 0x76C780 "Activating a point card requires visits from 36 users with distinct IPs".

**Note**: the percentage is only a **display**; the client does not locally judge activation completion from it. What really decides activation is the server-issued `r_savecardflag=yes` (0x42FC64 writes 0x44FE66C).

#### 2.16.3 Batch-generating recharge cards

At recharge time the balance **accumulates** (0x434AC0: `balance += M3`), and at save time 0x4C8210 takes `max(old balance, new balance)`. One card can be recharged only once (the server returns "recharge card already used" 0x776A64), so crediting N yuan requires **multiple distinct cards**.

```bash
# CLI
python3 qb_local.py recharge --type m3 --qty 2

# GUI (Tk UI "📦 Batch generate")
python3 qb_gui.py

# Web
python3 qb_gui.py --web --port 8080
#   GET /api/batch?type=m3&count=10
#   GET /api/unlock?type=m3
```

Batch-generated card numbers are **all distinct** (body derived from md5(seed#index)), and every one is accepted by `0x4C5D30`.

#### 2.16.4 Generated unlock config

```xml
<?xml version="1.0" encoding="utf-8"?>
<ROOT>
  <r_card_id>C3 + redacted body</r_card_id>
  <r_card_code>redacted</r_card_code>
  <r_savecardflag>yes</r_savecardflag>      <!-- 0x44FE66C = activated/100% -->
  <r_mytestcard>1</r_mytestcard>            <!-- 0x4171F90 = remove all feature limits -->
  <tryflag>on</tryflag>
  <trypercent>0</trypercent>                <!-- trial window covers the whole domain -->
  <trypercentend>99</trypercentend>
</ROOT>
```

The built-in local server's `kx.cfg` response is now generated dynamically from the app's two switches.

#### 2.16.5 Verified

| Item | Result |
|---|---|
| RegAlgo self-test | **40 PASS / 0 FAIL** (3 new) |
| qb_core self-test | **55 PASS / 0 FAIL** (8 new) |
| Batch of 10 M3: unique card numbers + all verifyRet=2220 | passed |
| fuzz (8000 groups × 8 entry points) regression | **0 crash points** |
| Web /api/batch, /api/unlock | normal |

#### 2.16.6 Still needs your on-Windows test

1. Whether `r_mytestcard` is what you mean by "remove all feature limits" — I inferred it from the global `0x4171F90` (recharge/feature-limit checkpoint 0x43251D) + the text "You can only use this feature after activating your point card". If some features are still blocked after turning it on, look at the request paths in the app log and I'll dig further.
2. Balance threshold: `0x4C8226` threshold 0x12B=299, i.e. balance must be > 299 to count as "already recharged"; but the UI text says "recharge 300 to use" (0x76D58). After crediting 300 the balance is exactly 300, and `0x434ADC` decs 1 to make 299 — that difference of 1 is the first-use threshold deduction. In the local service I give 300 directly; observe the actual behavior and then tune.

## 3. WinZip77 Algorithm Keygen (AIDE Pro project)

An algorithmic keygen Android client for the serial-number system of `[missing sample: winzip77-home.exe]` (the WinZip 77 Home install bootstrapper).

- Package `com.dsh.winzip77.keygen` · minSdk 19 · targetSdk 28
- Pure standard library, no AndroidX dependency; AIDE Pro can open this directory and compile/install directly.

### Algorithm (bit-identical with the server-side authoritative implementation)

| Item | Value |
|---|---|
| SN format | `xxxxx-xxxxx-xxxxx-xxxxx-xxxxxx` (26 chars, uppercase) |
| Grouping | 5-5-5-5-6 |
| Alphabet | `0123456789ABCDEFGHJKMNPQRSTVWXYZ` (Crockford Base32, I L O U removed) |
| Check | 26th char = Σ(code value+1)×(i+3) mod 32 over the first 25 |
| Disambiguation | `I/L→1`, `O→0`, `U→V` |
| Seats | Controlled by the server's `serialseats` (default 5) |
| SKU mapping | `Pro→SourceID 123456`, `Std→SourceID 123789` (matching `config/config.js`) |

> Reverse-engineering background: the stub's native `localValidateSerial` (RVA `0x4000`) is an always-true stub; the client only constrains grouping and charset and has no check digit of its own; the only strong judgment is server-side at `default.aspx?SN=&MID=&Product=`. This keygen implements the **server-side authoritative algorithm**, strictly symmetric with `wz_authz/serialgen.py`; the SNs it produces can be registered and activated by the licensing service. See `wz_analysis/REPORT.md`.

### Features

- **Generate**: batch-produce SNs (count / optional prefix / seats / SKU), up to 2000
- **Verify**: format + check-character double verification, with normalized string and failure reason
- **Copy**: write the whole batch to the clipboard
- **Export**: write to `Download/winzip77_serials.txt`, with algorithm and seat header comments
- **Online activation**: request the licensing service `/default.aspx` with this machine's MID + `Product=WNZP`, echo `Status`

### Interop with the licensing service

```sh
# 1. Start the service
python3 [missing sample: wz_authz/authz_server.py] --port 8080 --db licenses.json
# 2. Keygen "Generate" -> take one SN -> register it service-side (seat count of your choice)
curl -s -X POST http://127.0.0.1:8080/api/v1/register \
     -H 'Content-Type: application/json' \
     -d '{"sn":"<SN>","seats":5,"sku":"Pro","sourceId":"123456"}'
# 3. Keygen "online-activate first SN", or verify directly on the server
curl -s 'http://127.0.0.1:8080/default.aspx?SN=<SN>&MID=MID-TEST&Product=WNZP'
# {"Status": "success"}
```

If the service runs on a PC, change the app's "licensing service" input to `http://<PC_IP>:8080/default.aspx`.

### Rebuild

```sh
bash build_apk.sh                 # outputs dist/WinZip77RegKeygen.apk
bash build_apk.sh /path/out.apk   # specified output
```

On first run `build_apk.sh` moves the JDK and build-tools from `/storage/emulated/0/tmp/` to `$HOME/toolchain` automatically (sdcard is noexec; they must land on an executable partition), then reuses them. You can also just "Run" this project in AIDE Pro.

### Directory

```
AndroidManifest.xml
project.properties            target=android-28
build_apk.sh                  local packaging script (aapt2 → javac → d8 → zipalign → apksigner)
res/values/strings.xml
res/layout/activity_main.xml
src/com/dsh/winzip77/keygen/WzSerial.java      algorithm core
src/com/dsh/winzip77/keygen/MainActivity.java  UI, export, activation
```

## 4. WinZip Mac 12 Algorithm Keygen (AIDE Pro project)

An **algorithmic keygen** Android client for `[missing sample: winzipmacedition12.dmg (WinZip] Mac Edition 12.0.7282)`.

- Package com.dsh.winzipmac.keygen · minSdk 19 · targetSdk 28
- Pure Android standard library (BigInteger + MessageDigest), no third-party dependencies
- Open this directory in AIDE Pro and "Run"; or `bash build_apk.sh` to produce the APK directly

### Algorithm (bit-identical with the Python reference implementation)

A registration code is 35 characters = 6 groups × 5 characters, `-` between groups:

```
     G1-G2-G3-G4-G5 | G6
     +-- 25 chars --+   + 5 chars
```

| Item | Value |
|---|---|
| Alphabet | ACDEFGHJKLMNPQRTUVWXYZ0123456789 (32 chars, no B I O S) |
| Disambiguation | B->8, I->1, O->0, S->5 (FilterRegcodeString) |
| Payload | G1..G5 = 125 bit (first 120 bit = RSA signature block, last 5 bit = check bits) |
| Check | **Even** parity bits over 5 groups of 25/25/25/25/20, written in the 25th character |
| Signature | m = 0x00 \|\| SHA1(lower(name) + "-" + G6)[0:14] (15 bytes, 112-bit payload); s = m^d mod n (RSA_NO_PADDING) |
| Key | SU_PRO: 120 bit, n = 0xCFDD47F0282160F x 0xDB206BCAA9240A7 (ECM 15.7s) |
| Alternative | SU_STD: 120 bit, n = 0xCFA428EBF8EEF1F x 0xF95858470C7862B (factored, ECM 18.8s) |

App-side (WzEngine `su_license_verify`) check: `RSA_public_decrypt(15, base32decode(G1..G5), key, RSA_NO_PADDING) == 0x00 || SHA1(lower(name)+"-"+G6)[0:14]`, trying SU_PRO first, then SU_STD.

### Features

- **Generate**: enter a registration name -> 35-character registration code, plus the macOS-side `defaults write` install commands
- **Generate activation codes ×5**: generate the third credential type — a 20-character activation code (last char is a cd32/cb32 check character, no RSA), corresponding to `WzReg::IsActivationCode`; combined with the licensing service's `--service-name` it lets a real client activate locally
- **Verify activation code**: paste the activation code into the registration-code input to verify it (20 chars after removing '-' + last-char check)
- **Batch of 10**: same registration name + consecutive suffixes, for picking a usable batch number
- **Verify**: registration name + registration code -> verdict (distinguishes PRO/STD, gives failure reason)
- **Copy / export**: whole log to clipboard, or append to `Download/winzipmac_regcodes.txt`
- **Clear**: reset the output area

### Build

```sh
bash build_apk.sh                 # -> dist/WinZipMacRegKeygen.apk
bash build_apk.sh /path/out.apk   # specified output
```

First run moves the JDK and build-tools from `/storage/emulated/0/tmp/` to `$HOME/toolchain` (sdcard is noexec; they must land on an executable partition), then reuses them. Signing uses `/storage/emulated/0/KB/09_工具与脚本/构建工具链/toolchain/debug.keystore` (password redacted).

### Verified test vectors (Java / Python identical)

| Registration name | Registration code |
|---|---|
| Test User | QU8T1-Z0XPN-11P4Z-R8GCE-0H429-00000 |
| Zhang San | Z9D56-24X2W-C1FGH-F7LAE-U5L07-00001 |
| Li Ming | HTGA4-ZARH5-2HXVQ-9RLZY-LJFKP-00000 |
| ACME Corp. | UKDM3-WXKTD-GMUNW-7XFL2-EGNF1-00000 |
| 0123456789 | KC2DD-2899N-TCMME-QNE10-E8AVV-00000 |
| Std Test (SU_STD) | PL7V1-PU3YC-EELAY-4JT1L-P4LK1-00001 |
| 李四 (SU_STD) | 3DZDW-W5E9C-32FA9-HZUG-YL3T2-00000 |

JVM cross-check (`test/Check.java`): 9 names + fixed suffixes + the SU_STD case are character-identical with the Python reference implementation; tampering / renaming -> verdict fails; all-lowercase registration code -> passes.

### Directory

```
AndroidManifest.xml
project.properties                 target=android-28
build_apk.sh                       aapt2 -> javac -> d8 -> zipalign -> apksigner
res/values/strings.xml
res/layout/activity_main.xml
src/com/dsh/winzipmac/keygen/WzRegcode.java      algorithm core (issue/verify/keys)
src/com/dsh/winzipmac/keygen/MainActivity.java   UI and export
test/Check.java                    JVM cross-check program (not packaged into the APK)
```

### Using it in WinZip

1. Launch WinZip Mac -> Register dialog;
2. Fill "Registered to" with the registration name (same as at generation; case-insensitive) and "Registration code" with the registration code;
3. Or write the preferences directly:

```sh
defaults write com.winzip.WinZip-Mac licenseId   "Zhang San"
defaults write com.winzip.WinZip-Mac licenseCode "Z9D56-24X2W-C1FGH-F7LAE-U5L07-00001"
```

## 5. Filter Box Keygen (KeyGenFB) — AIDE Pro project

Target app: **Notification Filter Box 3.6.0** (`com.catchingnow.np`)

### Open and build with AIDE Pro

1. Copy the whole `KeyGenFB/` directory to phone storage (e.g. `/sdcard/AIDE/KeyGenFB`)
2. AIDE Pro → Open → select that directory (the root contains `AndroidManifest.xml`, so it is recognized as an Android App project)
3. Run directly. The project is **pure Android framework code**, depending on no androidx / Gradle third-party libraries; AIDE's bundled android.jar compiles it.
   - minSdk 21 / targetSdk 33
   - Source layout: `src/com/filterbox/keygen/*.java` (matching the package name)
4. If AIDE prompts for an SDK version, choose any installed API 21+ platform.

### Three functions

| Button | Effect |
|---|---|
| ① Generate order numbers (activation codes) | Batch-generate 28-digit activation codes following the real Alipay / WeChat order-number structure (including the Luhn check tail), with an instant format-compliance verdict |
| Probe target MMKV container (read-only) | Locate `com.catchingnow.np`'s MMKV file and parse all key-values (paid bit visible) |
| ② One-tap local activation (root) | Back up → rewrite the MMKV container → write activation fields such as `18292197380L = true` → read back and verify; requires root |
| ③ View activation-algorithm analysis log | The full reverse-engineering chain (`res/raw/reverse_log.txt`) |

### Source notes

- `OrderIdEngine.java` — order-number structure engine (channel prefixes, date segment, check digit, app-side normalization rules)
- `MmkvLicenseWriter.java` — MMKV plaintext container parse/write/CRC32/backup/read-back verification + root utilities
- `MainActivity.java` / `LogActivity.java` — UI
- `res/raw/reverse_log.txt` — reverse-engineering log (also gives the `frida_hook.js` and smali patch paths)

### Companion artifacts (same level as the project)

- `../frida_hook.js` — runtime unlock script (hooks real anchors such as `LU3/d;->d`)
- `../激活算法解析日志.md` — standalone version of the log
- `../index2.tsv` etc. — 44,137 method-level reverse-engineering index entries

### Notes

Order numbers are issued by the Alipay/WeChat payment platforms, and authenticity is verified back-to-source by `napp.catchingnow.com`; there is no pure client-side algorithm where "locally computing an order number passes". So this tool's two real paths are: **generating structurally compliant activation codes for format-surface testing/backfill** + **directly writing back the locally already-decided paid bit (offline activation)**.

---

### ⚠ Install/build error troubleshooting (measured on Android 17 / API 37)

This machine is **Android 17 (API 37)**; AIDE Pro (`aidepro.top`) is a pre-AGP-era old build chain. "SDK version too low" is usually one of two things; distinguish them first:

#### A. AIDE build reports "android-XX platform not found"

AIDE's bundled SDK platform list tops out at its factory version. **Already fixed**: `AndroidManifest.xml` is now `minSdkVersion=16 / targetSdkVersion=28`, and the theme is `Theme.Holo.Light` (`res/values/styles.xml`, present in any API 11+ android.jar), no longer depending on `Theme.Material` (needs API 21) or androidx. If AIDE still says 28 is not found: change `targetSdkVersion` to the highest platform number listed in AIDE's project properties (Project → Properties → Android SDK / compile SDK). **But not below 28**, see the next item.

#### B. APK won't install / "SDK version too low"

Android 14+ refuses to install packages with `targetSdkVersion < 23`, and 15/16/17 raise the floor year by year. So targetSdk 28 is the compromise of "AIDE recognizes it, Android 17 installs it". If AIDE only has API 19/21 platforms → the package it builds **will definitely not install on Android 17**; then only the no-compile path below works.

#### C. AIDE itself won't run on this machine

Android 14+'s 16KB page size / W^X restrictions make AIDE's bundled `aapt`/`dx` old binaries fail to execute (`exec format error` or silent exit). This has nothing to do with the project content; switching projects behaves the same.

### ✅ No-compile path (recommended, verified working)

No dependence on AIDE / Java / SDK; Python3 runs it directly:

```bash
cd /storage/emulated/0/KB/09_工具与脚本
python3 keygen.py gen --qty 10                 # generate activation codes (Alipay + WeChat dual channel)
python3 keygen.py probe                        # read-only probe of the target MMKV container
python3 keygen.py activate --order 2024091022001234567890123456   # root-write the paid bit
```

Self-tested: order-number structure (200 groups, no collisions), MMKV container construct↔parse round-trip consistent.

---

### Build-error fix record

#### `Unknown member 'KEY_PRO' or 'com.filterbox.keygen.OrderIdEngine'`

**Cause**: in `OrderIdEngine` the paid-bit constant is named `KEY_PRO_BOOL` (value `"18292197380L"`); `MainActivity` mistakenly wrote `KEY_PRO`.
**Fixed**: `MainActivity.java:249` → `OrderIdEngine.KEY_PRO_BOOL`.
**Verification**: whole project really compiled with `javac` against android.jar (24 classes, zero errors), and a static cross-reference checker scanned all `ClassName.member` references (0 problems).

`OrderIdEngine` constant table (error-prone points):

| Constant | Value | Meaning |
|---|---|---|
| `KEY_PRO_BOOL` | `18292197380L` | Paid-bit selector (true→paid implementation `LV3/b`) |
| `KEY_PURCHASE` | `OOFQnP` | Purchase time purchase_timestamp |
| `KEY_REMAIN` | `93LF2i` | Remaining duration remain_duration |
| `KEY_ORDER_A` | `951115a` | Play orderId |
| `KEY_ORDER_B` | `47a966` | purchaseToken |
| `KEY_ORDER_TYPE` | `92910E` | Order type 0/1/2/3 |
| `KEY_RAW` | `33DK0A` | purchaseData original text |
| `KEY_CFG` | `12BB8D` | Server-side cfg JSON |
| `KEY_STATUS` | `032FA6` | Server-side status bit |

Gate: `LU3/e;->a(J)Z = (KEY_REMAIN + KEY_PURCHASE - now) > 0`

## 6. Keygen2023 (AIDE Pro project, compiles directly)

1. AIDE Pro → Open project → select this directory `/sdcard/AideProjects/Keygen2023`
2. Tap ▶ (Run) directly: AIDE compiles, installs, and launches it
3. To produce an APK: menu → "Compile" / "Export APK" → generated in bin/ or AIDE's specified output directory

The source is in one place only: `src/com/keygen/dsh/MainActivity.java` (pure code UI, no resource dependencies)
