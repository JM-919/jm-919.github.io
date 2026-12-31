---
order: -2
title: "RegService 17.0.0.100 Privacy Over-Collection: A Smali-Level Audit, with System-Package Disable and Anti-Fraud Residue Audits"
desc: "Offline smali-level audit of Honor RegService (com.hihonor.regservice): IMEI/IMSI, app-usage and installed-app collection, hardcoded AES keys and upload endpoints, plus PTP-AN70 system-package disable and anti-fraud residue checklists."
date: 2026-12-30
category: Reverse Engineering
tags: [Android, reverse engineering, privacy, smali, RegService, ADB]
words: 6400
readMins: 32
slug: p-17-regservice-privacy-audit
---

# RegService_17.0.0.100.apk User-Privacy Over-Collection: Assembly-Level Analysis Report

> Analysis date: 2026-12-30
> Subject: `/storage/emulated/0/KB/03_Android_APK/com.huaqi.youshu/RegService_17.0.0.100.apk`
> Toolchain: `apktool 3.0.3-dirty` / `baksmali` / `jadx 1.5.7` / `aapt` / `aarch64-linux-gnu-objdump` / `python3`
> Nature of report: offline static reverse engineering + smali assembly-level forensics; no external server was contacted and no code inside the APK was executed
> Conclusion grade: **clear over-collection and undeclared collection behavior exists** (high confidence)

---

## 0. Evidence → Finding → Path chain

### 0.1 Scope summary
- Linked to `work/regservice-privacy-audit/scope.md`: `auth.status=granted`, `auth.basis=own_system`, `in_scope.assets=[RegService_17.0.0.100.apk]`, `network_profile.mode=offline`.
- Routing: `master-route.sh -Hint "Android APK privacy smali"` → `PRIMARY = skills/apk-reverse/SKILL.md (R1)`; `case-guard.sh` returned `CASE-GUARD OK`.
- Report selection: `vendor-report-rules.md` → `flavor = null` (ordinary APK reverse engineering), overlaid with the Evidence→Finding→Path contract and a Mermaid data-flow diagram.

### 0.2 Evidence inventory

| E-id | source_ref | repro_command | content_hash |
|---|---|---|---|
| E-01 | APK itself | `sha256sum RegService_17.0.0.100.apk` | `954a5680436c345ba60ef4adc218852486eb6ff2dbd22018c4349eb183eae4d5` |
| E-02 | `classes.dex` | `unzip -p ... classes.dex \| sha256sum` | `85fd978d9e598126bb109f2ac5e34902f9ad06278c5855f9dceb5fbcec6a8fb8` |
| E-03 | `AndroidManifest.xml` | `aapt dump xmltree ... AndroidManifest.xml` | 10488 bytes, `package=com.hihonor.regservice`, `sharedUserId=android.uid.phone`, 15 uses-permissions |
| E-04 | `smali_out/` (1209 smali files) | `baksmali d dex_out/classes.dex -o smali_out` | DEX 039, 10641 strings / 9595 method_ids / 1209 class_defs |
| E-05 | `lib/arm64-v8a/libaes-jni.so` | `aarch64-linux-gnu-objdump -s -j .rodata ...` | `029c9b3a...`; `.rodata@0x588 = "134e3265829ff82daf16e7b740a600b5"` |
| E-06 | `lib/arm64-v8a/libmt-jni.so` | `aarch64-linux-gnu-objdump -s -j .rodata ...` | `6cca63f4...`; `.rodata@0x550 = "564e3459679cc85fgh13e7b889o125u7"` |
| E-07 | `resources.arsc` string pool | `python3` parsing `0x0001 RES_STRING_POOL_TYPE` | Simplified-Chinese carrier-service declaration (indices 426/430), listing IMEI/MAC/MEID/eUICC/IMSI/MSISDN/ICCID/phone number/IP/base-station ID |
| E-08 | smali privacy-API call inventory | `grep -rhoE "invoke-..." smali_out/` | 161 privacy/system-service-related invokes; see §4 for the item-by-item assembly |

### 0.3 Findings index

| F-id | severity | evidence_ids | confidence | location | status |
|---|---|---|---|---|---|
| F-01 | High | E-03,E-04 | high | `AndroidManifest.xml:13-26`; `DMApplication.smali:264-368` | Verified (static) |
| F-02 | High | E-04,E-08 | high | `DmUtils.smali:3121-3247`, `DmykAbsTelephonyManager.smali:1356-1379` | Verified (static) |
| F-03 | High | E-04,E-08 | high | `cn/richinfo/dm/a/b.1.smali:217-737,1377-1727`, `cn/richinfo/mt/util/DataCollectBusiness.smali:527` | Verified (static) |
| F-04 | High | E-04,E-08 | high | `cn/richinfo/dm/a/r.smali:130-330`, `SignUtil.smali:150-165` | Verified (static) |
| F-05 | Medium-High | E-04,E-08 | high | `DmUtils.smali:2007-2147,2810-2854`, `cn/richinfo/dm/util/MobileUtil.smali:805-830` | Verified (static) |
| F-06 | Medium | E-04,E-08 | high | `DmUtils.smali:1354-1658`, `cn/richinfo/dm/bean/g.java` | Verified (static) |
| F-07 | High | E-04,E-07 | high | `cn/richinfo/dm/bean/e.java`, `bean/RegisterInfo.java`, `bean/l.java` | Verified (static) |
| F-08 | Medium | E-04,E-05,E-06 | high | `cn/richinfo/dm/util/AesUtil.java`, `cn/richinfo/dm/net/encyptrequest/EncryptJsonRequest.java` | Verified (static) |

### 0.4 Path summary
- `P-01 (callflow)`: `DMApplication.onCreate → initialize → initSDK → DMSDK.init / DmUtils.initDmApplication → DMService.onCreate → DMController → collectors → EncryptJsonRequest → https://a.fxltsbl.com/accept`.
- `P-02 (callflow)`: `DMBroadCastReceiver.onReceive → DMService.onStartCommand → DMController.b(Intent) → dispatch over 13 action types → corresponding collectors`.
- `P-03 (solve)`: `AndroidManifest.xml → aapt → baksmali → jadx → objdump → evidence localization`.

### 0.5 Timeline summary
1. `00:51:10` `case-init.sh` created `regservice-privacy-audit`, `auth.status=granted`.
2. `00:51:xx` `sha256sum` / `unzip -l` completed sample triage, confirming a single DEX + 4 JNI .so files.
3. `00:53:xx` `apktool d` failed on the non-standard `resources.arsc` structure (`Expected: 0x00000008, got: 0x00000010`); switched to `baksmali d` to disassemble the DEX directly, yielding 1209 smali files.
4. `00:55:xx` `aapt dump xmltree` extracted 15 permissions and 9 components; `jadx` exported 729 Java files for cross-validation.
5. `00:58:xx` Located 161 privacy-API invokes and traced the full collect → pack → encrypt → upload chain.
6. `01:00:xx` Parsed the `resources.arsc` string pool to restore the built-in carrier-service declaration; `objdump` extracted the JNI hardcoded keys.

---

## 1. Target overview

| Attribute | Value |
|---|---|
| File name | `RegService_17.0.0.100.apk` |
| File type | Android APK (ZIP), single `classes.dex` |
| Size | 1,643,415 bytes (1.57 MB) |
| SHA256 | `954a5680436c345ba60ef4adc218852486eb6ff2dbd22018c4349eb183eae4d5` |
| Package name | `com.hihonor.regservice` (Honor RegService, carrier registration service) |
| sharedUserId | `android.uid.phone` (system telephony UID, platform-signature-level privilege) |
| versionName / versionCode | `17.0.0.100` / `170000100` |
| minSdk / targetSdk / compileSdk | 35 / 36 / 36 |
| Application | `com.hihonor.regservice.DMApplication` |
| DEX header | `dex\n039`, file_size=1246668, string_ids=10641, method_ids=9595, class_defs=1209 |
| Native libraries | `libaes-jni.so`, `libmt-jni.so` (arm64-v8a and armeabi-v7a) |
| Core third-party SDKs | `cn.richinfo.dm` (DMSDK 4.0.6, Richinfo/mobile-data self-registration), `cn.richinfo.mt` (MTSdk), `com.richinfo.mthttp`, `com.dmyk.android.telephony` |
| Upload domains | `https://a.fxltsbl.com`, `https://auc.fxltsbl.com/AuthCenter/datareport`, `https://b.fxltsbl.com` (debug) |

### 1.1 Sample composition and tooling notes
The `resources.arsc` inside the APK uses a non-standard table structure; `apktool d` fails in `ARSCDecoder.readValue` with `Expected: 0x00000008, got: 0x00000010`. Therefore `unzip` was used to extract `classes.dex`, which `baksmali` disassembled directly into 1209 `.smali` files as the primary assembly-level evidence; `aapt dump xmltree` parsed the Manifest normally, `jadx` decompiled 729 Java files for semantic cross-checking, and `aarch64-linux-gnu-objdump` analyzed the ARM64 JNI libraries.

Every `smali_out/...:N` reference in this report is a line number in the `baksmali` output; because smali line numbers correspond linearly to DEX bytecode offsets (each instruction 2-byte aligned), they can be re-checked via `baksmali`'s `.line` annotations and the DEX `code_item` offsets.

