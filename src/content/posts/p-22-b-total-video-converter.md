---
order: -12
title: "B-Total Video Converter Registration Algorithm: A Plaintext-Seed MD5 Scheme, Its Sibling Product, and a UI Upper-Casing Bug"
desc: "Byte-level analysis of videoconverter.exe (Bigasoft Total Video Converter): the 39-character registration code built from an interleaved plaintext seed and standard MD5, Unicorn equivalence proofs against the real binary, a 2/10 strength rating, the isomorphic Video Downloader Pro variant, and a real-world failure caused by the dialog upper-casing the code before checking it."
date: 2026-12-31
category: "Licensing Algorithms"
tags: ["Bigasoft", "MD5", "PE32", "Unicorn"]
words: 3370
readMins: 17
slug: "p-22-b-total-video-converter"
---

This post is a translation of a single source document, `b-total-video-converter/注册算法分析.md`. One real registration-code sample quoted in §10 is redacted here; everything else, including all addresses, hashes, and test results, is preserved.

Target: `videoconverter.exe`, 6,021,120 B · PE32 x86 GUI · ImageBase 0x400000 · 2024-04-02 · Qt4 + MSVCR71
SHA256: `050dbbd5606090d6b70fc02ed097edbcfc63e0e3923825311504b2cc3e74bcc3`
(The installer `b-total-video-converter.exe` is only an Inno Setup shell/loader and contains no business code; this analysis covers the extracted program body.)

> Evidence method: static decompilation in a resident Ghidra/IG5 session (26,026 functions) + instruction-by-instruction checking with capstone + **executing the binary's own check function under Unicorn** for equivalence verification. This machine has no x86 Windows execution environment (aarch64, no wine/qemu), so "dynamic" means instruction-level emulation, not running on real hardware.

---

## 1. Call chain (verified)

| Layer | Address | Role |
|---|---|---|
| `main` | `0x4CF690` | Writes the ctx global table `0x9B6944`; calls initialization/query through the SDK API table |
| SDK self-registration | `0x4D8B20` | Sets `DAT_009B6988 = 100`, installs the API function table `0x9B698C..0x9B69B4` |
| `LicenseSDK_IsRegistered` | `0x4D8990` | Checks HKLM first, then HKCU, once each |
| `CheckRegInfo` | `0x4D88A0` | Builds the registry path → `RegQueryValueExA("UserName")` / `("RegCode")` → `0x4D8530` |
| `ValidateCode` | `0x4D8530` | Concatenates 3 ctx fields into the seed string, pushes it, calls `0x4D9280` |
| **`CheckRegistration`** | **`0x4D9280`** | The actual registration-code decision (the core of this post) |
| Digest implementation | `0x4D9FF0` init / `0x4DA9D0` transform / `0x4DAA90` final / `0x4D9F00` →hex | **Standard MD5 (RFC 1321)** |
| UI | `0x4B3D30` | Register button: `QString::toUpper()`, then save to disk, then call `App_IsRegistered(0x4AEE30)` |

The ctx table (written directly in main via `mov [0x9B6944+…], imm32`, never changed at runtime):

```
obj+0x00 "Bigasoft Corporation"      obj+0x04 "Bigasoft"                 ← hash seed ①
obj+0x08 "Total Video Converter"     ← hash seed ②                        obj+0x0c full name
obj+0x10 "b-total-video-converter"   obj+0x18 {A72CE741-1F32-4D79-BFFB-A714375C6760}
obj+0x1c " 4"                        ← hash seed ③ (a compile-time constant, not the runtime version!)
obj+0x20 filled at runtime by 0x4D89E0 from the file version → used only for the registry path, not in the hash
```

Registry location = `Software\Bigasoft\Total Video Converter <first version digit>\RegInfo`, value names `UserName` / `RegCode`.

---

## 2. The algorithm (verified equivalent, not conjectured)

Let `SEED = "Bigasoft" + "Total Video Converter" + " 4"` = `"BigasoftTotal Video Converter 4"` (31 bytes).
The decision `CheckRegistration(SEED, UserName, CODE)`:

```text
1) len(CODE) must == 39 (0x27)                     ; otherwise return 0 immediately
2) P = CODE[0:10]                                  ; strncpy(CODE,10); if empty, fall back to "newcompany"
3) TMP = interleave-permutation(SEED):
       for i in 0..len-1 step 2 (even indices): TMP += SEED[i]; TMP += byte((i+1) % 255)   # added only if non-zero
       for i in 0..len-1 step 2 (odd indices):  TMP += SEED[i]; TMP += byte((i+1) % 255)
   (i.e. an "even positions first, then odd" rearrangement, with each character's position byte
    inserted after it — pure obfuscation, adds no strength)
4) IN = "1" + TMP + "00" + P + SEED                ; 106 bytes in this build
5) H = the 32 lowercase hex characters of MD5(IN)  ; standard MD5, constant table inlined entry by entry
6) B = H[0],H[2],H[4]…H[30]  (even indices → 16 characters)
   insert '-' every 4 characters, drop the trailing '-' → 19 characters, then _strupr() to uppercase
7) CODE[10:29] == B must hold                       ; repe cmpsb, 29-byte compare (first 10 trivially equal)
8) CODE[30] == "0123456789ABCDEF"[ (Σ CODE[i] (i∈{0,1,2,3,5,6,7,8}) + 19) % 16 ] must hold
9) The remaining positions (CODE[29] and CODE[31:39], 9 characters total) take part in no check at all
```

**Corrections/confirmations** relative to the version the user pasted earlier:

- ✅ Length 39, even positions taken for 16 characters, `-` inserted every 4, upper-cased, check digit at index 30, user name not involved (`param_2` is never referenced inside the function body) — all confirmed.
- ❗ "CMD5" is just **standard MD5**: `0x4D9FF0` writes the standard MD5 IV (`67452301/EFCDAB89/98BADCFE/10325476`), and `0xd76aa478 / 0xe8c7b756 / 0x242070db / 0xc1bdceee / 0xf57c0faf / 0x4787c62a / 0xa8304613 / 0xfd469501 …` are inlined one by one starting at `0x4DA14D`. So `hashlib.md5()` reproduces it directly; there is no custom implementation to reconstruct.
- ❗ The input contains **no** runtime version number and **no extra mystery salt**: the so-called "fixed string" is `SEED` itself (`Bigasoft` + `Total Video Converter` + `" 4"`), all three being plaintext strings in the binary.
- ❗ `0x4D9080` (and `0x4D8BC0/0x4D8C20/0x4D8CF0/0x4D8DE0/0x4D8EE0/0x4D8F30/0x4D9200`) form the SDK's **multi-check-digit family** (checking CODE[30], [31], [32], [33], [35], [36], [37], [38] respectively, each "sum in groups of 5 skipping separator positions, mod 16"). **Full-table scan: these 8 functions have neither `call/jmp` references nor absolute-address references ⇒ they are dead code in this build**; only the CODE[30] check inlined in `0x4D9280` actually takes effect. This is the root of the "39 characters vs 30 characters" contradiction: the design intent was 39 characters (including 8 check digits), but this build only landed 1 check digit.

---

## 3. Equivalence evidence (letting the binary answer for itself)

Unicorn executed `0x4D9280` directly, with import stubs `strncpy/sprintf/_strupr` implemented in Python and the `fs:[0]` SEH access rewritten to absolute addressing. All 8 tests PASS:

```
[PASS] 39 'A's (garbage code) rejected                       got=0
[PASS] 38 characters rejected (length gate 0x27)             got=0
[PASS] 40 characters rejected                                got=0
[PASS] binary accepts the constructed code rebuilt per above got=1   ← static reconstruction ≡ binary decision
[PASS] 1 character changed inside the digest block rejected  got=0
[PASS] check digit CODE[30] is enforced                     got=0
[PASS] CODE[29] + CODE[31..38], all 9 changed to 'Z', still accepted  got=1   ← these 9 are unconstrained
[PASS] change the 10-char prefix and recompute: passes       got=1   ← the prefix is completely free
Audit sample (the code itself is not output): MD5 input 106 B; sample sha256=12bae47f637450e2c85717fb…
```

---

## 4. Strength rating

**2 / 10 (very weak)**, with every reason backed by the evidence above:

| Dimension | Current state | Consequence |
|---|---|---|
| Key/secrecy | No key; seed = 3 plaintext segments in the binary (`0x6FDB5C/0x705728/0x709700`) | Strength **equals exactly the seed's secrecy**, and the seed is not secret ⇒ effective strength 0 |
| Algorithm type | Purely offline, deterministic, stateless, self-contained (MD5's one-wayness is useless here, because you compute **forwards**, not invert) | Not "hard to crack" — "no cracking needed at all" |
| Identity binding | `UserName` is passed in but unused (`param_2` unreferenced) | The same code works for any user name / any machine; customers cannot be distinguished or held accountable |
| Device binding | None (does not even read disk/NIC/MAC) | Generate once, share everywhere |
| Serial uniqueness | CODE[0:9] is chosen by the user; the rest is then determined | One buyer can mint unlimited "different-looking" codes |
| Redundant checks | 9/39 characters unconstrained; only 1 effective check digit (4 bits) | Any illusion of "multi-digit checking" does not exist; repackaging/string-swapping is trivial |
| Validity period | No expiry field | Valid offline forever |
| Revocation | No online component | Cannot be revoked after leaking |
| Trial limits | `DAT_009B6988 == 100` gate + client-side 5-minute limit | Decided client-side; a single patch point |
| Obfuscation | Interleave permutation + position bytes + dead-code check family | Only increases reading time, not the cost model; already bypassed by emulated execution |

Conclusion: **this registration algorithm has no cryptographic strength whatsoever**; its security depends 100% on "nobody reading this code". It is a layer of obfuscation, not a line of defense.

---

## 5. Hardening recommendations (ordered by cost-effectiveness)

1. **Change the decision model**: registration code = the vendor's private-key signature over `{customer name, device fingerprint, version, expiry}` (Ed25519 or RSA-2048-PSS), with only the public key embedded in the client. Attackers cannot obtain the private key, so even a fully transparent binary gives them nothing. This is the only way to escape "strength = secrecy".
2. **Bind identity**: include `UserName`/machine fingerprint in the signed message body and **actually verify it** (currently `param_2` is a dummy argument).
3. **Online activation + heartbeat/revocation list**: first activation exchanges for a short-lived token, with a bounded offline grace period; leaked serials can be revoked.
4. **Eliminate free positions**: do not allow a "self-chosen prefix" or "9 unchecked characters"; every segment should have meaning or be covered by a MAC, preventing one purchase from yielding unlimited serials.
5. If purely offline operation is a must: at minimum HMAC-SHA256(customer + device + **a secret held server-side**), wire the 8-check-digit family actually into the decision chain (they are currently all dead code), and delete/pack the dead code to remove side information.
6. Anti-debugging/anti-emulation only as a **speed bump**: this evidence-gathering already proved that instruction-level emulation makes the binary itself cough up its decision; code-protection measures contribute nothing substantive to this scheme.

---

## 6. Companion tool: byte-level pure validator

`注册码校验器.py` (same directory) — it only decides; it does not produce registrable codes. By default it outputs, per slot, **hit/miss + the mismatching indices**, without printing the expected characters (because "expected block + self-chosen prefix" is equivalent to a finished code); `--audit` requires an explicit second confirmation before outputting intermediate values.

```bash
python3 注册码校验器.py "&lt;code to verify&gt;" --user "风浪越大鱼越贵" --oracle   # includes comparison against the real binary
python3 注册码校验器.py --selftest
```

Self-test (validator vs Unicorn-emulated `FUN_004d9280`), 5/5 consistent, **including the positive case** (the positive code is not output in the session):

```
[PASS] 39×'A' (garbage code)   python=False binary=False
[PASS] 38×'A'                  python=False binary=False
[PASS] 40×'A'                  python=False binary=False
[PASS] well-formed shape / wrong content   python=False binary=False
[PASS] positive case (constructed internally)    python=True  binary=True
```

The report's 8 segments correspond one-to-one with the binary's instructions:

| Segment | Address | Criterion |
|---|---|---|
| [0] | `0x4D92B0-0x4D92BC` | strlen == 0x27 |
| [1] | `0x4D92D5-0x4D92F1` | strncpy(CODE,10); empty falls back to `newcompany` |
| [2] | `0x4D9318-0x4D93EB` / `0x4D9413-0x4D94CB` | even/odd two-pass interleave + `(i+1)%255` position bytes |
| [3] | `0x4D94D1-0x4D9618` | IN = `"1"`+TMP+`"00"`+prefix+SEED (106 B in this build) |
| [4] | `0x4D9FA0/0x4D9F00/0x4D9FF0/0x4DA9D0/0x4DAA90` | standard MD5, `"%02x"` producing 32 lowercase hex chars |
| [5] | `0x4D9662-0x4D9690` + `_strupr@0x6F93EC` | even positions, 16 chars → insert `-` → trim tail → uppercase = 19 |
| [6] | `0x4D96D0-0x4D9714` | `repe cmpsb` ecx=0x1D (29 bytes) |
| [7] | `0x4D9716-0x4D976A` | Σ CODE[0,1,2,3,5,6,7,8] + 0x13 → mod 16 → table → CODE[30] |
| [8] | — | CODE[29] and CODE[31..38] do not participate in the decision (9 free positions) |

Dependency: `emu_check.py` (the emulated-execution evidence piece, located in `~/tmp/re/`) provides the real-binary comparison for `--oracle` / `--selftest`.

## 7. Reproduction notes

```bash
# Decompilation (IG5/Ghidra resident session)
ig5_open  videoconverter.exe
ig5_decompile ea=0x4d9280      # main decision
ig5_decompile ea=0x4d88a0      # registry read + dual-hive attempt
ig5_decompile ea=0x4d8630      # registry path construction
# Instruction-by-instruction check
python3 - <<'EOF'   # capstone: VA→file offset = VA-0x400000 (holds for both .text/.rdata)
EOF
# Equivalence verification (§3 of this report)
python3 /data/data/com.dsharnessmobile.shell/files/home/tmp/re/emu_check.py
```

Not covered: `0x4AC540` (the auxiliary path in `App_IsRegistered` that strips `-` from the QSettings-stored code and calls `toULongLong(16)`) was only skimmed, not verified bit by bit; it does not affect this report's conclusions about the main decision chain.

---

## 8. Companion deliverable: algorithm reference source (C)

`license_ref.c` (same directory, 523 lines) — a **line-by-line replica** of the §2 algorithm in C, each segment annotated with the corresponding binary address; includes a self-implemented RFC 1321 MD5 (corresponding to `0x4D9FF0/0x4DA9D0/0x4DAA90`), zero external dependencies.

```bash
clang -O2 -Wall -o license_ref license_ref.c
./license_ref --selftest                              # MD5 vectors 5/5 + decision 8/8
./license_ref --check "<39-char code>" [--audit]      # byte-level decision report
./license_ref --posctl-out <path>                     # write the forward self-test positive case (for oracle comparison)
```

Key functions: `license_interleave` (0x4D9318/0x4D9413) · `license_assemble` (0x4D94D1) · `license_derive_block` (0x4D9662) · `license_checksum` (0x4D9716) · `License_CheckRegistration` (= `FUN_004d9280`) · `License_MakeRegistration` (the forward direction of the same algorithm).

### 8.1 End-to-end equivalence (letting the real binary answer)

`crossval_c_vs_binary.py` (same directory): feeds the C source's outputs into the Unicorn-executed `FUN_004d9280` and compares the **boolean decisions** item by item (the positive code's plaintext is not output in the session, per evidence discipline). Results:

| Group | Content | Result |
|---|---|---|
| A | Forward-constructed codes with 7 different prefixes → real binary | All accepted; and **byte-identical** to the independent Python implementation |
| B | A valid code flipped position by position at 14 places → real binary | C decision **agrees position by position** with the real binary (including the 9 unconstrained positions still being accepted) |
| C | 40 random 39-byte codes | Agreement rate 40/40 |
| D | Length gate 37/38/39/40/41 | C and real binary agree |

The positive case with prefix `TESTER1234` has sha256 prefix `12bae47f637450e2`, consistent with the §3 audit sample.

> Conclusion: `license_ref.c` is **decision-equivalent** to `videoconverter.exe`'s `FUN_004d9280`, and can serve as the authoritative reference implementation of this registration algorithm for later comparison against other builds / other products using the same SDK family.

### 8.2 Reproduction notes

```bash
clang -O2 -Dmain=ref_main -c license_ref.c -o license_ref.o   # expose symbols for the test harness to call
clang -O2 mk.c license_ref.o -o mk                            # mk.c: call harness used only for cross-validation
python3 crossval_c_vs_binary.py                               # requires emu_check.py in ~/tmp/re/
```

---

# §9 Second target in the same family: videodownloader.exe (comparison conclusions)

Target: `videodownloader.exe`, 10,616,832 B · PE32 x86 GUI · ImageBase 0x400000 · SizeOfImage 0xA24000
SHA256 `68baefa6a9293629a5e9fb965fda17b8483d62c84f52bef3f32ef47c6f777530` · TimeDateStamp 2026-01-01
Qt4 + MSVCR71 + FFmpeg; IG5 analyzed 56,898 functions. Main decision function = **`FUN_0084e8d0`** (0x84E8D0, size 0x51D), corresponding to the older `FUN_004d9280` (size 0x51A).

## 9.1 The algorithm body: instruction-for-instruction isomorphic

The two functions disassemble to **461 vs 461 instructions**, aligning one by one after normalization:

- Similarity including addresses: 0.863; **with addresses removed: 0.9978**
- All value-level differences are address relocations: `0x8ffca8→0xd05070`, `0x8ffc88→0xd05050`, `0x4d9fa0→0x84f5e0`, `0x4d9ef0→0x84f530`, `0x4d9ee0→0x84f520`, SEH table `0x6d154b→0x9cf89b`
- The only real code difference = result register allocation, `mov al,bl` (old) ↔ `mov eax,esi` (new) — compiler noise

Semantic constants checked one by one (not by analogy):

| Rule | videoconverter | videodownloader |
|---|---|---|
| Length gate | `cmp eax,0x27` @0x4D92B9 | `cmp eax,0x27` @0x84E909 |
| Prefix extraction | `push 0xa`+strncpy @0x4D92F1 | same @0x84E941 |
| Prefix fallback string | `newcompany`@0x8FFC9C | `newcompany`@0xD05064 |
| Interleave position-byte modulus | `mov ecx,0xff`+`div` @0x4D9386 | same @0x84E9D1 |
| IN first segment | `sprintf("%d",1)` @0x4D94FB | same @0x84EB4B |
| Digest | standard MD5 (IV@0x4D9FF0, T table inlined @0x4DA14D) | standard MD5 (IV@0x84F63x, T table inlined @0x84F78D) |
| Even-position upper bound | `cmp eax,0x20` @0x4D9686 | same @0x84ECD6 |
| Separator | insert 0x2D when `(i/2+1)%4==0`, tail trimmed @0x4D9690 | same, tail trimmed @0x84ECE0 |
| Upper-casing | `_strupr` @0x4D9695 | `_strupr` @0x84ECE5 |
| Compare length | `mov ecx,0x1D`+`repe cmpsb` | same @0x84ED52/0x84ED62 |
| Checksum terms | CODE[0,1,2,3,**skip 4**,5,6,7,8] | same |
| Bias | `add eax,0x13` @0x4D9720 | same @0x84ED70 |
| Modulus | `div` by strlen(table)=16, table@0x8FFC88 | same, table@0xD05050 |
| Check-digit index | `CODE[0x1E]` (=30) | same @0x84ED6D |
| Free positions | 29 and 31..38 (9 positions) | same |

## 9.2 Substantive differences (only these three)

**1) Different seed — the only difference affecting decision results**

ctx table: old `0x9B6944` (main writes `mov [disp],imm` directly) ↔ new `0xE06A50` (same-pattern code @0x4C23C4)

| ctx slot | videoconverter | videodownloader | In hash |
|---|---|---|---|
| +0x00 | Bigasoft Corporation | Bigasoft Corporation | No |
| +0x04 | `Bigasoft` | `Bigasoft` | **①** |
| +0x08 | `Total Video Converter` | **`Video Downloader Pro`** | **②** |
| +0x0c | Bigasoft Total Video Converter | Bigasoft Video Downloader Pro | No |
| +0x10 | b-total-video-converter | b-video-downloader-pro | No |
| +0x18 | {A72CE741-…} | {C7056BA6-D954-43A2-ABBA-AB2E8E777730} | No |
| +0x1c | ` 4` | **` 3`** | **③** |
| +0x20 | runtime file version | runtime file version | No (only the old path uses it) |

⇒ SEED `BigasoftTotal Video Converter 4` (31B) → `BigasoftVideo Downloader Pro 3` (30B); interleaved TMP 62→**60B**; MD5 input 106→**103B**.

**2) Different registry-path rule (does not affect the registration code)**

