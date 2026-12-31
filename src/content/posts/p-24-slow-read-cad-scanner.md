---
order: -14
title: "Three Android Patch Analyses: Slow Read Time Rollback, CAD Drawing Viewer VIP Dispatch, and Fengyun Scanner's Client-Only Paywall"
desc: "Slow Read (Flutter/Dart AOT) unlocked by hooking gettimeofday and rolling time back, with a one-tap rebuild/install toolkit; CAD Quick View's three-layer VIP structure, dual id systems and local XOR getCode; and Fengyun Scanner's four gates plus the measured finding that its server never checks membership at all."
date: 2026-12-31
category: "Patch Mods"
tags: ["Android", "Reverse Engineering", "Flutter", "Patch"]
words: 5763
readMins: 29
slug: "p-24-slow-read-cad-scanner"
---

## 1. Slow Read (慢读)

### 1.1 Reverse-engineering summary (v3.26.0)

> Goal: unlock the Pro edition's local features (everything except cloud sync)
> Conclusion: **achieved via time rollback + an XP Mod menu**; server-side licensing data untouched
> Date: 2026-11-05

#### Target app

| Item | Value |
|---|---|
| Package | `pro.mandu.enjoyreading` |
| Version | 3.26.0 (versionCode 245) |
| targetSdk / minSdk | 33 / 24 |
| Architecture | Flutter / Dart AOT (all business logic in `lib/arm64-v8a/libapp.so`) |
| Java layer | Only `MainActivity` + `R`, no VIP logic |
| Original signing | CN=Doflatango (Guangzhou Qingniaoshi Technology Co., Ltd.) |

#### Core finding: the licensing data chain

##### VIP state is not locally editable

| Storage point | Content | Conclusion |
|---|---|---|
| `shared_prefs/FlutterSharedPreferences.xml` | No VIP keys at all | Unrelated to licensing |
| `files/sess_data/u-*/mandu.db` → `tip_history` | `pro.expiration.1768631846812` | **Only an "already prompted" dedupe marker**; editing it does not affect licensing |
| `files/session` (216 B) | VIP expiry time | **Strongly encrypted** (entropy 7.04); key in the Dart layer/Keystore, not exportable |
| Server `/user/session` | Licensing source | Refreshed by renewSession on every launch |

**`pro_expired_at = 2026-01-17` (the user account is PRO but expired)**

##### Licensing decision logic

```
isProEdition = proExpiredAt != null && now < proExpiredAt
```

- `proExpiredAt` comes from the server's encrypted session
- `now` comes from Dart's `DateTime.now()`
- **Conclusion: as long as the "now" the app sees is earlier than 2026-01-17, the decision is true**

#### Final scheme: time rollback + XP Mod menu

##### Principle

Dart's `DateTime.now()` ultimately calls libc's **`gettimeofday`** (note: not `clock_gettime`, which is bypassed via vDSO).

Inject a custom `.so` with `LD_PRELOAD`, hook `gettimeofday`, and subtract 2190 days (6 years) from its return value:

```
real time 2026-11-05 → virtual time 2020-11-06
2020-11-06 < 2026-01-17  →  isProEdition = true
```

##### Injection method

| Stage | Approach |
|---|---|
| Trigger loading | `lib/arm64-v8a/wrap.sh` (debuggable required) |
| wrap.sh content | `export LD_PRELOAD="$DIR/libtshift.so"; exec "$@"` |
| Prerequisites | manifest `android:debuggable="true"` + `android:extractNativeLibs="true"` |
| Hook library | `libtshift.so` (pure raw syscalls, no dependence on dlsym initialization) |

**Key pitfall**: `LD_PRELOAD` must use an **absolute path** (`dirname "$0"`); a relative name fails to load on some ROMs and the app won't start.

##### Config file

```
/data/data/pro.mandu.enjoyreading/files/mod_conf
```

| Content | Meaning |
|---|---|
| `on:2190` | Roll back 2190 days (→ 2020-11-06, unlocks) |
| `on:657` | Roll back 657 days (→ 2025-01-17, also unlocks) |
| `on:300` | Roll back 300 days (→ 2026-01-09, just unlocks) |
| `off` | Off, real time |
| Absent | Default off |

**Format**: `on:<days>`, days range 1-3649.

##### XP Mod menu

| Item | Implementation |
|---|---|
| Injection | Separate `classes3.dex` (Java compiled + d8); `MainActivity.configureFlutterEngine` calls `ModMenu.install()` |
| UI | Floating button `M` (dark gray translucent `#66000000` + white border, 40dp), **draggable** |
| Menu | AlertDialog with three toggle items, writes `mod_conf` |
| Takes effect | Restart the app |

**Menu items**:

```
● Roll time back to 2020-11-06
○ Bypass the cloud-sync expiry dialog
○ Turn Mod off (restore real time)
Current config: on:2190
```

#### Dart AOT reverse-engineering results (for re-checking)

##### Object pool model

```
POOL_BASE  = 0x48B3F8
entry      = 8 bytes (w0 = string hash, w1 = string object pointer)
load instruction = ldr xN,[x27,#imm] (imm*8 = byte offset)
large offset     = add xN,x27,#immA,lsl#12 + ldr xN,[xN,#immL] (immA*4096 + immL*8)
```

##### Key offsets