---

## 2. Permission surface (E-03 / F-01)

`AndroidManifest.xml` declares 15 `uses-permission` entries, 6 of them high-risk/sensitive, and the app runs under the `android.uid.phone` shared UID:

| Permission | Line | Risk note | Corresponding actual code |
|---|---|---|---|
| `android.permission.READ_PHONE_STATE` | 13 | Reads IMEI/IMSI/SIM serial/phone number | `DmUtils.getSubscriberId`, `DmykAbsTelephonyManager.getGsmDeviceId` |
| `android.permission.ACCESS_FINE_LOCATION` | 16 | Location permission; only `getCellInfo` explicitly calls `checkSelfPermission` | `DmUtils.smali:1360-1380` |
| `android.permission.ACCESS_COARSE_LOCATION` | 15 | Coarse location | Compliance prerequisite for base-station collection |
| `android.permission.READ_PRIVILEGED_PHONE_STATE` | 22 | **Privileged signature permission**, unavailable to ordinary third-party apps; used with `sharedUserId=android.uid.phone` | Hidden IMEI/MEID reads |
| `android.permission.PACKAGE_USAGE_STATS` | 23 | App usage duration / launch counts | `cn/richinfo/dm/a/b.1.smali:284` |
| `android.permission.QUERY_ALL_PACKAGES` | 24 | Full installed-app list | `cn/richinfo/dm/a/b.1.smali:1397`, `r.smali:143` |
| `android.permission.ACCESS_WIFI_STATE` | 19 | Wi-Fi scan results/MAC/BSSID | `DmUtils.getMacAddress`, `getRouteMac` |
| `android.permission.BLUETOOTH` | 21 | Bluetooth state/device info | `DmykAbsTelephonyManager.getBluetoothInfo` |
| `android.permission.RECEIVE_BOOT_COMPLETED` | 18 | Boot autostart | `SimStateChangeReceiver` |
| `android.permission.SCHEDULE_EXACT_ALARM` | 25 | Precisely timed collection/upload | `BusinessUtils.setRetry` |
| `android.permission.FOREGROUND_SERVICE` | 26 | Resident service | `DMService` |
| `android.permission.USE_CREDENTIALS` (maxSdk=22) | 34 | Legacy account permission | No direct call seen |

The Manifest also declares a custom normal-level permission `com.dm.permission.THIRD_SEND` (protectionLevel=0x0, i.e. normal) and protects the exported component `cn.richinfo.dm.receiver.DMBroadCastReceiver` (`android:exported=true`) with it. Any third-party app need only declare that normal permission to send broadcasts such as `cn.richinfo.dmyk.action.THIRD_REQUEST` to this service and trigger the collection/upload flow.

---

## 3. Startup and scheduling chain (assembly level)

### 3.1 App entry: `DMApplication.onCreate → initialize → initSDK`

`smali_out/com/hihonor/regservice/DMApplication.smali:368` (`onCreate`):
```smali
invoke-super {p0}, Landroid/app/Application;->onCreate()V
invoke-static {p0}, Lcom/hihonor/regservice/DMApplication;->initialize()Z
```

`DMApplication.smali:264-355` (`initialize`):
```smali
const/4 v0, 0x1
invoke-static {p0, v0}, Lcom/hihonor/regservice/DmUtils;->isConnected(Landroid/content/Context;I)Z
move-result v1                         # v1 = whether Wi-Fi is connected
invoke-static {p0}, Lcom/dmyk/android/telephony/DmykAbsTelephonyManager;->getDefault(...)
invoke-virtual {v2}, ...->getNetCard()I
invoke-static {p0, v2}, Lcom/hihonor/regservice/DmUtils;->isTypeMobile(...)Z
move-result v2                         # v2 = whether on China Mobile network
...
if-nez v1, :cond_39
if-eqz v2, :cond_38
goto :goto_39
:cond_38
const/4 v0, 0x0                        # neither Wi-Fi nor China Mobile → delayed suicide after 120s
:cond_39
if-eqz v0, :cond_52
invoke-direct {p0}, Lcom/hihonor/regservice/DMApplication;->initSDK()V
```

`DMApplication.smali:125-240` (`initSDK`), three branches:
```smali
invoke-static {}, Lcom/hihonor/regservice/FlashlightController;->getDefault()...
invoke-virtual {v2, p0}, ...->init(Landroid/content/Context;)V
sget-boolean v2, Lcom/hihonor/regservice/DmUtils;->IS_TABLET:Z
if-eqz v2, :cond_2b
  invoke-static {}, Lcom/hihonor/regservice/MtUtils;->getInstance()...
  invoke-virtual {v1, p0}, Lcom/hihonor/regservice/MtUtils;->initMtHttp(...)V   # tablets take the HTTP MT channel
:cond_2b
sget-boolean v1, Lcom/hihonor/regservice/DmUtils;->IS_MULTI_TYPE_DEVICE:Z
if-eqz v1, :cond_33
  invoke-static {p0}, Lcom/hihonor/regservice/DmUtils;->initDmApplication(...)V # watches/tablets take MTSdk
  return-void
:cond_33
invoke-static {p0}, Lcn/richinfo/dm/DMSDK;->init(Landroid/app/Application;)V   # main phone path
invoke-static {p0, v1, v2}, Lcn/richinfo/dm/util/SPUtils;->savePreInstallReportTime(...)V
const/4 v1, 0x0
invoke-static {v1}, Lcn/richinfo/dm/DMSDK;->setReportApp(Z)V   # app collection off (default)
invoke-static {v1}, Lcn/richinfo/dm/DMSDK;->setServiceKeepAlive(Z)V
invoke-static {v0}, Lcn/richinfo/dm/DMSDK;->setHWSdk(Z)V
invoke-static {v1}, Lcn/richinfo/dm/DMSDK;->setKeepSecret(Z)V
```

Key fact: on the ordinary phone path, `DMSDK.setReportApp(false)` actively turns off "app-usage information collection", but `DMSDK.isCollectPreinstall()` stays at its default `true`, `DMSDK.isDynamicReport()` stays at its default `true`, and `DMSDK.getAllowedReportLog()` stays at its default `true`. Preinstalled-app collection, dynamic package download, and log upload therefore all remain enabled.

### 3.2 `DmUtils.initDmApplication` leaks IMEI1/IMEI2/IMSI to MTSdk (F-02)

`smali_out/com/hihonor/regservice/DmUtils.smali:3603-3669`:
```smali
invoke-static {p0}, Lcom/dmyk/android/telephony/DmykAbsTelephonyManager;->getDefault(...)
invoke-virtual {v0, v2}, ...->getGsmDeviceId(I)Ljava/lang/String;    # slot 0 → IMEI1
invoke-static {p0}, ...->getDefault(...)
invoke-virtual {v3, v1}, ...->getGsmDeviceId(I)Ljava/lang/String;    # slot 1 → IMEI2
invoke-static {v2, p0}, Lcom/hihonor/regservice/DmUtils;->getSubscriberId(ILandroid/content/Context;)Ljava/lang/String; # IMSI1
const-string v3, "M100000748"
invoke-static {p0, v0, v1, v2, v3}, Lcn/richinfo/mt/MTSdk;->init(...)V
```

`MTSdk.smali:66-135` writes the three permanent identifiers straight into SharedPreferences:
```smali
invoke-static {p0, p1}, Lcn/richinfo/mt/util/SPUtil;->saveImei(...)V      # IMEI1
invoke-static {p0, p2}, Lcn/richinfo/mt/util/SPUtil;->saveImei2(...)V     # IMEI2
invoke-static {p0, p4}, Lcn/richinfo/mt/util/SPUtil;->saveAppId(...)V     # "M100000748"
invoke-static {p0, p3}, Lcn/richinfo/mt/util/SPUtil;->saveImsi(...)V      # IMSI1
invoke-static {}, Lcn/richinfo/mt/util/LogToFile;->init()V
new-instance p1, Landroid/content/Intent;  # startService(MTService)
```

### 3.3 `DMSDK.init → DMService` scheduling center

`cn/richinfo/dm/DMSDK.java:80`: `application2.startService(new Intent(application2, DMService.class))`.
`smali_out/cn/richinfo/dm/service/DMService.smali:1029` `onCreate`: `invoke-direct {p0}, ...->e()V` (register dynamic broadcasts) → `LogToFile2.init` → `invoke-direct {p0}, ...->c()V` (load the dynamic package, or `DMController.getInstance(this)`).

`DMService.smali:1097` `onStartCommand` → `a(Intent)` → `b(Intent)`, dispatching 13 types of collection task by action (`DMService.java:130-176`):

