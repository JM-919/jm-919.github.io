---
order: -15
title: "Xiangqi Zhinang and P-Chess: Server-Side Activation vs. ECDSA P-256 Self-Signed Licensing, Plus a Xiangqi Recognition Model"
desc: "Xiangqi Zhinang (com.su.chessbot) has no local registration-code algorithm at all, so activation is forced client-side and its three cloud-engine tiers are rerouted to the built-in local Pikafish; P-Chess 2.2.8 uses ECDSA P-256 license codes, defeated by replacing the embedded public key and self-signing; plus the Chinese-chess recognition model notes (board alignment + 10x9x16 multi-region classification)."
date: 2026-12-31
category: "Reverse Engineering"
tags: ["Android", "Xiangqi", "ECDSA", "Unpacking"]
words: 3502
readMins: 18
slug: "p-25-xiangqi-zhinang-pchess"
---

## 1. Xiangqi Zhinang (象棋智囊) xqzn40.apk reverse-engineering report

### 1.1 Sample and unpacked-file correspondence

| Item | Value |
|---|---|
| Original package | `xqzn40.apk` (101,363,425 B, `com.su.chessbot`, versionCode=400, versionName=40) |
| Signing | v3 only, `CN=suidongyang, OU=SU, O=SU, L=Beijing, ST=Beijing, C=CN`, `META-INF/CCHESS.RSA` |
| Hardening | Baidu hardening `com.sagittarius.v6.StubApplication` + `lib/arm64-v8a/libbaiduprotect.so` + `assets/baiduprotect*.jar` |
| Entry | `com.su.chessbot.MainActivity` (LAUNCHER) |
| Business DEX | `com.su.chessbot/cookie_270560.dex` (224 classes, all `com.su.chessbot.*`) |
| Shell/dependency DEX | `cookie_8722176.dex`=`classes.dex`, `cookie_6159640.dex`=`classes2.dex` (differ only in DEX header version 035/039); `hook_9072972.dex` is a BlackBox/Umeng/dependency merge; `cookie_196864.dex` is the Baidu-hardening device-fingerprint library `ab/yu/yu/c.java`; the rest are JUnit/coroutines/BlackBox Vm |

Key conclusion: the original APK's `classes.dex`/`classes2.dex` contain no `com.su.chessbot.*` business classes; business classes are dynamically decrypted and loaded at runtime by Baidu hardening, so editing the original package's smali directly cannot reach the activation logic.

### 1.2 Activation algorithm

#### Client flow (no local registration-code algorithm)

1. User enters an activation code → `RegisterCodeActivity.verifyRegisterCode(vipcode)`:
   - `oaid = Settings.getOaid(context)`: reads the `landemu` key of `SharedPreferences("ChessBot_Settings")`; if absent, generates a 20-character random string from `A-Za-z0-9` with `SecureRandom` and saves it (**not a real OAID/IMEI**).
   - `GET https://www.chessbots.cn/activate/{vipcode}/{oaid}`
   - Parses `ReqResult{code,status,message,data:User{code,type,status,activate_time,expire_time}}`, forcing `reqResult.code = response.code()`.
   - Only when `code==200` does it `Settings.setActivationCode(context, data.code)` and pass back `registerResultJson`.
2. Status re-check `MainActivity.checkVipStatus()` / `MoreSettingsActivity.checkVipStatus()` (triggered by onCreate, onResume, and the `check_vip` broadcast):
   - `GET https://www.chessbots.cn/check/{activationCode}/{oaid}/` (trailing `/`)
   - `response.code()==200` → `activated=true`, then by `data.type` suffix:
     - `endsWith("super_16")` → `isSuper16=true` (cloud engine 16 cores, engineType cap 3)
     - `endsWith("super")` → `isSuper=true` (cloud engine 8 cores, engineType cap 2)
     - Other (`week/month/year/lifetime` etc.) → both false (cloud engine 2 cores, engineType cap 1)
   - Non-200 / network failure / JSON exception → `activated=false; isSuper=false; isSuper16=false`
3. Membership tiers (12 kinds): `week, month, year, lifetime, week_super, month_super, year_super, super, week_super_16, month_super_16, year_super_16, lifetime_super_16`.
4. Price table `DInfo` / `MoreSettingsActivity$showActivateDesc$wxSpan$1`: 2-core 18/58/98 yuan, 8-core 38/98/198 yuan, 16-core 78/198/498 yuan (month/year/lifetime); `StoreActivity` Google Play Billing shows "temporarily unavailable".

