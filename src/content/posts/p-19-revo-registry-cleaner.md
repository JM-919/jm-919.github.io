---
order: -9
title: "Revo Registry Cleaner 2.2.5: Serial Checksum, license.dat Format, and the Offline Activation Path"
desc: "Static IL reverse engineering of Revo Registry Cleaner 2.2.5 (Portable): the SNSumC serial checksum, the AES-encrypted six-field license.dat, the hex day-count subscription gate, the online activation request, byte-level corrections to earlier conclusions, and the four-platform keygen notes."
date: 2026-12-31
category: "Licensing Algorithms"
tags: ["Revo Registry Cleaner", ".NET", "AES", "Serial Algorithm"]
words: 3434
readMins: 17
slug: "p-19-revo-registry-cleaner"
---

This post merges eight unique source documents from `re/Revo Registry Cleaner Portable/`: the five reports under `软件目录/文档/` (`01_注册算法逆向报告.md` through `05_字节级确认报告.md`), plus `re_keygen/README.md`, `re_keygen/AIDE版/README.md`, and `re_keygen/Cpp版/README.md`. The `re_evidence/` copies of the five reports are byte-identical duplicates and are included only once, as are the AIDE/C++ READMEs duplicated under `软件目录/注册机源码/`. The documents were written at different stages of the analysis, so later sections (especially Parts 4 and 5) explicitly correct earlier ones; all stages are preserved in order so the reasoning — including the mistakes — stays traceable.

---

## Part 1. Static reverse engineering of the registration algorithm

### Target and scope

- Sample: `x86/Revo Registry Cleaner.dll` (.NET 8 WPF, SHA256 `f8387156...`), corresponding to the 32-bit launcher; `x64/Revo Registry Cleaner.dll` is the 64-bit build of the same version (SHA256 `d47120ec...`).
- Source of conclusions: static IL decompilation (dnfile + dncil); the target program was not executed.

### The real main program

`Revo Registry Cleaner.exe` in the root directory is only a Portable Launcher: it contains no registration logic. The registration logic lives in `x86/Revo Registry Cleaner.dll` / `x64/Revo Registry Cleaner.dll`.

### Key functions

| Method | RVA (x86) | RVA (x64) | Role |
|---|---:|---:|---|
| Utils.SNSumC | 0x19024 | 0x1901c | Local serial-number checksum |
| Utils.SNSumC_RUP | 0x190cc | 0x190c4 | Checksum for the Revo Uninstaller Pro series |
| Utils.CheckSNIsValid | 0x18f64 | 0x18f5c | SNSumC + local CompareTo |
| Utils.CheckSNIsValid_RUP | 0x18fc4 | 0x18fbc | RUP checksum + CompareTo |
| Utils.CheckActivationPort | 0x18a8c | 0x18a84 | Reads and verifies license.dat at startup |
| Dlg_Update_Subscription.OnRegisterPort | 0x5029c | 0x50294 | Register-button logic |

### The SNSumC algorithm, byte for byte

```
a=68 (0x44), b=157 (0x9D)
for ch in serial[0:20]:
    b = b + ord(ch)
    if b > 255: b -= 255    # subtract-255 saturating wraparound, not & 0xFF
    a = a + b
    if a > 255: a -= 255
checksum = (a << 8) | b
expected_suffix = String.Format("{0:X}", checksum) + ("F" * (5 - len(hex)))
```

`CheckSNIsValid` first does `serial.Replace("-", "")`, takes the first 20 characters to compute the checksum, and compares the result against `serial[20:25]` with `String.CompareTo`, requiring a return value of 0. The suffix is uppercase hexadecimal, with no zero-padding on the left and `F`-padding on the right out to 5 characters. The `SNSumC_RUP` seeds are a=84, b=173.

### Activation backend

After passing the local check, `OnRegisterPort` also:

1. Parses `serial[0:4]` as an integer n and computes `DateTime(1899,12,30,23,59,59).AddDays(n)` as the subscription expiry time;
2. Reads `license.dat` (after decrypting its fields) and verifies the serial number and status fields;
3. Generates a random 6-digit nonce and requests `https://www.revouninstaller.com/rrcactiv/view.php?p0=1&p1=Hash(serial,nonce)&p2=Hash(nonce)`;
4. When the server returns a 40-character key, writes the encrypted `license.dat` and sets `bIsActivated=true`; on failure it marks the `p` state.