| action | DMController method | Collector |
|---|---|---|
| `com.dmyk.android.telephony.action.SIM_STATE_CHANGED` | `onSimStateChange` | `z.a(ctx).a(new s(this))` → config query + self-registration |
| `cn.richinfo.dmyk.action.HEARTBEAT` | `onHeartbeat` | `C0029k` (heartbeat, collects 60+ fields) |
| `cn.richinfo.dmyk.action.APPINFO` | `onAppReport` | `C0020b` (app list + usage duration + per-UID traffic) |
| `android.dmyk.action.ACTION_NETWORK_COLLECT` | `onNetworkCollect` | `C0034p` (network collection, incl. SSID/BSSID/base station) |
| `android.dmyk.action.BATTERY_CHARGE_STATE_CHANGE` | `onBatteryChange` | `C0022d` (charging state/battery/temperature) |
| `android.dmyk.action.BLUETOOTH_CONNECTIVITY_CHANGE` | `onBluetoothChange` | `C0024f` (Bluetooth device MAC/name/UUID) |
| `cn.richinfo.dmyk.action.THIRD_REQUEST` | `onThirdRequest` | `D.a(intent)` (photo/self-registration third-party requests, decrypts `phoneNumber`) |
| `cn.richinfo.dmyk.action.SNAPSHOT_RETRY` | `onSnapshotRetry` | `C0034p`/`D` (snapshot collection) |

The broadcast entry `cn/richinfo/dm/receiver/DMBroadCastReceiver.smali` `onReceive` converts the intent directly into `DMService` and calls `startService`. In the Manifest this receiver has `android:exported=true`, protected by `com.dm.permission.THIRD_SEND` (normal level).

---

## 4. Privacy collection points, item by item at assembly level

### 4.1 Device unique identifiers IMEI / MEID / SN (F-02)

(1) `smali_out/com/dmyk/android/telephony/DmykAbsTelephonyManager.smali:1356-1379` — `getGsmDeviceId(I)`:
```smali
1356: .method public getGsmDeviceId(I)Ljava/lang/String;
1360:   invoke-direct {p0, p1}, ...->isInvalidPhoneId(I)Z
1364:   if-eqz v0, :cond_8
1366:   const/4 p0, 0x0
1368:   return-object p0
1372:   :cond_8
1372:   iget-object p0, p0, ...->mTelephonyManager:Landroid/telephony/TelephonyManager;
1374:   invoke-virtual {p0, p1}, Landroid/telephony/TelephonyManager;->getImei(I)Ljava/lang/String;
1376:   move-result-object p0
1378:   return-object p0
```
(2) `smali_out/com/hihonor/regservice/MtUtils.smali:1271` — `getSn()` calls `TelephonyManager.getDeviceId()` directly:
```smali
1271: invoke-virtual {p0}, Landroid/telephony/TelephonyManager;->getDeviceId()Ljava/lang/String;
```
(3) `smali_out/cn/richinfo/dm/util/MobileUtil.smali:718` — `getDeviceID()` likewise calls `getDeviceId()`, and is folded into the `verify` field by `VerifyUtil.getImei`; `cn/richinfo/mt/util/MobileUtil.smali:208` is the same.
(4) `smali_out/com/dmyk/android/telephony/DmykAbsTelephonyManager.smali:895,908` — the CDMA branch calls `HwTelephonyManager.getMeid(0/1)`:
```smali
895: invoke-virtual {v0, v1}, Lcom/hihonor/android/telephony/HwTelephonyManager;->getMeid(I)Ljava/lang/String;
```

Call scope: `DMDeviceInfoCollection.imei1/imei2` is called repeatedly by `bean/e.java` (heartbeat), `bean/RegisterInfo.java` (self-registration), `bean/l.java` (snapshot), `cn/richinfo/dm/a/Q.java:101` (Wi-Fi list), `cn/richinfo/dm/a/C0022d.java:85` (charging), `cn/richinfo/dm/a/C0024f.java:80` (Bluetooth), `cn/richinfo/dm/a/r.java:105` (preinstalled apps), `cn/richinfo/dm/a/O.java:165` (update check), and `BusinessUtils.getUrlParamsV1/V2` (the `imei=` parameter on every upload URL). IMEI is the mandatory primary key of every network request.

### 4.2 IMSI / ICCID / SIM serial number (F-02)

(1) `smali_out/com/hihonor/regservice/DmUtils.smali:3121-3247` — `getSubscriberId(ILandroid/content/Context;)`:
```smali
3121: .method public static getSubscriberId(ILandroid/content/Context;)Ljava/lang/String;
3126:   if-nez p1, :cond_b
3133:   invoke-static {p0, p1}, ...->isInvalidPhoneId(...)Z
3138:   invoke-static {p0}, ...->getSubIdBySlotId(I)I
3143:   invoke-static {p0}, ...SubscriptionManagerEx;->isValidSubscriptionId(I)Z
3189:   invoke-static {p1, p0}, ...TelephonyManagerEx;->getSubscriberId(...)Ljava/lang/String;
3192:   invoke-static {p0}, ...->getSimType(Ljava/lang/String;)I
3195:   const/4 v2, 0x1
3196:   if-ne p1, v2, :cond_45
3198:     const-string p0, "460111111111111"   # China Unicom IMSI replaced with a fake value
3202:   :cond_45
3204:   const/4 v2, 0x3
3205:   if-ne p1, v2, :cond_4b
3207:     const-string p0, "460222222222222"   # China Telecom IMSI replaced with a fake value
3210:   :cond_4b
3212:   const/4 v2, 0x2
3213:   if-ne p1, v2, :cond_4f
3215:     return-object p0                     # China Mobile IMSI returned as-is (real value)
```
**Determination**: for China Mobile SIMs (MCC/MNC 46000/46002/46007/46008) the real IMSI is returned; for Unicom/Telecom a fixed placeholder is returned. This is not "not collecting IMSI" — the real IMSI is retained only for its own carrier's network, used by `DmykAbsTelephonyManager.getMobileTotalBytes` to query per-SIM traffic for that IMSI via `NetworkTemplateEx.buildTemplateMobileAll(subscriberId)`.

(2) `smali_out/com/dmyk/android/telephony/DmykAbsTelephonyManager.smali:1381-1505` — `getIccId(I)`:
```smali
1449: invoke-static {v3, v0}, ...TelephonyManagerEx;->getSubscriberId(...)Ljava/lang/String;
1454: invoke-static {v0}, ...->getSimType(Ljava/lang/String;)I
1461: invoke-static {p0}, ...MSimTelephonyManager;->from(Landroid/content/Context;)...
1465: invoke-virtual {p0, p1}, ...MSimTelephonyManager;->getSimSerialNumber(I)Ljava/lang/String;
1470: invoke-virtual {p0}, Ljava/lang/String;->length()I
1474: const/16 v3, 0x14                      # length must be 20 digits
1481: const/4 p1, 0x2
1483: if-ne v0, p1, :cond_54
1485:   return-object p0                      # China Mobile ICCID returned in full
1488: const/4 p1, 0x0
1490: if-ne v0, p1, :cond_6d                 # Unicom: first 11 digits + "XXXXXXXXX"
```
(3) `smali_out/cn/richinfo/dm/util/VerifyUtil.smali:583-620` — `getSimSerialNumber()`:
```smali
605: invoke-virtual {p0}, Landroid/telephony/TelephonyManager;->getSimSerialNumber()Ljava/lang/String;
```
When `Build.VERSION.SDK_INT >= 29`, `VerifyUtil.getVerifyInfo` skips IMEI/IMSI/SIM serial (replacing them with `unKnown`), but neither `DmUtils.getSubscriberId` nor `DmykAbsTelephonyManager.getIccId` has any SDK-version gate; on Android 10+, holding `READ_PRIVILEGED_PHONE_STATE` (system UID) suffices to read the real IMSI/ICCID.

### 4.3 Phone number MSISDN (F-07)

`smali_out/com/hihonor/regservice/DmUtils.smali:2473-2579` — `getPhoneNumber(ILandroid/content/Context;)`:
```smali
2473: .method public static getPhoneNumber(ILandroid/content/Context;)Ljava/lang/String;
2499:   invoke-static {p0, p1}, ...->getSubscriberId(...)Z   # only China Mobile cards continue
2503:   invoke-static {p1}, ...->getSimType(...)I
2507:   const/4 v2, 0x2
2508:   if-eq p1, v2, :cond_1a
2515:   invoke-static {}, ...HwTelephonyManager;->getDefault()...
2519:   invoke-virtual {p1, p0}, ...HwTelephonyManager;->getLine1NumberFromImpu(I)Ljava/lang/String;
2531:   invoke-static {v1}, ...TextUtils;->isEmpty(...)Z
2540:   invoke-static {v1}, Landroid/telephony/PhoneNumberUtils;->stripSeparators(Ljava/lang/CharSequence;)Ljava/lang/String;
2545:   const/16 v0, 0xb                        # keep the last 11 digits
2552:   invoke-virtual {p0, p1, v0}, Ljava/lang/String;->substring(II)Ljava/lang/String;
```
The phone number enters `phoneNumber1`/`phoneNumber2` in `bean/e.java` (heartbeat), `bean/RegisterInfo.java` (self-registration), `bean/l.java` (snapshot), and `MtUtils.getPhoneNumber()` (IDeviceForMt upload). In the Manifest, `permission_reason_phone` declares only "used to obtain SIM-card information and network connection status"; it does not declare phone-number collection.

### 4.4 App-usage behavior and the full installed-app list (F-03 / core over-collection evidence)

