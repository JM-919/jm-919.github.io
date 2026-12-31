---
order: -19
title: "RegService Privacy Audit, Supplement: Which System Packages on a PTP-AN70 Can Be Disabled, and What Anti-Fraud Components Remain"
desc: "Two follow-up audits to the RegService over-collection report: a 410-package disable audit on a PTP-AN70 running Android 17 (28 low-risk candidates, 12 to evaluate carefully, 14 never-touch categories), and an inventory of the remaining anti-fraud / anti-spam switches and packages after a reboot, with 76 packages staying disabled."
date: 2026-12-31
category: "Reverse Engineering"
tags: ["Android", "Privacy", "Honor", "ADB"]
words: 2308
readMins: 12
slug: "p-29-regservice-audit-supplement"
---

This post collects two supplementary audits that followed the main RegService privacy over-collection report: first, an audit of which system packages on the same device can safely be disabled over ADB; second, an inventory of the anti-fraud and anti-spam components that remained enabled after the disabling rounds and a reboot. The main report itself is published separately and is not repeated here.

## Part 1: System-package disable audit (PTP-AN70 / Android 17)

> Audit time: 2026-12-30 02:05 +08:00
> Connection: `adb -s <device-address>` (address redacted)
> Data sources: the full `dumpsys package` output (127,287 lines) plus `pm list packages` and `ps -A`
> Current state: 410 packages in total = 300 system packages + 110 user packages; **40 disabled (all system packages)**, 0 user packages disabled
> This pass was static auditing and classification only; **no package state was changed**. Execution waits for a decision.

### Classification criteria

- **Safe to disable**: not a framework / provider / APEX module, no `PERSISTENT` flag, not required for boot, telephony, unlocking, or security, and no high-privilege shared UID such as `android.uid.system` — or, if it is a system app, purely an optional value-added service. Disabling loses only the corresponding extra feature (themes, quick apps, cloud drive, AI voice, and so on).
- **Do not disable**: AOSP core framework / providers / APEX modules, modem / IMS / telephony stack, security / lock screen / payment / account systems, System UI / launcher / Settings, the input-method framework, Google Play services and WebView, and the push / caller-ID / weather components that are deliberately kept.
- All operations use the reversible `pm disable-user --user 0 <package>`, restored with `pm enable --user 0 <package>`. This affects only user 0 and does not touch the system partition.

### A. Can be disabled further (recommended in batches, low risk, 28 packages)

#### A1. Disable first: resident in the background but not essential (10)

These packages currently have running processes; disabling them directly reduces background residency and privacy surface without affecting boot or calls:

| Package | Path | Running state | Effect of disabling |
|---|---|---|---|
| `com.hihonor.aipluginengine` | `/product_h/region_comm/china/app/AiPluginEngine` | RUN | AI plug-in engine; voice / smart screen-recognition and other AI extras stop working |
| `com.hihonor.assistant` | `/system/app/HihonorAssistant` | --- | Honor Assistant / smart suggestions on the minus-one screen |
| `com.hihonor.magicvoice` | `/system/priv-app/MagicVoice` | RUN + BOOT | Voice assistant / wake word (not basic telephony) |
| `com.hihonor.voiceengine` | `/product_h/region_comm/china/app/VoiceEngine` | RUN | Speech-recognition engine, paired with magicvoice |
| `com.hihonor.health` | `/product_h/region_comm/china/app/HnHealthApp` | RUN + BOOT | Health app, with sports/health cloud sync |
| `com.hihonor.fitness.healthservice` | `/system/priv-app/HealthService` | BOOT | Health-data service |
| `com.hihonor.hncloud` | `/system/priv-app/HnCloud` | RUN + BOOT | Honor cloud sync (cloud services / cloud backup); no more syncing once disabled |
| `com.hihonor.searchservice` | `/system/priv-app/SearchService` (`android.uid.system`) | RUN | Desktop search / content-recommendation service; local and online search get weaker |
| `com.hihonor.search` | `/system/priv-app/HonorSearch` | RUN | Search entry point, paired with the above |
| `com.hihonor.quickengine` | `/system/priv-app/QuickAppEngine` | RUN + BOOT | Quick-app engine (some minus-one-screen / service cards depend on quick apps) |

#### A2. Optional value-added services / recommendations and guides (12)

