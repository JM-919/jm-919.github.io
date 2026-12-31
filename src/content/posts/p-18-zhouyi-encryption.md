---
order: -1
title: "The Zhouyi Hexagram Encryption System: Implementation and User Guide"
desc: "A licensing scheme with a Zhouyi (I Ching) obfuscation layer over AES-256-GCM/HKDF-SHA256: key sharding, 50-byte registration codes, Mode B asymmetric signing, R8/string-encryption/DEX shelling and OLLVM-style native hardening, plus build and usage instructions."
date: 2026-12-31
category: Tech Notes
tags: [Android, cryptography, licensing, AES-GCM, HKDF, Zhouyi, obfuscation]
words: 7300
readMins: 36
slug: p-18-zhouyi-encryption
---

# Zhouyi Hexagram Encryption System · Implementation Document

> This document corresponds to runnable deliverables: a test encryption app, a decryption key generator (Android APK), a command-line key generator (JAR),
> two AIDE Pro project source trees, and local build scripts. All code has zero third-party dependencies and has compiled on desktop JDK and Android.
>
> **Security statement (read this first)**: this system is for **authorization protection and authorization testing of your own apps**.
> Zhouyi/hexagrams/stems-and-branches/five-elements are an **obfuscation layer**, not a source of cryptographic strength; strength comes from AES-256-GCM, HKDF-SHA256,
> Android Keystore/TEE, and device binding. Do not use it on unauthorized targets.

---

## 0. Deliverables and verification status

| Deliverable | Path | Size | Status |
|---|---|---|---|
| Test encryption app (prompts for a decryption registration code) | `dist/ZhouYiGuardTest.apk` | 33 KB | Compiled + signed (v1/v2/v3), sha256 prefix `be789e9ca767d306` |
| Decryption key generator (Android GUI) | `dist/ZhouYiRegKeygen.apk` | 29 KB | Compiled + signed, sha256 prefix `cd6d17c8e7700689` |
| Command-line key generator | `dist/ZhouYiKeygenCLI.jar` | 21 KB | Usable directly via `java -jar`, sha256 prefix `e06d9969a9e5897b` |
| Test app project (opens directly in AIDE Pro) | `ZhouYiGuardApp/` | — | ADT/AIDE structure, `project.properties target=android-28` |
| Key generator project (opens directly in AIDE Pro) | `ZhouYiRegKeygen/` | — | Shares the same `core` kernel source as the app |
| Local build script (no Gradle/Studio needed) | `build_apk.sh` | — | aapt2 + javac + d8 + zipalign + apksigner |
| Kernel self-test | `tools/selftest/SelfTest.java` | — | All 12 assertions PASS (see §7) |

| **Mode B client** (public key only) | `dist/ZhouYiLock_ModeB.apk` | 37 KB | Package `com.ziwei.zhouyilock`, audited "no private key, no issuance code", see §3.8 |
| **Mode B key generator** (contains private key) | `dist/ZhouYiSign_ModeB.apk` | 32 KB | Package `com.ziwei.zhouyisign` |
| **Mode B command-line key generator** | `dist/ZhouYiSignCLI_ModeB.jar` | 31 KB | `genkeys` / `gen` / `dec` / `keysinfo` |
| Mode B projects (openable in AIDE Pro) | `ZhouYiLockApp/`, `ZhouYiSignTool/` | — | Client and signing-side code separated |
| Mode B signing private keys | `keys/{ec,rsa}_{private,public}.pem` | — | **Signing side only**; not contained in the client APK |
| Mode B self-test | `tools/selftest/SelfTestB.java` | — | 12 assertions (including "attacker forgery must fail") |
| **Hardened build (R8 + string encryption + DEX shell)** | `dist/h/ZhouYiGuardTest_hard.apk` etc., 4 files | 25–50 KB | Outer dex contains only the shell; 0 hits for plaintext sensitive strings, see §3.9 |
| **OLLVM-style IR passes + native module** | `tools/ollvm/` (irpass.py / build_native.sh / native/zygcore.c) | — | Three self-developed passes; produces `libzygcore.so` for 3 ABIs, see §3.10 |
| Hardening build script + tools | `build_hardened.sh`, `tools/harden/` | — | strenc.py / mkreal.py / Dec.java / Shell.java / Keybox.java / PackTool.java / *.pro |
| Unhardened build (AIDE build artifacts) | `dist/ZhouYiGuardTest.apk` etc., 4 files | — | For comparison/debugging; this is what AIDE Pro compiles |

---

## 1. Strategic principles

1. **Kerckhoffs's principle**: the algorithm may be public; security depends only on the key. Every algorithm in this system (AES-256-GCM, HKDF-SHA256,
   HMAC, SHA-256) is a standard public algorithm; the Zhouyi layer is a public mapping table and carries no confidentiality.
2. **Standard cryptographic core**: AES-256-GCM is the sole "lock core"; ChaCha20-Poly1305 serves as an optional fallback (API 28+).
3. **Obfuscation is not security**: Hetu-Luoshu permutation, the five-elements wheel, and Dayan divination only raise reverse-engineering reading cost; they **cannot** replace the lock core.
4. **Defense in depth**: hexagram sharding → hardware Keystore sealing → device binding → absolute expiry timestamp → environment self-check → silent downgrade → honeypot.
5. **Legality and compliance**: the device fingerprint takes only ANDROID_ID / model / manufacturer / Build fingerprint (no runtime permissions needed,
   no IMEI, phone number, or location); data minimization.
6. **Performance and experience**: 33 KB APK, no native libraries, no network requests, no extra cold-start latency.

---

## 2. Overall architecture (five layers) and how this implementation lands

| Layer | Outline requirement | This implementation |
|---|---|---|
| Shell layer | APK hardening, DEX/SO encryption | ✅ **Done**: real classes packed into payload.dex, AES-256-GCM-encrypted into `assets/payload.bin` (see §3.9) |
| Loading layer | Dynamic decryption, DexClassLoader | ✅ **Done**: proxy Activity + `DexClassLoader` decrypts and loads at runtime (see §3.9) |
| Verification layer | Device fingerprint, registration-code signature, unified expiry timestamp, silent downgrade | ✅ **Fully implemented** |
| Key layer | Keystore/TEE, StrongBox, white-box, key sharding | ✅ Keystore + StrongBox (reflection) + hexagram sharding; white-box is an optional upgrade |
| Obfuscation layer | Zhouyi mapping, fake branches, honeypot, polymorphism | ✅ Zhouyi mapping + honeypot + silent downgrade + **R8 renaming + string encryption**; OLLVM/VM see §8 |

> All five layers are now **landed**: shell layer (DEX shelling), loading layer (runtime decrypt-and-load), verification layer, key layer, obfuscation layer (R8 + string encryption + Zhouyi mapping + honeypot).
> It is still engineering-grade hardening, not "unbreakable": runtime unpacking (hooking DexClassLoader / dumping memory) remains feasible; OLLVM/custom VM see §8.

---

## 3. Algorithm specification (byte-for-byte reproducible)

### 3.1 Key orchestration (key layer)