(1) `smali_out/cn/richinfo/dm/a/b.1.smali:217-737` — updating app-usage information:
```smali
276: invoke-virtual {v0, v7}, Landroid/content/Context;->getSystemService(Ljava/lang/String;)Ljava/lang/Object;  # "usagestats"
284: invoke-virtual {v0, v7, v8, v2, v3}, Landroid/app/usage/UsageStatsManager;->queryAndAggregateUsageStats(JJ)Ljava/util/Map;
288: move-result-object v0                  # all app-usage statistics from 0L to the current time
368: const-string v15, "mLaunchCount"
371: invoke-virtual {v14, v15}, Ljava/lang/Class;->getDeclaredField(Ljava/lang/String;)Ljava/lang/reflect/Field;  # reflectively read the hidden field
```
(2) `smali_out/cn/richinfo/dm/a/b.1.smali:1377-1481` — `l()` reads all installed apps:
```smali
1397: invoke-virtual {p0, v0}, Landroid/content/pm/PackageManager;->getInstalledPackages(I)Ljava/util/List;
       # v0 = 0x2005 = GET_ACTIVITIES(1)|GET_GIDS(4)|GET_LIBRARIES(1024)|GET_DISABLED_COMPONENTS(8192)
1446: iget v5, v4, Landroid/content/pm/ApplicationInfo;->uid:I
1450: iget-object v5, v2, Landroid/content/pm/PackageInfo;->packageName:Ljava/lang/String;
1455: invoke-virtual {v4, p0}, Landroid/content/pm/ApplicationInfo;->loadLabel(...)Ljava/lang/CharSequence;  # app name
1462: iget v2, v2, Landroid/content/pm/ApplicationInfo;->flags:I
```
(3) `smali_out/cn/richinfo/dm/a/b.1.smali:737-1100` — per-UID Wi-Fi (1) and mobile (0) traffic queries:
```smali
757:  invoke-virtual {v0, v1}, PackageManager;->getInstalledPackages(I)Ljava/util/List;  # 0x2005
804:  invoke-virtual {v1, v3}, Context;->getSystemService("netstats")...
892:  invoke-virtual/range {v3 .. v10}, NetworkStatsManager;->queryDetailsForUid(ILjava/lang/String;JJI)Landroid/app/usage/NetworkStats;  # networkType=1 (WIFI)
920:  invoke-virtual/range {v3 .. v10}, NetworkStatsManager;->queryDetailsForUid(ILjava/lang/String;JJI)Landroid/app/usage/NetworkStats;  # networkType=0 (MOBILE)
```
(4) `smali_out/cn/richinfo/mt/util/DataCollectBusiness.smali:527,818` — a second app-usage collection in the MT channel:
```smali
527: invoke-virtual {v0, v1, v2, v3, v4}, UsageStatsManager;->queryAndAggregateUsageStats(JJ)Ljava/util/Map;
818: invoke-virtual {v0, v6}, Ljava/lang/Class;->getDeclaredField("mLaunchCount")...
```
(5) `smali_out/cn/richinfo/dm/a/r.smali:130-330` — full preinstalled-app collection:
```smali
143: invoke-virtual {v2, v3}, PackageManager;->getInstalledPackages(I)Ljava/util/List;  # flags=0
222: invoke-virtual {v9, v2}, ApplicationInfo;->loadLabel(...)Ljava/lang/CharSequence;
261: iget-wide v10, v7, PackageInfo;->firstInstallTime:J
303: invoke-static {v2, v9}, Lcn/richinfo/dm/util/SignUtil;->getSignMD5(...)Ljava/lang/String;
```
`smali_out/cn/richinfo/dm/util/SignUtil.smali:159`:
```smali
159: invoke-virtual {p0, p1, v0}, PackageManager;->getPackageInfo(Ljava/lang/String;I)Landroid/content/pm/PackageInfo;  # flags=64 = GET_SIGNATURES
```

**Over-collection determination**: although `DMApplication.initSDK` calls `DMSDK.setReportApp(false)`, the preinstalled-app collection in `cn/richinfo/dm/a/r.java` is controlled by `DMSDK.isCollectPreinstall()` (default `true`) and `SPUtils.getPreInstallReportSwitch()`, and is **not affected by setReportApp**. The code collects the name, package name, version name, first-install time, signature MD5, and flags of **every installed app** on the device and uploads them with `imei1`/`imei2` to `/preInstalledApp?`. Neither the Manifest permission explanations nor the built-in carrier-service declaration mentions collection of "app list, app-usage duration, per-app traffic".

(6) Default-allow logic, `cn/richinfo/dm/util/BusinessUtils.java:148-150`:
```java
public static boolean ifCollect(JSONObject jSONObject, String str) {
    return "Y".equalsIgnoreCase((jSONObject == null || !jSONObject.has(str)) ? "Y" : jSONObject.getString(str));
}
```
**Key finding**: when the server has not yet pushed a config, or the config lacks a given field, the default return is `true` (collect). That is, "no config = collect everything", not "no config = collect nothing". `configCheck` returns `null` only when `isOpen` is explicitly off (`BusinessUtils.smali:491-555`).

### 4.5 MAC address, router BSSID, Bluetooth and Wi-Fi lists (F-05)

(1) `smali_out/com/hihonor/regservice/DmUtils.smali:2007-2147` — `getMacAddress()` reflectively calls a hidden API:
```smali
2049: invoke-static {v3}, Ljava/lang/Class;->forName("android.net.wifi.WifiManager")...
2053: const-string v4, "getFactoryMacAddresses"
2058: invoke-virtual {v3, v4, v6}, Ljava/lang/Class;->getDeclaredMethod(...)Ljava/lang/reflect/Method;
2062: invoke-virtual {v3, v4}, Ljava/lang/reflect/Method;->setAccessible(Z)V
2068: invoke-virtual {v3, p0, v4}, Ljava/lang/reflect/Method;->invoke(...)Ljava/lang/Object;
```
The precondition `hasMobileSim()` lets only China Mobile SIMs through (`DmUtils.smali:3561-3603`). This bypasses Android 10+ MAC randomization/permission restrictions and reads the **factory globally-unique MAC** directly.

(2) `smali_out/cn/richinfo/dm/util/MobileUtil.smali:819` — fallback MAC read path:
```smali
819: invoke-virtual {v0, v1}, Ljava/lang/Runtime;->exec(Ljava/lang/String;)Ljava/lang/Process;
     # v1 = "cat /sys/class/net/wlan0/address "
```
(3) `smali_out/com/hihonor/regservice/DmUtils.smali:2810-2854` — `getRouteMac()` reads the router BSSID:
```smali
2830: invoke-virtual {p0}, Landroid/net/wifi/WifiManager;->getConnectionInfo()Landroid/net/wifi/WifiInfo;
2839: invoke-virtual {p0}, Landroid/net/wifi/WifiInfo;->getBSSID()Ljava/lang/String;
2846: invoke-virtual {p0}, Landroid/net/wifi/WifiInfo;->getBSSID()Ljava/lang/String;
```
The BSSID is used by `cn/richinfo/dm/a/K.java:511-683` `f()` to query/cache the router's public IP (`https://a.fxltsbl.com/getIpAddr`), and is AES-encrypted into the `cn/richinfo/dm/bean/n` time-sliced traffic table for upload.

(4) `smali_out/cn/richinfo/dm/a/Q.smali:102-288` — `f()` assembles the surrounding Wi-Fi list:
```smali
118: invoke-static {v0}, ...DMDeviceInfoCollection;->getWifiList(...)Ljava/util/ArrayList;
160: const-string v5, "bssid"    /  "ssid"  /  "rssi"
```
The upload payload (`Q.java:422-465`) contains `imei1`/`imei2` + `wifiListArray` (BSSID/SSID/RSSI of all nearby APs) sent to `/wifiInfo?`. Such data enables Wi-Fi positioning trilateration, far beyond what "carrier registration" requires.

(5) `smali_out/com/dmyk/android/telephony/DmykAbsTelephonyManager.smali:198-203`:
```smali
198: invoke-static {}, Landroid/bluetooth/BluetoothAdapter;->getDefaultAdapter()...
203: invoke-virtual {p0}, Landroid/bluetooth/BluetoothAdapter;->isEnabled()Z
```
`getBluetoothInfo()` (a Java-layer stub returning null) and `getBluetoothMac()` (returns null) produce no data in the current version; but the `C0024f` Bluetooth collection framework and the `/bluetooth?func=tsdk:postBluetoothInfo` upload channel exist in full and can be activated by the dynamic package `patch.jar`.

### 4.6 Location and base-station information (F-06)

(1) `smali_out/com/hihonor/regservice/DmUtils.smali:1354-1658` — `getCellInfo(Context, int)`:
```smali
1354: .method public static getCellInfo(...)
1360: const-string v1, "android.permission.ACCESS_FINE_LOCATION"
1362: invoke-virtual {p0, v1}, Landroid/content/Context;->checkSelfPermission(Ljava/lang/String;)I
1366: if-eqz v1, :cond_14
1368:   const-string p0, "DmUtils"
1370:   const-string p1, "getCellInfo no Permission"
1372:   invoke-static {p0, p1}, ...Log;->e(...)V
1374:   return-object v0
1398: invoke-static {p0, p1}, ...TelephonyManagerEx;->getSubscriberId(...)Ljava/lang/String;
1413: invoke-virtual {p0}, Landroid/telephony/TelephonyManager;->getAllCellInfo()Ljava/util/List;
1426: invoke-virtual {p0}, Landroid/telephony/TelephonyManager;->getNetworkOperator()Ljava/lang/String;
```
It then loops over `CellIdentityLte` (`getEarfcn`, `getBandwidth`, `getRsrp`, `getRssnr`, `getRsrq`) and `CellIdentityNr` (`getNrarfcn`, `getBands`, `getSsRsrp`, `getSsSinr`, `getSsRsrq`), assembling them into `DmykAbsTelephonyManager.CellInfo`, uploaded via `cn/richinfo/dm/bean/g.java` (network collection) and `bean/n`.