#### Cloud-engine request signature (different from the activation code)

`MainActivity.callCloudEngine{2c,WithPieces,16cWithPieces}` uses:
- `auth = hex(SHA-256(fen + "swdwy"))` (lowercase hex)
- Endpoints: `https://enginec-cchess-abmtfgfytk.cn-hangzhou.fcapp.run`, `https://engine.chessbots.cn/run`, `https://enginec-cchess-rcxpfgfxak.cn-hangzhou.fcapp.run`

#### Activation-algorithm conclusion

After searching the string tables of all 10 DEXes and 4 `.so` files: **the client has no local registration-code generation/signature-verification logic, and no public or symmetric key for decrypting activation codes**. Activation codes are issued by the `www.chessbots.cn` server and bound to the `landemu` random device identifier (one code per machine). An offline keygen therefore cannot be derived; the client-side implementation is "force the check to pass": short-circuit `checkVipStatus()` to `activated=true; isSuper16=true` and no longer send `/check/` requests.

### 1.3 Feature limits and patch points

| Limit | Code location | Patch |
|---|---|---|
| 10-minute trial expiry | `MainActivity$timer$1.onFinish()`: `CountDownTimer(600000,1000)` ending sets `trailEnd=true` and writes `trail_end=1`; in `MainActivity.start()`, `if (activated \|\| !trailEnd)` else pops `MemberNotActivatedDialog`; in `onFrameAvailable()`, `trailEnd && !activated` only shows "member not activated" | `onFinish()` returns directly; `start()` drops the `trailEnd` gate; `onFrameAvailable()` drops the `trailEnd && !activated` branch; `checkVipStatus()` forces `activated=true` |
| Engine tier (8/16 cores) | `MainActivity.setupHomeList$lambda$12$lambda$8`, `setupHomeList$lambda$12`, `checkVipStatus()` falling back `engineType` | `checkVipStatus()` forces `isSuper16=true`; remove the menu's "engine not purchased" threshold |
| Variation / retry buttons | `if (!trailEnd \|\| activated)` in `MainActivity$setFloatingButtonCallback$1$onForceChangeClick$1`, `onRetryButtonClick$1` | Lifted together by `activated=true` |
| Cloud opening-book query count | `callEngineOrBookWithPieces`: `bookQueryTimes < dropBookStep` (default 15) | Drop that comparison when needed |
| Privacy-policy dialog | `MainActivity.checkAndShowPrivacyPolicyDialog()`; `PrivacyPolicyDialog` is non-cancelable, "disagree" does `System.exit(0)` | `checkAndShowPrivacyPolicyDialog()` returns; `Settings.isPrivacyPolicyAccepted()` always `true` |

### 1.4 Privacy permissions and collection removal

#### Deleted from `AndroidManifest.xml`

- `android.permission.READ_PHONE_STATE`, `ACCESS_WIFI_STATE`, `GET_TASKS`, `READ_EXTERNAL_STORAGE`, `RECEIVE_BOOT_COMPLETED`

Basis: the business main DEX has no corresponding API calls; these permissions mainly serve the Baidu-hardening device-fingerprint library `cookie_196864.dex`'s `ab/yu/yu/c.java`: `i()` takes `TelephonyManager.getDeviceId()` (IMEI, line 248), `j()` takes `getSimSerialNumber()` (IMSI, line 259), `k()` takes `WifiManager.getConnectionInfo().getMacAddress()` (MAC, lines 271-272), `l()` reads `/sys/class/net/eth0/address`.

#### Kept permissions (core features)

`SYSTEM_ALERT_WINDOW` (floating window), `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PROJECTION` (screenshot service), `POST_NOTIFICATIONS`, `INTERNET`, `ACCESS_NETWORK_STATE`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, `com.su.chessbot.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`; optionally also deletable: `com.android.vending.BILLING`, `REQUEST_INSTALL_PACKAGES`, `ACCESSIBILITY_ACCESSIBILITY_SETTINGS` (that name is an invalid custom permission; real accessibility is protected by `BIND_ACCESSIBILITY_SERVICE`).

#### Code and SDK layer