```
Hexagram shards SHARDS[8][4]            // 8 shards × 4 bytes, each shard corresponds to one trigram
SHARD_ORDER = {4,0,6,2,7,1,5,3}  // five-elements generating/controlling order of use (outer garment)
ikm         = concat(SHARDS[SHARD_ORDER[i]])          // 32 bytes
ikm'        = ikm XOR Dayan keystream (seed="乾坤震巽坎离艮兑")  // outer-garment XOR, length-safe
master      = HKDF-SHA256(ikm', salt="ZYG-GUA-SHARD-v1", info="ZYG-MASTER-KEK-v1", 32)
regKek(gz)  = HKDF-SHA256(master, salt="周易·系辞上·大衍之数五十·其用四十有九",
                          info="ZYG-REGKEY-v1/" + gz, 32)     // gz = sexagenary-cycle index 0..59
```

Key points:
- **The complete 32-byte master key plaintext appears nowhere**; shard order is decided by the five-elements table, so a static reader must reconstruct both tables.
- `gz` (the stem-branch salt) slices the key domain by "issuance day": under one master key, a different KEK every day.
- In production, `master` should be replaced with a **signing private key that exists only on the server** (see §8 Mode B).

### 3.2 Zhouyi outer-garment layer (obfuscation, publicly reversible)

| Component | Specification | Role |
|---|---|---|
| Hetu-Luoshu 64-element permutation | `PERM[i] = (i*Luoshu[a] + Luoshu[b]*c) mod 64`, linear probing resolves collisions ⇒ bijection | Permutes 6-bit values → code-table indices |
| Zhouyi code table | `0-9A-Za-z_~`, 64 printable ASCII characters | Registration codes can be typed and pasted |
| Five-elements wheel | Split by `i%5` into 5 subsequences, each cyclically shifted by `r_c∈[0,4]` (seed-driven) | Bijection for arbitrary length, applied to the GCM plaintext |
| Dayan divination keystream | SplitMix64-variant integer chaos, bit-exact, consistent across platforms | Outer-garment XOR / permutation seed |
| Sexagenary salt | `gz = (floor(epoch/86400) + 15) mod 60` | KEK info and five-elements-wheel seed |

> Why **integer** chaos rather than a logistic floating-point map: floating point may differ by 1 bit across platforms/different JITs,
> making registration codes undecryptable on some models. Integer bitwise operations guarantee complete consistency.

### 3.2.1 UI information policy (consistent for A/B)

The client **outputs no algorithm names, keys, or fingerprint information to the UI/logs** — the `Kernel: …→AES-256-GCM/HKDF-SHA256`,
`AES-256-GCM ciphertext=`, `five-elements wheel seed=`, `Keystore sealing` etc. originally printed by client A have all been removed;
the log area keeps only functional status and internal codes (for debugging the key generator); the Mode B client goes further and does not even show the public-key fingerprint.
The key generator (signing side) retains signing information so the operator can reconcile against client artifacts.
(The dex will still contain API names such as `AES/GCM/NoPadding` and `SHA256withECDSA`; that is unavoidable for any app using these APIs,
and they appear on no UI path.)

### 3.3 Lock core

- **AES-256-GCM**: 12-byte random IV, 128-bit authentication tag, ciphertext length = plaintext + 16.
- Authentication failure → returns `null` and **throws no exception** (fail-closed; gives the attacker no oracle distinguishing "wrong key / tampered").
- Fallback **ChaCha20-Poly1305** (API 28+); silently falls back when unavailable.

### 3.4 Registration-code data structure (50-byte blob)

| Offset | Length | Field | Notes |
|---|---|---|---|
| 0 | 1 | Stem-branch index gz | 0..59, decides KEK and five-elements-wheel seed |
| 1 | 12 | IV | Random |
| 13 | 34 | AES-GCM(18-byte plaintext) + 16-byte tag | Ciphertext |
| 47 | 3 | Line-position check | `HMAC-SHA256(master,"YAO:"+blob[0..47))[0..3]`, fast rejection and decoy |

18-byte plaintext (`RegPayload`):

| Offset | Length | Field |
|---|---|---|
| 0 | 2 | Magic `0x5A 0x47` ("ZG") |
| 2 | 1 | Version v1 |
| 3 | 1 | Permission bitmap (bit0 basic / bit1 advanced / bit2 export) |
| 4 | 4 | **Absolute expiry timestamp** (uint32 seconds, UTC; 0 = permanent) |
| 8 | 6 | Device fingerprint (12 hex digits; all FF = universal code) |
| 14 | 4 | Serial number (for the revocation list) |

**Why the "unified expiry timestamp" is a key design**: the client has no "month/quarter/year" branches,
so an attacker cannot extend authorization by "changing the annual branch to monthly/permanent" — expiry judgment is a single `expirySec < now`.
Even if that jump is patched, the timestamp inside the ciphertext is still the original value issued under the master key.

Encoding: `50 bytes → 400 bits → 67 code-table characters → groups of 7`
`ZYG1-xxxxxxx-xxxxxxx-...` (10 groups total).

### 3.5 Verification flow (app side)

```
Input code
 ├─ Honeypot prefix ZYG0/HNY?                → record fingerprint + enter "fake authorization" (UI shows activated, business returns forged data)
 ├─ Zhouyi code-table decode → 50 bytes?     No → silently downgrade to trial (internal code 1)
 ├─ Line-position check HMAC 3 bytes?        No → reject (internal code 3)
 ├─ KEK = regKek(blob[0])
 ├─ AES-256-GCM decrypt ─ auth failure?      → reject (internal code 4)
 ├─ Five-elements wheel inverse → RegPayload.parse    failure → reject (internal code 5)
 ├─ Version bit?                             No → reject (internal code 6)
 ├─ Device binding (universal code exempt)?  No → reject (internal code 7)
 ├─ expirySec != 0 && expirySec < now?       Yes → reject (internal code 8) → silently downgrade to trial
 └─ Pass → Keystore seals credential into the "vault" → state = authorized
```

**Silent downgrade**: when the environment is suspicious (debugger/Root/injection/time rollback) there is no error and no prompt; the state is simply lowered to
`restricted` or `fake authorization`; what the attacker sees is "fewer features / wrong data", not "we detected you".
Internal codes are shown only in the test app's log area (to help you debug the key generator); the production build should remove that output.

### 3.6 Hardware vault (key layer, hardware side)

```
AndroidKeyStore, alias = "zyg_gua_vault_v1"
├─ KeyGenParameterSpec: AES-256, GCM, no padding, randomizedEncryptionRequired
├─ API 28+ reflectively calls setIsStrongBoxBacked(true) → silently falls back to TEE on failure
└─ seal(): Cipher's own IV → iv(12)||ct||tag; unseal() returns null on failure
```

Authorization credentials are stored "sealed" (`SharedPreferences` + Base64); **the plaintext registration code is not stored**:
- Copying to another device cannot unseal it (changing device invalidates it);
- Decompilation yields no directly reusable credential;
- When Keystore is unavailable (API < 23 or vendor-trimmed), it silently downgrades to a software key; functionality continues without error.