(2) `smali_out/com/dmyk/android/telephony/DmykAbsTelephonyManager.smali:317-328` — GPS switch-state query:
```smali
317: const-class v0, Landroid/location/LocationManager;
323: check-cast p0, Landroid/location/LocationManager;
328: invoke-virtual {p0, v0}, ...LocationManager;->isProviderEnabled("gps")Z
```
Used for the `getSwitchState(SWITCH_GPS=3)` remote-control switch upload, not for reading location coordinates.

(3) Real GPS coordinates: **no** `getLastKnownLocation` / `requestLocationUpdates` call was found. `DmykAbsTelephonyManager.getLocationMsg()` (`smali:1788-1832`) and `DeviceInfoManager.getLocation()` both return hardcoded `(0.0, 0.0, -1/0)`, only logging, never uploading real coordinates. Base-station CellID/LAC/signal strength falls under the carrier-service declaration's explicit "approximate location information (including base-station ID)".

### 4.7 Sensors, storage, system-property fingerprint (F-07)

`cn/richinfo/dm/util/VerifyUtil.getVerifyInfo()` builds the device fingerprint string `verify`, containing: `IMEI`, `IMSI`, `MAC`, `brand`, `model`, `version`, `totalRam`, `SDFreeSpace`, `cpu`, `screen` resolution, `SimSerialNumber`, `romSpace`, `battery`, and `getSensor()` (iterating the `k.a()` mapping table, calling `SensorManager.getDefaultSensor()` for each to detect the presence of accelerometer/gyroscope/barometer/light etc. sensors, encoded as `Y/N`). This is uploaded by `bean/e.java` (heartbeat) and `bean/RegisterInfo.java` (self-registration); when `Build.VERSION.SDK_INT >= 29` the IMEI/IMSI/SIM-serial parts are replaced with `unKnown`, but the rest of the fingerprint is collected as usual.

The `DmUtils.smali:161-307` static constructor reads `SystemPropertiesEx.get("msc.config.opta")`, `"msc.config.optb"`, `"ro.build.hide"`, `"ro.build.characteristics"`, `"ro.config.product_version_pre"`, `"ro.config.cpu_info_display"`, `"msc.config.volte_on"`; `DmUtils.getCPUModel()` reads `/proc/cpuinfo`; `BusinessUtils` reads `/proc/meminfo`. When the sensitive flag `ro.build.hide=true`, some fields are replaced with `secretCpu`/`secretVer`/`secretModel`/`secretName`, but that switch is controlled by a system property and does not represent user authorization.

---

## 5. Upload chain and encryption (assembly level)

### 5.1 Network endpoints

`smali_out/cn/richinfo/dm/net/UrlConstant.smali` and `cn/richinfo/dm/constance/PublicConstance.smali`:

| Endpoint constant | Path | Payload |
|---|---|---|
| `URL_ACCEPT` | `/accept` | Base address for all uploads |
| `URL_CONFIG` | `/TerminalConfigService/terminalConf?func=tsdk:termimalfullconfig` | Pulls collection switches/periods/whitelists/dynamic-package switch/BaseURL |
| `URL_REGISTER_MSG_REPORT` | `/sdkService?func=tsdk:postreglog` | `RegisterInfo` (60+ fields incl. IMEI/IMSI/ICCID/phone number/MAC/base station) |
| `URL_HEARTBEAT_MSG_REPORT` | `/sdkService?func=tsdk:posthblog` | `bean/e` (60+ fields, as above) |
| `URL_APP_MSG_REPORT` | `/sdkService?func=tsdk:postapplylog` | App list + launch counts + foreground duration + per-UID traffic |
| `URL_MSG_PRE_INSTALL` | `/preInstalledApp?` | Full app name/package/version/first-install time/signature MD5/flags |
| `URL_WIFI_LIST_REPORT` | `/wifiInfo?` | Nearby AP BSSID/SSID/RSSI + IMEI1/2 |
| `URL_NETWORK_MSG_REPORT` | `/network?` | SSID/BSSID/IMSI/ICCID/CellID/LAC/4G-5G signal |
| `URL_BLUETOOTH_MSG_REPORT` | `/bluetooth?func=tsdk:postBluetoothInfo` | Bluetooth device MAC/name/UUID + IMEI1/2 |
| `URL_BATTERY_MSG_REPORT` | `/batteryCharging?` | Charging state/battery/temperature + IMEI1/2 |
| `URL_TIMEREALATEDTRAFFICE_MSG_REPORT` | `/flowCollectService?func=tsdk:flowcollect` | Time-sliced traffic + AES(IMSI/ICCID) + LAC/CellID + AES(BSSID) |
| `URL_SNAPSHOT_MSG_REPORT_RELEASE` | `https://auc.fxltsbl.com/AuthCenter/datareport?func=tsdk:photoReg` | `bean/l` snapshot (40 fields incl. phone number) |
| `URL_IP_GET` | `https://a.fxltsbl.com/getIpAddr` | Looks up public IP from router BSSID |
| `URL_QUERY_SDK_UPDATE` | `TerminalConfigService/terminalConf?func=tsdk:checkupdate` | Dynamic-package version check |
| `URL_LOG_FILE_REPORT` / `URL_LOG_DIAGNOSIS_REPORT` | `/logReport?` / `/errorDiagnosis?` | Runtime log upload |

`MtUtils.MT_HTTP_URL = "https://a.fxltsbl.com/"` (tablet/watch HTTP channel); Californium/LwM2M assets remain in the package but the current DEX does not enable CoAP upload.

### 5.2 Encryption and URL signing (E-05 / E-06 / F-08)

`smali_out/cn/richinfo/dm/util/AesUtil.java`:
```java
static { System.loadLibrary("aes-jni"); }
public String aesEncrypt(String str) {
    String strKeyFromJNI = keyFromJNI();
    return encodeAES(str, strKeyFromJNI);   // AES/ECB/PKCS5Padding, key=MD5(keyFromJNI)
}
```

ARM64 disassembly of `lib/arm64-v8a/libaes-jni.so` (`objdump -d`):
```asm
000000000000053c <Java_cn_richinfo_dm_util_AesUtil_keyFromJNI>:
 53c: stp x29, x30, [sp, #-16]!
 540: mov x29, sp
 544: sub sp, sp, #0x20
 548: adrp x8, 0
 54c: add x8, x8, #0x588           ; .rodata hardcoded-key offset
 550: stur x0, [x29, #-8]
 558: ldur x0, [x29, #-8]
 560: ldr x0, [x0]                 ; JNIEnv*
 564: ldr x0, [x0, #1336]          ; (*JNIEnv)->NewStringUTF
 574: ldr x8, [sp, #8]
 578: blr x8                       ; return NewStringUTF("134e3265829ff82daf16e7b740a600b5")
 584: ret
```
Corresponding `.rodata@0x588`: `134e3265829ff82daf16e7b740a600b5` (32-byte ASCII); `libmt-jni.so` ARM64 `.rodata@0x550`: `564e3459679cc85fgh13e7b889o125u7`. The actual AES key is the 16 bytes of `MD5(the above string)`.

`EncryptJsonRequest.getEncryptJsonRequest()` runs `AesUtil.getInstance().aesEncrypt(str2)` on a non-empty JSON body; `BusinessUtils.getUrlParamsV1/V2` appends `&imei=<IMEI1>&appkey=A100008208&timestr=<ts>&token=MD5(IMEI1 + last8(ts))` to the URL. Encryption covers only the payload body; the IMEI and time signature in the URL are visible in plaintext; and the key is hardcoded in the .so's `.rodata`, extractable statically.

### 5.3 Dynamic push and hot loading (risk of an expanding privacy boundary)

`cn/richinfo/dm/a/O.java` supports obtaining `filePath`/`md5` from the server's `/TerminalConfigService/terminalConf?func=tsdk:checkupdate`, downloading `patch.jar` to `filesDir/dynamic/patch.jar`; `DMService.b()` loads `cn.richinfo.dmpatch.business.DMController` via `DexClassLoader` and replaces `DMFuncImpl`. At the same time, `cn/richinfo/dm/a/z.java:e()` lets the server push a `baseUrl` to switch the upload address dynamically, and `f()` lets the server toggle collection of `appInfo`/`wifi`/`bluetooth`/`preInstalledApp`/`photoReg`/`network` item by item. This means **static analysis can only prove the collection capability inside the current APK; the actual collection scope can be arbitrarily expanded or redirected by the server at runtime**.

---

## 6. Built-in privacy declaration vs. actual behavior (F-07 core conclusion)

`resources.arsc` string-pool indices 426/430 (Simplified-Chinese `operators_statement_content_new` / `operators_statement_services`), translated:

> "To provide better service, your device may, via Wi-Fi, mobile data network, or free SMS, read and periodically send to the telecom carrier your device version information, device identifiers (including IMEI, MAC address, MEID, eUICC ID), carrier information (including IMSI, MSISDN, ICCID, phone number), network information (including IP address), and approximate location information (including base-station ID). The telecom carrier undertakes to analyze the relevant information only to improve service quality and provide customized services or technology, and not to disclose it externally in any form that could identify you personally."
> "Used to obtain base-station information as required by the carrier" / "Used to obtain SIM-card information and network connection status" / "Carrier service statement".

Manifest permission-explanation strings: `permission_reason_phone` = "used to obtain SIM-card information and network connection status"; `permission_reason_location` = "used to obtain base-station information as required by the carrier".

| Collected item | Covered by declaration | Actual code | Determination |
|---|---|---|---|
| IMEI / MEID / MAC | Yes | Collected in full, repeatedly, including factory-MAC reflection | Declared, but permanent strong identifiers, uploaded frequently |
| IMSI / ICCID / phone number | Yes | Real values for China Mobile cards, placeholders otherwise; `getLine1NumberFromImpu` | Declared |
| Base-station ID / signal strength | Yes | `getAllCellInfo` parses all 4G/5G fields | Declared |
| Surrounding Wi-Fi list (SSID/BSSID/RSSI) | **No** | `Q.smali:102-288` → `/wifiInfo?` | **Undeclared collection** |
| Router BSSID / public IP | **No** (only a vague "IP address") | `DmUtils.getRouteMac` + `/getIpAddr` | **Not clearly declared** |
| Full installed-app list + signature MD5 + first-install time | **No** | `r.smali:143` + `SignUtil.smali:159` → `/preInstalledApp?` | **Undeclared collection** |
| App-usage duration / launch counts / per-UID traffic | **No** | `b.1.smali:284,371,892,920`, `DataCollectBusiness.smali:527` | **Undeclared collection** |
| Sensor presence / screen resolution / CPU / storage fingerprint | **No** | `VerifyUtil.getVerifyInfo` → `verify` field | **Undeclared extra device fingerprint** |
| Charging state / battery / temperature / 5G-messaging switch / VoNR switch | **No** | `bean/e.java` heartbeat, 60+ fields | **Undeclared collection** |
| Bluetooth device MAC/name/UUID upload channel | **No** | `C0024f` + `bean/c.java` (currently a stub returning null, dynamically activatable) | **Reserved undeclared channel** |
| Server-pushed BaseURL / dynamically loaded `patch.jar` | **No** | `z.java:e()`, `O.java`, `DMService.b()` | **Privacy boundary not auditable** |

### Excessive-collection determination
1. **Violation of purpose limitation**: the declared purpose is "carrier service/registration/base-station information", yet the code collects the full app list, app-usage behavior, per-app traffic, sensor fingerprint, and surrounding Wi-Fi hotspots, none of which has any necessary connection to carrier registration.
2. **Collect-all by default rather than data minimization**: `BusinessUtils.ifCollect()` returns `true` by default when config is missing (`BusinessUtils.java:148-150`); `DMSDK.isCollectPreinstall()` defaults to `true`; whitelist switches such as `SPUtils.getAppReportSwitch()` must be explicitly turned off by the server before collection stops.
3. **Permissions mismatch the declaration**: the four high-risk permission classes `PACKAGE_USAGE_STATS`, `QUERY_ALL_PACKAGES`, `READ_PRIVILEGED_PHONE_STATE`, and `SCHEDULE_EXACT_ALARM` have no purpose explained in the service statement; `android:sharedUserId="android.uid.phone"` makes those privileged permissions usable under the platform signature.
4. **Excessive transmission surface for permanent identifiers**: IMEI1/IMEI2 appear in the plaintext query parameters of almost every upload URL, and `EncryptJsonRequest`'s AES key is hardcoded in the JNI `.rodata`, so the decryption barrier is extremely low.
5. **Dynamic code and config bypass static audit**: the server can push `patch.jar` via `checkupdate` (loaded by `DexClassLoader`) to replace `DMFuncImpl`, and can change the upload destination via `urlConfig`.

---

## 7. Data-flow diagram (Mermaid)

```mermaid
flowchart TD
    A["DMApplication.onCreate<br/>initialize → initSDK"] -->|Wi-Fi or China Mobile network| B["DMSDK.init / DmUtils.initDmApplication"]
    B --> C["DmUtils.getSubscriberId<br/>TelephonyManagerEx.getSubscriberId"]
    B --> D["DmykAbsTelephonyManager.getGsmDeviceId<br/>TelephonyManager.getImei(I)"]
    C --> E["MTSdk.init → SPUtil.saveImei/saveImsi"]
    D --> E
    B --> F["DMService.onCreate → DMController"]
    G["DMBroadCastReceiver (exported)<br/>13 actions"] --> F
    F --> H["Self-registration z/u → RegisterInfo<br/>IMEI/IMSI/ICCID/phone number/MAC/base station"]
    F --> I["Heartbeat C0029k → bean/e<br/>60+ fields"]
    F --> J["App collection b.1<br/>UsageStats + getInstalledPackages(0x2005) + queryDetailsForUid"]
    F --> K["Preinstalled apps r<br/>getInstalledPackages(0)+getSignatures"]
    F --> L["Wi-Fi Q<br/>BSSID/SSID/RSSI"]
    F --> M["Time-sliced traffic K<br/>getRouteMac → /getIpAddr"]
    F --> N["Network C0034p → bean/g<br/>getAllCellInfo + SSID/BSSID"]
    H & I & J & K & L & M & N --> O["BusinessUtils.getUrlParamsV1/V2<br/>plaintext imei + token"]
    O --> P["EncryptJsonRequest<br/>AES/ECB/PKCS5Padding, key=MD5(JNI)"]
    P --> Q["https://a.fxltsbl.com/accept/..."]
    Q --> R["Server can push baseUrl / patch.jar<br/>DexClassLoader dynamically replaces DMFuncImpl"]
```

---

## 8. Reproduction steps

```bash
APK=/storage/emulated/0/KB/03_Android_APK/com.huaqi.youshu/RegService_17.0.0.100.apk
WORK=/storage/emulated/0/KB/03_Android_APK/com.huaqi.youshu/work/regservice-privacy-audit
cd "$WORK"

# 1. Sample hash and structure
sha256sum "$APK"
unzip -l "$APK" | grep -E "classes.dex|AndroidManifest.xml|resources.arsc|lib/"

# 2. Manifest permissions and components
aapt dump xmltree "$APK" AndroidManifest.xml

# 3. DEX disassembly (apktool fails on the non-standard resources.arsc; use baksmali instead)
mkdir -p dex_out smali_out libs
unzip -o -q "$APK" classes.dex resources.arsc -d dex_out
baksmali d dex_out/classes.dex -o smali_out
jadx -q -d jadx_out "$APK"

# 4. Key assembly localization
grep -n "getImei(I)\|getSubscriberId(" smali_out/com/dmyk/android/telephony/DmykAbsTelephonyManager.smali
grep -n "TelephonyManagerEx;->getSubscriberId" smali_out/com/hihonor/regservice/DmUtils.smali
grep -n "getInstalledPackages\|queryAndAggregateUsageStats\|queryDetailsForUid" smali_out/cn/richinfo/dm/a/b.1.smali
grep -n "getInstalledPackages\|getSignMD5" smali_out/cn/richinfo/dm/a/r.smali
grep -n "getFactoryMacAddresses\|getBSSID\|getLine1NumberFromImpu" smali_out/com/hihonor/regservice/DmUtils.smali

# 5. Native-library key extraction
unzip -o -q "$APK" "lib/*" -d libs
aarch64-linux-gnu-objdump -d --no-show-raw-insn libs/lib/arm64-v8a/libaes-jni.so \
  | grep -A 20 "Java_cn_richinfo_dm_util_AesUtil_keyFromJNI"
aarch64-linux-gnu-objdump -s -j .rodata libs/lib/arm64-v8a/libaes-jni.so
aarch64-linux-gnu-objdump -s -j .rodata libs/lib/arm64-v8a/libmt-jni.so
```

---

## 9. Open issues and dynamic-verification boundaries

- This was offline static analysis. The source of the `phoneNumber` decrypted by `AesUtil.deCodeAES` in `D.java` for `DMBroadCastReceiver`'s `cn.richinfo.dmyk.action.THIRD_REQUEST` (the `info` extra) needs runtime packet capture / Frida hooking to verify whether it is injected by a third-party app.
- `DmykAbsTelephonyManager.getBluetoothInfo()` and `getWifiList()` are Java-layer stubs in the current APK (returning null); the real implementation may be pushed dynamically via `patch.jar` or depend on vendor hidden APIs. To confirm actual runtime collection, hook `DexClassLoader.loadClass` and `DMDeviceInfoCollection.getWifiList` on an authorized real device.
- The custom table structure of `resources.arsc` makes `apktool` unpacking fail; repackaging would require fixing the arsc first, or replacing only `classes.dex` and re-signing.
- The server-pushed `terminalConf` config decides the actually enabled collection subset; static evidence can only prove "collection capability is built in and fully on by default", not that a specific device at a specific moment definitely uploaded every field.