- `Settings.getOaid()`'s `landemu` random identifier is uploaded with `/activate/` and `/check/`; after patching, `checkVipStatus()` no longer sends requests.
- The `PrivacyPolicyDialog` dialog and forced exit are cleared by `checkAndShowPrivacyPolicyDialog()` returning + `isPrivacyPolicyAccepted()` always true.
- Third-party SDKs: Firebase (Analytics/RemoteConfig/Sessions/Installations/Perf/DataTransport), Umeng, BlackBox (`com.sagittarius.v6`); this patch changes `application android:name` from `com.sagittarius.v6.StubApplication` to `android.app.Application`, so the Baidu hardening shell and its device-fingerprint collection chain never start (the original `assets/baiduprotect*` and `libbaiduprotect.so` remain in the package but are no longer loaded).

### 1.5 Patch APK produced

- Patch DEX: `work/patch/classes_patched.dex` (disassembled from `work/patch/smali_app/`, modified, rebuilt with `smali a`, DEX version 039)
- Final package: `work/patch/out/xqzn40_signed.apk` (101,382,555 B, v3 signature valid, `zipalign -p 4` aligned)
- Verification:
  - `apksigner verify` → Verifies (v3: true)
  - `aapt dump badging` → `com.su.chessbot` versionCode=400 versionName=40, launchable=`com.su.chessbot.MainActivity`
  - None of the 5 privacy-permission strings exist in the binary Manifest; `StubApplication` does not exist
  - Disassembling `classes3.dex` confirms `MainActivity.checkVipStatus()` is short-circuited to `activated=true; isSuper16=true` and `Settings.isPrivacyPolicyAccepted()` is always `true`

### 1.6 Complete method for packing back into the original APK (reproducible)

#### Route notes

The original package is a Baidu-hardening shell; business classes exist only in `cookie_270560.dex`, and the original package is v3-signed only (modifying any entry invalidates the v3 digest). This scheme:
1. Modify `cookie_270560.dex` with `baksmali`/`smali` to get `classes_patched.dex`;
2. In `AndroidManifest.xml`, delete the privacy permissions and change `application android:name` to `android.app.Application`;
3. Copy ZIP entries one by one using the original APK as template (preserving the original compressed byte streams and ZIP flags), only replacing `AndroidManifest.xml`, adding `classes3.dex`, deleting the old `META-INF/CCHESS.*`, and splicing the original APK Signing Block back verbatim to keep the v3 block structure;
4. `zipalign -f -p 4` + `apksigner sign --v3-signing-enabled true` to re-sign.

#### Commands (Debian environment, `work/patch_commands.sh`)

```bash
cd /storage/emulated/0/KB/03_Android_APK/xqxn

# 1) Disassemble the business DEX and edit smali (patches saved in work/patch/smali_app/)
baksmali d com.su.chessbot/cookie_270560.dex -o work/patch/smali_app
# ... modify MainActivity.smali / MainActivity$timer$1.smali / MoreSettingsActivity.smali / tools/Settings.smali ...
smali a work/patch/smali_app -o work/patch/classes_patched.dex
python3 -c "d=bytearray(open('work/patch/classes_patched.dex','rb').read()); d[4:7]=b'039'; open('work/patch/classes_patched.dex','wb').write(d)"

# 2) Unpack the original APK for Manifest and resources (apktool 3.0.3 needs -p framework dir)
apktool d xqzn40.apk -o work/patch/project_signed -p work/apktool_framework -f
# Edit AndroidManifest.xml: delete privacy permissions, change application android:name, add versionCode/versionName
# Fix apktool-generated res/values/ids.xml: <id > -> <item type="id" >
# Generate the binary AndroidManifest.xml with aapt2 compile/link (see work/patch/repack.py)

# 3) Repack preserving the APK Signing Block structure (work/patch/repack.py)
python3 work/patch/repack.py

# 4) Align and re-sign
zipalign -f -p 4 work/patch/out/xqzn40_patched.apk work/patch/out/xqzn40_aligned.apk
keytool -genkeypair -keystore work/patch/debug.keystore -alias androiddebugkey \
  -keyalg RSA -keysize 2048 -validity 10000 -storepass redacted -keypass redacted \
  -dname "CN=Android Debug,O=Android,C=US"
apksigner sign --ks work/patch/debug.keystore --ks-key-alias androiddebugkey \
  --ks-pass pass:redacted --key-pass pass:redacted \
  --v1-signing-enabled false --v2-signing-enabled false --v3-signing-enabled true \
  --out work/patch/out/xqzn40_signed.apk work/patch/out/xqzn40_aligned.apk

# 5) Verify and install
apksigner verify --verbose work/patch/out/xqzn40_signed.apk
aapt dump badging work/patch/out/xqzn40_signed.apk | head -20
adb install -r work/patch/out/xqzn40_signed.apk
```

