---
order: 8
title: "WinZip Mac Edition 12 (12.0.7282) — License Mechanism Analysis and a License Server"
desc: "Sample: /storage/emulated/0/windows/winzipmacedition12.dmg 36,204,209 bytes Goal: reverse-engineer the licensing/registration mechanism and implement a way to issue valid registration codes …"
date: 2026-09-22
category: "Tech Notes"
tags: ["Licensing", "macOS"]
words: 2798
readMins: 14
slug: "p-02-README"
---
<p>Sample: /storage/emulated/0/windows/winzipmacedition12.dmg (36,204,209 bytes)<br>Goal: reverse-engineer the licensing/registration mechanism and implement a <strong>license server program</strong> that can issue valid registration codes.</p>
<blockquote>This article and the accompanying code are for authorized interoperability/security research. Every conclusion comes from static analysis of the sample itself +<br>locally reproducible algorithm implementations; the original binary was not modified in any way.</blockquote>
<h3>0.2 Second error: one byte of the SU_PRO modulus copied wrong</h3>
<p>In the first round, copying the SU_PRO modulus from the <code>WzEngine</code> public-key table, a hand-computed base64 conversion went wrong, turning</p>
<figure class="code"><figcaption>text</figcaption><pre><code>MBcCEACx7J+5e1wOdEm9VbLuI8kCAwEAAQ==
-&gt; DER 30 17 02 10 00 | B1 EC 9F B9 7B 5C 0E 74 49 BD 55 B2 EE 23 C9 | 02 03 01 00 01</code></pre></figure>
<p>the first byte <strong>B1</strong> into <strong>C1</strong> (n = 0xC1EC9FB97B5C0E7449BD55B2EE23C9).<br>Coincidentally that wrong number is divisible by 13x19x463 (which is why the "successful factorization" looked plausible at the time);<br>the real n is <strong>0xB1EC9FB97B5C0E7449BD55B2EE23C9</strong>, a balanced 60x60 semiprime:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>SU_PRO = 0xCFDD47F0282160F x 0xDB206BCAA9240A7
d      = 0x567B6C7BACB1672C3837056D189BAD      (ECM hit in 15.7 s)</code></pre></figure>
<p>The symptoms match the measurements exactly: SU_STD registration codes passed (its modulus was copied correctly), SU_PRO registration codes were rejected.</p>
<hr>
<h2>0. Revision Notes (Key Fixes)</h2>
<p>An early version took the signed message to be <code>SHA1(lower(name) + "-" + G6)[0:15]</code>, and the app uniformly reported<br>"Incorrect registration information". After re-checking, instruction by instruction, the comparison block at the end of <code>su_license_verify</code> (WzEngine 0xf66a3),<br>it is confirmed that what the app constructs is</p>
<figure class="code lang-c"><figcaption>c</figcaption><pre><code>    <span class="k">unsigned</span> <span class="k">char</span> want[<span class="n">16</span>] = {<span class="n">0</span>};
    memcpy(want + <span class="n">1</span>, sha1_digest, <span class="n">14</span>);          <span class="c">/* not 15! */</span>
    RSA_public_decrypt(<span class="n">15</span>, sig, key, RSA_NO_PADDING);
    <span class="k">if</span> (memcmp(want, decrypted, <span class="n">15</span>) == <span class="n">0</span>) ok;   <span class="c">/* i.e. 0x00 || sha1[0:14] */</span></code></pre></figure>