---

## 10. Appendix: tool versions and artifact paths

| Tool / artifact | Version / path |
|---|---|
| `baksmali` / `smali` | Debian apt package; DEX 039 disassembled into 1209 files |
| `jadx` | 1.5.7, `jadx_out/` (729 Java files) |
| `apktool` | 3.0.3-dirty (arsc parsing failed, no smali produced) |
| `aapt` | Android SDK build-tools, `aapt dump xmltree` / `dump badging` |
| `aarch64-linux-gnu-objdump` | binutils, ARM64 .text/.rodata disassembly |
| Unpacked artifacts | `work/regservice-privacy-audit/{dex_out,smali_out,jadx_out,libs}` |
| Case and scope | `work/regservice-privacy-audit/scope.md` |
| Routing artifacts | `work/master-route-20261230-005106/route-scope.md` |

---

# Device System-Package Disable Audit Checklist (PTP-AN70 / Android 17)

> Audit time: 2026-12-30 02:05 +08:00
> Connection: `adb -s 192.168.0.102:44519`
> Data sources: full `dumpsys package` (127287 lines) + `pm list packages` + `ps -A`
> Current state: 410 packages total = 300 system packages + 110 user packages; **40 disabled (all system packages)**, 0 user packages disabled
> This pass was static audit and classification only; **no package state was modified** — execution waits for your decision

## Classification criteria

- Safe to disable: not a framework/Provider/APEX module, no `PERSISTENT`, not required for boot/communication/unlock/security, no high-privilege shared UID such as `android.uid.system`, or a system app whose function is purely an optional value-added service; disabling loses only the corresponding extra feature (themes, quick apps, cloud drive, AI voice, etc.).
- Not recommended to disable: AOSP core framework/Providers/APEX modules, Modem/IMS/telephony stack, security/lockscreen/payment/account systems, system UI/launcher/settings, input-method framework, Google Play services and WebView, and the currently retained push/caller-ID/weather.
- All operations uniformly use the reversible `pm disable-user --user 0 <package>`, restored with `pm enable --user 0 <package>`; they affect only current user 0 and do not touch the system partition.

---

## A. Can be disabled further (recommended in batches, low risk, 28 total)

### A1. Recommended first: resident in background but not essential (10)

These packages currently have running processes; disabling them directly reduces background residency and privacy surface without affecting boot or calls:

| Package | Path | Running state | Effect of disabling |
|---|---|---|---|
| `com.hihonor.aipluginengine` | `/product_h/region_comm/china/app/AiPluginEngine` | RUN | AI plugin engine; voice/smart screen-recognition and other AI value-added features stop working |
| `com.hihonor.assistant` | `/system/app/HihonorAssistant` | --- | Honor Assistant / smart suggestions on the minus-one screen |
| `com.hihonor.magicvoice` | `/system/priv-app/MagicVoice` | RUN + BOOT | Voice assistant/wake word (not basic calling) |
| `com.hihonor.voiceengine` | `/product_h/region_comm/china/app/VoiceEngine` | RUN | Speech-recognition engine, paired with magicvoice |
| `com.hihonor.health` | `/product_h/region_comm/china/app/HnHealthApp` | RUN + BOOT | Health app, cloud sync with fitness/health |
| `com.hihonor.fitness.healthservice` | `/system/priv-app/HealthService` | BOOT | Health-data service |
| `com.hihonor.hncloud` | `/system/priv-app/HnCloud` | RUN + BOOT | Honor cloud sync (cloud service/cloud backup); no longer syncs once disabled |
| `com.hihonor.searchservice` | `/system/priv-app/SearchService` (`android.uid.system`) | RUN | Launcher search/content-recommendation service; local/online search weakens once disabled |
| `com.hihonor.search` | `/system/priv-app/HonorSearch` | RUN | Search entry point, paired with the above |
| `com.hihonor.quickengine` | `/system/priv-app/QuickAppEngine` | RUN + BOOT | Quick-app engine (some minus-one-screen/service cards depend on quick apps) |

### A2. Optional value-added services / recommendation or onboarding (12)

| Package | Path | Effect of disabling |
|---|---|---|
| `com.hihonor.appmarket` | `/system/priv-app/AppMarket` | App market no longer auto-updates/pushes (you already have F-Droid / MT etc.) |
| `com.hihonor.android.thememanager` | `/system/priv-app/HnThemeManager` | Theme/wallpaper store; has `ACCESS_ADSERVICES_AD_ID` ad ID enabled |
| `com.hihonor.android.upgradeguide` | `/system/priv-app/HnUpgradeGuide` | System-upgrade onboarding/recommendation popups (**does not affect OTA itself**) |
| `com.hihonor.hnstartupguide` | `/system/priv-app/HnStartupGuide` | Boot onboarding/beginner tutorial |
| `com.hihonor.hnstandby` | `/product_h/region_comm/china/app/HnStandby` | Standby suggestions/sleep-optimization recommendations |
| `com.hihonor.gameassistant` | `/system/priv-app/GameAssistant` | Game assistant/esports-mode floating window |
| `com.hihonor.game.kitserver` | `/system/app/GameKit` | Game service framework |
| `com.hihonor.quickgame` | `/system/app/QuickGame` | Quick-game mini-game entry |
| `com.hihonor.aod` | `/product_h/region_comm/china/app/HnAOD` | Always-on display AOD (disable to save power) |
| `com.hihonor.intelligentmessage` | `/system/app/HnIntelligentMessage` | Smart SMS recognition/marketing cards |
| `com.hihonor.calendar` | `/system/priv-app/Calendar` | System calendar app (Provider untouched; a third-party calendar can replace it) |
| `com.hihonor.android.instantonline` | `/system/app/HnInstantOnline` | Instant-use/instant-open service recommendations |

### A3. Multi-device collaboration / cross-device / IoT (4, disable if not using the ecosystem)

| Package | Path | Effect of disabling |
|---|---|---|
| `com.hihonor.synergy` | `/system/app/Synergy` (`android.uid.system`) | Multi-screen collaboration/super terminal, currently RUN |
| `com.hihonor.nearby` | `/system/app/HnNearby` | Nearby sharing / find-device proximity discovery, currently RUN |
| `com.hihonor.smartiot` | `/system/priv-app/SmartIot` | Smart Life/IoT device control |
| `com.hihonor.airlink` | `/system/app/HnAirlink` | Honer AirLink cross-device connection |

### A4. Entertainment / office built-in apps (2)

| Package | Path | Effect of disabling |
|---|---|---|
| `com.honor.reader` | `/product_h/region_comm/china/app/HonorReader` | Honor Reader |
| `com.honor.yoyocards` | `/system/priv-app/HnYOYOCards` | YOYO suggestion cards |

> There are also 2 resident AI-model process packages: `com.honor.aimm` (`PERSISTENT`, relatively large memory footprint) and `com.hihonor.brain` (already disabled). Because `com.honor.aimm` carries the PERSISTENT flag and is the model-management base, it goes into "evaluate with caution" below and is not recommended for the first round.

---

## B. Evaluate with caution (benefits and risks coexist; your decision, 12 total)

These packages are deeply coupled to specific features, or carry `PERSISTENT` / `BOOT_COMPLETED` / `android.uid.system`. **They are not absolutely impossible to disable, but I do not recommend batch-disabling them in the first round**:

| Package | Risk point | Notes |
|---|---|---|
| `com.honor.aimm` | `PERSISTENT` + BOOT | On-device AI model management (already has a `model_proc_0` process); disabling may affect voice/screen-recognition/Camera AI and may trigger system self-recovery |
| `com.hihonor.hiview` | `android.uid.system` + RUN | System crash-log/diagnostics base (note: different from the already-disabled `hiviewpush`); disabling prevents crash-log collection, and some OEM services depend on it |
| `com.hihonor.msdp` | `android.uid.system` + RUN | Multi-sensor fusion service (motion/step-count/posture); disabling may affect step counting/auto-rotate/raise-to-wake |
| `com.hihonor.dms` | `/system/priv-app/dms` + RUN | Device-management service, related to OTA/device certification; disabling may affect system updates |
| `com.hihonor.dmsdp` | `/system/app/HnDMSDP` | Device-management service extension; recommended to keep together with dms |
| `com.hihonor.detectrepair` | `android.uid.system` + RUN | Fault detection/self-repair, involved in system-stability maintenance |
| `com.hihonor.systemappsupdater` | `/system/priv-app/SystemAppsUpdater` | Independent update channel for system apps; disabling stops some system apps updating from the server (OTA still goes through system update) |
| `com.hihonor.hnpanpayservice` | `/product_h/app/HnPanPayService` | Wallet/payment service; disabling affects NFC transit/access cards/payment |
| `com.hihonor.findmydevice` | BOOT + location permission | Find-device (anti-theft); once disabled, a lost device cannot be located |
| `com.hihonor.parentcontrol` | BOOT + location permission | Parental controls/healthy phone use; disabling invalidates the related settings |
| `com.hihonor.newcall` | `/product_h/region_comm/china/app/NewCallSdk` | New-call/video-call SDK, related to VoLTE/VoNR value-added calling |
| `com.baidu.input_hihonor` | System input method (already disabled) | Already disabled via `pm disable-user` + input-method whitelist; may revive after reboot and needs re-checking |