### 3.7 Time-tamper resistance

- `now = max(system time, historical maximum anchor)`: turning the clock back yields no benefit;
- System time rolled back more than 1 hour from the anchor → marked `tampered` → silent downgrade;
- For production, stacking multi-source time (server time/NTP/carrier) for voting is recommended.

---

### 3.8 Mode B (asymmetric signing) implementation — the client holds only the public key

> In Mode A (§3.1–3.7) the master key is in the client; a reverser who reconstructs the shards can build their own key generator.
> Mode B switches to "server private-key signing + client public-key verification"; the client contains **no issuable secret at all**.

**Trust model**

| Role | Holds | Stored at |
|---|---|---|
| Key generator / server | ECDSA P-256 and RSA-2048 **private keys** | `keys/*_private.pem`, key-generator APK (in production, move to server or HSM) |
| Client app | The matching **public keys** (X.509 SPKI) | `ZhouYiLockApp/src/com/ziwei/zhouyi/asym/PubKeys.java` (hardcoded) |

Public-key fingerprints (shown only on the **key-generator side** and in `keysinfo` output; the client shows no key information; fingerprint = first 8 bytes of SHA-256(SPKI)):

- EC (P-256): `CD3E 9873 9704 6B4D`
- RSA-2048: `3B67 F3C5 5AED 0A88`

**Registration-code structure (`ZYG2-` prefix)**

| Offset | Length | Field |
|---|---|---|
| 0..2 | 2 | Magic `0x5A 0x47` |
| 2 | 1 | Version = 2 (asymmetric mode) |
| 3 | 1 | Algorithm: 1 = ECDSA-P256, 2 = RSA-2048 |
| 4..22 | 18 | Zhouyi outer garment (payload): five-elements wheel + Dayan XOR (publicly reversible, obfuscation only) |
| 22.. | 64 or 256 | Signature: ECDSA fixed-length `r‖s` (DER flattened) / RSA DER |

The 18-byte payload is isomorphic to Mode A: `magic|version|permission bitmap|absolute expiry timestamp(4)|device fingerprint(6)|serial(4)`.
The signature covers all 22 header bytes (including algorithm and version), so **changing the algorithm, the version, or any payload byte fails verification**.
Code length: ECDSA 136 characters, RSA 428 characters.

**Client verification flow** (`AsymVerify.check`, fail-closed)

```
Honeypot prefix?                                   -> E_HONEY
Code-table decode + magic/version/algorithm/length -> mismatch E_FORMAT
Public-key verify SHA256withECDSA / SHA256withRSA  -> failure E_SIG   ← forgery is stopped here
Remove outer garment -> RegPayload parse            -> E_PAYLOAD
Version / revoked-serial list / device binding / absolute expiry timestamp
All pass -> OK -> Keystore seals credential into the vault
```

**APK isolation audit (measured conclusion)**

```
Client ZhouYiLock_ModeB: EC private key absent · RSA private key absent · EC public key present
                        PrivateKeys class absent · Signer class absent
Key generator ZhouYiSign_ModeB: EC private key present · RSA private key present · PrivateKeys/Signer present
=> Mode B isolation holds: the client contains no issuable secret
```

The audit method was to unpack the APK directly and string-compare the `classes.dex` bytes; the client has even had Mode A's `Vault` (symmetric master key) and
`RegGen` (issuer) removed, keeping only the five classes `GuaTable / ZhouYi / Hkdf / HexCrypto / RegPayload` and `asym`.

**Key negative tests** (`tools/selftest/SelfTestB.java`)

```
[PASS] ECDSA issue -> public-key verify passes      [PASS] RSA-2048 issue -> public-key verify passes
[PASS] One bit tampered => rejected                 [PASS] Attacker self-made keypair forgery => rejected (E_SIG)
[PASS] Forged code length matches genuine code (length cannot be a criterion)
[PASS] Different device => E_DEVICE                 [PASS] Expired => E_EXPIRED
[PASS] Permanent code still valid after 10 years    [PASS] Revoked serial => E_REVOKED
[PASS] Universal code on another device => OK (test switch)   [PASS] Honeypot code => E_HONEY
[PASS] Mode A ZYG1 code => E_FORMAT (the two modes are not interchangeable)
```

**Key rotation (changing keys = old codes invalid immediately)**

```bash
java -jar dist/ZhouYiSignCLI_ModeB.jar genkeys keys        # generate a new keypair
# Put the body of keys/ec_public.pem into EC_PUBLIC_B64 in the client's asym/PubKeys.java
java -jar dist/ZhouYiSignCLI_ModeB.jar keysinfo            # verify both ends' fingerprints match
bash build_apk.sh ZhouYiLockApp dist/ZhouYiLock_ModeB.apk  # rebuild the client
```

**Mode A / Mode B comparison**

| Dimension | Mode A (`ZYG1`, §3.1–3.7) | Mode B (`ZYG2`, this section) |
|---|---|---|
| Does the client hold a secret | Holds symmetric master-key shards | **No** (public key only) |
| Who can issue registration codes | Anyone who reconstructs the shards | Only the private-key holder |
| Code length | 62 characters | 136 (ECDSA) / 428 (RSA) characters |
| Worst case after successful reversing | Build a key generator, issue unlimited codes | Can only replay already-issued codes |
| Engineering cost | Zero | One extra public-key constant + signing-side key management |
| Positioning | Internal demo / minimal offline | **Production default** |

---



### 3.10 OLLVM-style native hardening (three self-developed passes + NDK compilation + real-device verification)

**Why not original OLLVM**: this device's NDK r24 ships **stock clang 14** (`-mllvm -help` has no `-fla/-bcf/-sub`).
Original OLLVM requires compiling an LLVM fork on a PC (several GB of source, several hours), unrealistic on-device.
So OLLVM's **three passes were implemented by hand at the LLVM textual IR layer** and compiled with the same NDK toolchain, with equivalent effect:

| Pass | Implementation | Effect |
|---|---|---|
| Control-flow flattening `-fla` | Each basic block becomes one case of `switch(state)`; block tails are rewritten as "write state + jump back to dispatcher" | Disassembly shows a state variable + jump table; the CFG is flattened away |
| Bogus control flow `-bcf` | Dead-code blocks guarded by opaque predicates (`load volatile @opq`, always true/false) | Interferes with CFG recovery and manual audit |
| Instruction substitution `-sub` | `add a,b → sub a,(0-b)`, `sub a,b → add a,(0-b)`, `xor → or-and-sub`, add/sub constant splitting | Breaks signature matching |

**Pipeline** (`tools/ollvm/build_native.sh`, produces 3 ABIs at once)

```
zygcore.c ──clang -O0 -S -emit-llvm──▶ .ll ──irpass.py(fla/bcf/sub)──▶ obfuscated .ll
          ──clang -c──▶ .o ──ld(lld, shared library)──▶ lib/<abi>/libzygcore.so ──▶ packed into APK
```

**Key responsibilities of the native module** (these secrets no longer exist on the Java side)