<p>The corresponding x86_64 instructions (0xf689c..0xf68cd):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>    <span class="n">0xf689e</span>  mov qword [rbp-<span class="n">0x40</span>], rcx      ; want[<span class="n">0</span>..<span class="n">7</span>]  = <span class="n">0</span>   (<span class="n">16</span> bytes zeroed)
    <span class="n">0xf68a2</span>  mov qword [rbp-<span class="n">0x39</span>], rcx      ; want[<span class="n">7</span>..<span class="n">14</span>] = <span class="n">0</span>
    <span class="n">0xf68a6</span>  mov rax, [r14]                 ; sha1[<span class="n">0</span>..<span class="n">7</span>]
    <span class="n">0xf68a9</span>  mov rdx, [r14 + <span class="n">6</span>]             ; sha1[<span class="n">6</span>..<span class="n">13</span>]
    <span class="n">0xf68ad</span>  mov qword [rbp-<span class="n">0x39</span>], rdx      ; want[<span class="n">7</span>..<span class="n">14</span>] = sha1[<span class="n">6</span>..<span class="n">13</span>]
    <span class="n">0xf68b1</span>  mov qword [rbp-<span class="n">0x3f</span>], rax      ; want[<span class="n">1</span>..<span class="n">8</span>]  = sha1[<span class="n">0</span>..<span class="n">7</span>]
    <span class="n">0xf68b5</span>  mov rax, [rbp-<span class="n">0x40</span>]            ; want[<span class="n">0</span>..<span class="n">7</span>]
    <span class="n">0xf68b9</span>  mov rdx, [rbp-<span class="n">0x39</span>]            ; want[<span class="n">7</span>..<span class="n">14</span>]
    <span class="n">0xf68bd</span>  xor rax, [rbp-<span class="n">0x4f</span>]            ; ^= RSA output[<span class="n">0</span>..<span class="n">7</span>]
    <span class="n">0xf68c1</span>  xor rdx, [rbp-<span class="n">0x48</span>]            ; ^= RSA output[<span class="n">7</span>..<span class="n">14</span>]</code></pre></figure>
<p>The two overlapping 8-byte stores = <code>memcpy(want + 1, sha1, 14)</code>, so the signed message is<br><strong>0x00 || SHA1(...)[0:14]</strong> (112 bits). Side benefit: that value is always less than n, so the "m &gt;= n, change the suffix" retry is no longer needed.</p>
<p>After the fix, the Python and Java (APK) outputs agree character for character, and old codes (under the h[0..14] convention) are correctly judged invalid.</p>
<hr>
<h2>1. Unpacking the Sample</h2>
<div class="table-wrap"><table><thead><tr><th>Layer</th><th>Format</th><th>Notes</th></tr></thead><tbody><tr><td>1</td><td><strong>bzip2</strong> (111 consecutive streams)</td><td>The outer layer is compressed a second time; file reports bzip2 compressed data</td></tr><tr><td>2</td><td><strong>UDIF (koly trailer)</strong></td><td>512-byte koly trailer; XMLOffset=0x2283AAB points to the blkx block table</td></tr><tr><td>3</td><td><strong>Apple partition map + HFS+</strong></td><td>block=4096, 581 files, WinZip.app</td></tr><tr><td>4</td><td><strong>Mach-O fat (x86_64 + arm64)</strong></td><td>Main program + WzEngine.framework (not stripped, full symbols)</td></tr></tbody></table></div>
<p>Key point: what the outer bzip2 decompresses to is a <em>concatenated stream of all the non-zero data</em> (109,781,504 bytes), while the disk image<br>should be 133,169,152 bytes — there are <strong>23 IGNORE holes</strong> in between. Each chunk must be put back<br>according to the blkx (type, sectorNumber, sectorCount, compressedOffset, compressedLength)<br><strong>into its own sector</strong>, or the HFS+ directory tree will be misaligned (that is exactly why the catalog B-tree initially read as Mach-O strings<br>— this was the cause).</p>
<p>Reproduction scripts are in tools/:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>python3 tools/mkimg.py      <span class="c"># bzip2 + blkx -&gt; image.raw (133,169,152 B)</span>
python3 tools/hfsread.py    <span class="c"># HFS+ volume header / catalog B-tree parsing</span>
python3 tools/extract2.py   <span class="c"># export all files by directory tree (incl. data forks / overflow extents)</span></code></pre></figure>
<p>Key application paths:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>WinZip.app/Contents/MacOS/WinZip                          main program (licensing UI/activation)
WinZip.app/Contents/Frameworks/WzEngine.framework/...     licensing core (RegActLib::WzReg)
WzEngine.framework/Versions/A/Headers/WzReg.h             licensing API header (shipped with the package)</code></pre></figure>
<p>WzReg.h gives the entry points directly:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>+ (BOOL)authenticationPassesForLicenseId:(NSString *)user
                              licenseCode:(NSString *)code
                                  regType:(NSString **)type;
