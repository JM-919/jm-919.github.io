---
order: -16
title: "The Nanfang Zhouyi App Family: One 15-Digit Registration Algorithm Across 12 Apps, and Unpacking the 360-Hardened Ones"
desc: "Twelve Nanfang Zhouyi fortune-telling apps share one registration algorithm (vaF hash + uppercase MD5 + vdD digit transform, differing only by a 4-digit suffix); the Baidu-hardened seven were unpacked in AndVM, the 360-hardened five resisted there but fell to Frida memory scanning in AOSP 10 — reports for Zonghe Paipan, Xuankong Fengshui, and the Year-of-the-Horse fortune app — plus the v2.42 keygen fixes and the 2026-2040 expiry-year cap."
date: 2026-12-31
category: "Licensing Algorithms"
tags: ["Android", "Unpacking", "Frida", "Licensing"]
words: 4842
readMins: 24
slug: "p-26-zhouyi-apps-unpacking"
---

## 1. Nanfang Zhouyi series: algorithm summary for 12 apps

### Unified algorithm

1. Take the first 5 characters of the machine code + the app's 4-digit suffix → concatenate
2. vaF() bitwise hash → take the last 6 digits
3. Uppercase MD5
4. vdD() digit transform → get the 6-digit mid
5. Assemble the 15-digit registration code: 1[head][mid first 3][yearField 2 digits]06 25[mid last 3]3

### Suffix table for the 12 apps

| Program | Package name | Algorithm suffix | Machine-code last 5 digits |
|---|---|---|---|
| Pibazi Suanming （批八字算命， BaZi chart reading) | pibazi | 0123 | 01232 |
| Bazi Hehun （八字合婚， BaZi marriage matching) | bazihehun | 1123 | 11232 |
| Nanfang Wannianli （南方万年历， perpetual calendar) | calendar | 2723 | 27232 |
| Jiajufsh （家居风水， home feng shui) | jiajufsh | 2523 | 25232 |
| Jinkoujue （金口诀） | jinkoujue | 1423 | 14232 |
| Liuyao Duangua （六爻断卦， six-line divination) | liuyaoduangua | 1523 | 15232 |
| ProName （专业起名， professional naming) | proname | 1223 | 12232 |
| Qimen Dunjia （奇门遁甲） | qimen | 2423 | 24232 |
| Zonghepp （综合拍盘， comprehensive charting) | zonghepp | 0223 | 02232 |
| Xuankong （玄空风水， Xuankong feng shui) | xuankong | 0323 | 03232 |
| Liunian （马年运程， Year-of-the-Horse fortune) | liunian | 4123 | 41232 |
| Zejiprog （择吉程序， auspicious-date selection) | zejiprog | 1323 | 13232 |

### Product/term parameters

- Product head: Pibazi=3, Bazi Yongshen （八字用神）=2, Bazi Paipan （八字排盘）=1
- Term yearField: 1 year=27, 2 years=28, 3 years=29, 6 years=32

### Keygen APK

`../南方周易注册机.apk` (Spinner selects the program; all 12 built in)

### Key file index