- **Key orchestration**: hexagram shards + five-elements wheel + HKDF-SHA256 → KEK, appearing only in the .so; Java uses the KEK returned by native code to decrypt the AES-256-GCM payload
- **Anti-debugging**: ptrace/TracerPid/`/proc/self/maps` frida·xposed signatures, native scoring (`ne()`) → upper layer silently downgrades
- **JNI dynamic registration**: `RegisterNatives`; the symbol table has no `nk/ne`, and the class name is also XOR-restored at runtime
- **String XOR**: all 9 strings — salt, `/proc/self/status`, `/proc/maps`, `frida/xposed`, etc. — are encoded (`genstr.py` generates `strtab.h`)

**Verification evidence**

```
Semantic invariance (self-test executable run on a real device, byte-identical before/after obfuscation)
  SHA256(abc)=ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
  HMAC(key16,msg)=f2bbe1d4c988a41247ae09caf82bb8be32aabae057fc4323070a31e72a94b4dd
  KEK=8278c9c78c2762be3116a9e13ba008352608535214b5b344b8f1f5e1864b63fa   ← same value as Java/Python

.ll processing statistics: 13 functions flattened · 13 bogus control flow · 5 instruction substitution · 1 skipped (sha256_final, containing phi, conservatively skipped)

Disassembly (llvm-objdump; zyg_kek starts with the state-machine dispatch)
  ldur w8, [x29,#-4]            ; fetch state
  ldrsw x9, [x10, x11, lsl #2]  ; look up jump table
  br x8                         ; dispatch to the corresponding basic block

.so plaintext-string check: ZYG-SHELL-SALT / ZYG-SHELL-KEK / /proc/self/status / /proc/self/maps / TracerPid / frida / xposed all 0 hits
Dynamic symbol table: only JNI_OnLoad (everything else hidden/static)
Shell dex audit: Keybox class and both salt plaintexts absent —— key material has fully moved into the .so

APK composition (Mode A client hardened build, 78 KB)
  classes.dex        8292 B   (only proxy Activity + Shell + Dec)
  assets/payload.bin 32760 B  (AES-256-GCM-encrypted real dex)
  lib/arm64-v8a/libzygcore.so 26616 B
  lib/armeabi-v7a/libzygcore.so 23256 B
  lib/x86_64/libzygcore.so 21784 B

Real-device run (HONOR / Android 17)
  Mode A client: COLD start TotalTime 581ms, stable in foreground, normal UI, authorization restored, no anomalous files
  Mode B client: likewise starts normally
```

**Pitfalls encountered (all worked around in the scripts)**

1. **clang's implicit numbering**: temporaries and basic blocks share a counter; inserting new blocks breaks the syntax → first give everything names (`%1`/`1:` all named) before touching anything.
2. **phi and cross-basic-block SSA**: flattening breaks dominance relations → when detected, **conservatively skip that function** (better fewer than wrong); this time only `sha256_final` was skipped.
3. **Entry basic block has no label**: clang's allocas follow `{` directly; the parser must synthesize a label or instructions get dropped.
4. **`declare` between functions**: if block-splitting drops the content after the closing brace, it reports `use of undefined value '@atoi'`.
5. **`and/or/xor` constants cannot be split**: `x & 7 ≠ (x & 3) & 4` (this once genuinely broke HMAC, located by "bisecting pass by pass").

**Boundary** (must be stated clearly): OLLVM raises **static analysis** cost; runtime hooking of `InMemoryDexClassLoader` or a memory dump can still obtain the payload and KEK.
To align with commercial hardening, still needed: full `-O2` pipeline + more passes (string/constant/array obfuscation), white-box keys, anti-memory-dump, server-side signing (Mode B already provides this).

### 3.9 Hardening layer: R8 obfuscation + string encryption + DEX shelling

All three actions complete automatically inside `build_hardened.sh` (the original project source stays readable for continued AIDE Pro development; hardening happens only at packaging time).

**① R8 obfuscation** (`tools/harden/payload.pro` / `plain.pro`)
Shrinking + optimization + renaming + `-repackageclasses ''`; only what reflection and the manifest need is kept:
the Activity in `Manifest`, the payload entry `Real`, and the `R` resource class.

**② String encryption** (`tools/harden/strenc.py`)
Replaces every string literal in the source with `com.ziwei.zhouyi.obf.Dec.s("<base64>")`,
decoded at runtime with a `SHA-256(SEED‖counter)` keystream (`tools/harden/Dec.java`).
It blocks "full-text keyword search after decompilation", not cryptographic strength.

**③ DEX shelling** (clients only, `shell` mode)

```
Real business classes ──R8──> payload.dex ──AES-256-GCM──> assets/payload.bin
                                    ↑ KEK = HKDF-SHA256(hexagram shards + five-elements wheel, salt/info in Keybox.java)
Outer classes.dex = proxy MainActivity + Shell(DexClassLoader) + Keybox + Dec
Runtime: proxy onCreate -> Shell.load() decrypts to app private dir -> DexClassLoader -> reflectively instantiate Real -> hand over lifecycle
```

**Measured comparison (same device, same tool `dexdump`)**

| | Before hardening | After hardening |
|---|---|---|
| Mode A client dex class count | 31, all readable (`ZhouYi`/`GuaTable`/`Vault`/`RegVerify`/`ZhCodec`…) | Outer **7** (`MainActivity`/`Shell`/`Dec`/`R$*` + 1 obfuscated class), payload **22** with only `a`/`b`/`c`… left |
| Plaintext sensitive-string hits | `周易`, `大衍`, `乾`, `坤`, `注册码`, `ZYG-REGKEY-v1`, `ZYG-GUA-SHARD-v1`, `ZYG1`, `卦象` | **0 hits** (outer, payload, and key generator all 0) |
| `assets/payload.bin` | — | First 8 bytes have no DEX/ART magic; extracted, it cannot be opened (AES-256-GCM) |

**Rebuild commands**

```bash
bash build_hardened.sh ZhouYiGuardApp  dist/h/ZhouYiGuardTest_hard.apk shell   # client: shelling
bash build_hardened.sh ZhouYiLockApp   dist/h/ZhouYiLock_ModeB_hard.apk shell  # Mode B client: shelling
bash build_hardened.sh ZhouYiRegKeygen dist/h/ZhouYiRegKeygen_hard.apk plain   # key generator: R8+string encryption
bash build_hardened.sh ZhouYiSignTool  dist/h/ZhouYiSign_ModeB_hard.apk plain
```


**Real-device run verification (HONOR PTP-AN70 / Android 17)**

```
Mode A client (hardened): am start -W => Status: ok, LaunchState: COLD, TotalTime 619ms
                 Foreground window stable (no instant exit), diagnostic hook file empty = shell decrypt+load succeeded
                 UI renders normally, and the historical authorization was restored (serial 4457), encrypt/decrypt demo loop consistent
Mode B client (hardened): likewise COLD-started successfully, normal UI, authorization restored (serial 8693)
```

**Two pitfalls encountered (both written into the scripts)**