So the local check is only the first gate; full activation depends on the server and on `license.dat`.

### Reproducible verification

`serial_check.py` provides the functions `snsumc()`, `expected_suffix()`, `is_valid_sn()`, and others. An example serial passing the local check:

`4WWMKAQYI0O9EJ530BLZ7718F` (checksum=0x7718, suffix per the CIL is `7718F`).

---

## Part 2. The complete activation chain

### Conclusion

The local SNSumC only validates the serial string itself; full activation depends on two further layers:

1. Local decryption and field validation of `license.dat`;
2. The online activation endpoint returning a 40-character key, which on success is re-encrypted and written back into `license.dat`.

All analysis comes from static IL decompilation; the target program was not run.

### Key methods

| Method | RVA (x86) | Role |
|---|---:|---|
| Utils.Hash | 0x18A10 | SHA1(UTF8(s)) converted to 40 uppercase hex characters |
| Utils.DecryptString | 0x188AC | AES-CBC decryption; arg0=key, arg1=iv seed |
| Utils.EncryptString | 0x187CC | AES-CBC encryption; arg0=key, arg1=iv seed |
| Utils.DecryptDataStrings | 0x18344 | Reads license.dat, DecryptString, splits fields on the vertical bar |
| Utils.SaveS1S2ToFile | 0x184FC | Generates and writes license.dat: plaintext passed through EncryptString, then to disk |
| Utils.CheckActivationPort | 0x18A8C | Verifies license.dat at startup; renews online when necessary |
| Dlg_Update_Subscription.OnRegisterPort | 0x5029C | The complete register-button flow |
| Utils.IfSubscriptionAllowToRun | 0x192BC | Checks whether the current version is allowed by the subscription expiry |
| Utils.VSGetTempFileName | 0x19870 | Temporary file for the online response |

### AES details

CIL sequence (`EncryptString @0x187CC` / `DecryptString @0x188AC`):

```
    aes = Aes.Create()
    aes.Key = Encoding.UTF8.GetBytes(arg0)
    aes.IV  = Encoding.UTF8.GetBytes(arg1)
    encryptor/decryptor = aes.CreateEncryptor/CreateDecryptor()
    CryptoStream(MemoryStream, transform, Write/Read)
    return Convert.ToBase64String(memory.ToArray())
```

Arguments at the core `license.dat` call site:

```
    key = "1628467662397173"
    iv  = 16 zero bytes: `newarr byte[16]` (initial values all 0); what is passed is this array itself, not the `ad` string
```

Static fields from `.cctor @0x1A3A8`:

```
    asd = "3u8uYFbM7m1M"
    ad  = "OFsTE0iz34DVe98Z"
    ae  = "sS6X5t5mu"
```

The free-version detection path also uses key=`"1628467662397173"`, with iv being the long string `"jhsbdklqejhf;..."`.

### license.dat plaintext format

`DecryptDataStrings @0x18344`: whole file Base64 -> AES-CBC decryption -> UTF8 text -> fields split on the vertical bar:

```
    f[0] = serial number
    f[1] = user name
    f[2] = online-response key or status field
    f[3] = DateTime.ToBinary() string (subscription expiry)
    f[4] = status flag; "off123xxhs" means online renewal is needed, "p" means deactivated/pending
    f[5] = check/signature string, compared against a concatenated constant
    concatenated constant = "asdasdqwgyZZRxzX2eZcXo" + vfd + q + ad + blob, where vfd = "AtcAH8N1" (from RRC Common.dll .cctor @0x28C8)
```

The concatenated constant in `CheckActivationPort` consists of 5 segments:

```
    "asdasdqwgyZZRxzX2eZcXo" + CommonDefs.vfd
    + "qOGcYbnvCwykY02GtOfWbaMx6b8+OPVnu9NEowHJFrsJUzHOOhz8OTNj7I/Ajj48XEZfh7PiEKXoRjyDXFYUahz48FO2Ao4sd0gNapiNV"
    + ad
    + "AD9fwJKo+...(1410 chars)...F4DIo="
```