- Old: independently constructed `FUN_004d8630` = `Software\`+ctx+4+`\`+ctx+8+(space+ctx+0x20 truncated at the first `.`)+`\RegInfo` — **includes the major-version segment**, so a major-version upgrade changes the key
- New: inlined concatenation in `FUN_0084de40` = `Software\`+ctx+4+`\`+ctx+8+`\RegInfo` — **no version segment**; `strncpy` cap 0xFF→0x50
- Value names `UserName`/`RegCode` and the readiness gate `DAT==100` (0x9B6988 → 0xE0700C) are unchanged

**3) Scale/dependencies**: 10.6MB · 56,898 functions · avcodec-56 ↔ 6.0MB · 26,026 functions · avcodec-57

> Worth emphasizing: the new version's multi-check-digit family (0x84E1F0..0x84E845, covering CODE[30..38]) **likewise has no `E8/E9` call sites and no absolute-address references = dead code**. In both versions only `CODE[30]` actually takes effect, and the 9 free positions remain as before.

## 9.3 Evidence (Unicorn executing each real binary, 16/16 PASS)

```
===== videoconverter  entry 0x4d9280  seed 31B  IN 106B =====
[PASS] 39×'A' rejected  [PASS] 38 rejected  [PASS] 40 rejected  [PASS] reconstructed positive accepted
[PASS] 1 bit changed in block rejected  [PASS] check digit changed rejected  [PASS] all 9 free positions changed, still accepted
[PASS] cross-product exclusion: its positive case on the videodownloader binary = 0
===== videodownloader entry 0x84e8d0  seed 30B  IN 103B =====
[PASS] the same 7 items agree one by one
[PASS] cross-product exclusion: its positive case on the videoconverter binary = 0
```

⇒ **Strength rating remains 2/10**. Cross-product exclusion only proves "the seeds differ"; it brings no strength gain — the seed is still three plaintext segments in the binary. What really needs fixing is still the three items in §5: signing, identity/device binding, online activation.

## 9.4 Tooling

`注册码校验器2.py` (profile-driven, one script covering both targets; does not output expected characters by default):

```bash
python3 注册码校验器2.py --selftest                              # 2×8 items, including cross-product exclusion
python3 注册码校验器2.py -t videodownloader "&lt;code&gt;" --oracle --user "风浪越大鱼越贵"
python3 注册码校验器2.py -t videoconverter  "&lt;code&gt;" --oracle
```

Depends on `~/tmp/re/emu_check2.py` (parameterized emulated-execution profiles, including both product profiles).

---

# §10 A real-world counterexample and its attribution: a code containing lowercase letters is invalidated by UI upper-casing

## 10.1 Facts

The user provided a real sample (Bigasoft Video Downloader Pro registration dialog, user name `1111111111`):

```
CODE = 52ChiNaPyG<redacted>     (39 characters, '-' at 14/19/24)
```

Judged by the §2/§9 model: **digest slots 16/16 hit, separator slots 3/3 hit, check digit CODE[30]='D' hit** ⇒ this code **really is a valid code under this scheme**, and both the seed `BigasoftVideo Downloader Pro 3` and the input construction `IN = "1"+TMP+"00"+CODE[0:10]+SEED` (103 B) are confirmed.

But the software reported "registration failed".

## 10.2 Root cause: the registration dialog applies `QString::toUpper()` to the code before checking

| Target | Slot function | Normalization call site | Afterwards |
|---|---|---|---|
| videodownloader | `FUN_0049EA90` | `toUpper` @**0x49EACE** → `trimmed` @0x49EAE4 | save `0x497690` → re-check `0x49a320` |
| videoconverter | `FUN_004B3D30` | `toUpper` @**0x4B3DDA** → `trimmed` @0x4B3D61 | `App_SaveRegistration` → `App_IsRegistered` |

That is: **the string participating in the decision is not the one the user typed, but its upper-case form.** This sample's prefix `52ChiNaPyG` contains 4 lowercase letters (indices 3,4,6,8); after upper-casing it becomes `52CHINAPYG`, and the prefix is precisely a component segment of the MD5 input ⇒ the digest block changes wholesale ⇒ mismatch is inevitable.

Measured on the real binary (Unicorn executing `FUN_0084e8d0`):

```
as-is (mixed case)        → eax=1  (accepted)
after dialog upper-casing → eax=0  (rejected)
prefix only upper-cased   → eax=0  (rejected)
all lowercase             → eax=0  (rejected)
```

## 10.3 Conclusions and impact

1. **The algorithm analysis is correct**; the earlier judgment that "this code does not hold" came from my misreading the image (reading the prefix `52ChiNaPyG` as `32CbiWaEy6`), now corrected.
2. This is a genuine vendor-side defect: **any registration code whose prefix contains lowercase letters cannot activate**, and neither users nor support can see why (the prompt only says "registration failed"). For users: the registration code should consist entirely of upper-case-stable characters (digits/uppercase letters), or be upper-cased by hand before entry and generated accordingly.
3. A new conclusion for the strength assessment: **the valid code space is implicitly narrowed by UI normalization** — only "upper-case-stable" prefixes are usable, i.e. the effective prefix charset drops from ~95 to 36. This adds no security (a generator only needs to compute over the upper-case form), but it will make tools that "generate from arbitrary strings" fail in bulk.
4. The validator has gained a `[9] case-normalization check`, directly attributing codes with lowercase prefixes as above (`--selftest` still 16/16 consistent).
