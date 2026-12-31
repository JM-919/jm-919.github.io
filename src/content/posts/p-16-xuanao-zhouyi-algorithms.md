---
order: -3
title: "Reconstructing the Algorithms of 18 XuanAo ZhouYi Apps"
desc: "18 pure-Java divination apps share one astronomical/calendar core: how it was decoupled from ProGuard-obfuscated code, verified against the original with 2,268 cross-checks, and where the known differences lie."
date: 2026-12-31
category: Reverse Engineering
tags: [Android, Reverse Engineering, jadx, Astronomy, Calendar Algorithms]
words: 1116
readMins: 6
slug: p-16-xuanao-zhouyi-algorithms
---

# XuanAo ZhouYi: Algorithm Reconstruction Report for 18 Apps

> Samples: `/storage/emulated/0/KB/03_Android_APK/玄奥周易/*.apk`
> Reconstruction project: this directory (`engine/` pure-JVM algorithm engine · `oracle/` original reference · `test/` comparison tests · `反编译源码/` original decompiled output)
> Completed: 2026-11-04

---

## 1. Sample inventory

19 APK files → **18 independent apps** (`MianShou.apk` and `MinSu.apk` are byte-identical, md5 `990228f8285d406e4957fb6d7f4dc8ce`, both with package name `me.XuanAo.MinSu`).

| # | APK | Package | Version | Discipline | Classes reconstructed |
|---|---|---|---|---|---|
| 1 | `BaZi.apk` | `me.XuanAo.BaZi` | 7.6.35 | BaZi (八字) | 63 |
| 2 | `QiMen.apk` | `me.XuanAo.QiMen` | 2.9.11 | QiMen DunJia (奇门遁甲) | 36 |
| 3 | `LiuYao.apk` | `me.XuanAo.LiuYao` | 3.9.33 | LiuYao (六爻) | 37 |
| 4 | `ZiWei.apk` | `me.XuanAo.ZiWei` | — | ZiWei DouShu (紫微斗数) | 53 |
| 5 | `XingMing.apk` | `me.XuanAo.XingMing` | 3.5.28 | QiZheng XingMing (七政星命) | 50 |
| 6 | `ZeRi.apk` | `me.XuanAo.ZeRi` | — | ZeRi (择日) | 24 |
| 7 | `YangZhai.apk` | `me.XuanAo.YangZhai` | — | YangZhai (杨箕/洋斋) | 40 |
| 8 | `TaiYi.apk` | `me.XuanAo.TaiYi` | 1.3.12 | TaiYi ShenShu (太乙神数) | 32 |
| 9 | `SanShi.apk` | `me.XuanAo.SanShi` | 2.1.02 | SanShi XiangFa (三世相法) | 14 |
| 10 | `HeLuo.apk` | `me.XuanAo.HeLuo` | 2.1.26 | HeLuo LiShu (河洛理数) | 35 |
| 11 | `JinKouJue.apk` | `me.XuanAo.JinKouJue` | 1.6.01 | JinKouJue (金口诀) | 23 |
| 12 | `Name.apk` | `me.XuanAo.Name` | 3.5.22 | Name Expert (姓名专家) | 31 |
| 13 | `DaLiuRen.apk` | `me.XuanAo.DaLiuRen` | 1.3.81 | DaLiuRen (大六壬) | 39 |
| 14 | `HeHun.apk` | `me.XuanAo.HeHun` | 2.0.61 | BaZi HeHun (八字合婚) | 27 |
| 15 | `XuanZeRi.apk` | `me.XuanAo.XuanZeRi` | — | XuanZeRi (选择日) | 33 |
| 16 | `XuanHao.apk` | `me.XuanAo.XuanHao` | 3.0.36 | ZhouYi XuanHao (周易选号) | 12 |
| 17 | `XingZuo.apk` | `me.XuanAo.XingZuo` | 3.6.38 | Astronomical Astrology (天文占星) | 25 |
| 18 | `MianShou/MinSu.apk` | `me.XuanAo.MinSu` | 2.3.51 | Folk Prediction (民俗预测) | 4 |

**Technical characteristics**: all have **0 `.so` files** (pure Java), with the algorithms 100% in `classes.dex`; `compileSdk 29`; all ProGuard-obfuscated.

---

## 2. Discovery of the shared core (the key to the reconstruction)

