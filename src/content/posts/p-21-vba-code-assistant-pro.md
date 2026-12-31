---
order: -11
title: "Offline Authorization Flow Anatomy: One Store Key, Two RSA Block Sizes, and Why Minimal Patches Win"
desc: "Function-by-function reconstruction (IDA, byte-verified at runtime) of a host application's native offline authorization: the encrypted config store, the shared VIP_AUTH_INFO key, RSA-1024 online vs RSA-2048 offline blocks, machine-ID binding, and the failure modes of over-patching."
date: 2026-12-31
category: "Licensing Algorithms"
tags: ["Windows", "PE", "IDA", "RSA", "Offline Licensing"]
words: 1300
readMins: 7
slug: "p-21-vba-code-assistant-pro"
---

> Merged from the single authoritative source note (filed under the VBA Code Assistant Pro folder; the host analyzed is a mapping application). This published version keeps the flow architecture and engineering lessons; patch bytes, signature patterns, and issuer implementation details are withheld.

## One-sentence conclusion

The host's offline authorization is: **write an authorization block into the store under the `VIP_AUTH_INFO` key → on startup/UI open, decrypt and verify it with an embedded public key → on success write level/expiry into the service object's fields → the UI reads those same fields.** Online and offline authorization share the same key and the same verification function; the only differences are block size and level: online blocks are 128 bytes (RSA-1024, server-issued), offline blocks 256 bytes (RSA-2048, locally issued).

## Where the block lives

The config database is an encrypted key→value store (`data/ocfg.odb` plus a backup copy). The whole file is ciphertext — no plaintext magic, and neither the key name nor the machine ID appears in plaintext — so the block cannot be edited with a hex editor; it must go through the host's native write function. The logical key is derived from the first 8 bytes of the 16-byte machine ID with a specific dword order; reversing the order makes the block unreadable after restart, a trap documented from measurement.

## The four layers

1. **Data layer** — three distinct keys with separate roles (store encryption, block verification, machine binding), easy to conflate.
2. **Verification layer** — `GetVipAuthInfo` decrypts and validates the block; this is the single choke point both paths share.
3. **Landing layer** — `VipUpdate` writes the verified level/time into object fields.
4. **Read layer** — the VIP management window and `GetVipLevel` read those fields, not the store. A long debugging detour (window showing online VIP after a patch) traced back to exactly this: patching the wrong layer leaves the UI reading stale fields.

A migration routine moves legacy authorization data between store versions; its runtime RVA differs from the IDA view, another documented trap.

## Machine binding

The real machine-ID slot was misidentified in early notes; the corrected slot and the cross-machine binding principle (a block issued for one machine must fail on another) were verified on device, including the timing problem: the machine ID may not be ready when authorization first runs, so a retry path is required.

## Engineering lessons

- **Minimal patch set wins.** Read redirection, key renaming, and watchdog value-pinning — added to "cut off other paths" — were precisely what broke the UI and fought each other. Understanding the native flow first reduced the change set to a handful of points.
- **Verify at the layer the UI reads.** Display bugs after authorization changes usually mean the landing/read layers were bypassed.
- **Encrypted stores force native writes.** If the config DB is fully encrypted, any tooling must call the host's own write path; offline file editing is a dead end.
- **Record corrections.** The note keeps its own error history (wrong machine-ID slot, wrong RVA, wrong key order) with the measurements that overturned each — the most reusable part of the document.
