---
order: 9
title: "CodeRunner 4.5 — License Mechanism Anatomy: Locating the Algorithm and Verifying an Implementation"
desc: "| Core magic number | q = k·0x11D7B6F5 &gt;&gt;&gt; 40 ≡ k / 3673 (k = n&gt;&gt;&gt;3, n = v1+1) r = n - q·0x72C…"
date: 2026-09-19
category: "Licensing Algorithms"
tags: ["Licensing", "Reverse Engineering", "Android"]
words: 4532
readMins: 23
slug: "p-01-CodeRunner4.5_授权算法解剖与验证报告"
---
<blockquote>Artifact under analysis: <code>/storage/emulated/0/Crack/CodeRunner-4.5.zip</code><br>Target binary: <code>CodeRunner.app/Contents/MacOS/CodeRunner</code> (universal, x86_64 + arm64)<br>Key function: <strong><code>sub_100310600</code> @ <code>0x100310600</code></strong> (the local license-key decision core)<br>Deliverable: AIDE Pro project  <code>CodeRunnerAlgoKit/</code> (full Java port + key generation + self-test)<br>Report date: 2026-09-19 · Analysis environment: Android/aarch64 + Termux userland</blockquote>
<hr>
<h2>0. Summary (conclusions first)</h2>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Finding</th></tr></thead><tbody><tr><td>License key format</td><td><strong>23 characters</strong>: <code>XXXXX-XXXXX-XXXXX-XXXXX</code> (3 <code>-</code> separators + 20 Base32 characters), alphabet  <code>ABCDEFGHIJKLMNOPQRSTUVWXYZ234567</code></td></tr><tr><td>Entry hard check</td><td><code>(key[22] | 0x10) == 0x51</code> → <strong>the 23rd character must be <code>'A'</code> or <code>'Q'</code></strong></td></tr><tr><td>Decoding</td><td>Inline Base32: skips <code>-</code>, feeds 5 bits per character into a 32-bit rolling accumulator, producing <strong>12 bytes</strong> in total</td></tr><tr><td>Integer layout</td><td><code>v0 = int32(buf[0..3])</code>, <code>v1 = int32(buf[4..7])</code>, <code>v2 = int32(buf[8..11])</code> (little-endian)</td></tr><tr><td>First check</td><td><code>v2 == v0 + v1</code>(mod 2³²)</td></tr></tbody></table></div>
<p>| Core magic | <code>q = (k·0x11D7B6F5) &gt;&gt;&gt; 40</code> ≡ <strong><code>k / 3673</code></strong> (k = n&gt;&gt;&gt;3, n = v1+1)<br><code>r = n - q·0x72C8</code> where <strong><code>0x72C8 = 29384 = 8 × 3673</code></strong> |<br>| Acceptance condition A | <code>r == 0</code> → <code>esi = 1</code> → requires <strong><code>v0 == 1</code></strong> |<br>| Acceptance condition B | <code>r != 0</code> → <code>esi = 149</code>-Horner (<code>r</code> steps) → requires <code>esi == v0</code>; the Horner addend <code>ecx</code> comes from a <strong>floating-point multi-theorem obfuscation block</strong> |<br>| Key solution family | <strong><code>v0 = 1, v1 = 29384q − 1, v2 = 29384q</code></strong>(<code>q = 0,1,2,…</code>), then a 20-character DFS inverts this to the uniquely encodable Base32 string |<br>| Verified valid keys | <code>AEAAA-AH777-776AA-AAAAA</code>, <code>AEAAA-AGHOI-AABSD-SAAAA</code>, <code>AEAAA-AEP4U-AABEH-FAAAA</code> … (can be generated in bulk) |<br>| Reliability of the original report | <strong>The core algorithm part is essentially wrong</strong> (character count given as 22, check position described as “index 21 must be Q”, all example keys invalid, the obfuscation block mistaken for the algorithm),<br>but <strong>the function locations and network API naming are correct</strong> (<code>sub_100310600</code>/<code>sub_100311CA0</code>/<code>action=register&amp;key=…&amp;token=…</code> all confirmed to exist). See <code>CodeRunner4.5_授权校验面全量普查_二次核验.md</code> |</p>
<p>In one sentence: <strong>the real decision core is not the polynomial described in that report, but “Base32-decode 3 little-endian integers → <code>v2=v0+v1</code> → take quotient/remainder of <code>(v1+1)</code> by <code>3673/29384</code> → when r==0 require <code>v0==1</code>”</strong>; the remaining floating-point passages are an anti-static-analysis shell.</p>
<hr>
<h2>1. Analysis Environment and Toolchain (done entirely on Android)</h2>
<p>Device: Android 15 / aarch64, with a Termux-style userland prefix<br><code>/data/data/com.dsharnessmobile.shell/files/usr</code> (hereafter <code>$PREFIX</code>).</p>
<div class="table-wrap"><table><thead><tr><th>Purpose</th><th>Tool</th><th>How obtained</th></tr></thead><tbody><tr><td>Extraction</td><td><code>unzip</code> (busybox build)</td><td>Built into the system</td></tr><tr><td>Mach-O structure parsing</td><td>Hand-written <code>macho.py</code> (fat header + manual <code>LC_SEGMENT_64</code> parsing)</td><td>Bundled with this report</td></tr><tr><td>Disassembly (authoritative)</td><td><strong><code>llvm-objdump 21.1.8</code></strong></td><td>Termux <code>llvm</code> + <code>libllvm</code> debs unpacked, wrapped by <code>$HOME/llvm/llvmo.sh</code></td></tr><tr><td>Disassembly (auxiliary / cross-check)</td><td><strong><code>radare2 6.2.0</code></strong> (with ObjC class/method recognition)</td><td>Termux <code>radare2</code> deb unpacked</td></tr><tr><td>Reference implementation and modelling</td><td>Python 3.14 (standard library only)</td><td>Built into the system</td></tr><tr><td>Compiling the Java implementation</td><td>OpenJDK 21(<code>javac</code>/<code>java</code>)</td><td>Local toolchain</td></tr><tr><td>APK build</td><td><code>aapt2</code> + <code>d8</code> + <code>apksigner</code>(<code>build_apk.sh</code>)</td><td>Local toolchain</td></tr></tbody></table></div>
<blockquote>Pitfalls encountered (to save reproducers time):<br>1. Termux's official <code>binutils</code> <strong>has no x86 / Mach-O backend</strong> (<code>--info</code> lists only arm/aarch64), so it cannot disassemble this target; the manylinux wheel of <code>capstone</code> depends on glibc's <code>libcapstone.so</code>, and <code>dlopen</code> fails on Android (bionic).<br>2. The right route: <strong><code>llvm-objdump</code> (LLVM's native multi-target + Mach-O support)</strong> — unpack Termux's <code>llvm</code>/<code>libllvm</code>/<code>libc++</code>/<code>libxml2</code>/<code>libiconv</code>/<code>libffi</code>/<code>ncurses</code> debs into <code>$HOME/llvm</code> and it runs directly.<br>3. Local storage <code>/storage/emulated/0</code> is mounted <code>noexec</code>, so every executable tool must live under <code>$HOME</code> to run.</blockquote>
<hr>
<h2>2. Deconstructing the Target Artifact</h2>
<h3>2.1 ZIP Contents</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>CodeRunner.app/Contents/MacOS/CodeRunner   <span class="n">10</span>,<span class="n">964</span>,<span class="n">224</span> B   ← main binary (universal)
CodeRunner.app/Contents/Info.plist                        ← CFBundleShortVersionString = <span class="n">4.5</span>
                                                             CFBundleVersion = <span class="n">67850</span>
                                                             CFBundleIdentifier = com.krill.CodeRunner
CodeRunner.app/Contents/Resources/*.nib, *.icns, ...       ← UI and resources</code></pre></figure>
<h3>2.2 The Two Fat Mach-O Slices</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>magic <span class="n">0xcafebabe</span>  (FAT, big-endian)  nfat_arch = <span class="n">2</span>
[<span class="n">0</span>] cputype <span class="n">0x01000007</span> (x86_64)  fileoff <span class="n">0x004000</span>  size <span class="n">0x5E53B0</span>   ← the address space the report screenshots refer to
[<span class="n">1</span>] cputype <span class="n">0x0100000C</span> (arm64)   fileoff <span class="n">0x5EC000</span>  size <span class="n">0x488D00</span></code></pre></figure>
<p>x86_64 slice segment table (<code>vmaddr</code> base <code>0x100000000</code>):</p>
<div class="table-wrap"><table><thead><tr><th>Segment</th><th>vmaddr</th><th>vmsize</th><th>fileoff</th></tr></thead><tbody><tr><td><code>__PAGEZERO</code></td><td>0x0</td><td>0x100000000</td><td>0</td></tr><tr><td><code>__TEXT</code></td><td>0x100000000</td><td>0x50B000</td><td>0</td></tr><tr><td><code>__DATA_CONST</code></td><td>0x10050B000</td><td>0x35000</td><td>0x50B000</td></tr><tr><td><code>__DATA</code></td><td>0x100540000</td><td>0x7A000</td><td>0x540000</td></tr><tr><td><code>__LINKEDIT</code></td><td>0x1005BA000</td><td>0x30000</td><td>0x5B9000</td></tr></tbody></table></div>
<p>Key sections: <code>__TEXT.__text @ 0x100002000 (0x44EAA0)</code>, <code>__TEXT.__cstring @ 0x100462E10</code>,<br><code>__TEXT.__objc_methname</code>, <code>__TEXT.__objc_classname</code>, <code>__DATA.__objc_const</code>, <code>__DATA.__objc_data</code>.</p>
<blockquote>The binary has been stripped (<code>lsyms=false</code>) and has no local symbols; function names of the form <code>sub_xxxxxxxx</code> are IDA/radare2-style address labels.<br>The <code>sub_100310600</code>, <code>sub_100311CA0</code> addresses in the report screenshots <strong>do exist in this x86_64 slice</strong>, so the report at least had the right file.</blockquote>
<hr>
<h2>3. Locating the “Real Algorithm Function” (method and evidence chain)</h2>
<h3>3.1 Locating via ObjC Metadata</h3>
<p><code>radare2</code>'s <code>ic</code> (class dump) directly gives class and method implementation addresses:</p>
<figure class="code"><figcaption>text</figcaption><pre><code><span class="n">0x10014f500</span>  method  LicenseWindowController.applyLicenseKey:
<span class="n">0x10014b200</span>  method  LicenseWindowController.unlock:
<span class="n">0x10030f8d0</span>  method  LicenseController.applyLicenseKey:
<span class="n">0x10030f3e0</span>  method  LicenseController.sharedInstance</code></pre></figure>
<p>Class names come from <code>__TEXT.__objc_classname</code>: <br><code>0x1004B8E68 -&gt; "LicenseController"</code>, <code>0x1004B7BEC -&gt; "LicenseWindowController"</code>.</p>
<h3>3.2 Call Chain (measured; differs from the report)</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>User enters a license key
  └─ -[LicenseWindowController applyLicenseKey:]   @<span class="n">0x10014F500</span>
        ├─ NSTextField setStringValue:            (refills the text field)
        └─ jmp -[LicenseWindowController unlock:] @<span class="n">0x10014B200</span>    ← pure forwarding
<br>
-[LicenseWindowController unlock:]  @<span class="n">0x10014B200</span>
  <span class="n">1</span>. keyTextField.stringValue → stringByTrimmingCharactersInSet:(whitespace)
  <span class="n">2</span>. NSRegularExpression  ^([A-Z2-<span class="n">7</span>]{<span class="n">5</span>}-){<span class="n">3</span>}[A-Z2-<span class="n">7</span>]{<span class="n">5</span>}$   (cstring @<span class="n">0x10052AC20</span>)
  <span class="n">3</span>. firstMatchInString: no match → “Invalid license key.” alert
  <span class="n">4</span>. match → NSUserDefaults setObject:key forKey:@<span class="s">"LicenseKey"</span>
  <span class="n">5</span>. [LicenseController sharedInstance] → sub_100310990()        ← local decision entry point
  <span class="n">6</span>. local pass → sub_100311AD0()                                   ← remote registration / online check
       success → -[LicenseWindowController didRegisterSuccessfully]
       failure → “illegitimate or disabled” branch
<br>
sub_100310990  @<span class="n">0x100310990</span> (about <span class="n">425</span> instructions)
  · caches the NSUserDefaults key name (**<span class="s">"LicenseKey"</span> (singular)**, assembled at runtime via appendString:@<span class="s">"%c"</span>×<span class="n">10</span> + stringWithFormat:)
  · objectForKey:  →  cStringUsingEncoding:<span class="n">1</span>(ASCII)  →  \*\*sub_100310600(key)\*\*
  · returns its boolean result                                   ← the sole implementation of the local decision</code></pre></figure>
<p><strong>Key differences from the original report</strong>:</p>
<ul><li>The report describes <code>-[LicenseController applyLicenseKey:]</code> and <code>-[LicenseWindowController unlock:]</code> as calling each other twice (<code>LicenseController.applyLicenseKey: → LicenseWindowController.unlock:</code>), whereas measurement shows <strong><code>LicenseWindowController.applyLicenseKey:</code> tail-forwards to its own <code>unlock:</code></strong>, and <code>LicenseController.applyLicenseKey:</code> is a separate, independent method (which tail-calls <code>unlock:</code>).</li><li>The report treats <code>sub_100310990</code> as the “local validation algorithm”, but it is really just <strong>an NSUserDefaults read + a call into the real decision core</strong>;</li><li>The report never gives the real decision formula of <code>sub_100310600</code> (it gives a wrong “polynomial coefficient” explanation instead).</li></ul>
<h3>3.3 Actual Network Endpoints (the report gets this wrong too)</h3>
<p>URL constants that actually exist in the binary (<code>__cstring</code>):</p>
<div class="table-wrap"><table><thead><tr><th>Address</th><th>String</th></tr></thead><tbody><tr><td><code>0x100467BF8</code></td><td><code>https://coderunnerapp.com/api.php?action=message</code></td></tr><tr><td>—</td><td>Appended query fragment <code>&amp;license=%@&amp;locked=%i</code>(<code>0x10046BC32</code>)</td></tr><tr><td><code>0x10046AC84</code></td><td><code>...?action=reportcrash</code></td></tr><tr><td><code>0x10046ADCB</code></td><td><code>...?action=betacheck&amp;version=%@</code></td></tr><tr><td><code>0x10046E905</code></td><td><code>...?action=price</code></td></tr><tr><td><code>0x10046F0FC</code></td><td><code>...?action=migrate2&amp;token=%@&amp;mac=%@&amp;email=%@</code></td></tr></tbody></table></div>
<p><strong>Erratum (self-correction)</strong>: an earlier draft of this report asserted that <code>action=register&amp;key=%@&amp;token=</code> “does not exist and was fabricated” — <strong>that was wrong</strong>.<br>The URL does exist; LLVM just compiled it into <strong>71 <code>push imm8</code> immediates</strong> pushed character by character, so <code>strings</code> / <code>grep -a</code> cannot find a contiguous string:</p>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code>100311e36: movl $<span class="s">'h'</span>,%ecx ; movl $<span class="s">'t'</span>,%r8d ; movl $<span class="s">'t'</span>,%r9d      ; <span class="s">"htt"</span>
100311e49: push $<span class="s">'p'</span> … <span class="n">71</span> pushes …                              ; <span class="s">"ps://coderunnerapp.com/api.php?action=register&amp;key=%@&amp;token=%@&amp;mac=%@"</span>
100311ed3: callq *objc_msgSend                                   ; assembled by +[NSString stringWithFormat:]</code></pre></figure>
<p>The full endpoint is <code>https://coderunnerapp.com/api.php?action=register&amp;key=%@&amp;token=%@&amp;mac=%@</code><br>(one more <code>&amp;mac=%@</code> than in the original report screenshot), inside <strong><code>sub_100311CA0</code></strong> — exactly what the report calls the “network validation function”.<br>There are also <code>action=message&amp;license=%@&amp;locked=%i</code>, <code>action=migrate2&amp;token=…&amp;mac=…&amp;email=…</code>,<br><code>action=price</code>, <code>action=betacheck</code>, <code>action=reportcrash</code>. The real model is: **the local <code>sub_100310600</code> decides first;<br>only after it passes does online registration run, and the server response determines the <code>lock</code> / <code>licensee</code> state**.</p>
<hr>
<h2>4. Item-by-Item Errata for the Original Report and Its Three Screenshots</h2>
<div class="table-wrap"><table><thead><tr><th>#</th><th>Report / screenshot claim</th><th>Measured</th><th>Evidence</th></tr></thead><tbody><tr><td>1</td><td>License key is “20 characters, 4 groups of 5”, “total length must be 22 characters”</td><td><strong>23 characters</strong> (20 data characters + 3 hyphens): <code>(5+1)×3 + 5 = 23</code></td><td>The regex <code>^([A-Z2-7]{5}-){3}[A-Z2-7]{5}$</code> expands to 23; the UI placeholder <code>XXXXX-XXXXX-XXXXX-XXXXX</code> is also 23</td></tr><tr><td>2</td><td>“The 22nd character (index 21) must be <code>'Q'</code>”</td><td><strong>Index 22 (the 23rd character)</strong>, and <strong>both <code>'A'</code> and <code>'Q'</code> are allowed</strong></td><td><code>movzbl 0x16(%rdi),%eax; orl $0x10,%eax; cmp $0x51</code>: <code>0x41|0x10=0x51</code>, <code>0x51|0x10=0x51</code></td></tr><tr><td>3</td><td>5 example keys (<code>MEBWJ-V7VJL-ALMM6-R3PK5</code> etc.) marked ✓</td><td><strong>All invalid</strong>: their last characters are <code>5/D/P/N/L</code> respectively, so they do not even pass the entry check; (after changing to <code>A</code>) <code>v2 != v0+v1</code></td><td>See the verification table in Chapter 7</td></tr><tr><td>4</td><td>“Validation condition <code>v12 == v11 + v10</code>”</td><td>✓ Right direction, but the registers were misread: it is actually <code>v2 == v0 + v1</code> (<code>v0=buf[0..3]</code>)</td><td><code>0x1003106cf: leal (%r14,%rbx),%eax; cmpl %eax,%r15d</code></td></tr><tr><td>5</td><td>“Polynomial coefficients 1.493448508129e12 / 5.04e18 …” treated as the main algorithm</td><td>✗ That is the <strong>floating-point obfuscation block</strong>; it only supplies the Horner addend in the <code>r != 0</code> branch. The decision core is the <code>3673 / 29384</code> quotient/remainder</td><td>See 5.6/5.7</td></tr><tr><td>6</td><td>Network API <code>action=register&amp;key=%@&amp;token=</code></td><td>✓ <strong>The report is right</strong> (my previous version wrongly judged it fabricated; self-corrected): it really exists, compiled into 71 <code>push imm8</code> instructions, inside <code>sub_100311CA0</code>; the actual parameters include one extra <code>&amp;mac=%@</code></td><td>Section 3.3</td></tr><tr><td>7</td><td>“<code>-[LicenseController validateLicenseKey:]</code>”</td><td>✗ No such selector in the class method table (nor in <code>__objc_methname</code>)</td><td>Full <code>ic</code> table</td></tr><tr><td>8</td><td>“The algorithm is one-way; the input cannot be derived backwards”</td><td>✗ Fully invertible: <code>r==0 ⇒ n=29384q</code>; the solution family + 20-character DFS yields valid keys</td><td>Chapter 6</td></tr><tr><td>9</td><td><code>sub_100311CA0</code> labelled the “network validation function”</td><td>Only partly correct: it calls <code>sub_100311AD0</code> (same online-registration family) and is itself an HTTP request wrapper</td><td>Cross-reference <code>0x100311CC5 → sub_100311AD0</code></td></tr></tbody></table></div>
<hr>
<h2>5. Complete Algorithm Specification (<code>sub_100310600</code> @ <code>0x100310600</code>, 887 instructions)</h2>
<h3>5.1 Entry Hard Check (0x100310600–0x10031060A)</h3>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code><span class="n">100310600</span>: 0f b6 <span class="n">47</span> <span class="n">16</span>      movzbl <span class="n">0x16</span>(%rdi), %eax     ; 23rd byte of the key C string
<span class="n">100310604</span>: <span class="n">83</span> c8 <span class="n">10</span>         orl    $0x10, %eax
<span class="n">100310607</span>: <span class="n">83</span> f8 <span class="n">51</span>         cmpl   $0x51, %eax
10031060a: 0f <span class="n">85</span> 9a <span class="n">00</span> <span class="n">00</span> <span class="n">00</span> jne    <span class="n">0x1003106aa</span>             ; not equal → return <span class="n">0</span></code></pre></figure>
<p>That is, <strong><code>(key[22] | 0x10) == 0x51</code> ⇒ <code>key[22] ∈ {'A'(0x41), 'Q'(0x51)}</code></strong>.<br><code>key[22]</code> is the <strong>last character</strong> of the 23-character key (0-based index 22).</p>
<h3>5.2 Inline Base32 Decoding (0x10031061A–0x1003106B7)</h3>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code>10031061d: movq %rdi,%rbx        ; rbx = key pointer
<span class="n">100310620</span>: movl $0xc,%edi
<span class="n">100310625</span>: call malloc           ; 12-byte output buffer
10031062a: xor edx,edx           ; edx = bytes written so far
10031062c: xor ecx,ecx           ; ecx = bit count
10031062e: xor esi,esi           ; esi = 32-bit rolling accumulator
...
<span class="n">100310658</span>: movzbl (%rbx),%edi    ; fetch character
10031065b: cmpl $0x2d,%edi ; je  → skip <span class="s">'-'</span> (note: hyphens are skipped before the NUL test)
<span class="n">100310664</span>: leal -<span class="n">0x41</span>(%rdi),%r8d ; <span class="s">'A'</span>..<span class="s">'Z'</span>
<span class="n">100310668</span>: cmpb $0x19,%r8b  ; ja → try digits
10031066e: andb $0x1f,%dil ; decb %dil      ; A→<span class="n">0</span> ... Z→<span class="n">25</span>
<span class="n">100310680</span>: leal -<span class="n">0x32</span>(%rdi),%r8d ; <span class="s">'2'</span>..<span class="s">'7'</span> ; cmpb $5 ; ja → fail (<span class="n">0x1003108f8</span> free+ret <span class="n">0</span>)
10031068e: addb $0xe8,%dil                  ; <span class="s">'2'</span>→<span class="n">26</span> ... <span class="s">'7'</span>→<span class="n">31</span>
<span class="n">100310692</span>: movl %esi,%r8d ; shll $5,%r8d ; movzbl %dil,%esi ; orl %r8d,%esi
                                            ; esi = (esi&lt;&lt;<span class="n">5</span>)|v   (32-bit wraparound)
1003106a0: cmpl $0x3,%ecx
1003106a3: jge <span class="n">0x100310640</span>                  ; bit count &gt;= <span class="n">3</span> → emit a byte
1003106a5: addl $0x5,%ecx                   ; otherwise bit count += <span class="n">5</span>
<span class="n">100310640</span>: addl $-<span class="n">0x3</span>,%ecx ; movl %esi,%edi ; sarl %cl,%edi
10031064c: movb %dil,(%rax,%r8)             ; out[edx++] = (esi &gt;&gt; ecx) &amp; <span class="n">0xFF</span>
<span class="n">100310656</span>: jge <span class="n">0x1003106bd</span>                  ; edx &gt;= <span class="n">12</span> → done</code></pre></figure>
<p><strong>Key point (the easiest thing to misread)</strong>: <strong>each character writes at most 1 byte</strong> (right after writing, <code>0x100310650</code> immediately does <code>incq %rbx</code> to read the next character);<br>it does not “accumulate up to 8 bits and then emit bytes in a batch”.</p>
<p>From the deterministic evolution of <code>ecx</code> (<code>&lt;3 ? +5 : −3</code>) we get the <strong>write-event table</strong>:</p>
<div class="table-wrap"><table><thead><tr><th>Data character #</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th><th>7</th><th>8</th><th>9</th><th>10</th><th>11</th><th>12</th><th>13</th><th>14</th><th>15</th><th>16</th><th>17</th><th>18</th><th>19</th><th>20</th></tr></thead><tbody><tr><td>Writes a byte?</td><td>–</td><td>✓</td><td>–</td><td>✓</td><td>✓</td><td>–</td><td>✓</td><td>✓</td><td>–</td><td>✓</td><td>–</td><td>✓</td><td>✓</td><td>–</td><td>✓</td><td>✓</td><td>–</td><td>✓</td><td>–</td><td>✓</td></tr><tr><td>Byte index written</td><td></td><td>0</td><td></td><td>1</td><td>2</td><td></td><td>3</td><td>4</td><td></td><td>5</td><td></td><td>6</td><td>7</td><td></td><td>8</td><td>9</td><td></td><td>10</td><td></td><td>11</td></tr><tr><td>Right-shift amount</td><td></td><td>2</td><td></td><td>4</td><td>1</td><td></td><td>3</td><td>0</td><td></td><td>2</td><td></td><td>4</td><td>1</td><td></td><td>3</td><td>0</td><td></td><td>2</td><td></td><td>4</td></tr></tbody></table></div>
<p>So the 20 data characters write exactly 12 bytes; <strong>the 20th data character (i.e. the 23rd character of the key) produces the final byte</strong>.</p>
<blockquote>Note: if the key is too short to supply 12 bytes, <code>0x1003106ad</code> merely writes a NUL into <code>out[edx]</code> and goes on to read out the three integers;<br>the buffer comes from <code>malloc(12)</code> and is uninitialized → <strong>undefined behaviour</strong> (it reads heap residue). The Java/Python versions in this implementation reject incomplete input outright.</blockquote>
<h3>5.3 The Three Integers and the First Check (0x1003106BD–0x1003106D6)</h3>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code>1003106bd: movl (%rax),%ebx      ; v0
1003106bf: movl <span class="n">0x4</span>(%rax),%r14d  ; v1
1003106c3: movl <span class="n">0x8</span>(%rax),%r15d  ; v2
1003106ca: call free
1003106cf: leal (%r14,%rbx),%eax ; eax = v1 + v0
1003106d3: cmpl %eax,%r15d
1003106d6: jne  <span class="n">0x1003108f1</span>      ; v2 != v0+v1 → return <span class="n">0</span></code></pre></figure>
<h3>5.4 Magic-Number Division and Quotient/Remainder (0x1003106DC–0x1003107B4)</h3>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code>1003106dc: leal <span class="n">0x1</span>(%r14),%r15d  ; r15d = n = v1 + <span class="n">1</span>     (note: r15 is “recycled” here; it is no longer v2!)
<span class="n">100310798</span>: movl %r15d,%edx
10031079b: shrl $0x3,%edx        ; edx = k = n &gt;&gt;&gt; <span class="n">3</span>      (32-bit logical shift right)
10031079e: imulq $0x11d7b6f5,%rdx,%rax
1003107a5: shrq  $0x28,%rax      ; q = (k*<span class="n">0x11D7B6F5</span>) &gt;&gt;&gt; <span class="n">40</span>
1003107a9: imull $0x72c8,%eax,%ecx    ; ecx = q * <span class="n">0x72C8</span>
1003107af: movl %r15d,%eax
1003107b2: subl %ecx,%eax        ; eax = r = n - q*<span class="n">0x72C8</span>
1003107b4: je <span class="n">0x100310907</span>        ; r == <span class="n">0</span> → esi = <span class="n">1</span> → compare esi == v0 directly</code></pre></figure>
<p><strong>Evaluating the magic constant (independently verified in this report)</strong>:</p>
<figure class="code"><figcaption>text</figcaption><pre><code><span class="n">0x11D7B6F5</span> = <span class="n">299513077</span>
(k * <span class="n">299513077</span>) &gt;&gt;&gt; <span class="n">40</span>  ==  k <span class="c">// 3673       (0 mismatches over 200,000 samples for k &lt; 2^29)</span>
<span class="n">0x72C8</span>     = <span class="n">29384</span>    = <span class="n">8</span> × <span class="n">3673</span></code></pre></figure>
<blockquote>The report's “149^7 % 0x72C8” forces <code>0x72C8</code> into the role of a modulus; in reality it is just the <strong>multiplier</strong> paired with <code>3673</code>.</blockquote>
<h3>5.5 Branch A: <code>r == 0</code> (0x100310907 → 0x10031097C)</h3>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code><span class="n">100310907</span>: movl $0x1,%esi ; jmp <span class="n">0x10031097c</span>
10031097c: xorl %eax,%eax
10031097e: cmpl %ebx,%esi        ; compare esi(=<span class="n">1</span>) with v0
<span class="n">100310980</span>: sete %al              ; return (<span class="n">1</span> == v0)</code></pre></figure>
<p>⇒ When <code>r == 0</code>, the key is <strong>accepted only if <code>v0 == 1</code></strong>.</p>
<h3>5.6 Branch B: Initial Values and Branch Test for <code>r != 0</code> (0x1003107BA–0x1003108E8)</h3>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code>1003108d5: movl %r15d,%esi       ; esi = n
1003108d8: subl %edx,%esi        ; esi = n - q*<span class="n">29384</span> = r
1003108da: subl %r15d,%esi       ; esi = r - n
1003108dd: addl %r14d,%esi       ; esi = r - n + v1 = r - <span class="n">1</span>
1003108e0: movl %eax,%edx ; andl $0x7,%edx     ; edx = r &amp; <span class="n">7</span>
1003108e5: cmpl $0x7,%esi ; jae <span class="n">0x10031090e</span>    ; (u32)(r-<span class="n">1</span>) &gt;= <span class="n">7</span> → 8×149 unrolled loop
1003108ea: movl $1,%esi                        ; otherwise esi = <span class="n">1</span></code></pre></figure>
<h3>5.7 149-Horner and the Floating-Point Obfuscation Block (0x10031090E–0x100310980)</h3>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code>10031090e: andl $0x7ff8,%eax     ; eax = r &amp; <span class="n">0x7FF8</span> (multiple of 8)
<span class="n">100310913</span>: movl $1,%esi
<span class="n">100310920</span>: imull $0x95,%esi,%esi ; ×<span class="n">149</span>
<span class="n">100310926</span>: addl %ecx,%esi        ; + ecx        ← repeated 8 times
<span class="n">100310960</span>: addl $-<span class="n">0x8</span>,%eax ; jne <span class="n">0x100310920</span>
<span class="n">100310965</span>: testl %edx,%edx ; je <span class="n">0x10031097c</span>
<span class="n">100310970</span>: imull $0x95,%esi,%esi ; ×<span class="n">149</span>
<span class="n">100310976</span>: addl %ecx,%esi        ; + ecx        ← then (r&amp;<span class="n">7</span>) more times
10031097e: cmpl %ebx,%esi ; sete %al           ; return (esi == v0)</code></pre></figure>
<p>The total number of steps is exactly <strong><code>r</code></strong>, so</p>
<figure class="code"><figcaption>text</figcaption><pre><code>esi = <span class="n">149</span>^r + ecx · (<span class="n">149</span>^r − <span class="n">1</span>) / <span class="n">148</span>        (mod <span class="n">2</span>^<span class="n">32</span>)</code></pre></figure>
<p>Here <code>ecx</code> is produced by the <strong>floating-point multi-theorem obfuscation block</strong> (0x1003107BA–0x1003108BF), with <code>n = v1+1</code>:</p>
<div class="table-wrap"><table><thead><tr><th>Exponent</th><th>Numerator</th><th>Denominator</th><th>Constant address</th></tr></thead><tbody><tr><td>n¹⁰</td><td>63660289.0</td><td>5.184e75</td><td>0x100503190 / 0x100503198</td></tr><tr><td>n⁹</td><td>−4180517653.0</td><td>7.2576e68</td><td>0x1005031A0 / 0x1005031A8</td></tr><tr><td>n⁸</td><td>6899654893.0</td><td>6.048e60</td><td>0x1005031B0 / 0x1005031B8</td></tr><tr><td>n⁷</td><td>−21407619061.0</td><td>1.728e53</td><td>0x1005031C0 / 0x1005031C8</td></tr><tr><td>n⁶</td><td>1382933445559.0</td><td>1.728e47</td><td>0x1005031D0 / 0x1005031D8</td></tr><tr><td>n⁵</td><td>−215046237821.0</td><td>6.912e38</td><td>0x1005031E0 / 0x1005031E8</td></tr><tr><td>n⁴</td><td>3611635941371.0</td><td>5.184e32</td><td>0x1005031F0 / 0x1005031F8</td></tr><tr><td>n³</td><td>−14318260822277.0</td><td>1.8144e26</td><td>0x100503200 / 0x100503208</td></tr><tr><td>n²</td><td>1493448508129.0</td><td>5.04e18</td><td>0x100503210 / 0x100503218</td></tr><tr><td>—</td><td>(divided by) 3600000000.0</td><td>0x100503220</td><td>Applied to <code>(int32)(n*0x7F2A8CC7)</code></td></tr><tr><td>—</td><td>(plus) 56039596.0</td><td>0x100503228</td><td>Final-term constant</td></tr></tbody></table></div>
<p>Evaluation details:</p>
<figure class="code lang-asm"><figcaption>asm</figcaption><pre><code><span class="n">100310896</span>: imull $0x7f2a8cc7,%r15d,%ecx   ; ecx = (int32)(n * <span class="n">0x7F2A8CC7</span>)
1003108a0: cvtsi2sd %rcx,%xmm0            ; sign-extend to double
1003108a5: divsd  <span class="n">0x100503220</span>,%xmm0       ; / <span class="n">3600000000.0</span>
1003108ad: addsd  %xmm1,%xmm0
1003108b1: addsd  <span class="n">0x100503228</span>,%xmm0       ; + <span class="n">56039596.0</span>
1003108b9: roundsd $0x9,%xmm0,%xmm0       ; immediate <span class="n">9</span> = RC[<span class="n">1</span>:<span class="n">0</span>]=<span class="n">01</span> → round toward −∞ (floor)
1003108bf: cvttsd2si %xmm0,%rcx           ; out of range/NaN → <span class="n">0x8000000000000000</span>; low 32 bits become ecx</code></pre></figure>
<p><strong>Behaviour</strong>: for large <code>n</code>, <code>n^10</code> overflows the <code>double</code> range, giving <code>±Inf → INT64_MIN → ecx = 0</code>;<br>for moderate <code>n</code> (say on the order of 10⁸) the positive and negative terms largely cancel and the result lands inside int64, so <strong><code>ecx</code> is a real, meaningful integer</strong><br>(for example <code>ecx = 56039596</code> when <code>n = 1</code>, and <code>ecx ≈ 1.7×10⁹</code> near <code>n = 4×10⁸</code>).<br>In other words, it is not a pure “always-0 shell” but a <strong>heavily obfuscated segment coupled to the platform libm implementation</strong> (see the limitations in Chapter 10).</p>
<h3>5.8 Return Value</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>return (esi == v0)</code></pre></figure>
<h3>5.9 Decision Flow at a Glance</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>key ──entry check (key[<span class="n">22</span>]∈{A,Q})──► decode 12 bytes ──► (v0,v1,v2)
      │                                             │
      │                                   v2 == v0+v1 ? ──no──► REJECT
      │                                             │yes
      │                              n=v1+<span class="n">1</span>, k=n&gt;&gt;&gt;<span class="n">3</span>, q=k/<span class="n">3673</span>, r=n−29384q
      │                                             │
      │                    r == <span class="n">0</span> ──► esi=<span class="n">1</span> ──► (v0==<span class="n">1</span> ? ACCEPT : REJECT)
      │                                             │
      └──────────────────── r != <span class="n">0</span> ──► ecx=float block(n), esi=<span class="n">149</span>-Horner(r,ecx)
                                                     │
                                             (esi==v0 ? ACCEPT : REJECT)</code></pre></figure>
<hr>
<h2>6. Key Generation (KeyGen) — Mathematical Derivation + Inversion</h2>
<h3>6.1 Using the Algebraic Solution of Branch A</h3>
<p><code>r = n − 29384·⌊(n≫3)/3673⌋</code>. Take <code>n = 29384q = 8·3673·q</code>:</p>
<ul><li><code>k = n≫3 = 3673q</code></li><li><code>q' = ⌊3673q / 3673⌋ = q</code> (holds for all <code>q ≥ 0</code>)</li><li><code>r = 29384q − 29384q = 0</code> ✓</li></ul>
<p>Combining <code>v2 = v0 + v1</code> with <code>v0 = 1</code> gives the solution family:</p>
<figure class="code"><figcaption>text</figcaption><pre><code>v0 = <span class="n">1</span>
v1 = 29384q − <span class="n">1</span>        (mod <span class="n">2</span>^<span class="n">32</span>)
v2 = 29384q            (mod <span class="n">2</span>^<span class="n">32</span>)
q  = <span class="n">0</span>, <span class="n">1</span>, <span class="n">2</span>, …</code></pre></figure>
<h3>6.2 Inverting the 20 Base32 Characters</h3>
<p>The 12-byte target <code>v0|v1|v2</code> (little-endian) must be producible by the decoder of 5.2. The write-event table enables a <strong>character-by-character DFS with pruning</strong>:<br>at each write event, check whether <code>(esi &gt;&gt; shift) &amp; 0xFF</code> matches the target byte, and backtrack immediately on mismatch.</p>
<p>Measured: for every <code>q = 0…146156</code> (covering <code>29384q &lt; 2^32</code>) a 20-character sequence <strong>can be solved in milliseconds</strong><br>(a given target usually has several solutions; taking the first is enough, and the remaining character positions do not affect the decision).</p>
<h3>6.3 Verified Complete Keys</h3>
<div class="table-wrap"><table><thead><tr><th>q</th><th>Key</th><th>v0</th><th>v1</th><th>v2</th><th>Branch taken</th></tr></thead><tbody><tr><td>0</td><td><code>AEAAA-AH777-776AA-AAAAA</code></td><td>1</td><td>−1 (0xFFFFFFFF)</td><td>0</td><td><code>r==0 → esi=1</code></td></tr><tr><td>1</td><td><code>AEAAA-AGHOI-AABSD-SAAAA</code></td><td>1</td><td>29383</td><td>29384</td><td><code>r==0 → esi=1</code></td></tr><tr><td>2</td><td><code>AEAAA-AEP4U-AABEH-FAAAA</code></td><td>1</td><td>58767</td><td>58768</td><td><code>r==0 → esi=1</code></td></tr></tbody></table></div>
<p>The decoded bytes (hex) are, respectively:<br><code>01000000ffffffff00000000</code>, <code>01000000c7720000c8720000</code>, <code>010000008fe5000090e50000</code>.</p>
<blockquote>The generator additionally verifies that <strong>the 23rd character of each of these keys is <code>'A'</code></strong>, satisfying the entry check.</blockquote>
<hr>
<h2>7. Implementation and Verification Results</h2>
<h3>7.1 Consistency of the Three Implementations</h3>
<div class="table-wrap"><table><thead><tr><th>Implementation</th><th>Location</th><th>Purpose</th></tr></thead><tbody><tr><td>Python reference model</td><td><code>CodeRunnerAlgoKit/tools/cralgo.py</code></td><td>Instruction-by-instruction model (including the float block and cvttsd2si out-of-range semantics)</td></tr><tr><td>Python generator</td><td><code>CodeRunnerAlgoKit/tools/crkeygen.py</code>, <code>crverify.py</code></td><td>r==0 solution family + 20-character DFS inversion / command-line verification bench</td></tr><tr><td><strong>Java implementation (deliverable)</strong></td><td><code>CodeRunnerAlgoKit/src/com/cr/algo/LicenseAlgo.java</code></td><td>Compiles and runs inside the AIDE Pro project</td></tr></tbody></table></div>
<p>Cross-validation scale and results:</p>
<div class="table-wrap"><table><thead><tr><th>Sample set</th><th>Count</th><th>Fields compared</th><th>Mismatches</th></tr></thead><tbody><tr><td>Report examples + boundary keys + 4000 random well-formed keys + 2000 last-character A/Q variants</td><td>6 006</td><td>Decision / 12 bytes / v0/v1/v2/n/q/r</td><td><strong>0</strong></td></tr><tr><td>Constructed poly-branch samples satisfying <code>v2=v0+v1</code> (including v1 up to 2³¹)</td><td>460</td><td>ecx and esi compared additionally</td><td>1 (see 10.2; a floating-point last-bit difference, decision result identical)</td></tr></tbody></table></div>
<h3>7.2 Test Vectors (<code>CodeRunnerAlgoKit/tools/test_vectors.tsv</code>)</h3>
<div class="table-wrap"><table><thead><tr><th>Key</th><th>Expected</th><th>Actual</th><th>Notes</th></tr></thead><tbody><tr><td><code>AEAAA-AH777-776AA-AAAAA</code></td><td>ACCEPT</td><td>ACCEPT</td><td>q=0 solution family</td></tr><tr><td><code>AEAAA-AGHOI-AABSD-SAAAA</code></td><td>ACCEPT</td><td>ACCEPT</td><td>q=1 solution family</td></tr><tr><td><code>AEAAA-AEP4U-AABEH-FAAAA</code></td><td>ACCEPT</td><td>ACCEPT</td><td>q=2 solution family</td></tr><tr><td><code>MEBWJ-V7VJL-ALMM6-R3PK5</code></td><td>REJECT</td><td>REJECT</td><td>Original report example; last character <code>5</code> fails the entry check</td></tr><tr><td><code>MEBWJ-V7VJL-ALMM6-R3PKA</code></td><td>REJECT</td><td>REJECT</td><td>Same key with last character changed → <code>v2 != v0+v1</code></td></tr><tr><td><code>GULUZ-VAPHZ-OE6P5-CL72D</code></td><td>REJECT</td><td>REJECT</td><td>Original report example; last character <code>D</code></td></tr><tr><td><code>IYLV3-SO474-EBLF3-LF7AN</code></td><td>REJECT</td><td>REJECT</td><td>Original report example; last character <code>N</code></td></tr><tr><td><code>LYKHE-SWOUR-5GWIY-FTGCL</code></td><td>REJECT</td><td>REJECT</td><td>Original report example; last character <code>L</code></td></tr><tr><td><code>AAAAA-AAAAA-AAAAA-AAAAA</code></td><td>REJECT</td><td>REJECT</td><td>Takes the 149-Horner path (<code>ecx=56039596</code>) → <code>esi != v0</code></td></tr><tr><td><code>AEAAA-AGHOI-AABSD-SAAAQ</code></td><td>REJECT</td><td>REJECT</td><td>Last character <code>Q</code> passes the entry check, but <code>v2 != v0+v1</code></td></tr></tbody></table></div>
<h3>7.3 APK Build Artifact</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>bash build_apk.sh /storage/emulated/<span class="n">0</span>/Crack/CodeRunnerAlgoKit \
                  /storage/emulated/<span class="n">0</span>/Crack/dist/CodeRunnerAlgoKit.apk com.cr.algo
[<span class="n">1</span>/<span class="n">7</span>] aapt2 compile resources   OK
[<span class="n">2</span>/<span class="n">7</span>] aapt2 link               OK (package com.cr.algo, minSdk <span class="n">19</span>, targetSdk <span class="n">28</span>)
[<span class="n">3</span>/<span class="n">7</span>] javac compile Java sources OK
[<span class="n">4</span>/<span class="n">7</span>] d8 generate dex (min-api <span class="n">19</span>) OK
[<span class="n">5</span>/<span class="n">7</span>] package classes.dex       dex added: <span class="n">14252</span> bytes
[<span class="n">6</span>/<span class="n">7</span>] zipalign                 OK
[<span class="n">7</span>/<span class="n">7</span>] apksigner sign            signature verified
→ dist/CodeRunnerAlgoKit.apk   <span class="n">20</span>,<span class="n">947</span> B</code></pre></figure>
<blockquote>On-device installation/screenshots were not performed this time: current device-control authorization is <strong>T0 (neither the accessibility nor the ADB channel is enabled)</strong>,<br>so taps/installation cannot be injected. Once either channel is enabled, <code>bash toolchain/adb_install.sh dist/CodeRunnerAlgoKit.apk com.cr.algo</code><br>or simply Run it in AIDE Pro (see Chapter 8).</blockquote>
<hr>
<h2>8. AIDE Pro Project and Usage</h2>
<h3>8.1 Project Structure (opens directly in AIDE Pro)</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>CodeRunnerAlgoKit/
├── AndroidManifest.xml            package com.cr.algo, minSdk <span class="n">19</span> / targetSdk <span class="n">28</span>
├── project.properties             target=android-<span class="n">28</span>
├── res/
│   ├── layout/activity_main.xml   input field + Verify/Generate/Self-test/About buttons + output area
│   └── values/strings.xml
├── src/com/cr/algo/
│   ├── LicenseAlgo.java           full algorithm port (no Android dependency, compiles standalone)
│   └── MainActivity.java          UI and self-test vectors
├── tools/                         Python reference implementation + generator + test vectors
└── README.md</code></pre></figure>
<h3>8.2 Key Correspondences (Java ↔ disassembly)</h3>
<div class="table-wrap"><table><thead><tr><th><code>LicenseAlgo</code> member</th><th>Corresponding address</th><th>Semantics</th></tr></thead><tbody><tr><td><code>value(char)</code></td><td>0x100310664–0x10031068E</td><td><code>A-Z→0..25</code>, <code>2-7→26..31</code></td></tr><tr><td><code>decode(String)</code></td><td>0x10031062A–0x1003106BD</td><td>12-byte Base32 decoding (≤1 byte per character)</td></tr><tr><td><code>Result.entryByte</code> / entry check</td><td>0x100310600–0x10031060A</td><td><code>(key[22]|0x10)==0x51</code></td></tr><tr><td><code>validate()</code>, first stage</td><td>0x1003106BD–0x1003106D6</td><td><code>v2 == v0+v1</code></td></tr><tr><td><code>q</code> computation</td><td>0x10031079E–0x1003107A5</td><td><code>(k*0x11D7B6F5)&gt;&gt;&gt;40</code></td></tr><tr><td><code>r</code> computation</td><td>0x1003107A9–0x1003107B2</td><td><code>n − q*0x72C8</code></td></tr><tr><td><code>validate()</code>, branch A</td><td>0x100310907</td><td><code>esi=1</code>, requires <code>v0==1</code></td></tr><tr><td><code>polyEcx(int)</code></td><td>0x1003107BA–0x1003108BF</td><td>Floating-point multi-theorem block → <code>ecx</code></td></tr><tr><td><code>validate()</code>, branch B</td><td>0x10031090E–0x100310980</td><td>149-Horner (r steps) → <code>esi==v0</code></td></tr><tr><td><code>generate(long q)</code> / <code>solveModes</code></td><td>— (inverse of 5.2)</td><td>r==0 solution family + 20-character DFS inversion</td></tr></tbody></table></div>
<h3>8.3 Running in AIDE Pro</h3>
<ol><li>AIDE Pro → <strong>Open project</strong> → select the directory <code>/storage/emulated/0/Crack/CodeRunnerAlgoKit</code></li><li>Just <strong>Run</strong> (the project has zero third-party dependencies and AIDE compiles it with its built-in platform; <code>project.properties</code> already sets <code>target=android-28</code>)</li><li>The UI does three things:</li><ol><li><strong>Verify</strong>: enter any key and it prints, item by item, <code>key[22]</code>, the 12 bytes, <code>v0/v1/v2</code>, <code>n/k/q/r</code>, the branch, <code>ecx</code>, <code>esi</code>, and the final decision</li><li><strong>Generate keys</strong>: generates 5 <code>r==0</code> solution-family keys in a row and re-verifies each immediately</li><li><strong>Self-test vectors</strong>: runs 8 vectors (3 valid + 5 invalid) and summarises PASS/FAIL</li></ol></ol>
<h3>8.4 Equivalent Command-Line Verification (already run)</h3>
<figure class="code lang-bash"><figcaption>bash</figcaption><pre><code><span class="c"># Java vs Python cross-validation (6006 + 460 samples)</span>
PFX=/data/data/com.dsharnessmobile.shell/files/usr
<span class="k">mkdir</span> -p /tmp/crout
$PFX/lib/jvm/<span class="k">java</span>-<span class="n">17</span>-openjdk/bin/javac -d /tmp/crout \
    CodeRunnerAlgoKit/src/com/cr/algo/LicenseAlgo.<span class="k">java</span> CodeRunnerAlgoKit/tools/CrTest.<span class="k">java</span>
$PFX/lib/jvm/<span class="k">java</span>-<span class="n">17</span>-openjdk/bin/<span class="k">java</span> -<span class="k">cp</span> /tmp/crout CrTest \
    &lt; CodeRunnerAlgoKit/tools/keys.txt &gt; /tmp/java_out.tsv
<span class="c"># Python reference implementation</span>
<span class="k">python3</span> CodeRunnerAlgoKit/tools/crverify.py            <span class="c"># built-in vectors 10/10 PASS</span>
<span class="k">python3</span> CodeRunnerAlgoKit/tools/crkeygen.py            <span class="c"># generate and verify keys</span></code></pre></figure>
<hr>
<h2>9. Reproduction Steps (command list)</h2>
<figure class="code lang-bash"><figcaption>bash</figcaption><pre><code><span class="c"># 0) Environment (one-time)</span>
<span class="c">#    Unpack the Termux llvm/libllvm/libc++/libxml2/libiconv/libffi/ncurses/radare2 debs into $HOME/{llvm,r2}</span>
<span class="c"># 1) Extract the main binary</span>
unzip -o CodeRunner-<span class="n">4.5</span>.zip <span class="s">'CodeRunner.app/Contents/MacOS/CodeRunner'</span>
<span class="c"># 2) Slice out the x86_64 slice (fat[0]: fileoff 0x4000 size 0x5E53B0)</span>
<span class="k">python3</span> -c <span class="s">"d=open('.../CodeRunner','rb').read();open('cr_x86_64.macho','wb').write(d[0x4000:0x4000+0x5e53b0])"</span>
<span class="c"># 3) Disassemble the real decision core</span>
$HOME/llvm/llvmo.sh --arch=x86_64 --start-address=<span class="n">0x100310600</span> --stop-address=<span class="n">0x100310990</span> -d cr_x86_64.macho
<span class="c"># 4) Locate the call chain (ObjC method addresses)</span>
$HOME/r2/r2.sh -q -c <span class="s">'aa; ic~License'</span> cr_x86_64.macho
<span class="c"># 5) Verify the magic-number division</span>
<span class="k">python3</span> -c <span class="s">"M=0x11d7b6f5;print(all(((k*M)&gt;&gt;40)==k//3673 for k in range(200000)))"</span>   <span class="c"># True</span>
<span class="c"># 6) Generate and verify keys</span>
<span class="k">python3</span> CodeRunnerAlgoKit/tools/cralgo.py          <span class="c"># model self-test</span>
<span class="k">python3</span> CodeRunnerAlgoKit/tools/crkeygen.py        <span class="c"># bulk generation + verification</span>
<span class="c"># 7) Package the APK</span>
bash build_apk.sh CodeRunnerAlgoKit dist/CodeRunnerAlgoKit.apk com.cr.algo</code></pre></figure>
<hr>
<h2>10. Known Limitations and Risk Notes</h2>
<ol><li><strong>Passing gate 1 ≠ unlocking (important)</strong>: the <code>sub_100310600</code> dissected in this report is only <strong>gate 1 of five</strong>. For the full gate surface (including the master gate <code>sub_100310b40 = local || trial</code>, multi-source trial accounting <code>sub_100310b70</code>, online registration <code>sub_100311AD0/CA0/FB0</code>, the <code>LicenseLocked</code> disable flag, and App Store receipt migration), see <code>CodeRunner4.5_授权校验面全量普查_二次核验.md</code>. The keys given in this report <strong>only guarantee passing gate 1</strong>; to be truly “usable/unlocked”, the state of gates 2–5 must also hold.</li><li><strong>Platform sensitivity of the floating-point obfuscation block</strong>: branch B's <code>ecx</code> is computed with <code>libm pow()</code> involved, and different libms (glibc / bionic / Java <code>Math.pow</code>) may differ by 1 ulp; among the 460 constructed samples, <strong>1</strong> showed an <code>ecx</code> differing by 4 (same decision result). All valid keys in Chapter 6 take <strong>branch A (<code>r==0</code>)</strong> and <strong>do not depend on the float block at all</strong>, so they reproduce stably on any platform.</li><li><strong>Uninitialized-memory path for short keys</strong>: when a key supplies fewer than 12 bytes, the real binary reads residue from <code>malloc(12)</code> (undefined behaviour). This Java/Python implementation treats that case as failure — a <strong>deliberate hardening</strong> that does not affect the decision for any well-formed key.</li><li><strong>Platform character encoding</strong>: the original implementation takes bytes via <code>cStringUsingEncoding:1</code> (ASCII); this implementation likewise reads ASCII bytes and rejects non-ASCII input outright.</li><li>This report and its accompanying code are solely for <strong>studying and teaching the licensing mechanism of one's own copy</strong>; the software licence belongs to the original author — do not use this for distribution or commercial circumvention.</li></ol>
<hr>
<h2>11. Appendix</h2>
<h3>Appendix A: Key Addresses and Constants at a Glance</h3>
<div class="table-wrap"><table><thead><tr><th>Name</th><th>Value</th></tr></thead><tbody><tr><td>Decision core</td><td><code>sub_100310600</code> = <code>0x100310600</code></td></tr><tr><td>Local decision wrapper</td><td><code>sub_100310990</code> = <code>0x100310990</code></td></tr><tr><td>Boolean wrapper</td><td><code>sub_100310B40</code> = <code>0x100310B40</code></td></tr><tr><td>Online registration</td><td><code>sub_100311AD0</code> = <code>0x100311AD0</code>, HTTP wrapper <code>sub_100311CA0</code></td></tr><tr><td>UI unlock flow</td><td><code>-[LicenseWindowController unlock:]</code> = <code>0x10014B200</code></td></tr><tr><td>Forwarding method</td><td><code>-[LicenseWindowController applyLicenseKey:]</code> = <code>0x10014F500</code></td></tr><tr><td>Magic numbers</td><td><code>0x11D7B6F5</code> → ÷3673; <code>0x72C8</code> = 29384 = 8×3673</td></tr><tr><td>Format regex</td><td><code>^([A-Z2-7]{5}-){3}[A-Z2-7]{5}$</code> @ <code>0x10052AC20</code> (length 34)</td></tr><tr><td>Alphabet</td><td><code>ABCDEFGHIJKLMNOPQRSTUVWXYZ234567</code></td></tr><tr><td>NSUserDefaults keys</td><td><code>LicenseKey</code> (singular, assembled at runtime), <code>LicenseLocked</code>, <code>RegisteredLicense</code>, <code>Licensee</code></td></tr></tbody></table></div>
<h3>Appendix B: Delivered File List</h3>
<figure class="code"><figcaption>text</figcaption><pre><code>CodeRunner4.5_授权算法解剖与验证报告.md        this file
CodeRunner4.5_授权校验面全量普查_二次核验.md   full gate census + self-corrections (must-read)
CodeRunner4.5_门3_在线登记层解剖.md           gate <span class="n">3</span> report: JSON protocol / state write-back / key-name hiding mechanism
CodeRunner4.5_门1_2_4_5_补全解剖.md           gates <span class="n">2</span>/<span class="n">4</span>/<span class="n">5</span> anatomy + gate <span class="n">1</span> verification-project fix record
CodeRunnerAlgoKit/                           AIDE Pro project (Open → Run directly)
  ├─ src/com/cr/algo/LicenseAlgo.java        full Java port of the algorithm + KeyGen
  ├─ src/com/cr/algo/MainActivity.java       UI / self-test vectors
  ├─ res/layout/activity_main.xml, res/values/strings.xml
  ├─ AndroidManifest.xml, project.properties
  ├─ tools/cralgo.py                         Python reference model
  ├─ tools/crkeygen.py, tools/crverify.py   generator / command-line verification bench
  ├─ tools/CrTest.java                      Java cross-validation driver (pure Java, compiles with javac directly)
  ├─ tools/test_vectors.tsv                  verification vectors
  └─ README.md
dist/CodeRunnerAlgoKit.apk                   built and signed (<span class="n">20</span>,<span class="n">947</span> B)</code></pre></figure>
<h3>Appendix C: Temporary Files Cleaned Up This Time</h3>
<p>Intermediate artifacts produced during the analysis (Mach-O slices, unpacked debs, the Termux tool install directory, the Java cross-validation sandbox, etc.)<br>were deleted before delivery; see the “Cleanup record” section of <code>README.md</code> for details.</p>
<hr>
<p><em>Report completed: 2026-09-19 · Disassembly: llvm-objdump 21.1.8 / radare2 6.2.0 · Verification: Python 3.14 ↔ Java 21 cross-checked both ways</em></p>