+ (BOOL)activeWithMutliUserLicenseFile:... ;
+ (NSData *)encryptedActivationDataForRequestString:(NSString *)request error:(NSError **)e;</code></pre></figure>
<hr>
<h2>2. Licensing Architecture</h2>
<figure class="code"><figcaption>text</figcaption><pre><code>User input: <span class="s">"Registered to"</span> name + <span class="s">"Registration code"</span> (length &lt;= <span class="n">255</span> bytes)
        |
        v
ObjC wrapper  +[WzReg authenticationPassesForLicenseId:licenseCode:regType:]
  - Name: only letters are tolower()-ed
  - Registration code: FilterRegcodeString (uppercase; B-&gt;<span class="n">8</span>, I-&gt;<span class="n">1</span>, O-&gt;<span class="n">0</span>, S-&gt;<span class="n">5</span>; <span class="s">'-'</span> allowed)
        |
        +--&gt; CheckSUAuth(<span class="s">"SU_PRO"</span>, name, code)   try PRO first
        |
        +--&gt; CheckSUAuth(<span class="s">"SU_STD"</span>, name, code)   then try STD
        |
        v  (success -&gt; regType=<span class="s">"PRO"</span>/<span class="s">"STD"</span>, returns YES)
su_license_verify(handle, msg, msgLen, code29, <span class="n">30</span>)
  - base32DecodeSpecial(code29 with <span class="s">'-'</span> removed, <span class="n">25</span> chars) -&gt; <span class="n">125</span> bits
  - <span class="n">5</span> groups of <span class="n">25</span>/<span class="n">25</span>/<span class="n">25</span>/<span class="n">25</span>/<span class="n">20</span> parity bits
  - RSA_public_decrypt(<span class="n">15</span>, sig, key, RSA_NO_PADDING)
  - == SHA1(msg)[<span class="n">0</span>:<span class="n">15</span>]</code></pre></figure>
<p>Compilation units (.o names in the symbol table) and source directories:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>WzEngine/WzReg/License/{su_lic_v.c, su_licut.c, mu_lic_v.c, licutil.c, eay_load.c, info_enc.c, crc32.c}
WzEngine/WzReg/LicenseKeys/LicenseKeys.c
WzEngine/WzReg/RegActLib/WzReg.c</code></pre></figure>
<p>Cryptographic primitives are called indirectly through the <em>g</em>Fv function table (OpenSSL):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>+<span class="n">0x28</span> BIO_new_mem_buf   +<span class="n">0x30</span> PEM_ASN1_read_bio   +<span class="n">0x38</span> RSA_size
+<span class="n">0x40</span> SHA1              +<span class="n">0x48</span> RSA_private_encrypt +<span class="n">0x50</span> RSA_public_decrypt</code></pre></figure>
<hr>
<h2>3. Registration Code Algorithm (Bit by Bit)</h2>
<h3>3.1 Format</h3>
<figure class="code"><figcaption>text</figcaption><pre><code><span class="n">35</span> chars = <span class="n">6</span> groups x <span class="n">5</span> chars, groups separated by <span class="s">'-'</span>
<br>
    G1-G2-G3-G4-G5 | G6
    +-- <span class="n">25</span> chars --+   + <span class="n">5</span> chars</code></pre></figure>