| Package | Path | Effect of disabling |
|---|---|---|
| `com.hihonor.appmarket` | `/system/priv-app/AppMarket` | App market no longer auto-updates / pushes (F-Droid / MT etc. already available) |
| `com.hihonor.android.thememanager` | `/system/priv-app/HnThemeManager` | Theme / wallpaper store; has `ACCESS_ADSERVICES_AD_ID` (advertising ID) enabled |
| `com.hihonor.android.upgradeguide` | `/system/priv-app/HnUpgradeGuide` | System-upgrade guide / recommendation popups (**does not affect OTA itself**) |
| `com.hihonor.hnstartupguide` | `/system/priv-app/HnStartupGuide` | Boot guide / new-user tutorial |
| `com.hihonor.hnstandby` | `/product_h/region_comm/china/app/HnStandby` | Standby suggestions / sleep-optimisation recommendations |
| `com.hihonor.gameassistant` | `/system/priv-app/GameAssistant` | Game assistant / esports-mode overlay |
| `com.hihonor.game.kitserver` | `/system/app/GameKit` | Game services framework |
| `com.hihonor.quickgame` | `/system/app/QuickGame` | Quick-game mini-game entry point |
| `com.hihonor.aod` | `/product_h/region_comm/china/app/HnAOD` | Always-on display (AOD); disable to save power |
| `com.hihonor.intelligentmessage` | `/system/app/HnIntelligentMessage` | Smart SMS recognition / marketing cards |
| `com.hihonor.calendar` | `/system/priv-app/Calendar` | System calendar app (the provider stays; a third-party calendar can replace it) |
| `com.hihonor.android.instantonline` | `/system/app/HnInstantOnline` | Tap-to-use / instant-launch service recommendations |

#### A3. Multi-device collaboration / cross-device / IoT (4, disable if the ecosystem is unused)

| Package | Path | Effect of disabling |
|---|---|---|
| `com.hihonor.synergy` | `/system/app/Synergy` (`android.uid.system`) | Multi-screen collaboration / super terminal; currently RUN |
| `com.hihonor.nearby` | `/system/app/HnNearby` | Nearby share / find-device proximity discovery; currently RUN |
| `com.hihonor.smartiot` | `/system/priv-app/SmartIot` | Smart-home / IoT device control |
| `com.hihonor.airlink` | `/system/app/HnAirlink` | Honor AirLink cross-device connection |

#### A4. Built-in entertainment / office apps (2)

| Package | Path | Effect of disabling |
|---|---|---|
| `com.honor.reader` | `/product_h/region_comm/china/app/HonorReader` | Honor Reader |
| `com.honor.yoyocards` | `/system/priv-app/HnYOYOCards` | YOYO suggestion cards |

> There are also 2 AI-model resident-process packages: `com.honor.aimm` (`PERSISTENT`, relatively large memory footprint) and `com.hihonor.brain` (already disabled). Because `com.honor.aimm` carries the `PERSISTENT` flag and is the model-management base, it goes into "evaluate carefully" below and is not recommended for the first round.

### B. Evaluate carefully (benefit and risk together; a judgement call, 12 packages)

These packages are coupled fairly deeply to specific features, or carry `PERSISTENT` / `BOOT_COMPLETED` / `android.uid.system`. **They are not absolutely undisableable, but batch-disabling them in the first round is not recommended:**

| Package | Risk point | Notes |
|---|---|---|
| `com.honor.aimm` | `PERSISTENT` + BOOT | On-device AI model management (a `model_proc_0` process already exists); disabling may affect voice / screen recognition / Camera AI and may trigger system self-recovery |
| `com.hihonor.hiview` | `android.uid.system` + RUN | System crash-log / diagnostics base (note: different from the already-disabled `hiviewpush`); disabling stops crash-log collection and some OEM services depend on it |
| `com.hihonor.msdp` | `android.uid.system` + RUN | Multi-sensor fusion service (motion / steps / posture); disabling may affect step counting / auto-rotate / raise-to-wake |
| `com.hihonor.dms` | `/system/priv-app/dms` + RUN | Device-management service, related to OTA / device attestation; disabling may affect system updates |
| `com.hihonor.dmsdp` | `/system/app/HnDMSDP` | Device-management service extension; keep together with dms |
| `com.hihonor.detectrepair` | `android.uid.system` + RUN | Fault detection / self-repair, involved in system-stability maintenance |
| `com.hihonor.systemappsupdater` | `/system/priv-app/SystemAppsUpdater` | Independent update channel for system apps; disabling stops some system apps updating from the server (OTA still goes through system update) |
| `com.hihonor.hnpanpayservice` | `/product_h/app/HnPanPayService` | Wallet / payment service; disabling affects NFC transit cards / access cards / payments |
| `com.hihonor.findmydevice` | BOOT + location permission | Find-my-device (anti-theft); disabling means a lost device cannot be located |
| `com.hihonor.parentcontrol` | BOOT + location permission | Parental controls / healthy phone use; related settings stop working |
| `com.hihonor.newcall` | `/product_h/region_comm/china/app/NewCallSdk` | New-call / video-call SDK, related to VoLTE/VoNR value-added calling |
| `com.baidu.input_hihonor` | System input method (already disabled) | Already disabled via `pm disable-user` plus the input-method whitelist; may revive after reboot and needs re-checking |