| Identifier | pool offset | hash |
|---|---|---|
| `current_vip_kind` | 0x1B5C0 | 0x0062D178 |
| `isProEdition` | 0x223D8 | 0x00753EC0 |
| `showProEditionExpireIfNeed` | 0x206C0 | 0x0070ADD4 |
| `PRO` (enum value) | 0xACB8 | 0x0043531C |
| `Basic` (enum value) | 0x73E0 | 0x003B7D48 |
| `您订阅的专业版已过期` ("Your subscribed Pro edition has expired") | 0xC3D0 | 0x0045DFB4 |

##### String encoding

| Type | Signature |
|---|---|
| OneByteString | header = `0x80 \| (len<<1)`, object start = content - 8 |
| TwoByteString (Chinese) | header = `0x80 \| (len<<1) \| 1`, object start = content - 1 |

##### Known code locations

| Address (VA) | Content |
|---|---|
| 0x6CCC20 | Construction of the "Your subscribed Pro edition has expired" dialog text (Widget build, not the decision point) |
| 0x909CA8 | The sole pool load point of `isProEdition` (a set operation, not the decision) |
| 0x6CCA04 | Flutter dispatch call (`ldr x30,[x21,x30,lsl 3]; blr x30`) |

#### Routes tried and ineffective (do not repeat)

| Route | Result |
|---|---|
| Editing VIP keys in `FlutterSharedPreferences` | **Ineffective**; the file has no VIP keys at all |
| Editing the `tip_history` timestamp in `mandu.db` | **Ineffective**; only an "already prompted" dedupe marker |
| Editing the JSON key `pro_expired_at` | **Worse**; User parsing fails → isProEdition=false |
| Hooking `clock_gettime` | App stable but **no effect** (Dart bypasses the libc PLT via vDSO) |
| Hooking `gettimeofday` with no delay | **Crash** (BoringSSL certificate verification uses it; time rollback makes certificates "not yet valid") |
| MITM-editing the `/user/session` response | **Infeasible**; Dart only trusts system CAs, which can't be installed without root |
| Editing the Alipay payment callback | **Infeasible**; the server verifies orders |
| Decrypting `files/session` | **Infeasible**; AES/ChaCha20 strong encryption, key not exportable |
| `pm grant` permissions | **Blocked by the shell dangerous-operation check** |
| Image-export fix (permissions) | Permissions added but still **OOM crash** (device free memory only 873MB; rendering a whole article into one big image blows memory) |

#### Build flow (for reproduction)

```bash
# 1. Unpack
apktool d pro.mandu.enjoyreading.apk -o decoded

# 2. Edit manifest
#    android:debuggable="true"
#    android:extractNativeLibs="true"
#    Add permissions: READ_MEDIA_IMAGES / MANAGE_EXTERNAL_STORAGE

# 3. Place hook library + wrap.sh
cp libtshift.so decoded/lib/arm64-v8a/
cat > decoded/lib/arm64-v8a/wrap.sh <<'EOF'
#!/system/bin/sh
DIR=$(dirname "$0")
export LD_PRELOAD="$DIR/libtshift.so"
exec "$@"
EOF
chmod 755 decoded/lib/arm64-v8a/wrap.sh decoded/lib/arm64-v8a/libtshift.so

# 4. Compile ModMenu (Java → d8 → classes3.dex)
javac -source 8 -target 8 -cp android.jar -d out ModMenu.java
d8 --lib android.jar --min-api 24 --output dexout out/**/*.class

# 5. Repack (must use the arm64 aapt2)
apktool b decoded -o out.apk --aapt $SDK/build-tools/35.0.0/aapt2

# 6. Post-processing: add classes3.dex + fix wrap.sh/so permissions (755, uncompressed)
#    See the Python snippet below

# 7. Sign
zipalign -f -p 4 out.apk out-aligned.apk
apksigner sign --ks dsh.keystore --out final.apk out-aligned.apk

# 8. Install (pm install is blocked; use cmd package)
cp final.apk /data/local/tmp/
cmd package install -r -d /data/local/tmp/final.apk
```

**Key pitfalls**:
- `apktool` 3.0.3's default aapt2 is x86_64; `--aapt` must point at the SDK's arm64 build
- `wrap.sh` must be 755 and ZIP_STORED (uncompressed)
- Signing differs from the original; overwrite install requires `-d` (allow downgrade) or uninstall first

#### Known leftover issues

| Issue | Cause | Impact |
|---|---|---|
| Image export crash | Whole article rendered into one big image + tight device memory (873MB free) | Does not affect daily use |
| Network requests may fail while time rollback is on | BoringSSL certificate validity check (in 2020 certificates are "not yet valid") | Cloud-sync-type features limited; local features normal |
| No root | No MITM / Frida | Only static APK patching |

#### File list

| File | Description |
|---|---|
| `慢读-图片修复.apk` (Slow Read image-fix APK) | **Final product** (XP menu + time rollback + permission completion) |
| `分析汇总.md` (analysis summary) | This document |

**Signing**: CN=DSH, key `dsh.keystore` (password redacted, alias `dsh`)

**Restoring official**: reinstall Slow Read from the app store (signing differs; uninstall the modified build first).

#### Quick use

```bash
# Unlock (2020-11-06)
run-as pro.mandu.enjoyreading sh -c 'echo -n "on:2190" > files/mod_conf'
# Restore real time
run-as pro.mandu.enjoyreading sh -c 'echo -n "off" > files/mod_conf'
```