<p>Alphabet (dedicated to registration codes, 32 characters, <strong>no B I O S</strong> — matching the B-&gt;8 / I-&gt;1 / O-&gt;0 / S-&gt;5 normalization):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>ACDEFGHJKLMNPQRTUVWXYZ0123456789</code></pre></figure>
<p>G1..G5 total 125 bits: the first 120 bits (15 bytes) = the RSA signature block, the last 5 bits = check bits.<br>G6 is 5 free characters; it (together with the '-' before it) is appended after the name and hashed, so it is protected by the signature and<br>can safely be used as a serial/batch number.</p>
<h3>3.2 Key Code (WzEngine, x86_64 Slice)</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>WzReg::FilterRegcodeString(char*, int, bool)              <span class="n">0xF6FE6</span>
WzReg::PackRegCode(char*)                                 <span class="n">0xF726C</span>  strip <span class="s">'-'</span> and whitespace
WzReg::FormatSUCode(char* src, char* dst, int len)        <span class="n">0xF73AA</span>  <span class="n">30</span> chars -&gt; <span class="n">35</span> chars
WzReg::CheckSUAuth(keyId, name, code)                     <span class="n">0xF6DA0</span>
su_license_verify(void* h, const char* msg, int n, char* code29, int <span class="n">30</span>)   <span class="n">0xF66A3</span>
base32DecodeSpecial / base32EncodeSpecial                 <span class="n">0xF58D5</span> / <span class="n">0xF56D0</span>
WzReg::FindPublicKey / LoadPublicKey / GetPublicKeyForKeyId  <span class="n">0xF6CEC</span>/<span class="n">0xF6C02</span>/<span class="n">0xF6984</span></code></pre></figure>
<p>The actual parameter order of CheckSUAuth is (keyId, name, code), passed in by the ObjC wrapper:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>100AF7D  lea rsi, <span class="s">"SU_PRO"</span>           ; keyId
100AF84  lea rdi, [wzreg object]
100AF8B  lea rdx, [lowercased name]  ; name
100AF92  lea rcx, [filtered code]    ; code
100AF99  call CheckSUAuth</code></pre></figure>
<p>Where (from 0xF6DA0):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>buf   = name                       ; copy
local = code                       ; copy
if (strlen(code) &gt;= <span class="n">30</span>) {
    buf  += code[<span class="n">29</span>..<span class="n">35</span>]           ; i.e. <span class="s">"-G6"</span> (<span class="n">6</span> chars, toupper-ed again)
    local = code[<span class="n">0</span>..<span class="n">29</span>)            ; truncated to <span class="n">29</span> chars
}
if (strlen(code) &lt; <span class="n">35</span>) fail
su_license_verify(handle, buf, strlen(buf), local, strlen(local)+<span class="n">1</span> <span class="c">/*must == 30*/</span>)</code></pre></figure>
<p>su_license_verify (0xF66A3):</p>
<figure class="code"><figcaption>text</figcaption><pre><code><span class="n">1</span>. RSA_size(key) must == <span class="n">15</span> (i.e. a <span class="n">120</span>-bit modulus)
<span class="n">2</span>. local with <span class="s">'-'</span> removed -&gt; <span class="n">25</span> chars, base32DecodeSpecial -&gt; <span class="n">125</span> bits
<span class="n">3</span>. Even-parity bits of the <span class="n">5</span> groups (g_bitGrpLen = {<span class="n">25</span>,<span class="n">25</span>,<span class="n">25</span>,<span class="n">25</span>,<span class="n">20</span>}), written into the <span class="n">25</span>th character
   (the app implements this as a *one-sided check*: where a check bit is <span class="n">1</span>, the corresponding bit must be set to <span class="n">1</span>)
<span class="n">4</span>. RSA_public_decrypt(<span class="n">15</span>, sig, key, RSA_NO_PADDING) outputs <span class="n">15</span> bytes, compared byte by byte against the app-constructed
   want[<span class="n">16</span>] = {<span class="n">0</span>}; memcpy(want + <span class="n">1</span>, SHA1(buf), <span class="n">14</span>)  i.e. <span class="n">0x00</span> || SHA1(buf)[<span class="n">0</span>:<span class="n">14</span>]</code></pre></figure>