| File | Description |
|---|---|
| ENV_AndVM_AOSP11_脱壳环境.md | AndVM guest environment quick reference |
| 360脱壳_最终技术结论.md | 360-hardening unpacking conclusion (infeasible in AndVM) |
| LIBJIAGU_STATIC_ANALYSIS.md | libjiagu_a64.so static analysis |
| 方向2_静态逆向记录.md | Static decryption attempt record |
| 方向3_Unicorn模拟记录.md | Unicorn emulation record |
| mod/ | LSPosed unpacking module source (HookEntry.java + jni/*.c) |

## 2. Nanfang Zhouyi series unpacking + unified keygen report

### Task

Install the 12 APKs in the an_*.apk directory (11 besides pibazi) into AOSP 11 and unpack them, restore the algorithm, unify it into a keygen renamed "Nanfang Zhouyi Keygen" （南方周易注册机）.

### Unpacking results

#### Baidu hardening (8, including pibazi) — all succeeded, 8 dex each

| APK | Package | Business dex | Business class count |
|---|---|---|---|
| an_Pibazi80 | com.nfzhouyi.pibazi | cookie_4513888 (4.5MB) | 161 |
| an_BaziHehun80 | com.nfzhouyi.bazihehun | cookie_2451156 (2.4MB) | 122 |
| an_Calendar80 | com.nfzhouyi.calendar | cookie_1597420 | 74 |
| an_Jiajufsh80 | com.nfzhouyi.jiajufsh | cookie_1435280 | 51 |
| an_Jinkoujue80 | com.nfzhouyi.jinkoujue | cookie_1712252 | 75 |
| an_LiuyaoDuangua80 | com.nfzhouyi.liuyaoduangua | cookie_4939700 | 179 |
| an_ProName80 | com.nfzhouyi.proname | cookie_6136912 | 137 |

#### 360 hardening (5) — only the stub obtained (4 classes)

Liunian / Qimen / Xuankong / Zejiprog / Zonghepp
- BlackDex deep unpacking enabled (fixCodeItem=true confirmed effective)
- External storage hooked to avoid NPE
- But 360-shell apps are force-stopped immediately on launch inside the AndVM black box; the real dex cannot decrypt
- **Limitation**: AndVM AOSP 11 + BlackDex black box cannot stably host the 360 shell's decryption flow

### Algorithm restoration (all 7 Baidu-hardened apps done)

#### Unified algorithm structure

```
expected = vdD( uppercase MD5( vaF( machine code first 5 + suffix 4 ) ) )
15-digit registration code = 1 + head + expected first 3 + year 2 + month 2 + day 2 + expected last 3 + 3
check: input[2:5]+input[11:14] == expected
```

#### Per-app parameters (in the suffix string -X232, X is the app number)

| app | Algorithm package | Hash method | Suffix | Check function | mid extraction |
|---|---|---|---|---|---|
| pibazi | v/ | a.f | -01232 → "0123" | d.j | d.h = s[2:5]+s[11:14] |
| bazihehun | v/ | a.f | -11232 → "1123" | d.f | d.e same |
| proname | v/ | a.e | -12232 → "1223" | e.f | e.e same |
| jinkoujue | v/ | a.e | -14232 → "1423" | d.f | d.e same |
| liuyaoduangua | v/ | a.g | -15232 → "1523" | k.i | k.h |
| jiajufsh | v/ | a.e | -25232 → "2523" | c.f | c.e same |
| calendar | w/ | a.e | -27232 → "2723" | c.f | c.e same |

#### Core algorithm (verified on a real device)

- `vaF`: bitwise hash (four bit functions i/j/k/l)
- `md5Upper`: uppercase MD5 hex
- `vdD`: extract digits → reorder (1:5,7:11,4:8) → each character xor 3 → +0x2793b1f17 → reorder (7:9,2:4,6:8)
- pibazi real-device verification: 879A698D-01232 → mid=781797 → v/d.j=true

### Nanfang Zhouyi Keygen APK

Artifact: work/PibaziKeygen2/dist/PibaziKeygen.apk (62,313 B, signed)
- Title "Nanfang Zhouyi Keygen", package com.dsh.pibazi.keygen
- Three themes (night dream / day dream / cyber neon)
- 7-program capsule group / 3-product capsule group / 4-term capsule group, all equal-width aligned
- Main-program icon, font sizes 15-20sp, selected state solid-color high contrast

#### Generated registration codes (machine code 879A698D-01232, formal edition, 1 year)

| Program | Registration code | mid |
|---|---|---|
| Pibazi Suanming | 137812706257973 | 781797 ✅ real-device verified |
| Bazi Hehun | 133472706252933 | 347293 |
| Nanfang Wannianli | 135032706253853 | 503385 |
| Jiajufsh | 137252706257973 | 725797 |
| Jinkoujue | 136522706250963 | 652096 |
| Liuyao Duangua | 135312706257953 | — |
| ProName | 135362706259953 | 536995 |

### Leftover

The real dex of the 5 360-hardened apps was not extracted. A later environment change is needed (an Android 9/10 AndVM image, or a FART/Youpk active-invocation scheme) to unpack them. (The three reports in §5–§7 below are that later work, done in AndVM AOSP 10 with Frida.)

## 3. Pibazi Suanming v2.32 unpacking + algorithm keygen (final delivery)

### Deliverables

- Keygen APK: work/PibaziKeygen2/dist/PibaziKeygen.apk (62,313 B, signed)
  - Package com.dsh.pibazi.keygen
  - Three themes (night dream / day dream / cyber neon), button cycles through them
  - Main-program icon (ic_launcher at three densities extracted from an_Pibazi80.apk)
  - Four terms (1/2/3/6 years), three products (Pibazi / Yongshen / Paipan)
  - UI: buttons equal-width aligned, enlarged fonts (title 20sp / buttons 15-16sp / registration code 20sp), selected state solid-color high contrast
  - All template-residue text cleared (24 UI texts re-checked: NONE)
- Unpacked dex: work/dumped/cookie_4513888.dex (4.5MB, 161 com.nfzhouyi business classes)

### Algorithm (verified value-by-value on a real device)

Restored from the unpacked dex: v/a.f, v/b.m (uppercase MD5), v/d.d, v/d.j:
- Real device: va_f("879A60123")=629980, MD5=60089FAF..., expected=781797
- Real device: v/d.j("879A698D-01232","137812706257973")=true

15-digit registration code = 1 + head + mid first 3 + year 2 + month 2 + day 2 + mid last 3 + 3
- mid = v/d.d(uppercase MD5(v/a.f(machine[:5]+"0123")))
- Year field: char∈{8,9}→'2', otherwise kept; 27/28/29/32 → 2027/2028/2029/2032
- head: 3=Pibazi, 2=Bazi Yongshen, 1=Bazi Paipan

### Four-term registration codes (machine code 879A698D-01232, Pibazi)

| Term | Registration code |
|---|---|
| 1 year (2027) | 137812706257973 |
| 2 years (2028) | 137812806257973 |
| 3 years (2029) | 137812906257973 |
| 6 years (2032) | 137813206257973 |

mid is 781797 in all cases; the v/d.j check is independent of the year field, so all four terms work (the 2/3/6-year years legally fall in 2025-2040).

## 4. Nanfang Zhouyi v2.42 keygen v1.8.2 fixed edition

### This fix (v1.8.2: product column code thoroughly deleted)

1. **The product column's entire code deleted** (not hidden — excised from the source):
   - `res/layout/activity_main.xml`: deleted the `tv_l_lic` title and the whole `sp_product` dropdown block.
   - `MainActivity.java`: deleted the `spProduct` / `productSel` / `adProduct` fields, bindViews binding, the listener's product branch, buildControls reading and setup, applyTheme coloring and refresh.
   - `FsKeygen.java`: deleted the `PRODUCTS[]` / `PRODUCT_HEAD[]` constants and the `generateAll()` / `generateFor()` methods.
   - At generation, head is fixed to `3` (Pibazi); no product-selection logic remains at all.
2. **Custom-duration fix** (inherited from v1.8.1):
   - Custom years default `73`; editing the input automatically switches the term to "custom".
   - Capped at `2099-12-31`: entering 73 years → 2026+73=2099 → year field `99`, month/day `12/31`.
   - Terms of 1/2/3/6 years are computed as current date + years.

### Measured (2026-12-21, machine code 879A698D-01242)

- Custom 73 years: `2099-12-31`, registration code `131229912317753` (15 digits, head=3, year=99, mid=122775).
- 1 year: `2027-12-21`; 6 years: `2032-12-21`; custom 100 years: `2099-12-31` (capped).
- All 12 apps' MIDs match the v2.42 table: Pibazi 122775 / Bazi Hehun 464779 / Wannianli 502889 / Jiajufsh 203116 / Jinkoujue 555338 / Liuyao Duangua 223550 / Professional Naming 972885 / Qimen Dunjia 201336 / Zonghe Paipan 365226 / Xuankong Fengshui 065117 / Year-of-the-Goat fortune 301334 / Zeji Program 955885.
- Check `mid == code[2:5] + code[11:14]` passes; APK signature `apksigner verify` passes (v1+v2+v3).

### Algorithm (unchanged, from rf.a in the unpacked dex cookie_4848676.dex)

`mid = vdD(uppercase MD5(vaF(machine code first 5 + suffix 4)))`; v2.42 constants: `"0124"`, XOR 5, `+0x25c806297`, `d[1:5]+d[6:10]+d[4:8]`, output `ds[6:8]+ds[2:4]+ds[3:5]`.
15-digit registration code = `1 + head(3) + mid[:3] + year 2 + month 2 + day 2 + mid[3:] + 3`.

### Files

- Installer: `dist/PibaziKeygen_v242_v18.apk` (62,313 bytes)
- Algorithm core: `src/com/dsh/pibazi/keygen/FsKeygen.java`
- UI logic: `src/com/dsh/pibazi/keygen/MainActivity.java`
- Layout: `res/layout/activity_main.xml`
- Debian build script: `build_v18.sh`
- Regression test: `.build-linux/test/FinalTest.java`

### Historical backups

- `FsKeygen.java.v242.bak` / `MainActivity.java.v242.bak` / `activity_main.xml.v242.bak` are the pre-fix v2.42 versions.

### v1.8.3 licensing-years correction (2026-12-22, based on decompilation evidence from the original Paibazi program)

#### Decompilation evidence (cookie_4848676.dex / defpackage)

- **Hard cap on licensing years**: `im.java:145` registration check `if (i3 >= 2026 && i3 <= 2040 && i2 >= 1 && i2 <= 12 && i4 >= 1 && i4 <= 31 && ...)` → the expiry year can only be **2026..2040**, at most **14 years** from 2026 (2040-2026=14).
- **Year-field encoding**: `c6.java:137-142` / `im.java:117-121`: digits 6-7 of the registration code are the year, tens digit `8/9→2`, `6/7→1`, `4/5→0`. → Previously entering 73 years generated `2099` (year field `99`), which the program parses as **2029** — the root cause of "entering 73 years actually gives only 3 years" (2029-2026=3).
- **Renewal/sale tiers**: `RuanjianXuyong.java`'s price table has only **1/2/3/6-year** tiers (Pibazi 240/440/600/1000 yuan), no longer tier; `webshow.java` version V2.42.
- **Current-date basis**: `MainActivity.java:6702-6704` `i8.h=year, i8.i=month, i8.j=day` taken from system time, used for the "registration-code expiry must not be earlier than today" check.

#### Fix contents

1. `FsKeygen.CUSTOM_YEARS_MAX` changed from `99` to `14`; added `MIN_EXPIRY_YEAR=2026` / `MAX_EXPIRY_YEAR=2040`.
2. `expiryFields` far-future cap changed from `2099-12-31` (year field `99`→parsed as 2029/3 years) to `2040-12-31` (year field `40`→correctly parsed as 2040/14 years).
3. UI custom-years default `73→6`, hint changed to "Custom years (1-14, capped at 2040-12-31)"; input over 14 auto-clamps.

#### Measured (2026-12-21, machine code 879A698D-01242)

- 1/2/3/6 years: 2027-12-21 / 2028-12-21 / 2029-12-21 / 2032-12-21 (fields 27/28/29/32, all parse correctly).
- Custom 14 years: **2040-12-21** (field 40 → program parses 2040, full 14 years).
- Entering 73 / 100 years: auto-clamps to 14 years → 2040-12-21 (field 40; no more 99→2029 3-year bug).
- Full-14-year registration code: `131224012217753` (head=3, yearField=40, mid=122775, len=15).
- All 12 apps' MIDs unchanged; APK rebuilt, `apksigner verify` passes.

(One further source file, `work/apk/assets/baiduprotect.md` at 129 bytes, is binary garbage from the Baidu-hardening assets, not readable text, and contributes nothing.)

## 5. Zonghe Paipan (com.nfzhouyi.zonghepp v2.32) unpacking report

**Date**: 2026-12-13
**Environment**: AndVM guest AOSP 10 (SDK 29 / arm64-v8a / Magisk 31.1 / SELinux Permissive)
**Device**: `adb -s 127.0.0.1:35547`

### Sample information

| Item | Value |
|---|---|
| Package | `com.nfzhouyi.zonghepp` |
| Version | 2.32 (versionCode 232) |
| APK size | 5,654,574 bytes |
| APK MD5 | `fa42b46cc25d586709c35830b478529f` |
| minSdk / targetSdk | 29 / 34 |
| Shell dex | 2,262,444 bytes, only 4 classes |

### Shell identification

**Completely same origin as the Year-of-the-Horse fortune app** — 360 hardening (libjiagu), all four so byte counts identical:

```
assets/libjiagu.so          717,800   ← same as Year-of-the-Horse
assets/libjiagu_a64.so      901,888   ← same
assets/libjiagu_x64.so      907,112   ← same
assets/libjiagu_x86.so      812,836   ← same
classes.dex               2,262,444   (Year-of-the-Horse is 1,395,724; this package is bigger)
```

The shell dex likewise contains only the four classes `Lcom/stub/StubApp;`, `Lcom/tianyu/util/Configuration;`, `Lcom/tianyu/util/DtcLoader;`, `Lcom/tianyu/util/a;`.

### Unpacking method

**Direct reuse of the Year-of-the-Horse flow**, zero changes:

1. frida-server 14.2.18 (the `fs14218_v4` with the linker regex patch, MD5 `bf1d36cd57a870aeaa18e9fb1ff83913`)
2. **Spawn gating**: install hooks after `d.spawn()` and before resume (the process lives only 2 seconds; attach is too late)
3. **Native exit interception**: `Interceptor.replace` swallows libc's `exit`/`_exit`/`_Exit`
4. **Full-segment memory scan**: scan `r--/rw-/r-x/rwx/---`, dex magic `64 65 78 0a` + header validation (`header_size==112`, `endian==0x12345678`)
5. Wait 3 seconds for the shell to finish decrypting, then dump in one go

Scripts: `tools/scanall.js` + `tools/run_dump.py` (not one line changed this time)

### Result

26 dex candidates scanned, 24 of them system boot framework. The business dex was the unique hit:

| Item | Value |
|---|---|
| Memory address | `0x738ec08000` (`rwx` segment) |
| Size | **5,244,800 bytes** |
| DEX version | 039 |
| class_defs | **965** |
| string_ids | 16,355 |
| method_ids | 8,494 |
| Signature | 422 occurrences of `nfzhouyi`, 425 of `zonghepp`, **0 of `tianyu`** (detached from the shell) |
| MD5 after repair | `db7e080cd8ed4eec5dadfb3b508e8b9e` |

#### Two false positives to exclude

`0x73e9718dc0` (717,376) and `0x73e9718e30` (68,804) also contain `nfzhouyi` strings, but **dexdump parses no classes from them**. The reason: they are LinearAlloc heap fragments, also mixed with strings frida itself wrote in (`dalvik-classes.dex extracted in memory from /data/app/com.nfzhouyi.zonghepp.../base.apk`). Test: `dexdump -l plain | grep -c "Class descriptor"` returning 0 means fake.

#### Header repair

```python
d = bytearray(open(src,'rb').read())
assert d[:4] == b'dex\n'
fs = struct.unpack_from('<I', d, 32)[0]
assert fs <= len(d)                    # this time 5244800 == 5244800, no truncation
d = d[:fs]
d[12:32] = b'\x00'*20
d[12:32] = hashlib.sha1(d[32:]).digest()
d[8:12]  = struct.pack('<I', zlib.adler32(bytes(d[12:])) & 0xffffffff)
```

After repair, `checksum: df9d0900`, `signature: c990...c0c5`; both `dexdump -f` and jadx parse normally.

### Decompilation

`jadx 1.5.6 -d src --no-res` → **324 .java files**, only 1 class failed (jadx internal error).

#### Business package `com.nfzhouyi.zonghepp` (30 top-level classes + inner classes)

**Main flow**
```
MainActivity.java          main UI (entry, extends n.a)
splash_activity.java       splash page
SelectSet.java             settings
RuanjianXuyong.java        software usage/renewal
activity_register.java     registration
textShareActivity.java     text sharing
webshow.java               web display
```

**BaZi / charting**
```
Paibazi.java               BaZi charting
BazippActivity.java        BaZi charting activity
BaziToShengri.java         BaZi to birthday
baziList.java              BaZi list
DushuList.java             degree list
```

**Divination casting (six kinds)**
```
FenmiaoQigua.java          minute/second casting
Liuyaoqigua.java           six-line casting
MoniQigua.java             simulated casting
ShouxuanQigua.java         manual-selection casting
ShuziQigua.java            number casting
TongqianQigua.java         coin casting
```

**Qimen / other arts**
```
qimen_active.java          Qimen
Qimen_ShiliList.java       Qimen examples
jinkoujue_active.java      Jinkoujue
jinkoujue_list.java        Jinkoujue list
Xuankong_active.java       Xuankong
Ershisishan.java           twenty-four mountains
Ruzhongxing.java           entering-center star
baguaList.java             bagua list
activity_out_andin.java    import/export (main)
activity_out_andin_jkj.java  Jinkoujue import
activity_out_andin_ly.java   Liuyao import
activity_out_andin_qm.java   Qimen import
```

#### Obfuscation characteristics

Same obfuscator as the Year-of-the-Horse app:
- Top-level packages compressed to single letters `a/` `b/` `c/` `d/` `e/` … `u/`
- `MainActivity extends n.a` (base class in package `n`)
- Obfuscated fields carry jadx rename comments: `private long f1262r;`, `private SharedPreferences f1263s;`
- Numbered class names like `AbstractC0120f` already appear in obfuscated packages
- **Strings are not encrypted**; `strings` reads business strings directly

### Comparison with the Year-of-the-Horse app

| Item | Year-of-the-Horse | Zonghe Paipan |
|---|---|---|
| Package | `com.nfzhouyi.Liunian` | `com.nfzhouyi.zonghepp` |
| APK | 11,373,247 | 5,654,574 |
| Shell dex | 1,395,724 | 2,262,444 |
| Business dex | 4,363,868 | **5,244,800** |
| class_defs | 584 | **965** |
| java files | 283 | **324** |
| Business top-level classes | 12 | **30** |
| Shell so | 4, all byte counts identical | 4, all byte counts identical |

Zonghe Paipan is a functional superset of the Year-of-the-Horse app: it adds Qimen, Liuyao, Jinkoujue, Xuankong, the twenty-four mountains, and six casting methods.

### Artifacts

`/storage/emulated/0/KB/03_Android_APK/zhpp_综合拍盘/`

```
classes.dex        5,244,800  unpacked business dex (header repaired)
original.apk       5,654,574  original hardened package
src/                         jadx decompiled source (324 java files)
tools/scanall.js             unpacking script (frida, shared with Year-of-the-Horse)
tools/run_dump.py            unpacking driver
tools/fixdex.py              dex header repair
```

### Reproduction points (same as Year-of-the-Horse)

1. frida-server must be the linker-patched 14.2.18 (official 16.x/17.x all fail in this VM)
2. Must use **spawn gating**, not attach
3. The native exit hook must be installed **before** resume
4. Java hooks must be delayed until after resume (`Java.perform` deadlocks in gated state)
5. The business dex never hits disk; only memory scanning works
6. Multiple `dex\n039` segments exist in one process; use **`dexdump -l plain | grep -c "Class descriptor"`** to exclude LinearAlloc fragment false positives

## 6. Xuankong Fengshui (com.nfzhouyi.xuankong v2.32) unpacking report

**Date**: 2026-12-14
**Environment**: AndVM guest AOSP 10 (SDK 29 / arm64-v8a / Magisk 31.1 / SELinux Permissive)
**Device**: adb -s 127.0.0.1:35547

### Sample information

| Item | Value |
|---|---|
| Package | com.nfzhouyi.xuankong |
| Version | 2.32 (versionCode 232) |
| APK size | 5,743,455 bytes |
| APK MD5 | edd3919d2a29d35abf12eff7554838a8 |
| minSdk / targetSdk | 29 / 34 |
| Shell dex | 1,111,656 bytes, only 4 classes |

### Shell identification

**360 hardening (libjiagu)**, but **not the same build batch** as Year-of-the-Horse / Zonghe Paipan:

| File | This package (Xuankong) | Year-of-the-Horse | Zonghe Paipan |
|---|---|---|---|
| libjiagu.so | 747,316 | 717,800 | 717,800 |
| libjiagu_a64.so | 932,704 | 901,888 | 901,888 |
| libjiagu_x64.so | 979,992 | 907,112 | 907,112 |
| libjiagu_x86.so | 865,384 | 812,836 | 812,836 |
| Shell dex | 1,111,656 | 1,395,724 | 2,262,444 |
| so timestamp | 05-26 | 05-20 | 05-20 |

The shell so files are clearly newer (bigger, dated 05-26); **the new shell carries stronger frida detection**.

The shell dex is still 4 classes: StubApp / Configuration / DtcLoader / tianyu.util.a.

### This time's pitfall: spawn mode detected by the new shell

The first two packages succeeded in one shot with "**spawn gating + hooks before resume**". The same script failed this time:

```
frida.ProcessNotRespondingError: process with pid ... either refused to load frida-agent,
or terminated during injection
```

Troubleshooting process (all measured):

| Test | Result | Conclusion |
|---|---|---|
| Spawn Xuankong | SIGKILL after 0.4s, no logcat anomaly | The shell detects frida during native initialization |
| Spawn + no resume (gated) | Stably alive 6s+ | Detection happens after resume |
| Spawn system app settings | Completely normal | frida-server itself is fine |
| Normal am start, no injection | Process alive ~2s | Caused by the shell's registration check (same as Year-of-the-Horse) |
| **Quick attach after am start** | Script loads successfully, alive 3s+ | **Attach mode is not detected** |
| Attach + load only an empty script | Alive 3s | Safe |
| Attach + load scanall.js (with exit replace) | Dies after 1.5s | **Replacing the exit function triggers detection** |
| Attach + minimal scan script (no exit hook) | Alive, scan succeeds | Usable |

**Conclusion**: what the new shell detects is **spawn injection** and **libc's exit function being replaced**; ordinary attach + read-only memory scanning does not trigger it.

### Final scheme

Drop the exit hook; attach + scan immediately:

```
# 1) Normal launch (no spawn)
am start -n com.nfzhouyi.xuankong/.splash_activity

# 2) Poll for pid (0.02s interval, 200 tries)
pid = next(p.pid for p in d.enumerate_processes() if p.name == PKG)

# 3) Attach + minimal scan script (only rpc.exports.scan / read, no exit interception)
sess = d.attach(pid)
sc = sess.create_script(open("scan_min.js").read())
sc.load()

# 4) Scan immediately (do not sleep! The process lives under 2 seconds)
hits = sc.exports.scan()
```

**Key point**: the first sc.exports.scan() takes about 7 seconds (scanning all memory segments) and must complete before the shell kills the process — in fact it finished ahead of the shell's exit.

### Result

15 candidates scanned; the business dex was the unique hit:

| Item | Value |
|---|---|
| Memory address | 0x789c055000 (rwx segment) |
| Size | **4,321,832 bytes** |
| DEX version | 039 |
| class_defs | **594** |
| string_ids | 15,344 |
| method_ids | 6,834 |
| Signature | 105 occurrences of xuankong, 99 of nfzhouyi, **0 of tianyu** |
| MD5 after repair | 66d32ec3273137f2a35bc4adc7830166 |

#### Header repair

file_size 4,321,832, exactly matching the actual length, no truncation:

```
d[12:32] = hashlib.sha1(d[32:]).digest()
d[8:12]  = struct.pack('<I', zlib.adler32(bytes(d[12:])) & 0xffffffff)
```

After repair checksum: 476ec7e4, signature: bb32...35ac; both dexdump and jadx are normal.

### Decompilation

jadx 1.5.6 -d src --no-res → **282 .java files**, 1 class failed.

#### Business package com.nfzhouyi.xuankong (15 top-level classes)

```
MainActivity.java          main UI (entry, extends n.a)
splash_activity.java       splash page
SelectSet.java             settings
RuanjianXuyong.java        software usage/renewal
activity_register.java     registration
textShareActivity.java     text sharing
webshow.java               Web display
Zonghepaipan.java          comprehensive charting
Bayunxiagua.java           period-8 lower trigram
Jiuyunxiagua.java          period-9 lower trigram
Jiugongfeixing.java        nine-palace flying stars
XiaguatiguaAixing.java     substitute-star method
Yangzhaikaimen.java        yang-dwelling door opening
Moreneirong.java           more content
DushuList.java             degree list
```

#### Obfuscation characteristics

Same obfuscator as Year-of-the-Horse and Zonghe Paipan: top-level packages compressed to single letters (n / u / v …), MainActivity extends n.a, fields renamed to things like f1262r / f1263s, **strings not encrypted**.

### Artifacts

/storage/emulated/0/KB/03_Android_APK/xk_玄空风水/

```
classes.dex        4,321,832  unpacked business dex (header repaired)
original.apk       5,743,455  original hardened package
src/                         jadx decompiled source (282 java files)
tools/run6.py                unpacking driver (attach mode)
tools/scan_min.js            minimal scan script (no exit hook)
tools/fixdex.py              dex header repair
```

### Three-package comparison

| Item | Year-of-the-Horse | Zonghe Paipan | Xuankong Fengshui |
|---|---|---|---|
| Package | com.nfzhouyi.Liunian | com.nfzhouyi.zonghepp | com.nfzhouyi.xuankong |
| APK | 11,373,247 | 5,654,574 | 5,743,455 |
| Shell so batch | 05-20 | 05-20 | **05-26 (newer)** |
| Shell dex | 1,395,724 | 2,262,444 | 1,111,656 |
| Business dex | 4,363,868 | 5,244,800 | **4,321,832** |
| class_defs | 584 | 965 | 594 |
| java files | 283 | 324 | 282 |
| Business top-level classes | 12 | 30 | 15 |
| Unpacking method | spawn gating | spawn gating | **attach + immediate scan** |
| Exit hook needed | Yes | Yes | **No (gets detected)** |

### Reproduction points

1. frida-server must be the linker-patched 14.2.18 (fs14218_v4)
2. **This new shell cannot be spawned** — it gets detected; must am start, then attach
3. **Cannot replace exit/_exit/_Exit** — triggers detection and premature process exit
4. After attach, scan **immediately**; no sleep (the process lives only 2 seconds)
5. Scanning uses rpc.exports.scan() (frida 14's API is sc.exports, not exports_sync)
6. The business dex is in an rwx segment; distinguish by xuankong/tianyu strings

## 7. Year-of-the-Horse Fortune (com.nfzhouyi.Liunian v2.32) unpacking report

**Date**: 2026-12-13
**Environment**: AndVM guest AOSP 10 (SDK 29 / arm64-v8a / Magisk 31.1 / SELinux Permissive)
**Device**: `adb -s 127.0.0.1:35547` (AOSP_on_ARM64)

### Sample information

| Item | Value |
|---|---|
| Package | `com.nfzhouyi.Liunian` |
| Version | 2.32 (versionCode 232) |
| APK size | 11,373,247 bytes |
| APK MD5 | `25e2df36a8be21fe7027d6200ac664ec` |
| minSdk / targetSdk | 29 / 34 |
| Entry | `com.nfzhouyi.Liunian.splash_activity` |

### Shell identification

**360 hardening (libjiagu)**, basis:

```
assets/libjiagu.so          717,800
assets/libjiagu_a64.so      901,888
assets/libjiagu_x64.so      907,112
assets/libjiagu_x86.so      812,836
classes.dex               1,395,724   ← shell only, 4 classes
```

- No `lib/` directory; so files all in `assets/`
- `classes.dex` has only 4 class_defs: `Lcom/stub/StubApp;`, `Lcom/tianyu/util/Configuration;`, `Lcom/tianyu/util/DtcLoader;` (and one more)
- At runtime the shell releases itself to `/data/data/com.nfzhouyi.Liunian/.jiagu/`, where `oat/arm64/` **is empty** — the business dex exists only in memory the whole time, never on disk

### The shell's runtime behavior (measured)

| Stage | Phenomenon |
|---|---|
| splash_activity | Displays normally, ~1.2s |
| MainActivity | **Actively exits** ~4s after launch |
| Exit method | `kill -9` (`Zygote: Process ... exited due to signal 9`), **not a crash** |
| Trigger point | Log `V/22222: 没有注册本软件。` ("This software is not registered.") → suicides after registration check failure |
| Anti-debugging | The app is in the Magisk denylist (`zygisk64: [com.nfzhouyi.Liunian] is on the denylist`) |

The process survival window is only **2 seconds** (appears at t=2s, gone at t=4s); attach mode cannot inject in time.

### Unpacking method

#### Key obstacles

| Obstacle | Manifestation | Handling |
|---|---|---|
| frida-server won't start | `Unable to locate the Android linker; please file a bug` (SIGABRT) | Use the earlier linker-regex-patched **frida-server 14.2.18 variant** (`fs14218_v4`), MD5 `bf1d36cd57a870aeaa18e9fb1ff83913` |
| Official 16.7.19 / 17.31.1 both fail | 16.x same linker error; 17.31.1 SIGSEGV | Don't use official builds |
| Process suicides in 2 seconds | Attach too late | **Spawn gating**: `d.spawn()` then install hooks before resume |
| `Java.perform` permanently blocks during spawn gating | Java VM not started | Split the Java hook into `rpc.exports.initjava`, call after resume |
| Shell exits via native `_exit`, bypassing Java hooks | `System.exit` hook ineffective | `Interceptor.replace` directly swallows libc's `exit`/`_exit`/`_Exit` |
| `InMemoryDexFile` / `DexClassLoader` can't catch the business dex | Shell loads natively | Abandon Java-layer hooks; **full memory scan** instead |
| First scan round found only the shell dex | Only scanned `r--`/`rw-` and required completeness within the segment | Scan all of `r--/rw-/r-x/rwx/---`, allow in-segment offsets, relax the `file_size` cap |

#### Final script core

```javascript
// 1) Immediately swallow native exits
['exit','_exit','_Exit'].forEach(n => {
  const a = Module.findExportByName(null, n);
  if (a) Interceptor.replace(a, new NativeCallback(() => 0, 'void', ['int']));
});

// 2) Scan all segments for dex magic
rpc.exports.scanall = function () {
  const hits = [];
  ['r--','rw-','r-x','rwx','---'].forEach(p =>
    Process.enumerateRanges(p).forEach(r => {
      Memory.scanSync(r.base, r.size, '64 65 78 0a').forEach(m => {
        const v = new DataView(Memory.readByteArray(m.address, 112));
        const fs = v.getUint32(32, true), hs = v.getUint32(36, true), en = v.getUint32(40, true);
        if (hs !== 112 || en !== 0x12345678) return;
        if (fs < 1024 || fs > 120 * 1024 * 1024) return;
        hits.push({ addr: m.address.toString(), size: fs });
      });
    }));
  return hits;
};
```

#### Execution flow

```python
pid = device.spawn(['com.nfzhouyi.Liunian'])   # suspended, not resumed
sess = device.attach(pid)
sc = sess.create_script(open('scanall.js').read())
sc.load()                                       # native hooks in place
device.resume(pid)
time.sleep(3)                                   # wait for shell decryption
hits = sc.exports.scanall()                     # 26 dex
for h in hits: save
```

### Result

**26 dex** scanned from memory, 24 of them Android system boot framework dex (`035`/`039`, from `/apex/com.android.runtime` and `/system/framework`).

**The real business dex is exactly one**:

| Item | Value |
|---|---|
| Memory address | `0x72cb5ac000` (`rwx` segment, 4,366,336 bytes available) |
| Size | **4,363,868 bytes** |
| DEX version | 039 |
| class_defs | **584** |
| string_ids | 16,106 |
| method_ids | 6,512 |
| Signature | Contains 80 `nfzhouyi` references, **0 `tianyu`** (fully detached from the shell) |
| Output MD5 | `1e31174480488281ef31aed46d8c8923` |

#### Header repair

The memory-dumped dex header's checksum/signature are stale values and must be recomputed:

```python
d = bytearray(open(src,'rb').read())
d = d[:struct.unpack_from('<I', d, 32)[0]]      # truncate by file_size
d[12:32] = b'\x00'*20
d[12:32] = hashlib.sha1(d[32:]).digest()         # signature
d[8:12]  = struct.pack('<I', zlib.adler32(bytes(d[12:])) & 0xffffffff)  # checksum
```

After repair, both `dexdump -f` and jadx parse normally.

### Decompilation

`jadx 1.5.6 -d src --no-res classes.dex` → **283 .java files**, 16 MB. 4 classes failed to decompile (jadx internal errors, not affecting the main body).

#### Business package `com.nfzhouyi.Liunian` (12 classes)

```
MainActivity.java          main UI (including 30+ inner classes MainActivity$f$A..$j)
splash_activity.java       splash page
baziList.java              BaZi list
ShengxiaoList.java         zodiac list
DushuList.java             degree list
LiuniantuActivity.java     annual-fortune chart
SelectSet.java             selection settings
RuanjianXuyong.java        software usage/renewal
activity_register.java     registration
activity_out_andin.java    import/export
textShareActivity.java     text sharing
webshow.java               Web display
```

#### Obfuscation characteristics

- Top-level packages compressed to single letters: `a/` `b/` `c/` `v/` `n/`
- `MainActivity extends n.a` (base class in package `n`)
- Many `a.b`, `a.b$c` anonymous/inner classes
- No string encryption; `strings` reads business-logic strings directly

### Artifacts

`/storage/emulated/0/KB/03_Android_APK/mn_马年运程/`

```
classes.dex        4,363,868  unpacked business dex (header repaired)
original.apk       11,373,247  original hardened package
src/                         jadx decompiled source (283 java files)
tools/scanall.js             unpacking script (frida)
tools/run_scanall.py         unpacking driver
tools/fixdex.py              dex header repair
```

### Reproduction points

1. frida-server must be the **linker-regex-patched** 14.2.18 (official 16.x/17.x all fail in this VM)
2. Must use **spawn gating**, not attach (the process lives only 2 seconds)
3. The native exit hook must be installed **before** resume, or the shell suicides
4. Java hooks must be delayed until after resume (`Java.perform` deadlocks in gated state)
5. The business dex never hits disk; only memory scanning works; shell dex and business dex are both `dex\n039`, distinguished by `nfzhouyi`/`tianyu` strings