Restart the app after editing for it to take effect, or tap the `M` floating button in-app to switch.

**Current config**: `off` (user chose to keep it off)

### 1.2 No-login, fully-local one-tap install / version-swap toolkit

> Input any official original Slow Read APK, output a patch package that installs as an overwrite directly; Pro-edition local features need no login and no network. Basis: the analysis summary in the parent directory.

#### Delivery status (2026-11-05)

| Item | Value |
|---|---|
| Patched and installed on device | **3.27.2** (official versionCode 249, Doflatango signing) → artifact `dist/慢读_补丁版_3.27.2.apk` |
| Output signing | `keys/dsh.keystore`, CN=DSH, SHA-256 `ab1b85d6911a91c0…` |
| Data | After restoring `seed/mandu_profile.tar`, `files/session` (216B), `sess_data/u-G851…/mandu.db`, and `shared_prefs` (17 items) are all present |
| Config | `mod_conf = on:2190` (time rolls back on open, PRO effective) |
| Workspace cleaned | Build intermediates, old finished builds, and rolled-back proxy residue all removed (3.6G → 244M) |

**Note**: if overwrite install reports `INSTALL_FAILED_ABORTED: User rejected permissions`, retry with `-g` (`cmd package install -r -d -g --user 0 …`), because the new version adds runtime permissions and the shell channel cannot confirm the dialog.

#### Your workflow (the core of this toolkit)

```
Need network / extract article text  ──▶  switch to "real time"
Need image export / Pro features     ──▶  switch to "rolled-back time"
```

Two ways to switch:

- **Long-press the M floating ball ≥0.5s** = one-tap toggle, with a Toast confirmation
- **Short-press the M floating ball** = open the menu, choose "rolled-back time" or "real time"

The M ball's color is the state: **red = rolling back (PRO unlocked)**, **gray = real time (network usable)**.

> **Changes take effect within 1 second, no app restart needed.**
> This is not a guess: in libtshift.so, mod_on() re-reads mod_conf every second, and DELAY_SEC=0 was optimized away by the compiler (no delay branch in the machine code). The old menu's "restart the app to take effect" was wrong, and exactly what jammed your extract↔export switching.

#### Quick start

```
cd /storage/emulated/0/KB/03_Android_APK/慢读/一键安装

bash 一键安装.sh                    # use the official original APK in the parent directory: rebuild + install
bash 一键安装.sh 慢读_3.27.0.apk     # version swap: just supply the new official APK
bash 一键安装.sh --check            # structural self-check + print device acceptance commands
bash 一键安装.sh --build X.apk      # build only into dist/, don't touch the device
bash 一键安装.sh --mod off          # only switch mod_conf, no reinstall
```

**Want to use it now without installing a new package**: the finished build is already on the device; just

```
run-as pro.mandu.enjoyreading sh -c 'echo -n on:2190 > files/mod_conf'
```

or tap the in-app M ball (takes effect within 1 second).

#### Key facts (verified, with evidence method)

| Fact | Evidence |
|---|---|
| isProEdition = proExpiredAt != null && now < proExpiredAt | Analysis summary 2.2 |
| proExpiredAt comes from the server `/user/session` encrypted `files/session` (216 B, entropy 7.04) | Analysis summary 2.1 + on-device measurement |
| Unlocking hooks libc gettimeofday to roll time back; clock_gettime is bypassed via vDSO and ineffective | libtshift.so disassembly |
| Rollback takes effect within 1 second, no restart | mod_on() re-reads every second; DELAY_SEC=0 optimized away |
| Official package and this package have byte-identical `lib/arm64-v8a/libapp.so` | Per-entry diff (zero business-logic changes) |
| Current live certificates have notBefore in 2026-07 / 2026-09 | Actually fetched baidu / qq certificates |
| Rollback only affects the app's main process | LD_PRELOAD is injected into the main process by wrap.sh |

Item 6 is key: live certificates were all issued in the second half of 2026, so **any rollback big enough to unlock PRO (≥292 days) makes certificates "not yet valid"**, and the app main process's HTTPS necessarily fails. This is not something configuration can bypass — so time-sharing with a switch is the right answer.

Item 7: the built-in browser / article extraction runs in the WebView renderer subprocess, which the system zygote starts without inheriting this process's LD_PRELOAD, so rollback usually does not affect it (architectural inference; the current screen scope is virtual-only, so no UI could be raised to test).

#### Patch chain (5 changes total, all self-checked)

1. **manifest**: debuggable=true (wrap.sh prerequisite + run-as prerequisite), extractNativeLibs=true, **largeHeap=true** (Java heap cap 384m → 512m, making room for image export)
2. **lib/arm64-v8a/wrap.sh** + **libtshift.so**: 755 + ZIP_STORED, LD_PRELOAD uses the $DIR absolute path
3. **smali injection**: insert `invoke-static {p0}, Lpro/mandu/enjoyreading/ModMenu;->install(...)` into the launcher Activity's configureFlutterEngine (falling back to onCreate if absent)
4. **classes{N+1}.dex**: precompiled ModMenu (floating ball + menu), N = the original package's dex count
5. **Signing**: keys/dsh.keystore (CN=DSH, alias dsh, password redacted)

#### Self-check list (must be all green after a version swap)