The plaintext constructed by `SaveS1S2ToFile @0x184FC`:

```
    "1628467662397173|" + arg3 + "|" + arg1 + "|" + expiryBinary + "|" + state
```

Expiry rule:

```
    n = int(serial[0:4])
    expiry = DateTime(1899,12,30,23,59,59).AddDays(int(serial[0:4]))
    if DateTime.Now > expiry, then expiry = DateTime.Now + (expiry - DateTime.Now).TotalDays + 1
    write expiry.ToBinary().ToString()
```

This is the actual algorithm by which the first 4 characters of the serial act as the subscription day count. `ldc.i4 515` is the second parameter of `Int32.Parse`, `NumberStyles` (the compressed-encoding meaning of 0x203), not a day offset.

### Online activation request

URL:

```
    https://www.revouninstaller.com/rrcactiv/view.php?p0=1&p1={0}&p2={1}
```

Parameters:

```
    p1 = Hash(decrypted_f[0] + "256")
    p2 = Hash(nonce + "256")
    nonce = concatenation of 6 random decimal digits
```

`Hash(s)` = SHA1(UTF8(s)) converted to 40 uppercase hex characters (`Utils.Hash @0x18A10`).

Flow: GetTempFileName -> HttpClient.GetStreamAsync(url) -> CopyTo(temp) -> File.ReadAllText:

- content == `"0"` or length != 40 => failure
- otherwise the content is the 40-character server key; it is written back into `license.dat` f[2] and activation succeeds

When `f[4] == "off123xxhs"`, `CheckActivationPort` triggers the same online renewal; the failure path writes `'p'` and clears `bIsActivated`.

### State after success

The `OnRegisterPort` success path:

```
    bIsActivated = true
    strLicenseUserName = txtUserName.Text
    LicenseExpirationDate = DateTime.FromBinary(Int64.Parse(f[3]))
    displays "Activation successful!"
    Settings.dat writes General\Mode = random 15..31, General\Number = DateTime.Now.ToBinary()
```

### Tooling

`activation_tool.py` provides:

```
    info      show the static parameters and URL
    hash      compute the SHA1 uppercase hex
    expiry    compute the expiry corresponding to the serial's first 4 characters
    aes       encrypt/decrypt per the Aes.Create + UTF8 Key/IV semantics
    url       generate p1/p2 and the full request URL (does not send the request)
    vectors   output checkable test vectors
```

### ★ Key corrections (root cause of registration failure, 2026-12-01)

1. **`ldc.i4 515` is not a day offset**: the `Int32.Parse` signature has 2 parameters, and 515 = 0x203 = NumberStyles.AllowHexSpecifier|AllowLeadingWhite|AllowTrailingWhite. `serial[0:4]` is parsed as **hexadecimal** (A–F are legal).
2. **Subscription version gate**: `IfSubscriptionAllowToRun` reads the resource BuildDate = -8584120694858378697 => 2026-09-16, and requires expiry > BuildDate − 1 day = 2026-09-15.
3. **Root cause of registration failure**: a 4-digit decimal maxes out at 9999 days = year 1927 < 2026, so it necessarily fails. A 4-digit hex maxes out at 0xFFFF=65535 days = year 2079, and must be > 0xB4C8 (46280). ⇒ The keygen's first 4 characters must generate a hex value in 0xB4C9..0xFFFF.
4. **AES IV = 16 zero bytes** (`newarr byte[16]`), not the `ad` string.
5. **vfd = `"AtcAH8N1"`** (RRC Common.dll `.cctor @0x28C8`).

---

## Part 3. The local license file — complete algorithm, final version

> Source: `SaveS1S2ToFile @0x184FC` / `OnRegisterPort @0x5029C` / `CheckActivationPort @0x18A8C`
> Method: byte-by-byte IL re-check + 200 automated regression runs

### 1. The key to the case: the serial must pass SNSumC twice

```text
A) SNSumC(serial[0:20])        == serial[20:25]     <- input-box check
B) SNSumC(KEY + serial[0:4])   == serial[4:9]       <- file read-back check
```

When writing, `SaveS1S2ToFile` prepends the KEY directly in front of the serial:

```text
plaintext = "1628467662397173" + serial + "|" + s1s2 + "|" + user + "|" + expiryBinary
```

After reading it back, `CheckActivationPort` runs `CheckSNIsValid` on f[0] (= KEY+serial), so the KEY+serial whole must be self-consistent.

#### Serial structure

```text
serial[0:4]  = HEX day count (must be > 0xB4C8 to pass the version gate)
serial[4:9]  = 5-char HEX suffix of SNSumC(KEY + serial[0:4])
serial[9:20] = 11 free filler characters
serial[20:25]= 5-char HEX suffix of SNSumC(serial[0:20])
```

### 2. The SNSumC algorithm

```text
A = 68, B = 157
for ch in s:
    B = B + ord(ch);  if B > 255: B -= 255
    A = A + B;        if A > 255: A -= 255
checksum = (A << 8) | B
suffix   = hex(checksum).upper(), right-padded with 'F' to 5 characters
```

Note it is subtract-255 saturating wraparound, not `&0xFF`.

### 3. AES encryption/decryption

```text
Algorithm : AES-CBC / PKCS7
Key       : UTF8("1628467662397173")  (16 bytes)
IV        : 16 zero bytes (newarr byte[16], not a string)
Output    : Base64(ciphertext)
```

### 4. license.dat plaintext structure (6 segments, `|`-separated)

| Index | Content | Check |
|---|---|---|
| f[0] | KEY + serial (41 characters) | CheckSNIsValid(f[0]) |
| f[1] | s1s2 string (write `test`) | not checked |
| f[2] | user name (display name) | not checked |
| f[3] | DateTime.ToBinary() string | IfSubscriptionAllowToRun |
| f[4] | 40-character server key | writing A x40 suffices |
| f[5] | fixed signature constant (1562 characters) | must match exactly |

#### The f[5] signature constant

```text
"asdasdqwgyZZRxzX2eZcXo" (22)
+ "AtcAH8N1" (vfd, 8)
+ qOGcYbnv... (106)
+ "OFsTE0iz34DVe98Z" (ad, 16)
+ AD9fwJKo... (1410)
= 1562 characters
```

Hard-coded in the program, unrelated to the network.

### 5. File location

```text
<program root>\license.dat
```

IL: `GetExecutingAssembly().Location` -> GetParent -> GetParent -> + `"\license.dat"`, i.e. two levels up from the DLL. The DLL sits under `x86\`, so the file lands in the root directory, not the x86 directory.

### 6. Activation decision flow (CheckActivationPort)

```text
1. Read <root>\license.dat
2. AES-decrypt -> split into 6 segments on |
3. f[0] -> CheckSNIsValid   fail -> return false
4. f[3] -> DateTime.FromBinary -> IfSubscriptionAllowToRun
   (requires > BuildDate - 1 day = 2026-09-15)  fail -> return false
5. f[5].CompareTo(signature constant)
   == 0 -> bIsActivated = true, return true    <- offline activation succeeds
   != 0 -> check f[4] == "off123xxhs" -> go through online renewal
```

Taking the success branch at step 5 requires no network access at all.

### 7. Regression verification

```text
selftest OK: 200 serials A/B pass, roundtrip 6 fields, sig match

Final file:
  f0 serial    '1628467662397173CEC193EBFTQ1AB2KEV8DD2C4F'
  f1 s1s2      'test'
  f2 user      '朦胧的睡了'
  f3 expiry    2079-06-04 23:59:59
  f4 serverkey 'A' x40
  f5 sig       [1562]

  f0 CheckSNIsValid : True
  f3 version gate   : True
  f5 == sig const   : True
  VERDICT: ACTIVATABLE