### C. Absolutely do not disable (system-stability / security floor, 14 categories)

Disabling any of the following may cause **failure to boot, stuck boot animation, no signal, no calls, no networking, inability to unlock, inability to install apps, or broken system settings**:

1. **AOSP framework and core providers**: `android`, `android.ext.services`, `com.android.providers.settings`, `com.android.providers.telephony`, `com.android.providers.contacts`, `com.android.providers.media.module`, `com.android.providers.downloads`, `com.android.externalstorage`, `com.android.documentsui`, `com.android.permissioncontroller`, `com.android.packageinstaller`, `com.android.intentresolver`, `com.android.credentialmanager`, `com.android.keychain`, `com.android.vending`, `com.android.shell`
2. **System UI / launcher / Settings / input-method framework**: `com.android.systemui`, `com.hihonor.android.launcher`, `com.android.settings`, `com.hihonor.systemmanager`, `com.hihonor.systemserver`, `com.hihonor.controlcenter`, `com.hihonor.desktop.systemui`, `com.yuyan.pinyin.offline.release` (the input method in use)
3. **Telephony / network stack**: `com.android.phone`, `com.android.incallui`, `com.android.server.telecom`, `com.android.networkstack`, `com.android.networkstack.tethering`, `com.android.carrierconfig`, `com.android.cellbroadcastservice`, `com.android.cellbroadcastreceiver.module`, `com.android.mms.service`, `com.hihonor.mms`, `com.hihonor.id`, `com.qualcomm.qti.telephonyservice`, `com.qualcomm.qcrilmsgtunnel`, `org.codeaurora.ims`, `vendor.qti.imsdatachannel`, `com.qti.dpmserviceapp`, `vendor.qti.iwlan`
4. **Bluetooth / NFC / Wi-Fi / location**: `com.android.bluetooth`, `com.android.nfc`, `com.android.location.fused`, `com.hihonor.lbs` (`android.uid.system`), `com.hihonor.bluetooth`, `com.android.wifi.dialog`
5. **Security / lock screen / biometrics / accounts**: `com.hihonor.securityserver`, `com.hihonor.securitypluginbase`, `com.hihonor.deviceauth`, `com.hihonor.behaviorauth`, `com.hihonor.coauthservice`, `com.hihonor.secureime`, `com.hihonor.trustspace`, `com.hihonor.trustagent`, `com.hihonor.privatespace`, `com.hihonor.hncardcenter`, `com.hihonor.fido.uafclient`, `com.hihonor.hnasm`, `com.hihonor.google...`, etc.
6. **Google base services**: `com.google.android.gms`, `com.google.android.gsf`, `com.google.android.webview`, `com.google.android.configupdater`, `com.android.rkpdapp` (key attestation)
7. **APEX modules and framework resources/overlays**: every package under `/apex/...`, `/system/framework/...`, `/system/magic/...` overlays, `com.android.cts.*`, `com.android.modulemetadata`, `com.android.safetycenter.resources`
8. **Explicitly kept**: `com.hihonor.android.pushagent` (the sole push channel), `com.hihonor.numberidentity` (caller identification), `com.hihonor.android.totemweather` (weather widget)
9. **Already disabled privacy/telemetry core that must stay disabled**: `com.hihonor.regservice`, `com.hihonor.autoinstallapkfrommcc`, `com.hihonor.android.AutoRegSms`, `com.hihonor.android.UEInfoCheck`, `com.hihonor.collect`, `com.hihonor.collectcenter`, `com.honor.datapulse`, `com.hihonor.awareness`, `com.hihonor.brain`, the `hiviewpush` other than `com.hihonor.android.pushagent`, `com.baidu.swan`, `com.hihonor.baidu.browser`, `com.baidu.input_hihonor`

### D. Suggested execution order

To keep trimming while staying stable, run only the first 10 in A1, reboot, and observe for a day; if nothing breaks, run the 18 in A2+A3+A4 and reboot and observe again. Command template:

```bash
D=<device-address>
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

## Part 2: Remaining anti-fraud / anti-spam components (PTP-AN70 / Android 17)

> Re-check time: 2026-12-30 03:30 +08:00
> Connection: `adb -s <device-address>` (address redacted; auto-scanned ports, one connected successfully)
> Disabled state after reboot: **75** packages (versus 76 before the reboot; only `com.baidu.input_hihonor` was pulled back up by the system input-method framework, and it has been disabled again → 76)
> The other 75 all stayed at `enabled=3`; the advertising / AI / upload switches all stayed at 0 (`TRANSPARENCY_MAIN_SWITCH` was reset to 1 by the system and has been set back to 0)
> System health: `sys.boot_completed=1`, network state `101`, carrier `IN_SERVICE`, all core and kept items online, no FATAL/ANR in logcat

### A. Remaining anti-fraud-related switches (settings; security-side feature switches)

| Key | Current value | Notes |
|---|---|---|
| `secure call_remote_anti_fraud_opened` | **1** | Remote anti-fraud / cloud fraud-recognition master switch (the main remaining item) |
| `secure anti_peeping_main_space_switch` | **1** | Anti-peeping (blocks designated sensitive apps' screens while another app is in the foreground) |
| `secure first_open_anti_peeping_switch` | **1** | Anti-peeping first-run guide switch |
| `secure meeting_live_fake_detect_state` | **1** | Meeting / livestream AI face-swap forgery detection |
| `global app_check_risk` | **1** | App risk detection |
| `global mobile_signal_detector` | **1** | Fake-base-station / signal-anomaly detection |
| `secure anti_fraud_safe_mode_strategy` | 1 | Anti-fraud safe-mode strategy (a strategy value, not a switch) |
| `secure ai_*detect*` / `ai_scam_*` / `ai_human_transfer_switch` | 0 | All turned off in the previous round; still 0 |
| `secure anti_fraud_status` / `anti_fraud_super_protect_status` | 0 | Were already 0 |
| `global antifraud_remind` / `fraud_cloud_security_check` / `wifi_cloud_security_check` | 0 | Were already 0 |

### B. Enabled anti-fraud / security-related system packages (23 matches, by role)

#### B1. Directly anti-fraud-related; could be turned off (weigh against the protection)

| Package | Path | Notes |
|---|---|---|
| `com.hihonor.numberidentity` | `/system/priv-app/NumberIdentity` | **The caller identification that is deliberately kept** (includes `ONLINE_NUMBER_IDENTIFICATION` online number identification / yellow-pages updates; anti-fraud call marking depends on it) |
| `com.hihonor.securityserver` | `/system_ext/app/HnSecurityServer` | Security-centre service, including `HnFaceRecognizeService`, terms/privacy pages, and anti-fraud / security policy delivery; RUN |
| `com.hihonor.securitypluginbase` | `/system/app/HnSecurityPluginBase` | Security plug-in base; BOOT autostart |
| `com.hihonor.behaviorauth` | `/system/app/HnBehaviorAuth` | Behavioural authentication / security checks |
| `com.hihonor.newcall` | `/product_h/region_comm/china/app/NewCallSdk` | New-call SDK (`com.newcall`), includes call-content detection / AI call capabilities |
| `com.hihonor.detectrepair` | `/system/priv-app/HnDetectRepair` | Fault detection / self-repair; `android.uid.system`, RUN |

#### B2. Account / lock-screen / device security — **do not disable** (affects lock screen, payments, account security)

`com.hihonor.deviceauth`, `com.hihonor.coauthservice`, `com.hihonor.trustagent`, `com.hihonor.trustcircle`, `com.hihonor.trustspace`, `com.android.safetycenter.resources`, `com.android.providers.blockednumber` (the blocked-number database)

#### B3. Telephony / SMS / communications base — **must not disable** (disabling directly breaks calls / SMS / networking)

`com.android.incallui`, `com.android.mms.service`, `com.hihonor.mms`, `com.android.carrierconfig`, `org.codeaurora.ims`, `vendor.qti.imsdatachannel`, `com.os.callservice`, `com.android.calllogbackup`, `com.hihonor.newcall.overlay`

#### B4. Already disabled (nothing to do)

`com.hihonor.android.AutoRegSms` (carrier auto-registration SMS)

### C. Notes

- Caller identification (`com.hihonor.numberidentity`) is explicitly kept, and online anti-fraud call marking is part of that very package; turning cloud anti-fraud call recognition off completely means disabling that package too, or trading it against keeping caller identification.
- `call_remote_anti_fraud_opened=1` is a pure switch: turning it off stops cloud remote anti-fraud recognition without affecting basic calls or local number marking.
- No new disabling was performed on any package above; the list is for a decision.