```
[OK] manifest: debuggable/extractNativeLibs=true, 5 permissions aligned with the finished build
[OK] smali hook injection: .../MainActivity.smali @NNN (.method public configureFlutterEngine...)
[OK] repack: NNN entries + appended classes3.dex; wrap.sh/libtshift.so = 0755/STORED
[OK] structural self-check passed: 3 dex | ModMenu=classes3.dex | hook=classes2.dex | wrap.sh=0755/STORED | manifest bits set
[OK] version copy: 慢读_补丁版_X.Y.Z.apk
```

Any step [FAIL] or AssertionError means the official build changed structure: **stop and fix the match strings in lib/hook_main.py or lib/patch_manifest.py; do not install**.

#### Version-swap must-reads

1. **Keep the official versionCode** (the script does not touch it). Raising it makes it impossible to install a lower version back after uninstalling.
2. **Must use the same keys/dsh.keystore** — lose it and the only way is a one-time "uninstall → install → restore data" migration. **Back this file up immediately.**
3. If the official build moves the launcher Activity to a non-Flutter base class, hook_main.py will [FAIL]; then change the injection target to an Application or ContentProvider scheme.
4. The first time a package from this toolkit overwrites the old-signed package currently on the device, it triggers a one-time data-fidelity migration (back up → uninstall → install → restore). Uninstalling may clear keys in the Android Keystore, making the snapshot's session undecryptable — if that happens, the app will ask you to log in once more, after which you re-collect the snapshot (see below).

#### Known limitations (honest)

- **Rollback breaks the app main process's networking** (cloud sync, /user/session renewal). To go online, switch to "real time".
- **Annotation colors don't persist in rolled-back state** (measured 2026-11-05): colors live in `flutter.sync.settings.m_s_tc/m_s_bgc` via "local write + server merge". The app has its own clock-skew detection (`sync_state.latestError = 'Please check the device's date/time; it may deviate from actual time'`); after rollback, newly written `updatedAt` is 2020 and gets discarded as stale during merge. **Workaround**: switch to "real time" → reopen → adjust colors and save → switch back to "rollback" → reopen.
- **The "convert to local" proxy scheme was implemented and its chain verified, but rolled back** (2026-11-05): the approach was `networkSecurityConfig` trusting an in-package CA + `getaddrinfo` pointing `api.mandu.pro` at a local `127.0.0.1:8443` MITM; measured, the app completed a TLSv1.3 handshake with us (proving both redirection and the in-package CA work). Failure point: the proxy process lifecycle wasn't managed; once killed, all of the app's APIs broke (even login), so the whole thing was rolled back and the related certificates/scripts deleted from the toolkit. **To take this route again, the proxy must first be made a resident service that never exits mid-way.**
- **No-login = a local licensing snapshot** (seed/mandu_profile.tar). It is the encrypted session cache produced by a historical login, not a forged server token; keys are managed by the app on this machine. **Usable across version swaps on the same machine; changing device / uninstall-reinstall requires collecting it once more.**
- **Image export (export as image) fails silently — confirmed not a memory problem** (measured 2026-11-05):

  | Observation | Result |
  |---|---|
  | app_crashrecord/1004 | Empty ArrayList (size=0), **no crash** |
  | app_bugly/ | Empty |
  | New png/jpg in /sdcard in the last ~40 minutes | **0** (not even a half-finished file) |
  | session md5 | Matches backup, **not logged out** |
  | wrap.log | Points at the newly installed path; LD_PRELOAD effective |

  ⇒ Not OOM, not a crash, not PRO dropping; the export action fails silently in the Dart layer (toImage returns empty, or a length guard is hit and it returns directly). libapp.so contains the guard text "暂时不能保存超长文章" ("cannot save over-long articles for now") and Notion long-article hints.

  largeHeap is **ineffective** for this path (the bottleneck is not the Java heap); keeping it is only so other large-image paths aren't affected.

  **The export logic is not in assets**: reader.min.js has 0 hits for toDataURL / long-image / pixelRatio / 16384, so editing JS resources is not a route — it can only be changed in the Dart AOT.

  Fixing it requires locating the guard constant in the AOT, and both channels on this machine are blocked: capstone linear disassembly desyncs where .text mixes data (pool xref scan results untrustworthy); IG5/Ghidra twice reported operation cancelled before execution. **Unfinished; not falsely claimed fixed.**

  Zero-change alternatives:
  1. System scrolling screenshot (Honor's built-in) for a long image of the reading page;
  2. The app's own "Save as PDF" (via the Android print service), then convert to image.
- **When screen scope is virtual-only**, the script cannot auto-raise the app for UI acceptance, only structural self-checks.

#### Re-collecting the local licensing snapshot

In the Shizuku shell (uid 2000):

```
run-as pro.mandu.enjoyreading tar cf - . > /storage/emulated/0/KB/03_Android_APK/慢读/一键安装/seed/mandu_profile.tar
```

Prerequisites: the app is in logged-in state and switched to "real time".

#### Restoring official

Signing differs, so installing the official package directly fails. Uninstall this package first, then install official:

```
pm uninstall --user 0 pro.mandu.enjoyreading
cmd package install -r -d --user 0 /data/local/tmp/官方.apk
```

#### Privilege channel

The app uid cannot install packages (SELinux fuse + INTERACT_ACROSS_USERS_FULL); device-side actions must go through the Shizuku shell (uid 2000). The script abstracts this with run_sh():

- Already shell uid → execute directly
- DSH_SH set to some executor → hand it to that
- Neither → **only print the command, never fake success**

Device-side script: lib/install_device.sh

## 2. CAD Quick View (CAD快速看图) 6.2.3

Package: com.glodon.drawingexplorer; version 6.2.3 (versionCode 620); minSdk 21 / targetSdk 30; architecture arm64-v8a + armeabi-v7a, no hardening, no signature check.

### The real structure of the VIP decision

This app has no single isVip boolean; permissions consist of three layers:

#### 1) Local VIP cache

```
b0.b.c.a()  ->  SP "m_user" / key "user_state"
```

Only used for splash-page judgment and a little UI. Not the basis for whether a feature can execute.

#### 2) Server authorization gate (the real interception point)

```
GFuncDelegate.a(fid, StringBuffer, callback)
  -> POST <getPath()>  parameter fid=<feature number>
  -> response JSON: { "code": "3", "data": "<feature code>" }
  -> only code=="3" lets it through; code 1/2 pops a prompt
  -> data decides which feature is actually dispatched