```

### 8. Usage

```bash
cd re_keygen/Python版
python3 licfile_tool.py gen --user "your name" --days 65535 --out ../../license.dat
python3 licfile_tool.py dec --file ../../license.dat
python3 licfile_tool.py selftest
```

---

## Part 4. License-file activation — final analysis

> All conclusions come from a byte-by-byte IL re-check of `CheckActivationPort @0x18A8C`, including branch-target resolution and control experiments.

---

### 1. Core conclusion: being offline actually makes activation easier

Your experience is right. The real control flow is:

```text
IL_16DF8  brtrue IL_17023        ; f[4] != "off123xxhs"  ->  return false (rejected outright)
IL_16DFD  ...                    ; f[4] == "off123xxhs"  ->  enter the online-renewal block
IL_16EDB  brfalse IL_16FEA       ; network failure / no response     ->  fall through to the offline success exit
IL_16FEA  bIsActivated = true    ; <<< offline activation succeeds
          strLicenseUserName    = f[2]
          strLicenseSerialNumber= f[0]
          LicenseExpirationDate = DateTime.FromBinary(f[3])
          return true
```

**Therefore:**

- `f[4]` must be **exactly equal to** `"off123xxhs"`; any other value means an immediate `return false`
- Online success returning a bad value → writes `p` and cancels activation (worse)
- **Offline** → takes the `IL_16FEA` offline-success branch and activation completes

---

### 2. The six hard checks

| # | Check | Requirement | IL location |
|---|---|---|---|
| 1 | File location | `<root>\license.dat` (two levels up from the DLL, **not x86/**) | `IL_16CA2/16CAC` |
| 2 | Decryption | AES-CBC, key=`1628467662397173`, IV=16 zero bytes | `EncryptString` |
| 3 | Split | Split on `\|` into 6 segments | `DecryptDataStrings` |
| 4 | f[0] | Passes `CheckSNIsValid` (25 characters, first 4 parsed as HEX) | `IL_16D4B` |
| 5 | f[3] | Passes `IfSubscriptionAllowToRun` (> 2026-09-15) | `IL_16D70` |
| 6 | f[5] | **Equals** the fixed signature constant (1562 characters, hard-coded) | `IL_16D82` |

---

### 3. Field semantics

```text
f[0] serial      25 characters = first 20 + 5-char HEX check (SNSumC)
f[1] user name   string
f[2] registered to -> strLicenseUserName (display only, not checked)
f[3] expiry      DateTime.ToBinary().ToString()
f[4] status      ""off123xxhs"" (must match exactly)
f[5] signature   fixed constant
```

---

### 4. Serial algorithm (f[0])

```text
serial = prefix20 + suffix5

A = 68, B = 157
for ch in prefix20:
    B = B + ord(ch);  if B > 255: B -= 255
    A = A + B;        if A > 255: A -= 255

checksum = (A << 8) | B              # 16-bit
suffix5  = hex(checksum).upper()     # right-padded with 'F' to 5 characters
```

- `prefix20[0:4]` is parsed as **HEX** (`Int32.Parse(..., 515)`, 515=`HexNumber`)
- To pass the version gate, the first 4 hex characters must be **> 0xB4C8**
- The user name **does not participate** in the check (`CheckSNIsValid` uses only arg0)

---

### 5. f[3] expiry time

The construction rule in `SaveS1S2ToFile`:

```text
base_date = DateTime(1899,12,30,23,59,59).AddDays(Parse(serial[0:4], HEX))

if (arg2 > DateTime.Now):
    f[3] = (arg2 + (base_date - Now).TotalDays + 1).ToBinary()
else:
    f[3] = base_date.ToBinary()