#### Failure fallback notes

- If it crashes after re-signing or Baidu hardening verification fails: this scheme already changed `android:name` to `android.app.Application` and no longer loads `libbaiduprotect.so`; if verification still fails, remove `assets/baiduprotect*`, `lib/arm64-v8a/libbaiduprotect.so`, and the `com/sagittarius/v6` smali (the dependencies in the original `classes.dex`/`classes2.dex` remain usable).
- apktool 3.0.3 under host Termux fails `apktool b` because `java.io.tmpdir` does not exist; using Debian's `apktool` and `aapt2`, or splicing the ZIP directly per `repack.py`, bypasses this.
- Keeping the original signature is impossible: the v3 signature covers all ZIP entries, so modifying the Manifest or DEX requires re-signing; the old `META-INF/CCHESS.*` must be deleted.

### 1.7 Three engine tiers changed to in-APK local Pikafish computation

To make the three cloud-engine tiers genuinely usable without an external proxy, the three cloud-engine entry points in `MainActivity` were changed to the local engine:

- `callCloudEngine2cWithPieces`: `setThreadCount(2)` → `callLocalEngineWithPieces`
- `callCloudEngineWithPieces`: `setThreadCount(8)` → `callLocalEngineWithPieces`
- `callCloudEngine16cWithPieces`: `setThreadCount(16)` → `callLocalEngineWithPieces`

Behavior after the change:
- Selecting any "cloud engine" tier, `callEngine` still routes into the corresponding `callCloudEngine*` method as before, but inside, the method directly sets the thread count and calls the local `libpikafish.so` JNI computation.
- Measured logs: `Using 2 threads` / `Using 8 threads` / `Using 16 threads`, followed by real moves such as `bestmove f6b6 車4平8`, `bestmove e1f2 士5进4`, `bestmove f6c6 車4平7`; no cloud requests, no crashes.
- Local engine resources `lib/arm64-v8a/libpikafish.so` and `assets/pikafish.nnue` are unchanged; NNUE loads normally (`NNUE evaluation using .../pikafish.nnue`).

### 1.8 Files kept for re-checking

```
xqzn40.apk                              original package (unmodified)
com.su.chessbot/                         original unpacked DEX (unmodified)
work/analysis_report.md                  this report
work/patch_commands.sh                   packaging command script
work/jadx_app/                           business DEX decompiled Java
work/patch/modified_smali/               4 patched smali files (for re-checking, incl. three tiers to local computation)
work/patch/classes_patched.dex           patched business DEX
work/patch/repack.py                     signing-block-preserving repack script
work/patch/project_signed/AndroidManifest.xml  modified Manifest text
work/patch/debug.keystore                re-signing keystore
work/patch/out/xqzn40_signed.apk         final patch APK
work/apktool_framework/                  empty framework directory (apktool needs it to run)
```

## 2. P-Chess (P象棋) 2.2.8 licensing removal / ECDSA P-256 self-signed keygen report

### 2.1 Target and result

- Original package: `P象棋_2.2.8.apk`, `com.pchess.phess_flutter`, 2.2.8 (100), Baidu hardening shell `com.sagittarius.v6.StubApplication`.
- Patch package: `P象棋_2.2.8_patched.apk` (SHA-256 `518fa0b32c784c4244a488343fb9f4e315a5064a3f1aa118bd8f25957dcd3d35`).
- Keygen: `keygen.py` (ECDSA P-256 / SHA-256 / ASN.1 DER signatures, PCH1/PCH2 formats).
- Licensing verification result (measured in AndVM, diagnostic file): `source:"cross_check"`, `verdictA:1`, `verdictB:1`, `failed:false`, `expiresAt:0`, `jcaSignature:true`, `publicKeySha256:63840bc24574bc57c461f69280d397c941758ee6ba3641f6b734472ae92c8125`.

### 2.2 Licensing system