---

## C. Absolutely not recommended to disable (system stability / security floor, 14 categories)

Disabling any of the following may cause **failure to boot, stuck boot animation, no signal, inability to call, inability to get online, inability to unlock, inability to install apps, or abnormal system settings**:

1. **AOSP framework and core Providers**: `android`, `android.ext.services`, `com.android.providers.settings`, `com.android.providers.telephony`, `com.android.providers.contacts`, `com.android.providers.media.module`, `com.android.providers.downloads`, `com.android.externalstorage`, `com.android.documentsui`, `com.android.permissioncontroller`, `com.android.packageinstaller`, `com.android.intentresolver`, `com.android.credentialmanager`, `com.android.keychain`, `com.android.vending`, `com.android.shell`
2. **System UI / launcher / settings / input-method framework**: `com.android.systemui`, `com.hihonor.android.launcher`, `com.android.settings`, `com.hihonor.systemmanager`, `com.hihonor.systemserver`, `com.hihonor.controlcenter`, `com.hihonor.desktop.systemui`, `com.yuyan.pinyin.offline.release` (your input method)
3. **Telephony / network stack**: `com.android.phone`, `com.android.incallui`, `com.android.server.telecom`, `com.android.networkstack`, `com.android.networkstack.tethering`, `com.android.carrierconfig`, `com.android.cellbroadcastservice`, `com.android.cellbroadcastreceiver.module`, `com.android.mms.service`, `com.hihonor.mms`, `com.hihonor.id`, `com.qualcomm.qti.telephonyservice`, `com.qualcomm.qcrilmsgtunnel`, `org.codeaurora.ims`, `vendor.qti.imsdatachannel`, `com.qti.dpmserviceapp`, `vendor.qti.iwlan`
4. **Bluetooth / NFC / Wi-Fi / location**: `com.android.bluetooth`, `com.android.nfc`, `com.android.location.fused`, `com.hihonor.lbs` (`android.uid.system`), `com.hihonor.bluetooth`, `com.android.wifi.dialog`
5. **Security / lockscreen / biometrics / accounts**: `com.hihonor.securityserver`, `com.hihonor.securitypluginbase`, `com.hihonor.deviceauth`, `com.hihonor.behaviorauth`, `com.hihonor.coauthservice`, `com.hihonor.secureime`, `com.hihonor.trustspace`, `com.hihonor.trustagent`, `com.hihonor.privatespace`, `com.hihonor.hncardcenter`, `com.hihonor.fido.uafclient`, `com.hihonor.hnasm`, `com.hihonor.google...`, etc.
6. **Google base services**: `com.google.android.gms`, `com.google.android.gsf`, `com.google.android.webview`, `com.google.android.configupdater`, `com.android.rkpdapp` (key attestation)
7. **APEX modules and framework resources/overlays**: all packages under `/apex/...`, `/system/framework/...`, `/system/magic/...` overlays, `com.android.cts.*`, `com.android.modulemetadata`, `com.android.safetycenter.resources`
8. **Explicitly requested to keep**: `com.hihonor.android.pushagent` (the sole push), `com.hihonor.numberidentity` (caller identification), `com.hihonor.android.totemweather` (weather widget)
9. **Already disabled and must stay disabled (privacy/telemetry core)**: `com.hihonor.regservice`, `com.hihonor.autoinstallapkfrommcc`, `com.hihonor.android.AutoRegSms`, `com.hihonor.android.UEInfoCheck`, `com.hihonor.collect`, `com.hihonor.collectcenter`, `com.honor.datapulse`, `com.hihonor.awareness`, `com.hihonor.brain`, `hiviewpush` other than `com.hihonor.android.pushagent`, `com.baidu.swan`, `com.hihonor.baidu.browser`, `com.baidu.input_hihonor`

---

## D. Recommended execution order (your decision)

To keep trimming while guaranteeing stability, run only the first 10 in A1, reboot and observe for 1 day; if nothing is abnormal, then run the 18 in A2+A3+A4 and reboot and observe again. Command template:

```bash
D=192.168.0.102:44519
for p in \
  com.hihonor.aipluginengine com.hihonor.assistant com.hihonor.magicvoice \
  com.hihonor.voiceengine com.hihonor.health com.hihonor.fitness.healthservice \
  com.hihonor.hncloud com.hihonor.searchservice com.hihonor.search com.hihonor.quickengine; do
  adb -s $D shell pm disable-user --user 0 "$p"
done
```

Restore template:
```bash
adb -s $D shell pm enable --user 0 <package>
```

---

# Anti-Fraud / Anti-Spam Residue Component Checklist (PTP-AN70 / Android 17)

> Re-check time: 2026-12-30 03:30 +08:00
> Connection: `adb -s 192.168.0.102:40047` (auto-scanned ports 39985/40047/49270 → 40047 connected successfully)
> Disabled state after reboot: **75** (vs. 76 before reboot; only `com.baidu.input_hihonor` was revived by the system input-method framework, and has been disabled again → 76)
> The other 75 all remain `enabled=3`; ad/AI/upload switches all remain 0 (`TRANSPARENCY_MAIN_SWITCH` was reset to 1 by the system and has been set back to 0)
> System health: `sys.boot_completed=1`, network `101`, China Unicom `IN_SERVICE`, core and retained items all online, logcat has no FATAL/ANR

## A. Anti-fraud-related residue switches (settings, security-side feature switches)

| Key | Current value | Notes |
|---|---|---|
| `secure call_remote_anti_fraud_opened` | **1** | Remote anti-fraud/cloud fraud-recognition master switch (the current main residue) |
| `secure anti_peeping_main_space_switch` | **1** | Anti-peeping (masks specified sensitive apps' screens while in the foreground) |
| `secure first_open_anti_peeping_switch` | **1** | Anti-peeping first-run onboarding switch |
| `secure meeting_live_fake_detect_state` | **1** | Meeting/live-stream AI face-swap forgery detection |
| `global app_check_risk` | **1** | App risk detection |
| `global mobile_signal_detector` | **1** | Fake base-station/signal-anomaly detection |
| `secure anti_fraud_safe_mode_strategy` | 1 | Anti-fraud safe-mode strategy (not a switch, a strategy value) |
| `secure ai_*detect*` / `ai_scam_*` / `ai_human_transfer_switch` | 0 | All turned off in the previous round, remain 0 |
| `secure anti_fraud_status` / `anti_fraud_super_protect_status` | 0 | Originally 0 |
| `global antifraud_remind` / `fraud_cloud_security_check` / `wifi_cloud_security_check` | 0 | Originally 0 |

## B. Enabled anti-fraud/security-related system packages (23 matches, grouped by role)

### B1. Directly anti-fraud-related, could consider turning off (weigh the protection loss)

| Package | Path | Notes |
|---|---|---|
| `com.hihonor.numberidentity` | `/system/priv-app/NumberIdentity` | **The caller identification you asked to keep** (includes `ONLINE_NUMBER_IDENTIFICATION` online number identification/yellow-pages updates; anti-fraud call marking depends on it) |
| `com.hihonor.securityserver` | `/system_ext/app/HnSecurityServer` | Security-center service, includes `HnFaceRecognizeService`, terms/privacy pages, anti-fraud/security policy push, RUN |
| `com.hihonor.securitypluginbase` | `/system/app/HnSecurityPluginBase` | Security-plugin base, BOOT autostart |
| `com.hihonor.behaviorauth` | `/system/app/HnBehaviorAuth` | Behavior authentication/security verification |
| `com.hihonor.newcall` | `/product_h/region_comm/china/app/NewCallSdk` | New-call SDK (`com.newcall`), includes call-content detection/AI calling capability |
| `com.hihonor.detectrepair` | `/system/priv-app/HnDetectRepair` | Fault detection/self-repair, `android.uid.system` RUN |

### B2. Account/lockscreen/device security — **not recommended to disable** (disabling affects lockscreen, payment, account security)

`com.hihonor.deviceauth`, `com.hihonor.coauthservice`, `com.hihonor.trustagent`, `com.hihonor.trustcircle`, `com.hihonor.trustspace`, `com.android.safetycenter.resources`, `com.android.providers.blockednumber` (blocklist database)

### B3. Telephony/SMS/communications basics — **must not disable** (disabling directly causes no calls/no SMS/no network)

`com.android.incallui`, `com.android.mms.service`, `com.hihonor.mms`, `com.android.carrierconfig`, `org.codeaurora.ims`, `vendor.qti.imsdatachannel`, `com.os.callservice`, `com.android.calllogbackup`, `com.hihonor.newcall.overlay`

### B4. Already disabled (no action needed)

`com.hihonor.android.AutoRegSms` (carrier auto-registration SMS)

## C. Notes

- You previously explicitly asked to keep caller identification `com.hihonor.numberidentity`, and online anti-fraud call marking is part of that package; to turn off cloud anti-fraud call recognition completely, that package would have to be disabled too, or traded off against "keep caller identification".
- `call_remote_anti_fraud_opened=1` is a pure switch; turning it off stops cloud remote anti-fraud recognition without affecting basic calling or local number marking.
- No new disable was executed on any package above; this list is for your decision.