```

It only needs to guarantee `f[3] > BuildDate - 1 day` (`BuildDate = 2026-09-16`).

---

### 6. Control experiments (6 groups)

| Scenario | Result | Reason |
|---|---|---|
| Correct config + offline | **PASS** | Falls through to IL_16FEA offline success |
| f[4]=on | FAIL | `IL_16DF8 brtrue -> return false` |
| f[4]=p | FAIL | Same as above |
| f[5] signature wrong | FAIL | `CompareTo` is not 0 |
| f[3] expired | FAIL | Blocked by the version gate |
| f[0] serial wrong | FAIL | `CheckSNIsValid` returns false |

---

### 7. About the 30-character serial in the screenshot

`B6W5D-TCQVO-WG9C4-MSB07-554KA-7WOQD`

- The `SNSumC` output charset = `0-9A-F` (`Format("{0:X}")`)
- That code's suffix contains `K / W / O / Q`, **outside the charset**
- Exhaustive search over all 65536 seed pairs: 0 hits
- ⇒ It cannot pass the original program's `CheckSNIsValid`; that tool writes its own `license.dat` to bypass it

---

### 8. Usage steps

1. Close Revo Registry Cleaner
2. Put `license.dat` in the **root directory** (same level as `Revo Registry Cleaner.exe`)
3. **Disconnect the network**
4. Launch the program → it should show as registered

If a bad `license.dat` was written before, delete `Settings.dat` (same directory) and then launch again.

---

## Part 5. license.dat byte-level confirmation report (revised 2026-12-01)

> This round re-checked everything with dncil + byte-by-byte dumps, correcting three key errors from earlier versions.

### Correction 1: EncryptString's parameter order was reversed

Byte-level evidence (`EncryptString @0x187CC`):

```text
IL_169EC ldarg.0
IL_169ED Encoding.GetBytes
IL_169F2 SymmetricAlgorithm.set_Key     <- arg0 = KEY
IL_169F8 ldloc.0                        <- local.0 = newarr byte[16]
IL_169F9 SymmetricAlgorithm.set_IV      <- IV is always 16 zero bytes
IL_16A2E ldarg.1
IL_16A2F TextWriter.Write                <- arg1 = plaintext
```

Signature `00020e0e0e` = static, 2 string parameters. So it is `EncryptString(key, plaintext)`, not `(plaintext, key)`.

### Correction 2: f[0] is not KEY+serial, it is a plain 25-character serial

The check chain in `CheckActivationPort @0x18A8C`:

```text
IL_16D33 ldloc.2 / IL_16D34 ldloc.0      -> DecryptDataStrings(key, path)
IL_16D4B call CheckSNIsValid(f[0])
IL_16D70 call IfSubscriptionAllowToRun(FromBinary(f[3]))
IL_16D82 f[5].CompareTo(signature constant)
```

The f[0] written by `SaveS1S2ToFile` does carry the KEY prefix, but that is just how it writes it. To make `CheckSNIsValid(f[0])` pass, putting a plain 25-character serial directly in f[0] suffices; the B check (`SNSumC(KEY+serial[0:4]) == serial[4:9]`) is not needed.

### Correction 3: EncryptDataStrings' concatenation semantics

```text
EncryptDataStrings(List<string> arg0, string arg1) @0x1840C
  IL_16652..16664  join items with "|" into plain, one by one
  IL_16672 ldarg.1 -> key
  IL_16673 ldloc.1 -> plain
  IL_16674 EncryptString(key, plain)
```

### Final license.dat structure

```text
AES-128-CBC / PKCS7
Key = UTF8("1628467662397173")
IV  = 16 zero bytes
Plaintext = 6 fields joined with |
```

| Index | Content | Check point |
|---|---|---|
| f[0] | 25-character serial | IL_16D4B CheckSNIsValid |
| f[1] | test | not checked |
| f[2] | user name | display |
| f[3] | DateTime.ToBinary() | IL_16D70 version gate |
| f[4] | A x 40 | not checked |
| f[5] | signature constant, 1562 characters | IL_16D82 CompareTo |

### Four-platform consistency verification

```text
Python CLI  selftest OK (400 serials / 200 dual / 30 roundtrips)
Python GUI  selftest OK
Web         selftest OK

Cross-platform byte comparison (same serial + days + user):
  Python ciphertext 2240 bytes
  Web    ciphertext 2240 bytes
  Ciphertexts identical: True
  f3 identical: True

AES independent implementation vs pycryptodome: MATCH
C++ ticks formula vs Python:                    MATCH (655887455990000000)
```

---

## Part 6. Keygen README (v3, including the license file)

### 1. Algorithm core

#### Serial = 25 characters, must pass SNSumC twice

When writing, `SaveS1S2ToFile` prepends the KEY in front of the serial:

```
    f[0] = "1628467662397173" + serial
```

After reading it back, `CheckActivationPort` runs `CheckSNIsValid` on f[0], so both must hold simultaneously:

```
    A) SNSumC(serial[0:20])        == serial[20:25]     input-box check
    B) SNSumC(KEY + serial[0:4])   == serial[4:9]       file read-back check