- License code: `PCH1.<b64url(JSON)>.<b64url(DER ECDSA P-256 SHA-256 sig)>`; PCH2 same format.
- JSON fields: `v, product="pchess-android", licenseType="universal"|"device"|"account", device="*", issuedAt, expiresAt (0=permanent), features=["engine","online","recognition"], serial, keyId`.
- Original PCH1 public key: `MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEKQgLF3Ds/41Hpj5UBjALCKGsc8hA84Uhv1H6R/LGT74XZGq3fAct/IChaohSIq3oBDJlHF7PPSbCgv26hiWzGw==`
- Replacement public key (self-generated): `MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEebUnKCzepF8/FDimYBtk1fZPTopSzg5q7ng7e5Tumvm+9Q9SBjr7zLSCnTPjh+zbyCW0WriRmwEXuEfHJztI0w==`
- Original certificate pin: `upkYufPw-pdUzQsy2J2xq2nsj7h6ytWdYMLzKpVzjX0` (original certificate SHA-256 `ba9918b9f3f0fa9754cd0b32d89db1ab69ec8fb87acad59d60c2f32a95738d7d`)
- New certificate pin: `bQkBlA2XeHwho6NH2NilUirUY9qQNxHBe_eBuBJscZw` (new certificate SHA-256 `6d0901940d97787c21a3a347d8d8a5522ad463da903711c17bf781b8126c719c`)

### 2.3 Unpacking and patch points

- The real Dex dumped from memory, `cookie_8985664.dex` (4194 classes, including `ChessApplication`, `MainActivity`, `galJFzWX93`), replaces the original shell `classes.dex`; `cookie_1053452.dex` serves as `classes2.dex` supplying AndroidX/Kotlin classes.
- Manifest application changed to `com.pchess.phess_flutter.ChessApplication`; Baidu shell assets/so deleted.
- `galJFzWX93.smali` patches (`patch_smali.py` reproduces them):
  1. `array_2b4` XOR `array_2f6` → PCH1 public-key replacement; `array_36` XOR `array_78` → PCH2 public-key replacement.
  2. `array_292` XOR `array_2ac` → certificate pin replaced with the new signing certificate's digest.
  3. `syvvkhp5DF`: after `NativeProbe.qva` returns, `goto :cond_15`, skipping the native signature-verification result and taking the Java `SHA256withECDSA` path instead (using the replacement public key).
  4. `bxih75EEpF`: always returns true (AUTO_TIME).
  5. `nEkOh0mG5r`: entry `const/4 v12, 0x0`, making the time-state cross-check return null.
  6. `t7D6uAq1Ts`: `NativeProbe.qvb` → `const/4 v6, 0x1`, `NativeAux.qwa` → `const/4 v0, 0x1`.
  7. `sEBUq8JU0M`: `NativeProbe.qvb` → `const/4 v7, 0x1`, `NativeAux.qwa` → `const/4 v3, 0x1`.
- `MainActivity.smali`:
  - `onCreate` window layout hook `pWsDpR0ZSU.nZWWCR2hqE` → `nop` (avoids the activation page being misjudged into an error dialog).
  - `kAGHB6qmfJ` (`returnHomeAfterStart`) always false.
- `wzNiE8qnM5.smali` case 1 (OnlineCapture returns to desktop): `startActivity(ACTION_MAIN, CATEGORY_HOME)` and `moveTaskToBack` → `nop`.
- `lib/arm64-v8a/libapp.so` offset 393095: PCH1 public-key base64 replaced in sync (same length, 124 bytes).

### 2.4 Keygen usage

```bash
cd work/pchess
python3 keygen.py --verify --out generated_code.txt
# Specify tier:
python3 keygen.py --type universal --device '*' --features engine,online,recognition --expires-at 0 --verify
python3 keygen.py --type device --device PCH-XXXX-XXXX-XXXX-XXXX --expires-at 1798335352 --verify
python3 keygen.py --prefix PCH2 --verify
```

### 2.5 Measured records

