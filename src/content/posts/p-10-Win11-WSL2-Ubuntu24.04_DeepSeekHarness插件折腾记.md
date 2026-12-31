---
order: 0
title: "Win11 + WSL2 + Ubuntu 24.04: Tinkering with DeepSeek Harness Plugins"
desc: "Win11 for everyday use, WSL2 + Ubuntu 24.04 for services, and VS2022 Community + VSCode + Python all set up. Notes from tinkering with a DeepSeek Harness plugin…"
date: 2026-09-27
category: "Dev Environment"
tags: ["Win11", "WSL2", "Ubuntu24.04"]
words: 1411
readMins: 7
slug: "p-10-Win11-WSL2-Ubuntu24.04_DeepSeekHarness插件折腾记"
---
<blockquote>TL;DR: Win11 handles daily use, WSL2 + Ubuntu 24.04 runs the services, and VS2022 Community + VS Code + the Python environment are all set up. The plugin pitfalls mainly come down to PowerShell, Node/npm, path mismatches, and plugins not taking effect after installation.</blockquote>
<h2>1. Environment Matrix</h2>
<div class="table-wrap"><table><thead><tr><th>Item</th><th>Setup</th></tr></thead><tbody><tr><td>Host OS</td><td>Windows 11</td></tr><tr><td>Virtualisation</td><td>WSL2</td></tr><tr><td>Linux distribution</td><td>Ubuntu 24.04</td></tr><tr><td>Windows-side IDEs</td><td>VS2022 Community, VS Code</td></tr><tr><td>Linux / remote IDE</td><td>VS Code + Remote WSL / SSH</td></tr><tr><td>Python environment</td><td>Configured both locally and in the remote Ubuntu environment</td></tr><tr><td>Main use</td><td>Win11 for everyday tasks, Ubuntu for running services</td></tr><tr><td>Plugin environment</td><td>Notes on tinkering with DeepSeek Harness desktop plugins</td></tr></tbody></table></div>
<p>In one sentence:</p>
<blockquote>Windows handles life, Ubuntu does the work, and the plugins make you question your life choices.</blockquote>
<hr>
<h2>2. Why Win11 + WSL2 + Ubuntu 24.04</h2>
<p>The benefits of this combination are obvious:</p>
<ul><li><strong>Win11</strong>: the most convenient option for office work, chat, the browser, and everyday software.</li><li><strong>WSL2 + Ubuntu 24.04</strong>: running services, writing scripts, and setting up Python environments is closer to a Linux production environment.</li><li><strong>VS2022 Community</strong>: more convenient for Windows-side development, debugging, and C++/C# projects.</li><li><strong>VS Code</strong>: connects to WSL / SSH, making it smooth to write Python remotely, edit configs, and run services.</li><li><strong>Python env</strong>: configured on both the local machine and Ubuntu, avoiding the embarrassment of "works locally, breaks remotely".</li></ul>
<p>The environment itself is not the hassle; the hassle is plugin dependencies, paths, and things mysteriously not taking effect.</p>
<hr>
<h2>3. Plugin Pitfalls: A Post-Mortem</h2>
<h3>1. PowerShell Version and Environment Variables</h3>
<p>Many new scripts assume PowerShell 7.x by default, while the copy bundled with Windows may still be 5.1. Upgrade PowerShell first, then check the order of your environment variables to make sure the terminal picks the new version first.</p>
<p>Verification command:</p>
<figure class="code lang-powershell"><figcaption>powershell</figcaption><pre><code>$PSVersionTable.PSVersion</code></pre></figure>
<p>If the version is wrong, do not rush to install plugins; get PowerShell sorted first.</p>
<blockquote>Lesson: get the version wrong and everything downstream falls apart. pwsh first, plugins second.</blockquote>
<h3>2. Node.js and npm</h3>
<p>For Node.js, use the official installer and the default install path to reduce later path-detection problems. Verify after installing:</p>
<figure class="code lang-bash"><figcaption>bash</figcaption><pre><code><span class="k">node</span> -v
<span class="k">npm</span> -v</code></pre></figure>
<p>If npm installs are slow, failing, or timing out, it is most likely a network problem rather than a technical one. You can use a compliant mirror or proxy setup, but always mind the safety of the source.</p>
<blockquote>Lesson: installing Node is not the finish line; npm working is what counts as passing.</blockquote>
<h3>3. The Worst Pitfall: The Script Path Does Not Match the Desktop App's Actual Directory</h3>
<p>This was the only place I truly got stuck in the whole round: the install script in a third-party plugin pack had a hard-coded default install directory that did not match the desktop app's actual directory.</p>
<p>After extracting a plugin pack, do not double-click the one-click installer right away. Open the script file first and check whether its default install directory matches the actual one -- directory naming can change after a desktop app update, and the mismatches usually fall into four kinds:</p>
<ul><li>Hyphen vs. space mismatch (<code>a-b</code> vs. <code>a b</code>)</li><li>Case mismatch</li><li>The hard-coded default path in the script does not match the current actual install path</li><li>Mixing up the user directory (<code>%LOCALAPPDATA%</code>) with the <code>Program Files</code> directory</li></ul>
<p>If the script still points at the old directory, three classic symptoms show up:</p>
<ul><li>The script flashes by and reports no error at all</li><li>It says the install succeeded, but nothing actually takes effect</li><li>The status indicator still does not light up after restarting the main program</li></ul>
<h4>Real-World Case: Rewriting the .ps1 Path in the Pojia (Armor-Breaker) Plugin Pack 0.4</h4>
<p>On Windows, I downloaded the "Pojia (Armor-Breaker) Plugin Pack 0.4" from the plugin's official channel and extracted it; inside was a PowerShell install script (<code>.ps1</code>). Here is how it went:</p>
<ol><li>After extracting, do not run it yet; open the <code>.ps1</code> file in an editor;</li><li>Press <code>Ctrl+F</code> and search for <code>prog</code> to locate the line that sets the install directory (near variables like <code>ProgramFiles</code> / <code>InstallDir</code>);</li><li>That line said <code>…\deepseek-harness\…</code>, while the desktop app's actual directory was <code>…\deepseek harness\…</code>;</li><li>The difference is a single character: <strong>the hyphen <code>-</code> had become a space</strong>. Change <code>deepseek-harness</code> to <code>deepseek harness</code> and save;</li><li>Then run the one-click install script; once it finishes, fully quit DeepSeek Harness and reopen it, creating a new conversation or workspace if needed and waiting for it to initialise.</li></ol>
<p>To be clear: <strong>this was not the plugin author's mistake -- the desktop app had renamed its install directory from <code>deepseek-harness</code> to <code>deepseek harness</code></strong>, while the script was still on the old naming. So when you hit "install succeeded but nothing happens", your first move should be to check that path string in the script, not to suspect your own environment.</p>
<p>Be clear about the boundaries of editing the script, too: back it up first, and touch only that one path; if you do not understand the rest of the logic, leave it alone and check the official docs and issues first.</p>
<blockquote>Lesson: a path mismatch (especially a single hyphen vs. space) is suspect number one for "install succeeded but nothing took effect".<br>Back up before editing a script; for paths you do not understand, check the official docs and issues first.</blockquote>
<h3>4. Installed ≠ In Effect Immediately</h3>
<p>The last step can also drive you up the wall: the plugin is installed, but the UI does not react. In that case, try these in order:</p>
<ol><li>Fully quit the main program;</li><li>Reopen it;</li><li>Create a new conversation or workspace;</li><li>Wait a moment for it to finish initialising.</li></ol>
<p>Sometimes it is not that the install failed -- it just has not loaded yet.</p>
<blockquote>Lesson: restarting fixes 50% of problems, and a new workspace fixes another 30%.</blockquote>
<h3>5. Desktop and Mobile Are Different Experiences</h3>
<p>The mobile version is usually pre-packaged and works out of the box; the desktop version depends more on the local environment, so it is more likely to run into:</p>
<ul><li>Missing dependencies</li><li>Path mismatches</li><li>Permission problems</li><li>Environment-variable ordering problems</li><li>Not taking effect after installation</li></ul>
<p>That is where "smooth on mobile, a hassle on desktop" comes from.</p>
<hr>
<h2>4. Pitfall Radar</h2>
<div class="table-wrap"><table><thead><tr><th>Pitfall</th><th>Symptoms</th><th>How to deal with it</th></tr></thead><tbody><tr><td>Old PowerShell version</td><td>Scripts behave strangely</td><td>Upgrade to 7.x and check PATH</td></tr><tr><td>Slow Node/npm installs</td><td>Downloads fail or time out</td><td>Use a compliant mirror or proxy, and verify the version afterwards</td></tr><tr><td>Plugin script path mismatch</td><td>Directory not found, install has no effect</td><td>Edit the script against the desktop app's actual directory, backing up first (see the real-world case above)</td></tr><tr><td>Not taking effect after install</td><td>Status indicator does not light up, UI unchanged</td><td>Fully quit and restart, then create a new workspace</td></tr><tr><td>Desktop vs. mobile</td><td>Smooth on mobile, a hassle on desktop</td><td>The desktop version depends on the local environment, so problems are naturally more common</td></tr></tbody></table></div>
<hr>
<h2>5. What This Round of Tinkering Taught Me</h2>
<ol><li><strong>Versions first</strong>: if the versions and path priority of PowerShell, Node, and npm are wrong, everything after that is a pitfall.</li><li><strong>Default paths save a lot of trouble</strong>: they are not a silver bullet, but they at least reduce path-detection problems.</li><li><strong>Environment-variable order matters</strong>: having the new version installed does not mean the terminal will use it -- always check the PATH order.</li><li><strong>Always back up before running an install script</strong>: especially third-party plugins, one-click installers, and path-modifying scripts.</li><li><strong>Official docs always beat guessing</strong>: for path mismatches, directory renames, and variable changes, check the official notes and issues first.</li><li><strong>Mobile and desktop are not the same experience</strong>: mobile works out of the box, desktop depends on the local environment.</li></ol>
<hr>
<h2>6. A Note on Compliance</h2>
<p>This post only records environment setup and troubleshooting ideas; it does not go into specific installation steps for plugins that bypass security restrictions, jailbreak, or crack anything.</p>
<p>Before bringing in a third-party plugin, confirm four things first:</p>
<ul><li>Whether the source is trustworthy (prefer official channels)</li><li>Whether the licence permits your intended use</li><li>Whether it modifies critical system paths</li><li>Whether you have a rollback plan (back up scripts and configs before installing)</li></ul>
<p>For production environments or setups you use long-term, keep install records and backups.</p>
<hr>
<h2>7. One-Sentence Summary</h2>
<p>Win11 + WSL2 + Ubuntu 24.04 itself is not the hassle; the hassle is plugin dependencies, paths, and things mysteriously not taking effect. Get PowerShell, Node, and npm sorted before touching third-party scripts, and you will lose half as much hair.</p>