<p>So what the signer (the official keygen / this service) has to do is:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>m = <span class="n">0x00</span> || SHA1(lower(name) + <span class="s">"-"</span> + G6)[<span class="n">0</span>:<span class="n">14</span>]   ; <span class="n">15</span> bytes, <span class="n">112</span>-bit payload (always &lt; n)
s = m^d mod n                                    ; <span class="n">15</span> bytes
G1..G5 = base32(s) + check character</code></pre></figure>
<hr>
<h2>4. Keys</h2>
<p>Public-key registry RegActLib::gpKeyRegistry (WzEngine __DATA 0x3370A0), entry format<br>{ char<em> name; void</em> key; u32 len; }:</p>
<div class="table-wrap"><table><thead><tr><th>Name</th><th>Purpose</th><th>Bits</th><th>Notes</th></tr></thead><tbody><tr><td>WZ_LIC/SU_STD</td><td>Single-user registration code (Standard)</td><td><strong>120</strong></td><td>PEM, n=0xCA3E53D5A4F3C9639EBDF46F456435 <strong>factored</strong></td></tr><tr><td>WZ_LIC/SU_PRO</td><td>Single-user registration code (Pro)</td><td><strong>120</strong></td><td>PEM, n=0xB1EC9FB97B5C0E7449BD55B2EE23C9 <strong>factored</strong></td></tr><tr><td>WZ_LIC/HTTP_ENC</td><td>Activation request body encryption</td><td>1024</td><td>PEM</td></tr><tr><td>WZ_LIC/MU_PK</td><td>Multi-user MUL license signing</td><td>1024</td><td>Custom TLV + DER RSAPublicKey</td></tr></tbody></table></div>
<p><strong>A 120-bit modulus can be factored directly</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>SU_PRO = <span class="n">0xCFDD47F0282160F</span> x <span class="n">0xDB206BCAA9240A7</span>          (<span class="n">60</span> bits each, ECM <span class="n">15.7</span> s)
SU_STD = <span class="n">0xCFA428EBF8EEF1F</span> x <span class="n">0xF95858470C7862B</span>          (<span class="n">60</span> bits each, ECM <span class="n">18.8</span> s)
         phi = (p-<span class="n">1</span>)(q-<span class="n">1</span>),  d = <span class="n">65537</span>^-<span class="n">1</span> mod phi</code></pre></figure>
<p>The app tries SU_PRO first and sets regType = "PRO" on success, so the SU_PRO private key is already enough to issue usable registration codes.</p>
<p>SU_STD factored: n = 0xCFA428EBF8EEF1F x 0xF95858470C7862B (60 bits each),<br>hit by Lenstra ECM (Montgomery curve + Suyama parametrization, <code>tools/ecm_factor.cjs</code>) on<br>the 39th curve at B1=50000 in 18.8 seconds; both factors are prime,<br>d = 65537^-1 mod (p-1)(q-1) = 0x73D57EEEBEAB627CF074A3AE07EB9.<br>Earlier rho (46.8 million iterations) / p-1 / Fermat all missed; switching to ECM solved it in seconds.</p>
<hr>
<h2>5. Activation Code Flow</h2>
<p>The other path inside the app (MZActivationController):</p>
<figure class="code"><figcaption>text</figcaption><pre><code>Request body (from <span class="n">0x100140C45</span>, URL-encoded):
    actcode=%@&amp;name=%@&amp;emailaddr=%@[&amp;company=%@][&amp;cc=%@][&amp;addr1=%@][&amp;addr2=%@][&amp;city=%@]...