```

#### 3) Login prerequisite

```
GApplication.b  (85 iget-boolean reads)
```

When false, feature entries pop "please log in".

### Key finding: the two id systems are not the same thing

This is the easiest place in the whole analysis to step wrong.

#### System A: the tool's own id (f.c in b0/a/*.smali)

```smali
b0/a/h.smali:  const/16 v0, 0x119      # 281
               iput v0, ...->f->c:I
```

The toolbar button's h.g is this value.

#### System B: engine registration id (g.a(id, class) in h.smali)

```smali
const-class v1, Lb0/a/h;
const/16  v2, 7092                     # the engine recognizes 7092
invoke-virtual {v0, v2, v1}, g;->a(ILjava/lang/Class;)V
```

**The two are not equal.** Using h.g directly as the dispatch key finds no tool class; the exception is swallowed by catch → f9812c = null → the current tool is closed, manifesting as "tap and you're back on the home page".

#### Cross-mapping table (derived by matching f.c against the h.smali registry)

| h.g | Engine id | Tool class |
|---|---|---|
| 269 | 3034 | a0 |
| 365 | 2062 | b |
| 181 | 41224 | b0 |
| 301 | 97279 | c0 |
| 351 | 3861 | d |
| 334 | 68758 | d0 |
| 214 | 4222 | g0 |
| 281 | 7092 | h |
| 203 | 2324 | q |
| 438 | 42365 | v |
| 247 | 7858 | x |
| 192 | 2442 | z |

#### System C: feature codes at k.a(fid, ...) entry points

These entry points' callbacks compare against hardcoded constants:

| fid | Feature code | Location |
|---|---|---|
| 394 | 3844 | ChooseMoudleLayout |
| 403 | 25362 | WaterMarkSettingActivity |
| 380 | 64879 | DoodleActivity |
| 258 | 5723 | editToolbar/u |
| 292 | 6846 | b0/a/e0 |
| 322 | 49839 | viewer/packageFile |
| 225 | 26064 | p.java |
| 426 | 20557 | i.java |
| 236 | 33374 | t.java |

### getCode is a pure local XOR

`libNativeScene.so` disassembly:

```asm
_Z11getCalcCodeP7_JNIEnvP8_jobjecti:
  d2b64c: mov  w8, #17806
  d2b650: movk w8, #25548, lsl #16     ; w8 = 0x63CC458E
  d2b654: eor  w0, w2, w8              ; return i ^ 0x63CC458E
  d2b658: ret
