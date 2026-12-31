---
order: -10
title: "Screen Recorder Expert V2023: Watermark Logic, Two RSA Paths, and the 445-Digit Registration Code Anatomy"
desc: "Static analysis of the V2023 screen recorder: the watermark switch field, embedded RSA-512/RSA-1024 public keys with MIRACL, the online upgrade-notice verification chain, and the structure of the 445-digit offline registration code verified against two samples."
date: 2026-12-31
category: "Licensing Algorithms"
tags: ["Windows", "PE", "RSA", "MIRACL", "Ghidra"]
words: 1500
readMins: 8
slug: "p-20-screen-recorder-expert"
---

> Merged from five source notes (HD watermark/RSA analysis, N512 upgrade-notice chain, byte-level algorithm table — duplicated in two folders, taken once — and the AIDE/C++ build notes). This published version keeps the architecture and verification findings; factored private-key material and ready-to-use generator details are withheld.

## Target

`Screen Recorder Expert Shareware V2023` main executable: SHA-256 `cecb6966bdf127516671d1a80aacc232dd1dea4dd51a01a3d1f68021cb13ec98`, PE32/i386, 8 sections, stripped, unpacked (max section entropy 6.75). Ghidra identifies 7,367 functions; the binary embeds the MIRACL big-number library. Addresses below are static VAs (ImageBase `0x400000`).

## Watermark logic (verified)

Two GBK watermark strings live in `.rdata`; the "unregistered" string has exactly one reference, inside the drawing routine called from the recording main loop. The switch is a single byte field in the recorder object: empty means draw the default unregistered watermark, non-empty switches to the custom text/LOGO branch. Ten write sites set that field, which maps cleanly to the settings UI paths.

## Two embedded RSA public keys

| Path | Modulus size | Exponent | Storage |
|---|---|---|---|
| Online authorization / upgrade notice | RSA-512 (511-bit modulus) | 65537 | Plaintext ASCII between `[DATA1]`/`[EDATA1]` markers |
| Offline registration code | RSA-1024 (1023-bit modulus) | 65537 | Plaintext ASCII |

MIRACL entry points were pinned by error strings plus call-graph evidence (`zexpmod`, `zchirem`, `zrandomqprime`). Both keys being plaintext in the client is the root design weakness: verification is entirely client-side, and the 512-bit modulus is within practical factoring reach — the notes record that it was in fact factored, which is why this post withholds the factors.

## Online path: upgrade-notice verification

The client fetches a notice over plain HTTP (WinInet), then verifies a 60-byte plaintext structure: a CRC (custom, reproduced exactly from decompilation), byte-order conventions, and three nested checks read directly from assembly. A third public key in the same region turned out to serve the same notice mechanism in the older V2016 build, which explained a long-standing "308" constant's origin. The 54-byte business payload semantics were only partially recovered.

## Offline path: the 445-digit registration code

The offline code is a 445-digit decimal string with three segments, verified end-to-end against two independent samples with all three check layers passing:

- A CRC layer at the entry check.
- A middle segment built from a 40-character core derived from the machine code through a fixed-point iteration and a byte encoding table.
- RSA segments of two different sizes; the long segment is truncated at a fixed digit count (308) before the final comparison — a truncation point proven by assembly tracing and cross-checked with the second sample, after systematically excluding hidden transforms on the compared buffer.

The byte-level table records the field flow end to end, a 21-item self-check baseline from one sample, corrected key addresses (an earlier template had them wrong), and a final three-field ruling after six on-device tests: the three marker fields are all free-form, with a single hard constraint, confirmed including long recordings and cross-implementation consistency (Python/Web/Java/C++ reference implementations agreed bit-for-bit).

## Lessons

- Client-embedded plaintext RSA keys plus a 512-bit modulus make the online channel forgeable in principle; key size and transport (plain HTTP) both need upgrading.
- The registration code's security rests on segment truncation and CRC layers rather than on the RSA size alone — truncation points are where such schemes usually leak.
- Version archaeology pays: the V2016 comparison resolved a constant that V2023-only analysis had misattributed.