- Clean cold start: no crashes, no `ClassNotFoundException`, no dex2oat verification errors.
- Official trial-code baseline (original APK): `verdictA:1, verdictB:1, failed:false`.
- Keygen permanent code (patch APK): `verdictA:1, verdictB:1, failed:false, expiresAt:0, jcaSignature:true`.
- Engine initialization log: `APK 中未找到条目 lib/arm64-v8a/libpikafish.so` ("entry lib/arm64-v8a/libpikafish.so not found in APK"); the original APK likewise has no such so — a built-in engine absence, not a licensing problem.
- Frida unavailable in AndVM: `Unable to locate the Android linker` (`/system/bin/linker64` does not match frida 16.7.4's expected path).

### 2.6 Reproduction

```bash
cd work/pchess
python3 build_final.py
```

### 2.7 Pikafish engine package (now built in)

- Official source: `https://github.com/official-pikafish/Pikafish/releases/download/Pikafish-2026-09-06/Pikafish.2026-09-06.7z`
- Built into the patch APK:
  - `lib/arm64-v8a/libpikafish.so` (2,413,440 B, from `Pikafish-Android-arm64-universal`)
  - `assets/pikafish.nnue` (50,706,378 B)
  - `assets/pikafishassets.zip` (51,652,774 B, containing the two items above, for `importPikafishResourcePack`)
- The original package has no engine so, causing the log `APK 中未找到条目: lib/arm64-v8a/libpikafish.so` / `Engine init failed`; now supplied.
- Standalone files: `Pikafish.2026-09-06.7z`, `pikafishassets.zip`, `Pikafish_extract/` (the extracted Pikafish tree is third-party open-source documentation and is not reproduced here).

## 3. Chinese chess recognition / game-record recognition (models/readme)

- Chinese Chess Recognition
- Xiangqi Recognition

### Online demo

[huggingface space demo](https://huggingface.co/spaces/yolo12138/Chinese_Chess_Recognition)

> Black pieces （将士相马车炮卒， general/advisor/elephant/horse/chariot/cannon/soldier, abbreviated `kabnrcp`), red pieces （帅将相马车炮卒， abbreviated `KABNRCP`) + other, abbreviated `x` + empty square, abbreviated `.`

[![colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/TheOne1006/chinese-chess-recognition/blob/main/cchess_pose/examples/run_on_colab.ipynb) pose-detection

[![colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/TheOne1006/chinese-chess-recognition/blob/main/cchess_reg/examples/run_on_colab.ipynb) cchess_reg

> [pose_data.zip download]https://drive.google.com/file/d/1z5iIw3M_cpYW9Wyu33RPszoz0HWsQdiM/view?usp=drive_link

### Pretrained model

- https://huggingface.co/spaces/yolo12138/Chinese_Chess_Recognition/tree/main/onnx

### Abstract

Xiangqi recognition in real scenes: predict the game information directly from an image (board position, piece positions, piece types).

In real scenes, shooting angle, board, and pieces all affect recognition. This project tries deep learning with two steps: **board alignment** and **multi-region classification detection**.

It also adopts a Swin Transformer2 network architecture, finally generating a 10x9x16 feature map to predict the game information.

`[Figure 1: assets/flow.jpg — image not included in source notes]`

### Background

In everyday game recognition, besides piece positions and classification, one must also consider board tilt, pieces placed askew, and complex board backgrounds.

### Related work

- Stepwise processing strategy
  - Attempted methods
  - End-to-end recognition
  - Object detection and keypoint detection
  - Multi-region classification detection

#### Stepwise processing strategy

##### Other methods attempted

Early in the project, many methods were tried, all with limitations.

For example:
1. Based on text recognition; results not ideal.
2. YOLO, needing pieces at different angles and sizes, requiring lots of diverse data.
3. Using the LineNet model, detecting the board's straight lines.
   - `[Figure 3: assets/detected_lines.png — image not included]`
   - But xiangqi pieces sit on the lines and interfere with line prediction

##### End-to-end recognition

This is the final goal? But also the hardest, most complex scheme, needing enough data resources. Referring to international chess's [End-to-End Chess Recognition](https://arxiv.org/html/2310.04086?_immersive_translate_auto_translate=1), it can be implemented following that paper's ideas. Real-scene annotated samples are also hard to obtain and annotate.

In sum, stepwise processing is, for me, the more feasible scheme; each step is relatively simple and easier to verify.

##### Keypoint detection

Find the board's four corner points, for predicting board alignment:

```
A0         ...          A8
...
...
...
...
...
...
...
J0         ...          J8
```

- A0 and A8 are black's two corner points
- J0 and J8 are red's two corner points

##### Multi-region classification detection

- Prerequisite: perspective transform, aligning the board
  - Through the 4 corner points, the image can be perspective-transformed into a top-down view.

This method fits xiangqi very well:

1. It reduces the effect of board tilt: everything converts to a top-down angle, and tilt's effect can basically be ignored. (A top-down view doesn't suit international chess.)
2. It reduces background interference.
3. Board and piece size variation: after perspective transform, board sizes are basically made consistent, and piece sizes fall within a range too.

Multi-region: 10x9 regions, each region 16-class. Coupled to the xiangqi layout.

Pass the top-down view through the backbone, then use convolution to process feature information; the final feature size is 10x9x16.

Final output feature map:

```
          +----------+
         /          /|
        /         16 |
       /          /  |
      +----9-----+   |
      |          |   |
      |          |   |
      |          |   |
      |         10   +
      |          |  /
      |          | /
      |          |/
      +----------+
```

##### 16 classes

The 16 classes include: black pieces （将士相马车炮卒 abbreviated `kabnrcp`), red pieces （帅将相马车炮卒 abbreviated `KABNRCP`) + other abbreviated `x` + empty square abbreviated `.`