WzReg::GetEncryptedSize / EncryptData -&gt; RSA_public_encrypt(..., WZ_LIC/HTTP_ENC, PKCS<span class="c">#1)</span>
Server: https:<span class="c">//activate.winzip.com/cgi-bin/suite_exp.cgi</span>
Response: registration code (issued by the server with the algorithm above, bound to the name)</code></pre></figure>
<p>The official request body is encrypted with HTTP_ENC (1024-bit) and the private key is not in the sample, so <strong>the official request cannot be decrypted</strong>,<br>and a server replacement "completely transparent to the official client" is impossible. This implementation provides two equivalent interfaces:</p>
<ul><li>POST /api/activate (JSON) — plaintext parameters, semantics identical to the official one</li><li>POST /cgi-bin/suite_exp.cgi — a form/plaintext interface with the same name as the official one, returning status/name/regcode/regtype</li></ul>
<p>Both issue registration codes with the same 120-bit private key, and the results are <strong>equivalent to official registration codes on the app side</strong>.</p>
<hr>
<h2>5.5 The Third Credential: <strong>Activation Code</strong> — Pure Check Characters, No Signature</h2>
<p><code>WzReg::IsActivationCode(char*)</code> <code> WzEngine </code>0xf766e@:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>With <span class="s">'-'</span> removed it must be exactly <span class="n">20</span> characters
The first <span class="n">19</span> characters must fall inside the cd32 table
The <span class="n">20</span>th character = cb32[ (SUM cd32[first <span class="n">19</span> characters]) &amp; <span class="n">0x1f</span> ]</code></pre></figure>
<ul><li><code>cb32</code> (<code>__ZL4cb32</code> <code> 0x2bf860) = </code>0123456789ACDEFGHJKLMNPQRTUVWXYZ@ (32 characters, no B/I/O/S)</li><li><code>cd32</code> (<code>__ZL4cd32</code> @ 0x2e3150) = a 256-byte lookup table: character -&gt; 0..31, illegal = 0xff; the character <code>=</code> has value <strong>32</strong> in the table; lowercase / space / B I O S are all 0xff</li><li>This repository's <code>CD32</code> in <code>winzip_actcode.py</code> is <strong>byte-for-byte identical</strong> to the binary (the ASCII range matches exactly), already self-checked</li></ul>
<p>=&gt; <strong>Activation codes can be generated locally in bulk</strong>: <code>python3 winzip_actcode.py 5</code><br>(output looks like <code>DXKEX-44895-PF5HN-N3CUF</code>, displayed in 5-5-5-5 groups)</p>
<h3>How activation codes are used (client flow, 0x100140805 / 0x100140b6f)</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>GET  http:<span class="c">//www.winzip.com/getActLoc.cgi   -&gt; delivers the "activation service address" (plaintext!)</span>
POST &lt;that address&gt;  body = RSA(HTTP_ENC, 1024-bit)-encrypted
                      <span class="s">"actcode=..&amp;name=..&amp;emailaddr=..&amp;ver=1472"</span>
The entire resp body string is treated as the registration code (containing <span class="s">"ERROR:"</span> counts as failure)</code></pre></figure>
<p>Two implications:</p>
<ol><li>An activation code itself is just a <strong>voucher</strong> — the app cannot turn it into a registration code locally; it must go online;</li><li>The request-body private key is unobtainable =&gt; the server cannot decrypt the request; <strong>but the response body is exactly the registration code the client verifies by itself</strong>, and the name used for verification is whatever the user typed into the dialog — so fixing one service name closes the loop.</li></ol>
<p>This repository's <code>license_server.py</code> implements these three endpoints:</p>
<div class="table-wrap"><table><thead><tr><th>Endpoint</th><th>Purpose</th></tr></thead><tbody><tr><td><code>GET /getActLoc.cgi</code></td><td>Delivers our own activation service address (with hosts pointing www.winzip.com at this machine)</td></tr><tr><td><code>POST /activate.cgi</code> (any path, binary body)</td><td>Ignores the encrypted body and directly returns the registration code for <code>--service-name</code> as plain text</td></tr><tr><td><code>GET /api/actcode?count=N</code></td><td>Generate activation codes in bulk</td></tr><tr><td><code>POST /api/actcode/verify</code></td><td>Verify an activation code</td></tr></tbody></table></div>
<p>Usage: <code>python3 license_server.py --service-name BS</code>; in the client activation window, fill in<br>Registered to Name as BS too, click activate, and you get a PRO registration code.</p>
<h2>5.6 Multi-User (MUL) Licenses — the "Third Key", but <strong>Unforgeable</strong></h2>
<p>The file structure and verification chain of <code>licverify_init</code> <code> WzEngine </code>0xf6155@:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>File = <span class="s">"WZRF"</span> + base64(blob)
blob = [u32 A][A bytes of signed message][u32 B=<span class="n">128</span>][<span class="n">128</span>-byte signature][u32 CRC32]
<br>
Verification:
  <span class="n">1</span>. crc32(blob, len-<span class="n">4</span>) == the trailing u32
  <span class="n">2</span>. SHA1(blob+<span class="n">4</span>, A)
  <span class="n">3</span>. The signature is byte-reversed first, then RSA_public_decrypt(<span class="n">128</span>, sig, buf, MU_PK, RSA_PKCS1_PADDING)
     must return <span class="n">20</span> bytes equal to the SHA1 above
  <span class="n">4</span>. RSA_size(MU_PK) == <span class="n">128</span>, and the u32 at A's position in the blob == <span class="n">128</span>
<br>
Key source: FindPublicKey(<span class="s">"MU_PK"</span>) -&gt; the embedded WZ_LIC/MU_PK (<span class="n">1024</span> bits), does not vary with the file</code></pre></figure>
<p>Conclusion: MUL (<code>MU_PRO</code> / <code>MU_STD</code>) is a PKCS#1 v1.5 RSA-1024 signature with the public key hard-coded in the binary;<br>the 120-bit factorization approach is useless here — <strong>this path cannot be done</strong>, and no empty promises are made.</p>
<h2>5.7 Licensing Types at a Glance</h2>
<div class="table-wrap"><table><thead><tr><th>Credential</th><th>Type string</th><th>Protection</th><th>Forgeable locally?</th></tr></thead><tbody><tr><td>Registration code SU</td><td><code>SU_PRO</code> / <code>SU_STD</code> (measured regType)</td><td>120-bit RSA</td><td>Yes, implemented</td></tr><tr><td>Activation code</td><td>Not expressed via regType</td><td>20 check characters</td><td>Generatable, needs server redemption</td></tr><tr><td>Multi-user MUL</td><td><code>MU_PRO</code> / <code>MU_STD</code></td><td>1024-bit RSA PKCS#1</td><td>Not feasible</td></tr><tr><td>Subscription (Suite/Ultimate)</td><td>subscriptionStatus</td><td>Corel server side (Roc / suite_exp)</td><td>Not feasible</td></tr></tbody></table></div>
<blockquote>Note: the regType that <code>+[WzReg authenticationPassesForLicenseId:licenseCode:regType:]</code> was measured writing<br>is <strong>"SU_PRO" / "SU_STD"</strong> (not "PRO"/"STD"); the MU side corresponds to MU_PRO/MU_STD.</blockquote>
<h2>6. Multi-User (MUL) Licensing</h2>
<p>/Library/Preferences/WinZip/12/WinZipmc.mcmul + LicRegData use a separate scheme:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>licverify_init(data, len, ..., &amp;handle)      mu_lic_v.c
licverify_getLicData(handle, buf, &amp;n)
WzReg::CheckMuAuth / IsMuOptionSet / GetMuDatabaseCode
Signing key = WZ_LIC/MU_PK (<span class="n">1024</span> bits, containing OID <span class="n">1.2</span>.<span class="n">840.113549</span>.<span class="n">1.1</span>.<span class="n">1</span>)</code></pre></figure>
<p>1024 bits cannot be factored, so <strong>this path cannot be forged</strong> (the BATMAP / cd32 tables and CreateB32ChkSum in the sample only do<br>internal consistency checks and are no substitute for an RSA signature). This service therefore covers only single-user registration codes.</p>
<hr>
<h2>7. Deliverables and Usage</h2>
<figure class="code"><figcaption>text</figcaption><pre><code>winzip-license/
  winzip_keygen.py     algorithm core library (encode/decode/sign/verify) + CLI
  verify_app.py        instruction-by-instruction equivalent of the app-side verification logic (for cross-validation)
  license_server.py    **license server program** (HTTP, standard library only)
  winzip_client.py     service client
  selftest.py          end-to-end self-test
  tools/               DMG unpacking / HFS+ extraction scripts</code></pre></figure>
<h3>7.1 Generate a registration code directly</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>$ python3 winzip_keygen.py <span class="s">"Zhang San"</span>
Registered name: Zhang San
Key            : SU_PRO (<span class="n">120</span> bits)
Reg. code      : Z9D56-24X2W-C1FGH-F7LAE-U5L07-<span class="n">00001</span>
Self-test      : passed
<br>
$ python3 winzip_keygen.py --verify <span class="s">"Zhang San"</span> <span class="s">"Z9D56-24X2W-C1FGH-F7LAE-U5L07-00001"</span>
result : valid (PRO)</code></pre></figure>
<h3>7.2 Start the license server</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>$ python3 license_server.py --host <span class="n">0.0</span>.<span class="n">0.0</span> --port <span class="n">8099</span> --actcodes actcodes.txt --token SECRET</code></pre></figure>
<div class="table-wrap"><table><thead><tr><th>Method</th><th>Path</th><th>Notes</th></tr></thead><tbody><tr><td>GET</td><td>/api/keygen?name=&amp;type=SU_PRO&amp;suffix=</td><td>Issue a registration code by name (including installCommands)</td></tr><tr><td>POST</td><td>/api/keygen</td><td>Same as above, JSON input</td></tr><tr><td>POST</td><td>/api/activate</td><td>Activation code -&gt; registration code</td></tr><tr><td>POST</td><td>/cgi-bin/suite_exp.cgi</td><td>Same-named interface as the official one (plaintext mode)</td></tr><tr><td>POST</td><td>/api/verify</td><td>Verify name + registration code</td></tr><tr><td>GET</td><td>/api/keys, /api/issued, /healthz</td><td>Key info / issuance audit / health check</td></tr></tbody></table></div>
<figure class="code"><figcaption>text</figcaption><pre><code>$ curl -s <span class="s">"http://127.0.0.1:8099/api/keygen?name=Li%20Ming"</span>
{ <span class="s">"ok"</span>: true, <span class="s">"name"</span>: <span class="s">"Li Ming"</span>,
  <span class="s">"regcode"</span>: <span class="s">"HTGA4-ZARH5-2HXVQ-9RLZY-LJFKP-00000"</span>,
  <span class="s">"regType"</span>: <span class="s">"PRO"</span>, <span class="s">"suffix"</span>: <span class="s">"00000"</span>,
  <span class="s">"installCommands"</span>: [<span class="s">"defaults write com.winzip.WinZip-Mac licenseId "</span>Li Ming<span class="s">""</span>,
                      <span class="s">"defaults write com.winzip.WinZip-Mac licenseCode "</span>HTGA4-...<span class="s">""</span>] }</code></pre></figure>
<h3>7.3 Using it in the app</h3>
<ol><li>Launch WinZip -&gt; the "Thank you for trying WinZip" / Register dialog;</li><li>Enter the registered name (same as at issuance, case-insensitive) and the 35-character registration code;</li><li>Or write the preferences directly (at launch the app reads licenseId/licenseCode via -[MZRegStatus loadFromUserDefault]):</li></ol>
<figure class="code"><figcaption>text</figcaption><pre><code>defaults write com.winzip.WinZip-Mac licenseId   <span class="s">"Li Ming"</span>
defaults write com.winzip.WinZip-Mac licenseCode <span class="s">"HTGA4-ZARH5-2HXVQ-9RLZY-LJFKP-00000"</span></code></pre></figure>
<p>The app also calls -[MZRegStatus writeToSystem] to persist the state to the system preferences.</p>
<h3>7.4 Self-test</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>$ python3 selftest.py
...
Result: all passed (<span class="n">41</span> items)</code></pre></figure>
<p>Coverage: issuance + verification for 10 name sets (including Chinese/email/long names), case and B/I/O/S normalization, rejection of tampering/renaming/removing '-' /<br>illegal characters, and the server-side issue() results.</p>
<hr>
<h2>8. Conclusion / Boundaries</h2>
<ul><li>The signing key for single-user registration codes is <strong>120-bit RSA</strong> and has been factored, so registration codes accepted by the app can be issued for any registered name — the license server program (license_server.py) is built on exactly this.</li><li>The check-bit test is "one-sided" (see step 3 in 3.2); setting the 25th character to all 1s also passes. This implementation still outputs canonical check bits.</li><li>Activation request bodies are encrypted with the 1024-bit HTTP_ENC and the private key is not in the sample, so the server uses a <strong>plaintext equivalent protocol</strong>; the app side calls the same registration-code issuance algorithm, and the results are equivalent.</li><li>The multi-user MUL path depends on the 1024-bit MU_PK, is unforgeable, and is not implemented.</li></ul>