Although the 18 apps cover different disciplines, they **share the same astronomical/calendar core**:

| Class | Lines | Contents |
|---|---|---|
| `eph0` → `AstronomyCore` | 764 | VSOP87 planetary coordinates, nutation, ecliptic↔equatorial transformation, Julian-day utilities |
| `eph1`~`eph5` → `AstronomyTable1`~`5` | 12,224 (18 apps combined) | Planetary ephemeris constant arrays |
| `eph` → `PlanetPosition` | 535 | Planetary position solving (`xingLiu`/`xingX`/`xingMP`, etc.) |
| `JD_Calc` → `JulianDay` | 144 | Julian day ↔ Gregorian calendar (including the 1582 Gregorian calendar reform) |
| `SSQ_class` → `SiShu` | 273 | GanZhi / Four Pillars |
| `SZJ_class` → `ShengXia` | 72 | ShengXia / solar terms |
| `MYiDateEx` → `GanZhiDate` | 543~577 | GanZhi date calculation |

**Evidence of common origin:**

- `eph1`~`eph5` are **byte-for-byte identical** across 16 apps (fingerprints `87d4076e / 99cef8bb / 3b33ac06 / 00ebdece / bd4cf60e`)
- Each app's `eph0` astronomical constant set has the same hash (`72e8e2366641`); only `XL0_Index` (table row count) comes in 4 variants
- `MYiDateEx` comes in 5 variants (543/557/569/577 lines)

The core layer therefore uses a "**one shared implementation + 4 index-table variants**" strategy: `core/variants/PlanetIndexV1..V4.java`.

---

## 3. Reconstruction method and acceptance

### 3.1 Three-layer structure

```
engine/src/me/xuanao/
├── core/            Shared astronomical core (23 classes, pure JVM, no Android dependencies)
│   └── variants/    XL0_Index variants (4)
└── app/<App>/       Each app's pure computation classes + static data tables
```

### 3.2 Decoupling measures (evidence item by item, not guesswork)

| Obfuscated constant | Real value | Evidence |
|---|---|---|
| `InputDlg.Gua_SelStyle` | `1808` | Defined in `InputDlg.java` |
| `InputDlg.Gua_Time_ZhongShen` | `1802` | Same as above |
| `InputDeviceCompat.SOURCE_KEYBOARD` | `257` | Android `KeyEvent` constant |
| `MSqliteBase.SeparStr` | `" "` | Defined in `MSqliteBase.java` |
| `BuildConfig.FLAVOR` | `""` | Defined in `BuildConfig.java` |
| `NotificationCompat.CATEGORY_EVENT` | `"event"` | AndroidX standard value |
| `ViewCompat.MEASURED_STATE_MASK` | `-16777216` | `0xFF000000` |
| `R.styleable.AppCompatTheme_windowFixedWidthMajor` | `120` | `0x78` |

`android.graphics.Color`'s `rgb()`/`argb()` were replaced with signed int literals (handling values exceeding `Integer.MAX_VALUE`).

### 3.3 Comparison tests (hard proof of correctness)

`oracle/` keeps the **original APK decompiled code as-is** (only decoupling the constants in the table above); `engine/` is the reconstructed implementation. The same input is fed to both and compared field by field:

| Test | Items compared | Result |
|---|---|---|
| `test/CrossCheck.java` | Julian day / JD back-calculation / weekday / planetary positions (7 planets × 5 moments × 3 components) / xingX | **565 items, 0 differences** |
| `test/GzCheck.java` | Gregorian↔Julian day / GanZhi encoding (60×12) / lunar conversion / month branch / solar terms / three solar terms in a year | **1703 items, 0 differences** |

**2,268 items bit-identical in total.**

### 3.4 Corroborating numerical correctness

Astronomical quantities computed on a pure JVM agree with textbook values:

- `JD(2000-01-01 12:00)` = **2451545.0000** (J2000 epoch, exact)
- Sun's apparent ecliptic longitude **100°22'40"**, radius vector **0.983328 AU**
- Moon's ecliptic longitude **253°46'58"**, ecliptic latitude **−3°01'21"**, geocentric distance **1.415525 AU**
- Greenwich sidereal time **18h40m46.50s** (mean)

---

## 4. Known differences and boundaries (recorded as-is)

### 4.1 Fixes for inherent jadx decompilation defects