### Dataset and evaluation

- Dataset
- Data augmentation
- Loss function
- Evaluation metrics
- SOTA

#### Dataset

pose demo: https://drive.google.com/file/d/1pbUt9mTVxpNQahZUmYKMPYMh0MS7KJ3O/view?usp=drive_link

cchess_reg demo: https://drive.google.com/file/d/1EHv_pafyCb6qa0DTwZVL3yrz4wHt7TuM/view?usp=drive_link

#### Data augmentation

Besides conventional methods, xiangqi-specific augmentations were added:

1. `CChessMixSinglePngCls`: fill pieces onto the board and modify the corresponding label, with random rotation of the pieces.
2. `CChessHalfFlip`: the xiangqi version of flipping.

#### Loss function

Loss uses `KLDiscretLoss` + `SmoothL1Loss`

todo:
1. `Wing Loss`
2. `FocalLoss`

#### Evaluation metrics

Besides conventional multi-class methods (Accuracy, Recall, F1) — but the differences are small:

- A whole game of 90 pieces all correct counts as fully correct
  - full-err-k: $= \frac{\text{games with} \leq k \text{ wrong pieces}}{\text{all games}}$
- On this validation set
  - full-err-zero: 0.83
  - full-err-1: 0.90
  - full-err-3: 0.96

#### TODO

- Limitations
  - Black chariot vs. black soldier: high similarity
  - Angle: top-down is best; tilt angle also affects recognition rate
- More directions
  - Collect data (more piece styles, board styles)

#### SOTA

So far only Qilu （棋路） and Tiantian Xiangqi （天天象棋） have been found with similar functionality.

| No. | cchess_reg | Tiantian Xiangqi | Qilu |
|---|---|---|---|
| 1 | 0 | 1 | 0 |
| 2 | 0 | 0 | 0 |
| 3 | 0 | ❌ | ❌ |
| 4 | 0 | 0 | 0 |
| 5 | 2 | ❌ | 5 |
| 6 | 2 | ❌ | ❌ |
| 7 | 0 | ❌ | ❌ |
| 8 | 1 | ❌ | ❌ |
| 9 | 0 | 1 | 0 |
| 10 | 3 | 4 | 6 |
| 11 | 0 | 0 | 0 |
| 12 | 0 | 0 | 0 |
| 13 | 0 | 0 | 0 |
| 14 | 0 | 0 | 8 |
| 15 | 0 | 0 | 0 |
| 16 | 0 | 0 | 0 |
| 17 | 0 | 0 | 0 |

Details: [SOTA comparison](/docs/sota_comparison.md)

### Technical framework

This project is developed based on the following open-source frameworks:

- [MMPose](https://github.com/open-mmlab/mmpose): for board keypoint detection
- [MMPretrain](https://github.com/open-mmlab/mmpretrain): for piece classification recognition

Thanks to the OpenMMLab team for providing these excellent tools, making this project's development possible.

### References

### Appendix

- [End-to-End Chess Recognition](https://arxiv.org/html/2310.04086?_immersive_translate_auto_translate=1)
- [RTMPose]()

#### Source code

https://github.com/TheOne1006/chinese-chess-recognition

Install:

```bash
pip install -e .
```

File structure:

```
.
├── cchess_pose/  # keypoint detection
├── cchess_reg/  # game classification
```

#### Dataset

- Data statistics

- Example image

`[result: assets/demo001_result.png — image not included]`