1. **Payload and shell class namespaces must be isolated**: if both use `-repackageclasses ''`, each generates `a`, `b`… in the default package.
   DexClassLoader delegation is **parent-first**, so `Lo/a;` in the payload resolves to `La;` in the shell → runtime type chaos and an instant crash.
   Now the payload uses `-repackageclasses 'o'`, the shell `'s'`, and single-dex projects `'p'`, with no overlap.
2. **Android 10+ forbids loading "writable files" as code** (`dex.setReadOnly()` may also throw directly).
   Now API 26+ uniformly uses `InMemoryDexClassLoader(ByteBuffer.wrap(bytes))`: **nothing touches disk**,
   both bypassing the restriction and denying unpackers a ready-made plaintext dex file; only API < 26 falls back to writing the private directory + DexClassLoader.

**Diagnostic hook**: when shell loading fails, the exception is written to `/sdcard/Android/data/<package>/files/shell_state.txt`
(the only readable channel when the vendor blocks logcat; automatically deleted on success). Production releases may remove this.

**Boundaries that must be stated clearly**

1. This **raises decompilation/patching cost**; it is not unbreakable: dynamic unpacking (hooking `DexClassLoader`, dumping memory, frida) can still obtain the payload.
2. The string-encryption key and the shell key are both inside the APK (the shell's fate); they only block static retrieval.
3. Real strengthening directions: OLLVM-compiled native verification, custom VM instruction set, white-box keys, server-side signing (Mode B already done) — see §8.

## 4. Code-level obfuscation (implemented + recommended additions)

**Implemented**
- Naming system: `ZhouYi`, `GuaTable`, `daYanStream`, `wuXingMix`, `regKek`, `line-position check`;
- Constant splitting: the master key is split into 8 shards and enters the KDF only after five-elements orchestration;
- Multi-path verification: fast rejection (HMAC 3 bytes) and real verification (GCM tag) are layered; the former is a decoy the attacker can "break";
- Honeypot codes + fake-authorization state machine + trap recording (`zyg_trap`);
- Device-fingerprint outer garment: hexagram names, twenty-eight lunar mansions, twenty-four solar terms display.

**Recommended additions (self-developed/commercial)**
| Technique | Tool | Effect |
|---|---|---|
| Control-flow flattening / bogus control flow / instruction substitution | OLLVM (NDK-compiled SO) | Static reading cost ×10 |
| String and constant encryption | Commercial hardening / self-developed | Reduces direct keyword search |
| Code virtualization (eight-trigram opcode VM) | Self-developed VM | Single-point blasting fails |
| DEX/SO encryption + runtime decryption | Hardening platform | Static tools fail directly |
| Polymorphic variation (different permutation-table seed per release) | Build script injects random seed | One crack cannot be reused |
| APK/SO signature self-verification | Self-developed | Blocks repackaging |

> Our **permutation table and code table are the natural hook for "change the seed every release"**: hand `LUOSHU`, `SHARD_ORDER`,
> and the `KDF_INFO` version number to the build script for randomization to achieve a "different maze per version".

---

## 5. Authorization operations (server side)

1. **Issuance service**: the private key stays only on the server; the client reports its device code → the server issues → records (device code, serial, term, channel).
2. **Revocation blacklist**: the client embeds (or pulls online) a serial-hash blacklist; a hit silently downgrades.
3. **Anomaly monitoring**: high-frequency issuance for one device code, one serial activated in many places, honeypot-code hits → judged as leakage/cracking behavior.
4. **Key rotation**: change the `KDF_INFO` version string + swap the shard table ⇒ old codes expire automatically (already reserved in this implementation).
5. **Daily stem-branch salt rotation**: binds the KEK to the issuance day; if configured "decryptable only on the same day", cross-day requires re-issuance (security ↑, offline experience ↓, tunable).
6. **Compliance**: the privacy policy states collected items (device fingerprint) explicitly and provides account-cancellation/data-deletion channels; no carrier data, no contacts collection.

---

## 6. Project structure and build

```
ZhouYiGuardApp/                     Test encryption app (AIDE Pro project)
├── AndroidManifest.xml             minSdk 19 / targetSdk 28 / exported=true
├── project.properties              target=android-28
├── res/layout/activity_main.xml    Main UI
├── res/layout/dialog_input.xml     Dialog: enter decryption registration code (incl. clipboard paste)
└── src/com/ziwei/
    ├── zhouyi/core/                 Kernel (byte-identical to the key generator's, pure Java, runs on desktop)
    │   ├── GuaTable.java            Sixty-four hexagrams + Hetu-Luoshu 64-element permutation + code-table codec
    │   ├── ZhouYi.java              Dayan divination + five-elements wheel + stem-branch salt
    │   ├── Hkdf.java                HKDF-SHA256 / HMAC-SHA256 / SHA-256
    │   ├── HexCrypto.java           AES-256-GCM / ChaCha20-Poly1305 / codec
    │   ├── Vault.java               Hexagram shards + five-elements orchestration + regKek
    │   ├── RegPayload.java          18-byte payload structure
    │   ├── ZhCodec.java             50-byte blob ↔ transcribable registration code
    │   ├── RegGen.java              Issuance (shared with key generator)
    │   └── RegVerify.java           Verification state machine
    └── zhouyiguard/
        ├── MainActivity.java        Dialog, verification, encryption demo, state machine
        ├── DevicePrint.java         6-byte device fingerprint + lunar-mansion/solar-term garment
        ├── KeystoreVault.java       Keystore/StrongBox seal/unseal
        ├── Sentinel.java            Anti-debug/anti-injection/Root/emulator detection
        ├── TimeGuard.java           Time-anchor anti-rollback
        ├── LicenseStore.java        Sealed credential storage
        └── Honey.java               Honeypot codes and trap recording

ZhouYiRegKeygen/                     Decryption key generator (AIDE Pro project, contains the same core directory)
ZhouYiLockApp/                       Mode B client (**public key only**)
├── src/com/ziwei/zhouyi/core/        GuaTable / ZhouYi / Hkdf / HexCrypto / RegPayload
├── src/com/ziwei/zhouyi/asym/        B64 / Der / PubKeys (public key only) / Blob2 / AsymVerify
└── src/com/ziwei/zhouyiguard/        MainActivity + DevicePrint + KeystoreVault + Sentinel ...

ZhouYiSignTool/                      Mode B key generator (**contains private key**)
├── src/com/ziwei/zhouyi/asym/        The above + PrivateKeys / Pem / Signer
└── src/com/ziwei/regkeygen/          MainActivity (device code / term / permissions / RSA toggle / decryption verification)

keys/                                ECDSA P-256 and RSA-2048 private+public keys (PEM, signing side only)
tools/cli/RegKeygenCLI.java          Command-line key generator
tools/selftest/SelfTest.java         Kernel self-test (12 assertions)
build_apk.sh                         Local build + signing script
```

### 6.1 Local one-click build (verified working on this machine)

```bash
bash build_apk.sh ZhouYiGuardApp   /storage/emulated/0/KB/08_加密测试套件/周易加密测试包/ZhouYiGuardTest.apk
bash build_apk.sh ZhouYiRegKeygen  /storage/emulated/0/KB/08_加密测试套件/周易加密测试包/ZhouYiRegKeygen.apk
```

Script internal chain (no Gradle / Android Studio needed):
`aapt2 compile → aapt2 link → javac(-source 8) → d8(--min-api 19) → package classes.dex → zipalign -f 4 → apksigner sign`.

### 6.2 AIDE Pro operation

1. Open AIDE Pro → `Open project` → select `/storage/emulated/0/KB/08_加密测试套件/周易加密测试包/工程/ZhouYiGuardApp` (or `ZhouYiRegKeygen`);
2. If prompted for a platform on first open, choose any of Android 28/29/30 (`project.properties` already says `target=android-28`);
3. `Run` (▶) = compile + install + launch; `Build` → `APK` generates the install package under `bin/`;
4. If AIDE reports "android-28 not found", change `targetSdkVersion="28"` in `AndroidManifest.xml` and
   `target=android-28` in `project.properties` to the highest platform number AIDE actually lists; nothing else needs changing.

---

## 7. Test records

### 7.1 Kernel self-test (`tools/selftest/SelfTest.java`, run on desktop JDK)

```
[PASS] Zhouyi code table 6bit round-trip (len 1..80) all consistent
[PASS] Hetu-Luoshu 64-element permutation is a bijection
[PASS] Five-elements wheel mix/inverse round-trip (len 1..64 x 5 seeds) all consistent
[PASS] This device + not expired => OK            [PASS] Different device => E_DEVICE
[PASS] Expired => E_EXPIRED              [PASS] One bit tampered => rejected (state 3)
[PASS] Universal code on another device => OK             [PASS] Permanent code still valid after 10 years
[PASS] Honeypot code => E_HONEY              [PASS] Registration code issued on a different day, elsewhere, decrypts
[PASS] Different issuance moments produce different code text       == All passed ==
```

### 7.2 Sample registration codes (try them directly in the test app)

**Universal code · permanent** (not device-bound, best for first verifying the flow):

```
ZYG1-cLe1Pzk-_8xINC0-_wVV4bJ-H4gGSHa-e4jghh9-~rAxhGn-AxMYutK-vHmYnlN-3enPCQv-882v
```

**Universal code · 365 days**:

```
ZYG1-c0AIKLr-7dKS4lJ-buKbfp2-~pzQ6by-LiYhnfs-fT0rMGQ-75rl4o9-oYdmIae-v~c492M-TfSg
```

**Bound to device `9F3A-2C14-B7D0` · 30 days** (example device code; on your machine it will necessarily reach "does not match this device", for verifying device binding):

```
ZYG1-c2Xn7Kf-w_juQr9-~5JLcQ8-2eNkTfH-glsQMS8-~1d0iq1-g5Q3pfS-j7lGdWK-_i1BIh8-poCL
```

**Honeypot code**: `ZYG0-HNY_demo_25` (when the app hits it: the UI shows "authorized", but all business data is forged, and the trap is recorded)

Command-line verification echo (`RegKeygenCLI dec`):

```
Conclusion     : registration code valid  (internal code 0)   Payload : v1 · serial 1001 · device FF-FF-FF-FF-FF-FF (universal) · expiry permanent · permissions 0x7
Conclusion     : registration code does not match this device (internal code 7)  ← verifying the above bound code against a different device code
```

### 7.3 On-device integration

The APK was pushed and installed via `adb push + pm install-create/write/commit`.
This device (HONOR PTP-AN70 / Android 17) requires biometric fingerprint confirmation at the **installation stage** (system-level security policy);
you need to press your fingerprint once on the phone to complete installation; after installation, the app pops up an "enter decryption registration code" dialog on launch.

---

## 8. Production upgrade path

### 8.1 Mode B: asymmetric signing (**implemented, see §3.8**; production default)

Mode A (this demo) uses a symmetric master key, so the client must hold decryption capability ⇒ a reverser who obtains the shards can build their own key generator.
The production form should become **client holds only the public key**:

```java
// Server (private key only on the server)
Signature s = Signature.getInstance("SHA256withRSA");
s.initSign(privateKey);
s.update(payloadBytes);                 // payload = device code|absolute expiry timestamp|permissions|serial
byte[] sig = s.sign();
String code = "ZYG2-" + b64(payload) + "-" + b64(sig);

// Client (public key only; reversing out the public key still cannot sign new codes)
Signature v = Signature.getInstance("SHA256withRSA");
v.initVerify(publicKey);
v.update(payloadBytes);
if (!v.verify(sigBytes)) return DEGRADE;    // silently downgrade on failure
```

Key points: the payload contains **both** "plaintext readable fields" (for the UI to show remaining days) and the signature (anti-forgery);
expiry judgment remains a single `expiry < now`; revival/revocation rely on an online CRL or serial blacklist.
An RSA-2048 signed code is about 400 characters; APK size grows by < 2 KB (actually smaller than Mode A).

### 8.2 Hardening and virtualization adoption order (by cost-effectiveness)

1. **P0**: AES-256-GCM + Keystore + asymmetric signing + unified expiry timestamp (this implementation's Mode B form)
2. **P1**: String encryption + OLLVM-obfuscated native verification functions + anti-debugging (this implementation's Sentinel already provides the skeleton)
3. **P2**: DEX/SO fragmentation + dynamic loading + silent downgrade + honeypot (this implementation already provides silent-downgrade/honeypot skeletons)
4. **P3**: Zhouyi-garment randomization + polymorphic variation + custom VM + server-side anomaly monitoring

### 8.3 Performance budget

| Item | Target | This implementation, measured |
|---|---|---|
| APK increment | < 300 KB | 33 KB |
| Cold-start increment | < 50 ms | No IO, no network, negligible |
| Verification time | < 5 ms | HKDF ×2 + AES-GCM ×1 ≈ 1 ms order |
| Memory | < 200 KB | No native, no large resident tables |

---

## 9. Risks and taboos

1. **Do not invent cryptographic algorithms**: the Zhouyi layer can only be the outer garment; the lock core always uses AES-GCM/ChaCha20-Poly1305 + HKDF.
2. **Do not over-rely on obfuscation**: obfuscation only delays reversing and cannot replace key management; a key held by the client = eventually reconstructed.
3. **Do not collect privacy in violation of rules**: do not collect IMEI/contacts/location; collected items must be stated in the privacy policy and consented to.
4. **No "self-destruct/deleting user data"**: that crosses the boundary of authorization protection; only feature downgrade.
5. **The ceiling of offline authorization**: fully offline + controllable time ⇒ the "change system time + memory patch" contest always exists;
   critical authorization should introduce online verification (can be low-frequency, asynchronous, failure-tolerant).
6. **Export controls and compliance**: AES-256 is restricted in some jurisdictions; confirm local regulations before commercial release.

---

## 10. Disclaimer

This deliverable is a **technical demonstration of offline authorization protection**: for protecting the legitimate rights of your own applications, and for
anti-reversing capability verification in security exercises. Do not use it on any unauthorized software, device, or service. The user bears compliance responsibility themselves.

---

# Zhouyi Encryption Test Package · User Guide

## 1. Where the files are

```
/storage/emulated/0/KB/09_工具与脚本/
├── dist/ZhouYiGuardTest.apk       ← Test encryption app (launch dialog asks for a decryption registration code)
├── dist/ZhouYiRegKeygen.apk       ← Decryption key generator (generate / decrypt registration codes)
├── dist/ZhouYiKeygenCLI.jar       ← Command-line key generator (runs in Termux/on a computer)
├── dist/ZhouYiLock_ModeB.apk      ← [Mode B] Client: public key only, no issuance capability
├── dist/ZhouYiSign_ModeB.apk      ← [Mode B] Key generator: contains private key, responsible for signing
├── dist/ZhouYiSignCLI_ModeB.jar   ← [Mode B] Command-line key generator (genkeys/gen/dec/keysinfo)
├── keys/                          ← [Mode B] Signing private keys (key-generator side only, do not distribute)
├── ZhouYiLockApp/                 ← [Mode B] Client project (openable in AIDE Pro)
├── ZhouYiSignTool/                ← [Mode B] Key-generator project (openable in AIDE Pro)
├── ZhouYiGuardApp/                ← Test app's AIDE Pro project (open, compile, install directly)
├── ZhouYiRegKeygen/               ← Key generator's AIDE Pro project
├── build_apk.sh                   ← Local one-click build script (aapt2+javac+d8+zipalign+apksigner)
├── tools/cli/RegKeygenCLI.java    ← Command-line key generator source
├── tools/selftest/SelfTest.java   ← Kernel self-test
└── 加密算法的实现.md               ← Algorithm and architecture document (read this first)
```

---

## 2. Installation (**this step requires you to press your fingerprint once**)

This device (HONOR / Android 17) mandates biometric authentication for "unknown-source installation"; adb cannot confirm for you, therefore:

**Method A (tap on the phone)**
1. Open "File Manager" → go to `Internal storage/Crack/dist/`;
2. Tap `ZhouYiGuardTest.apk` → "Continue" → "Continue installing" → **press fingerprint**;
3. Install `ZhouYiRegKeygen.apk` the same way.

**Method B (via adb; the packages have already been pushed for you)**
```bash
adb shell pm install -r -t /data/local/tmp/zygt.apk     # test app
adb shell pm install -r -t /data/local/tmp/zygk.apk     # key generator
# The phone pops up "Continue → Continue installing → fingerprint"; one press completes it
```
You can also open the project in AIDE Pro and `Run` directly; AIDE's built-in install flow goes through the same one fingerprint confirmation.

---

## 3. Run the full flow in 30 seconds

1. Open **Zhouyi Encryption Test** (the test app):
   - The first screen shows `Device fingerprint (the key generator needs it): XXXX-XXXX-XXXX`
   - **On launch, a dialog pops up: "Please enter the decryption registration code"** (this is the step the task requires)
2. For quick verification, use the **universal permanent code** directly (not device-bound):

```
ZYG1-cLe1Pzk-_8xINC0-_wVV4bJ-H4gGSHa-e4jghh9-~rAxhGn-AxMYutK-vHmYnlN-3enPCQv-882v
```

   Long-press the registration code to copy → back to the app → tap "Paste from clipboard" → "Verify registration code" → status becomes **Authorized**.

3. Generate a registration code **bound to your own device**:
   - Open the **Zhouyi Decryption Key Generator**;
   - Fill "Device fingerprint" with the string from the test app's first screen (or **long-press the device code on the app's first screen to copy it automatically**, then tap "Paste" in the key generator);
   - Choose a term (1/7/30/90/180/365 days or permanent), tick permissions, fill in a serial;
   - Tap "Generate registration code" → "Copy" → back to the test app and paste to verify.

4. In the test app, tap "Run encryption/decryption demo" to see:
   - The issued stem-branch salt, AES-256-GCM ciphertext, decryption loop-back, hexagram-name mapping, five-elements-wheel seed;
   - Keystore sealed length and unsealing result (whether the hardware vault is in effect is shown truthfully).

---

## 4. Key-generator essentials

## 3·B. Mode B quick start (asymmetric signing, client holds only the public key)

Mode A's client carries the symmetric master key; a reverser who reconstructs the shards can build their own key generator; **Mode B moves all issuance capability into the key generator**,
and the client embeds only the public key, so decompilation can only replay codes signed by others.

| App | Package | Role |
|---|---|---|
| Zhouyi Encryption Test (Mode B) | `com.ziwei.zhouyilock` | Client: public-key verification, **contains no private key** |
| Zhouyi Key Generator (Mode B) | `com.ziwei.zhouyisign` | Signing side: holds the private key, `ECDSA-P256` (short code) or `RSA-2048` (long code) |

1. Install both APKs (as above, one fingerprint press);
2. Open the client's first screen and copy down this device's **device code** (the client shows no key information);
3. Open the key generator, paste the device code → choose a term → (optionally tick **RSA-2048**) → generate the registration code;
   - When you need to check the public key, look at the first line of the key generator's log (or command-line `keysinfo`); both ends should match:
     EC = `CD3E 9873 9704 6B4D`, RSA = `3B67 F3C5 5AED 0A88`;
4. Back in the client, paste to verify → status becomes "Authorized".

**Sample code already signed for you (bound to this device's code C407-CD4E-CE1E, permanent, full permissions)**

```
ZYG2-eM79IdY-tdsHJEU-6EQ0P_7-~toWwr0-oOBk8t5-NJ9vVdA-RGNEfoo-lF~MNAj-jIVc6Rp-0U3~Sk1-V3gNyiJ-BbJkS8w-kmifW3B-Sb7a22p-g3tRUYW-mUxtyfW-Rcq
```

**Universal code (not device-bound, permanent, works on any machine)**

```
ZYG2-eM79IdY-td7ZJEL-~EQUO_7-GYfWJB0-o48~E65-GntG9Wd-NqnXJ9Q-pZuFHdM-eunTP7X-Ga0leCM-HsPVCmD-6E9Rg50-BJuNnAs-VYqZ82Z-kaSHQrs-36q5ZCy-Cwy
```

Command-line version (server role, private key in files):

```bash
java -jar dist/ZhouYiSignCLI_ModeB.jar keysinfo                       # compare both ends' public-key fingerprints
java -jar dist/ZhouYiSignCLI_ModeB.jar gen C407-CD4E-CE1E 0 7 6001    # device-bound + permanent
java -jar dist/ZhouYiSignCLI_ModeB.jar gen FF-FF-FF-FF-FF-FF 365 7 6002 rsa   # universal code + RSA long code
java -jar dist/ZhouYiSignCLI_ModeB.jar dec "ZYG2-..." C407-CD4E-CE1E  # verify with the client public key
java -jar dist/ZhouYiSignCLI_ModeB.jar genkeys keys                   # rotate keys (old codes expire immediately)
```

> Key point: `Zyg1` (Mode A) and `ZYG2` (Mode B) are **not interchangeable** — the Mode B client judges an old ZYG1 code a format error outright;
> and an attacker forging a new code from the Mode B client source gets stuck at `E_SIG` (signature verification failure).


- **Device fingerprint**: 12 hex digits, hyphens allowed; `FF-FF-FF-FF-FF-FF` is the **universal code** (testing only).
- **Term**: what is written is an **absolute expiry timestamp**; the client has no month/quarter/year branches, so patching jumps cannot manufacture time.
- **Permission bitmap**: basic=1 / advanced=2 / export=4 (stackable).
- **Serial**: used for the revocation blacklist and tracking.
- **Decryption verification area**: decodes any registration code's payload (device code/expiry/remaining days/permissions/hexagram/stem-branch salt).
- **Honeypot code** button: generates a `ZYG0-…` fake code; when the app hits it, the UI shows "Authorized" but the business data is all forged,
  and the device fingerprint and time are recorded in `zyg_trap`.

Command-line version (Termux / computer, needs JDK 8+):

```bash
java -jar dist/ZhouYiKeygenCLI.jar gen FF-FF-FF-FF-FF-FF 0 7 1001   # universal + permanent
java -jar dist/ZhouYiKeygenCLI.jar gen 9F3A-2C14-B7D0 30 7 2001     # device-bound + 30 days
java -jar dist/ZhouYiKeygenCLI.jar dec "ZYG1-..." 9F3A-2C14-B7D0    # decryption verification
java -jar dist/ZhouYiKeygenCLI.jar honey trace-01                   # honeypot code
```

---

## 5. Opening / recompiling with AIDE Pro

1. AIDE Pro → `Open project` → choose `ZhouYiGuardApp` (or `ZhouYiRegKeygen`);
2. If asked for a platform, any of Android 28/29/30 works (`project.properties` already says `target=android-28`);
3. `Run` = compile + install + launch; `Build → APK` generates the install package into the project's `bin/`.

> If AIDE reports "android-28 platform not found": change `targetSdkVersion="28"` in `AndroidManifest.xml`
> and `target=android-28` in `project.properties` to the highest platform number in AIDE's list; nothing else needs changing.

**Packaging without AIDE also works** (verified on this machine):

```bash
cd /storage/emulated/0/KB/09_工具与脚本
bash build_apk.sh ZhouYiGuardApp  /storage/emulated/0/KB/08_加密测试套件/周易加密测试包/ZhouYiGuardTest.apk
bash build_apk.sh ZhouYiRegKeygen /storage/emulated/0/KB/08_加密测试套件/周易加密测试包/ZhouYiRegKeygen.apk
```

---

## 6. Common phenomena explained (all by design)

> UI information policy: **no client (A / B) displays internal information such as algorithm names, keys, or fingerprints**; the log area keeps only functional status
> and internal codes (solely for you to debug the key generator). The key generator/signing side retains signing-related information for operator reconciliation.

| Phenomenon | Meaning |
|---|---|
| After entering a correct code, the status is "Activation complete (restricted)" | The environment self-check judged it suspicious (debugger/Root/injection/time rollback); **silent downgrade**, no error popup |
| The test app's demo result looks "computed" but the data is wrong | Honeypot code hit → **fake authorization**, forged data returned |
| Using the same registration code on another phone | Device binding mismatch → silently downgraded to trial |
| The "hexagram" decoded by the key generator differs from what generation displayed | Hexagram names merely map different byte streams to hexagrams as decoration; they do not participate in verification |
| After clearing app data, reopening still shows unauthorized | The authorization credential was stored Keystore-sealed; clearing data destroys it, so the code must be re-entered |

---


## 7·B. Hardened APKs (R8 obfuscation + string encryption + DEX shelling)

`dist/h/` contains the **hardened builds** (functionally identical to the `dist/` originals, but decompilation reveals no implementation):

| File | Hardening method |
|---|---|
| `ZhouYiGuardTest_hard.apk` (Mode A client) | R8 obfuscation + string encryption + **DEX shelling** (real classes in `assets/payload.bin`, AES-256-GCM-encrypted) |
| `ZhouYiLock_ModeB_hard.apk` (Mode B client) | As above |
| `ZhouYiRegKeygen_hard.apk` / `ZhouYiSign_ModeB_hard.apk` | R8 obfuscation + string encryption (key generators need to stay debuggable, so no shell) |

**Verify it yourself at a glance (optional, read-only, no install)**

```bash
cd /storage/emulated/0/KB/09_工具与脚本
unzip -l dist/h/ZhouYiGuardTest_hard.apk     # you will see assets/payload.bin; classes.dex is only 7 KB
mkdir -p /tmp/v && unzip -o dist/h/ZhouYiGuardTest_hard.apk classes.dex -d /tmp/v
/usr/opt/bt/dexdump /tmp/v/classes.dex | grep 'Class descriptor'    # only 7 shell classes left, no ZhouYi/GuaTable
# To look at the payload too: decrypt first (shell key required)
java -cp toolchain/kt Unpack /tmp/v/assets/payload.bin /tmp/v/payload.dex
/usr/opt/bt/dexdump /tmp/v/payload.dex | grep 'Class descriptor'    # all o.a / o.b …, only Real keeps its name
```

Measured: the hardened packages cold-start normally on HONOR / Android 17, with functionality identical to the unhardened builds (historical authorization also restores).

**Rebuilding the hardened packages**

```bash
# Build the native module separately (OLLVM-style three passes + 3 ABIs) and run the real-device semantic self-test
bash tools/ollvm/build_native.sh
# Client hardened package (automatically includes lib/<abi>/libzygcore.so)
bash build_hardened.sh ZhouYiGuardApp dist/h/ZhouYiGuardTest_hard.apk shell
```

**What is in the hardened build now (layer by layer)**

| Layer | Technique | What decompilation shows |
|---|---|---|
| Outer dex | Proxy Activity + `Shell` | Only shell classes and the two native declarations `nk/ne` |
| payload | `assets/payload.bin` encrypted dex | Extracted, it still cannot be opened (KEK is in the .so) |
| Class names/strings | R8 renaming + string encryption | All `o.a`/`o.b` and base64 ciphertext |
| native | OLLVM-style three passes + JNI dynamic registration + string XOR | State-machine jump tables, symbol table down to `JNI_OnLoad`, 0 plaintext strings |

> Boundary: this raises reversing cost; it is not unbreakable — runtime hooking of `DexClassLoader` or dumping memory can still obtain the payload.
> What AIDE Pro compiles is the **unhardened** source (for your debugging convenience); for hardened packages use the scripts above.

## 7. Troubleshooting

- **App won't install**: confirm you pressed your fingerprint; or use `adb shell pm install -r -t /data/local/tmp/zygt.apk`.
- **Dialog doesn't appear**: it pops up only in the "unauthorized" state; when already authorized, the main UI's "Enter decryption registration code" button reopens it.
- **Registration code pasted but reported malformed**: registration codes are case-sensitive and must include the full `ZYG1-` prefix and all hyphens.
- **Reported expired**: use a permanent code instead, or re-select a term in the key generator and regenerate (issuance time follows the key generator device's clock).