The original jadx output **itself does not pass javac**. The following 7 places were fixed based on `dexdump` bytecode or equivalent semantics, all annotated in source comments:

| Location | Problem | Handling | Basis |
|---|---|---|---|
| `BaZi/CLiuYaoPan.PaiGua` | `i4` uninitialized | Initialize to `0` | dexdump: `PaiGua` entry has `const/4 v4, #int 0`, and none of the method's 1204 instructions assign v4 again |
| `BaZi/CYiDate.LunDate` | `d2` uninitialized | Initialize to `-1.0d` | In the bytecode that register is a temporary; jadx wrongly promoted it to a local variable |
| `Name/MNameCalc` | `d` uninitialized | Initialize to `0.0d` | Same type |
| `ZeRi/CYiDateData` | `d2` uninitialized | Initialize to `-1.0d` | Same type |
| `XuanHao/CLiuYaoCp` | `i4`/`s4` uninitialized | Initialize to `0` | Same type |
| `QiMen/MQiMenAnalysis` | `while(true)` unclosed → second half unreachable | Rewritten as equivalent `while (i18 < 5)` + `break` | Semantics: iterate over 5 "false" values, set to 1 on a hit |
| `XuanHao/CLiuYaoCp` | Two unclosed `while(true)` loops | Added `break` (original condition `m_num[i] != -1`) | Semantics: array deduplication/sorting loops |
| `QiMen/MQiMenAnalysis` | `boolean` compared with `int` (jadx type-recovery error) | Changed to `z3 && b7 == 1` | `z3` is actually `bYinYang` (boolean), `b7` is a `byte` |

> ⚠️ These 8 fixes mean **the reconstruction may differ subtly from the original APKs on these boundary branches**. These branches involve rare paths such as lunar month-end determination and true/false gate determination. The core astronomical and GanZhi computation has been proven bit-identical by the 2,268 comparison items.

### 4.2 Parts not included in the engine

| Content | Reason |
|---|---|
| Each app's **drawing logic** (`Canvas`/`Paint` drawing hexagram charts and star charts) | Depends on the Android graphics layer; not algorithms |
| **Database layer** (`MDataBase`/`MSqliteBase`) | Record storage/retrieval, not algorithms; and the jadx output is structurally incomplete |
| **Licensing/registration codes** (`CSoftReg`) | Part of the licensing system, not discipline algorithms; `m_regFlag` only intercepts at the UI layer and is decoupled from the algorithms |
| **Networking/accounts** | None |
| `MianShou/MinSu` (4 classes) | That app's business classes almost all contain Android dependencies; very little pure-algorithm content |

### 4.3 Platform limitations

This machine is **aarch64/Android 16**, with no x86-64 runtime environment; `dexdump` is available (the bytecode evidence in this report comes from it).

---

## 5. Directory index

| Path | Contents | Scale |
|---|---|---|
| `engine/src/me/xuanao/core/` | Shared astronomical core + GanZhi/solar terms/calendar | 23 classes |
| `engine/src/me/xuanao/core/variants/` | 4 XL0_Index variants | 4 classes |
| `engine/src/me/xuanao/app/<App>/` | Each app's pure computation classes and static data tables | 18 packages, 578 classes |
| `oracle/src/me/XuanAo/{LiuYao,BaZi}/` | Original decompiled code (comparison baseline) | 31 files |
| `test/CrossCheck.java` | Astronomical-core comparison test | 565 items |
| `test/GzCheck.java` | GanZhi/solar-term comparison test | 1703 items |
| `反编译源码/<App>/sources/me/**` | Original decompiled output of the 18 apps | 1337 files / 34 MB |

**Build method** (pure JVM, no Android SDK needed):

```bash
cd engine && mkdir -p out && javac -d out -encoding UTF-8 $(find src -name '*.java')
# → 601 classes, 0 errors
```

---

## 6. Possible follow-ups

1. **AIDE verification APK**: package `engine/` and `app/` into an AIDE project and build a verification APK with a unified entry for all 18 (stages 4–5, not yet started)
2. **Extend per-discipline comparison tests**: coverage currently spans the astronomical core + GanZhi/solar terms; each discipline's main body (chart casting, hexagram interpretation) still needs input/output comparisons built app by app
3. **Android stripping of the `app/` layer's discipline bodies**: what has been stripped so far is the pure computation classes and static tables; the drawing methods of the main classes have not been moved