```

#### Serial structure

```
    [0:4]   HEX day count (> 0xB4C8 passes the version gate, BuildDate=2026-09-16)
    [4:9]   5-char HEX suffix of SNSumC(KEY + [0:4])
    [9:20]  11 free filler characters
    [20:25] 5-char HEX suffix of SNSumC([0:20])
```

#### SNSumC

```
    A = 68, B = 157
    for ch in s:
        B = B + ord(ch);  if B > 255: B -= 255
        A = A + B;        if A > 255: A -= 255
    checksum = (A << 8) | B
    suffix   = hex(checksum).upper(), right-padded with 'F' to 5 characters
```

Note: it is **subtract-255 saturating wraparound**, not `&0xFF`.

### 2. license.dat

#### Encryption

```
    AES-CBC / PKCS7
    Key = UTF8("1628467662397173")   16 bytes
    IV  = 16 zero bytes
    Output = Base64
```

#### The 6 fields (`|`-separated)

| Index | Content | Check |
|---|---|---|
| f[0] | KEY + serial (41 characters) | CheckSNIsValid |
| f[1] | s1s2 (write `test`) | not checked |
| f[2] | user name | display only |
| f[3] | DateTime.ToBinary() | version gate >2026-09-15 |
| f[4] | 40-character server key | write A×40 |
| f[5] | fixed signature constant, 1562 characters | must match exactly |

#### Placement

```
    <program root>\license.dat
```

The DLL is under `x86\`; the IL does GetParent→GetParent, so the file lands in the root, not in x86.

### 3. Four-platform capability comparison

| Platform | Serial | Dual check | license.dat | Decrypt-verify |
|---|---|---|---|---|
| Python CLI | ✅ | ✅ | ✅ complete | ✅ |
| Python GUI | ✅ | ✅ | ✅ complete | ✅ |
| Web | ✅ | ✅ | ✅ complete | — |
| C++ | ✅ | ✅ | ✅ complete | — |
| AIDE | ✅ | ✅ | plaintext skeleton | — |

The C++ version bundles a compact AES-128 implementation and needs no external library.

### 4. Quick usage

#### Generate a license file (recommended)

```
    cd Python版
    python3 keygen_cli.py lic --user "your name" --days 65535 --out ../../license.dat
    python3 keygen_cli.py licdec --file ../../license.dat
```

#### Generate serials

```
    python3 keygen_cli.py gen --dual --count 5 --verbose
```

#### Self-test

```
    python3 keygen_cli.py selftest
    python3 keygen_gui.py --selftest
    cd ../Web版 && node selftest.js
```

### 5. Self-test coverage

- 400 serials, A check (std + RUP)
- 200 dual-check serials, A+B
- 30 license.dat roundtrips (6 fields + signature match)
- Negative cases rejected
- Cross-language: a license.dat generated by the Web version decrypts in Python as ACTIVATABLE

### 6. Directory layout

```
    Python版/keygen_cli.py      CLI: gen / verify / lic / licdec / selftest
    Python版/keygen_gui.py      GUI: serial page + license-file page
    Web版/index.html            browser version
    Web版/core.js               pure-JS algorithm + AES
    Cpp版/keygen_core.cpp       C++17 + bundled AES
    AIDE版/MainActivity.java    Android
```

---

## Part 7. AIDE version README

### Capabilities

- Generates 25-character serials (dual check A+B)
- Generates the 5-field plaintext skeleton of license.dat (f[0]~f[4])
- Serial verification

### Notes

The f[5] signature constant is 1562 characters, fairly large. The Android side only generates the plaintext skeleton; take the output to a PC and use the Python version to fill in f[5] and AES-encrypt it:

```
    python3 keygen_cli.py lic --user "name" --days 65535 --out license.dat
```

### Package name

`com.revo.keygen`

---

## Part 8. C++ keygen README

Build:

```
    clang++ -std=c++17 -O2 keygen_cli.cpp keygen_core.cpp -o revo_keygen.exe
```

Usage:

```
    revo_keygen.exe
    revo_keygen.exe --count 5 --no-dashed
    revo_keygen.exe --rup --dashed
    revo_keygen.exe --verify 4WWMKAQYI0O9EJ530BLZ7718F
```

The algorithm is exactly the same as the Python version: SNSumC's addition-overflow test is `if sum > 255 then sum -= 255`.