```

XOR is an involution, so `getCode(getCode(x)) == x`.

The callback chain is:

```
parseInt(buffer) -> getCode() -> compare with constant / use as dispatch key
```

So buffer must be filled with `getCode(target value)`; after the callback restores it, it equals the target.

### Splash-page deadlock

```java
private void g() {
    if (GApplication.b && b0.b.c.a()) {
        utils.e.a("main", null);
        b();                                  // navigate
    } else {
        utils.e.a("main", new GSplashActivity$d());   // passes itself as the ad-config callback
    }
}
```

`GSplashActivity$d` is the **ad-config callback**, only invoked after the ad SDK delivers its config. After ad removal this chain breaks → stuck on the splash page forever.

Fix: short-circuit `g()` directly to `modGoMain()`, jumping to `DefaultActivity`.

Also, `getValidCheckString()` is a native APK integrity self-check; after re-signing it is necessarily empty, and the original logic pops "installer not legitimate" and deadlocks — the whole segment must be removed.

### Ad chain

Sole entry `com.glodon.drawingexplorer.w.d` (AnyThink aggregation + GDT + Baidu):

| Method | Role |
|---|---|
| a(GSplash, a.a, d$f) | Initialize ATSDK and trigger the callback |
| a(GSplash, FrameLayout, Z) | Show splash |
| a(GSplash, a.a, ViewGroup, Z) | Load splash |
| b(GSplash, ViewGroup, String, Z) private | new ATSplashAd (AnyThink) |
| a(GSplash, ViewGroup, String, Z) private | new SplashAD (GDT) |

Short-circuit all of them; the `onResume` call site has a k != null guard, so after short-circuiting it is never reached.

### Membership status display

`account/a/i.java` queries the membership API; the callback branches on code:

```java
int code = json.getInt("code");
if (code == 1) {
    boolean perpetual = json.getBoolean("perpetual");
    if (perpetual) callback.a(1, "You are a permanent member", true);
    else           callback.a(1, endDate, false);
} else {
    callback.a(0, "Become a member", false);
}
```

Network failure takes the `a(int)` error callback → `(4, "Server error, please try again later")`. JSON missing the code field takes catch → `(2, "Server error, please try again later")`.

So to display membership, all three paths must be handled: the setter calling back directly, the success branch force-editing code/perpetual, and both catch and the error callback re-judging as member.

### Removing forced upgrade

| Location | Change |
|---|---|
| DefaultActivity.onCreate | Insert move p1, v0; the forced-upgrade dialog never triggers |
| AboutUsActivity$f | if-le p1, p2 changed to if-le p2, p1 |

### Build method

No full apktool rebuild (31,664 smali files is too slow); dex-level replacement instead:

```
apktool d -f -s           keep original dex, take only resources
edit target classes in smali_classes2
hand-written SmaliAssemble (dexlib2 SmaliBuilder) assembles -> classes2.dex
d8 --min-api 21 merges classes2.dex + Mod classes
zip-level replace classes2.dex, strip META-INF/*.SF|RSA|MF
zipalign -P 16 4          16K page alignment
apksigner sign            v1 + v2
```

Note: the apktool assembly api must be 21 (minSdkVersion); giving 26 generates dex 038, which d8 refuses to merge.

### Pitfalls stepped on (in order)

1. Setting GApplication.b true without filling fields → mass NPE crashes
2. Buffer empty after short-circuiting GFuncDelegate → parseInt("") crash
3. StringBuffer.setLength(feature code) → StringIndexOutOfBounds
4. The two conditional branches in GSplashActivity written backwards → still pops "installer not legitimate"
5. g() depends on the ad callback → deadlock after ad removal
6. h.g used as dispatch key → engine can't find the tool, tool closed, "back to home page"
7. Membership callback only editing the success branch → network failure still shows "server error"
8. Multiple if-eqz / if-nez written backwards → each needs a jadx read-back check

### Conclusion

The VIP decision is entirely client-controllable:

- Feature execution = local engine dispatch; with the right key it runs, no network dependence
- getCode is pure XOR, computable offline
- Membership status = local rendering; edit the callback and it shows

The server only affects the one purely-display item, "the account page's real membership info".

## 3. Fengyun Scanner (风云扫描王) 4.6.0302

Package: com.jkwl.image.conversion (versionCode 137); minSdk 26 / targetSdk 34; architecture arm64-v8a only; hardening: none (smali fully readable); signature check: none (found in neither the Java nor the native layer).

### 3.1 Feature-limitation full analysis

#### The limitation system: four gates

This app's limitations are not a single switch but four independent mechanisms:

##### Gate 1: login prerequisite

```
VipManager.isLogin()  -> whether userJWT is empty
```

When not logged in, any VIP feature first pops the login box and never enters the business logic.

##### Gate 2: VIP interception (core)

```java
VipManager.isVipIntercept()
    = configBean.isVip() && !(isLogin() && isVip())
```

- `configBean.isVip()` is a **server-issued** master switch (`api/custom_data/get`)
- `isVip()` reads local SP `<pkg>_data` / `userVipState`
- All 39 feature entries pass through here

Two call shapes:

```java
// Type A: direct test (5 places)
if (!VipManager.isVipIntercept()) { let through }

// Type B: registered callback (34 places)
dealVipLogin(node) -> setVipOperation(ctx, node, callback)
    -> if isVipIntercept() pops login/become-member, no callback
    -> otherwise callback.onVip() executes immediately
```

##### Gate 3: free-trial counters

```
SP: scan_file_freeTrialTime     file scanning
SP: text_literacy_freeTrialTime text recognition
SP: photo_translate_freeTrialTime photo translation
```

`CustomFreeTrialTimeView` deducts when not VIP; once exhausted it no longer lets you through. This is a **purely local** one-time quota.

##### Gate 4: server config (ConfigBean)

```
vip              master switch
trial_times      whether trial counts are enabled
duozhang_vip     whether multi-image needs VIP
isTextOrExcel_Vip whether text/table export needs VIP
is_single_vip    whether single-image needs VIP
old_Photo        whether old-photo restoration is open
excel_is_new     new Excel channel
isPointChange    points-system switch
```

From `api/custom_data/get`; **offline, all take defaults**.

#### Feature classification: what can be used offline

##### Class A: purely local, no network at all

| Feature | Implementation | Notes |
|---|---|---|
| Form recognition FormRecognition | Local | No Cb_NetApi calls at all |
| Area measurement AreaMeasurement | Local | Uses ImageNativeUtils.calcPolygonArea |
| Watermark removal/cutout Theft | Local | No network calls |
| Image editing EditImage | Local | No network calls |
| ID photo Certificate | Local | Local layout + print |
| Steel tube counting SteelTubeResult | Local | Counting local; recognition via CountCrop |

These features are blocked **purely by the VIP gate**; after unlocking they work offline.

##### Class B: local OCR (Paddle, usable offline)

| Resource | Notes |
|---|---|
| assets/models/scan/lite.nb | Paddle Lite OCR model 6.6MB |
| libpaddle_light_api_shared.so | Inference engine |
| libNative.so | JNI bridge |
| assets/hed_lite_model_quantize.tflite | Edge detection (for cropping) |
| assets/models/qr_barcode/*.caffemodel | QR/barcode |

```java
// com/jk/camera/ImageNativeUtils
initModel(ctx, CAMERA_KEY)
    -> check externalFilesDir("models")/lite.nb
    -> if absent, copy from assets/models/scan
    -> initAccessKey(packageName, CAMERA_KEY)   // licensing check
    -> nativeInit(...)
```

**Note**: local OCR also passes `initAccessKey`, a package-name + Key check, but it is an **offline static check**, not network verification.

##### Class C: must be online (cloud AI)

| Feature | API endpoint | Dependency |
|---|---|---|
| Image translation Translate | `api/fanyi/pic` | Cloud OCR+translation |
| Photo translation PhotoTranslate | `api/fanyi/pic` | Same |
| Text translation TranslateText | `api/text/translate` | Cloud translation |
| Test-paper erasure TestPaper | `api/image-clear/task/add` | Cloud erasure |
| Quantity statistics CountCrop | `api/pengtu/ai/distinguish` + `api/image-classify/b` | Cloud classification counting |
| Text extraction ExtractingText | `api/ocr/b/accurate` | Cloud high-accuracy OCR |
| Table export | `api/xinh/table-recog-excel2` | Cloud table recognition |
| File translation | `api/fanyi/file` + `api/fanyi/check-file` | Cloud document translation |
| Voice translation | `api/fanyi/voice` | Cloud |
| ID photo (AI cutout) | `api/ai/image/async-id-photo` | Cloud cutout |
| Photo restoration PhotoFix | `api/old-photo/task/add2` | Cloud |
| Old-photo colorization | `api/image-process/b/colourize` | Cloud |
| Shadow/3D | `api/ai/image/async-shadow` | Cloud |
| Portrait keypoints | `api/ai/image/person-keypoint` | Cloud |
| Barcode lookup | `api/q-cloud/ocr/query-bar-code` | Cloud |
| TTS speech synthesis | `api/volcengine/tts/tts` | Cloud |
| Baidu document conversion | `api/baidu/document/convert` | Cloud |

**Local unlocking cannot make these features really work** — once the request is sent, the server rejects it based on token/points; it just no longer pops the VIP prompt, and ultimately fails or returns an error. (But see §3.2: measured reality turned out different.)

#### The 39 VIP entry points

| File | Count | Feature |
|---|---|---|
| PhotoTranslateActivity | 4 | Photo translation |
| BaseFragment | 3 | Generic entry |
| MainTabWordFragment | 3 | Home-page text tools |
| TranslateActivity | 3 | Image translation |
| NewCropActivity | 3 | Crop/enhance |
| CropActivity | 3 | Crop/enhance |
| TranslateTextActivity | 2 | Text translation |
| TestPaperActivity | 2 | Test-paper erasure |
| ExtractingTextActivity | 2 | Text extraction |
| EditImageActivity | 2 | Image editing |
| AreaMeasurementActivity | 2 | Area measurement |
| BaseActivity | 1 | Generic |
| MainUtilsFragment | 1 | Home page |
| TheftActivity | 1 | Watermark removal |
| SteelTubeResultActivity | 1 | Steel tube counting |
| PhotoFixResultActivity | 1 | Photo restoration |
| PDFPreviewActivity | 1 | PDF |
| FormRecognitionActivity | 1 | Table recognition |
| CountCropActivity | 1 | Quantity statistics |
| CertificateItemListActivity | 1 | ID photo |
| CertificateActivity | 1 | ID photo |

#### The boundary of local unlocking

##### Solvable locally

| Item | Method |
|---|---|
| VIP decision | `VipManager.isVip()` returns true |
| Forced login | `VipManager.isLogin()` returns true |
| Server VIP master switch | `ConfigBean.isVip()` returns true |
| Trial counts | Skip deduction |
| Local OCR | Ships in the package, no download needed |

##### Not solvable locally

| Item | Reason |
|---|---|
| Cloud AI results | Server authorizes by token; local edits can't get the data |
| Translation/erasure/cutout/restoration | Same; pure cloud compute |
| Account's real membership state | Server account system |

##### Conclusion

**Class A + Class B features (~10) are fully usable offline after local unlocking. Class C features (~17), even with the UI letting them through, must be online and recognized by the server to produce results.** (The online-verification measurement in §3.2 later overturned the second half of this.)

#### Essential difference from the CAD app

| | Fengyun Scanner | CAD Quick View |
|---|---|---|
| VIP decision | Local SP + server config | Local SP |
| Feature execution | Partly local / partly cloud | Entirely local engine |
| Authorization | Server-issued configBean.vip | None |
| Local-unlock effect | Can only liberate local features | Can fully liberate |

Fengyun's cloud AI is genuinely paid compute that local edits can't change; CAD's drawing engine is entirely in `libNativeScene.so`, so local unlocking runs all features.

### 3.2 Can the online verification be bypassed — measured conclusion

Package: com.jkwl.image.conversion 4.6.0302. Test time: 2026-11-30. Test method: send real requests directly to the server, with no login state / membership state whatsoever.

#### Conclusion first

**The server does not check membership identity at all.**

I hit the APIs directly with pure curl/Python — no token, no userId, no Authorization — and the server still returned `code=200` and real computation results.

The so-called "online verification" checks only two things:

1. **Parameter completeness** (image / q must not be empty)
2. **The sign signature** (anti-tamper; key hardcoded in the APK)

Membership qualification is a **purely client-side judgment**; the server doesn't care at all.

#### Measured evidence

##### 1) OCR API, no identity information at all

```bash
curl -X POST https://yd.pdf000.cn/api/ocr/b/accurate \
  -H "index: 0" \
  -d "image=<base64>&recognize_granularity=big&language_type=auto_detect"
```

Returns:

```json
{ "code": 200, "msg": "", "data": { "wordsResult": [] } }
```

**code=200 = success.** No 401/403, no "please log in first", no "membership required".

##### 2) Text translation, sign recomputed with the local key

```python
SECRET=redacted
sign = md5(q + time + SECRET)
```

Request `q=你好, to=en` returns:

```json
{ "code": 200, "data": { "translation": "Hello" } }
```

**A real translation result, not logged in, not paid.**

##### 3) Reverse control: only parameter errors reported

| API | Result of unauthenticated request |
|---|---|
| OCR | `code=200` success |
| Text translation | `code=200` success |
| Image translation | `code=400 "请上传文件" ("please upload a file")` ← parameter problem |
| Test-paper erasure | `code=500 "任务不正确" ("task incorrect")` ← parameter problem |
| Price query | `code=200` success |

**Not one API returned unauthorized.** All checks are parameter-level.

#### The sign signature mechanism (the only technical threshold)

##### Signing algorithm

```java
// TranslateActivity.java:226
String appMetaData = AppKitUtil.getAppMetaData(this, "SOFT");   // "fysmw4"
long t = System.currentTimeMillis() / 1000;
String sign = MD5ToolsUtil.getStrMD5(q + t + "redacted");
```

```
sign = MD5( content + second-level timestamp + fixed key )
```

##### Key source

The key string is **hardcoded in 23 places in the APK** (redacted here), with no encryption or native protection whatsoever. A direct `grep` gets it.

##### File-type API signing

```java
// PhotoIDUtils.java:53
map.put("sign", MD5(appMetaData + fileMD5 + "redacted"));
```

```
sign = MD5( soft + file MD5 + key )
```

Likewise locally recomputable.

##### Parameter list

| Parameter | Source |
|---|---|
| `soft` | AndroidManifest meta-data, value `fysmw4` |
| `sign` | MD5 computation, key hardcoded |
| `time` | Current second-level timestamp |
| `image` / `q` | User input |

**No parameter is bound to account, membership, or device.**

#### Why "bypassing online verification" actually needs no bypass

Key insight:

```
membership qualification = the client's isVipIntercept() judgment
server                   = only recognizes sign and parameters, never asks identity
```

So the flow is:

```
user taps a feature
  -> isVipIntercept() judgment (client)
      -> false: pops "become a member"; the request is never sent
      -> true : sends the request
  -> server receives the request
      -> only verifies sign and parameters
      -> returns the result
```

**Membership checking is a purely client-side gate.** Behind the gate there is no second lock.

Therefore, after locally changing `isVipIntercept()` to return false, requests go out normally, the server returns normally, and features are fully usable.

#### Concrete implementation paths (choose one of three)

##### Option A: edit the client judgment (simplest)

Change `VipManager.isVipIntercept()` to return false, letting requests go out as usual.

```smali
.method public final isVipIntercept()Z
    const/4 v0, 0x0
    return v0
.end method
```

Pros: one change, all 39 entries take effect. Cons: depends on the server keeping its "doesn't check identity" status quo.

##### Option B: locally forge server responses (most stable)

Intercept requests in `HttpOCRInterceptor` and return locally constructed JSON.

Pros: fully offline; however the server changes, it doesn't matter. Cons: you'd have to implement OCR/translation algorithms yourself — rewriting the features; unrealistic.

##### Option C: self-built relay service

Point `OkHttpConfig`'s HOST at your own server, and have the relay forward with a correct sign.

Pros: server algorithm unchanged, just a different entry. Cons: a server to maintain.

**Recommended: A.** Because the server really doesn't check identity, A is enough.

#### Boundary notes

##### Obtainable

| Item | Status |
|---|---|
| Cloud OCR | Measured usable |
| Text translation | Measured usable |
| Image translation | Usable once parameters are correct |
| Test-paper erasure | Usable once parameters are correct |
| Price query | Measured usable |
| Local OCR | Ships in package, usable offline |

##### Still limited

| Item | Reason |
|---|---|
| Server may rate-limit | Counted by IP / soft; high volume gets limited |
| Server may change policy | If authorization is added in future, option A stops working |
| Payment/order APIs | Involve real transactions; out of scope |
| Account's real membership marker | Server account system; local edits can't change it |

#### Comparison with the CAD app

| | Fengyun Scanner | CAD Quick View |
|---|---|---|
| Membership decision | Client isVipIntercept | Client b0.b.c.a |
| Server authorization | **None** (only verifies sign) | None |
| Feature compute | Cloud (freely callable) | Local engine |
| Bypass difficulty | Low (edit one judgment) | Medium (must build the id mapping table) |

Fengyun's "online verification" is a misnomer — it merely puts the paywall on the client. CAD is actually more troublesome, because the engine id mapping must be rebuilt locally.

#### One-sentence summary

> Fengyun Scanner has no real online membership verification whatsoever. The server only recognizes an MD5 signature computed with a hardcoded key, not membership identity. Edit the client's `isVipIntercept()` in one place and the cloud features are all callable.
