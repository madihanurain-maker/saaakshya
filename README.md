# Saakshyaa (साक्ष्य): "Witness"

**A private, local evidence-organisation and complaint-preparation workspace for people in India facing deepfakes, online impersonation, cyber-harassment or misuse of their digital content.**

Saakshyaa helps you:

- collect evidence files in one place,
- generate a **SHA-256 fingerprint** for each file, **on your own device**,
- write down what happened, where and when,
- produce a clean, printable **evidence report** (or save it as PDF),
- prepare an **editable complaint draft**, and
- follow a calm **"First 10 minutes" checklist**, with verified official reporting channels.

> **Disclaimer:** Saakshyaa helps organise digital information. It does not authenticate evidence, establish facts, provide legal advice or guarantee any legal outcome.

Saakshyaa is **not** a law-enforcement platform, legal service, forensic certification tool or deepfake detector.

---

## Features

| Section | What it does |
|---|---|
| **Overview** | Welcome screen, evidence and fingerprint counts, documentation progress, checklist progress, quick actions, privacy status, key warnings, and a "Clear everything" button. |
| **Evidence vault** | Drag-and-drop or choose multiple files (images, video, audio, PDF, text, office documents, chat exports). Shows name, type, size and device-reported last-modified date. Fingerprints each file locally with progress and status. Skips duplicate selections and rejects unsupported types with clear messages. Warns before processing files over 200 MB. Has copy-hash, copy-all, remove and clear-all buttons. Flags files with identical content. |
| **Incident details** | Form for what happened, platform, date and approximate time noticed, URLs, the visible account, and notes. Validates input (required fields, future dates, invalid links, length limits) with clear messages. |
| **Evidence report** | A structured A4 report with every field, the file table and full SHA-256 fingerprints. Labelled **"Generated at (device clock, not verified)"**, with disclaimers. Print it, or **Save as PDF** from the print dialog. |
| **Complaint draft** | Editable draft built only from your saved details. Missing information appears as `[BRACKETED PLACEHOLDERS]`. Copy or regenerate it; regenerating asks first if you have edited the draft. |
| **First 10 minutes** | Interactive checklist, a "Things to avoid" list, guidance for content involving children, and official channels verified against cybercrime.gov.in (see [FACTS.md](FACTS.md)). |
| **English / हिन्दी** | One click switches the whole interface, report and draft. The language choice is remembered. |

### What a fingerprint does and does not mean

A SHA-256 fingerprint is a 64-character code calculated from a file's exact bytes. If even one byte changes, the code changes completely. Comparing fingerprints shows whether two copies of a file are **identical**.

A fingerprint does **not** prove authenticity, ownership, who created a file, when it was created, whether it is original, or whether its content is true.

---

## Technology

- HTML5, CSS3 and plain (vanilla) JavaScript. No frameworks, no build step, no dependencies.
- The browser's **Web Crypto API** (`crypto.subtle.digest('SHA-256', …)`) for files up to 256 MB.
- A built-in, chunked SHA-256 implementation ([hash.js](hash.js)) for larger files. It reads 4 MB at a time, so a huge video never has to fit in memory all at once. It is checked against standard test vectors every time the page loads.
- **Inter Tight** typeface (SIL Open Font License, see [fonts/OFL.txt](fonts/OFL.txt)), served from the site itself, so no request goes to a font service. It has no Hindi letters, so Hindi text uses the system's Devanagari font (Nirmala UI on Windows).
- Static site: works on **GitHub Pages**.

| File | Purpose |
|---|---|
| [index.html](index.html) | Page structure, all six sections, icons, security policy |
| [style.css](style.css) | Design system: navy, teal and white; responsive layout; animations |
| [print.css](print.css) | Print/PDF layout: prints only the report, on clean A4 pages |
| [app.js](app.js) | App logic: navigation, vault, form, report, draft, checklist |
| [hash.js](hash.js) | Local SHA-256 fingerprinting |
| [template.js](template.js) | All English and Hindi text, plus the complaint-draft template |
| [FACTS.md](FACTS.md) | Register of verified facts with official sources and dates |
| [start-saakshyaa.bat](start-saakshyaa.bat) | Double-click launcher for Windows |
| [demo-evidence/](demo-evidence) | Three fictional demo files for presentations |
| [fonts/](fonts) | Inter Tight font file and its licence (keep `OFL.txt` with the font) |

---

## Run it locally on Windows

Web Crypto only works on a **secure address**, such as `https://` or `http://localhost`. Double-clicking `index.html` also worked in Google Chrome during testing; Chrome treats local files as secure, so Web Crypto was used. Browsers handle local files differently, though, so the recommended way is a small local server. If Web Crypto is ever unavailable, Saakshyaa falls back to its built-in SHA-256 engine and says so on the Overview page.

You need **Python 3** (already installed on the development PC; otherwise get it from https://www.python.org/downloads/).

**Option A: double-click.** Open the project folder and double-click **`start-saakshyaa.bat`**. A black window opens and your browser opens at http://localhost:8000. Close the black window to stop the app.

**Option B: terminal.** In VS Code, open **Terminal → New Terminal** in the project folder and run:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

This starts a tiny web server that shares the project folder with **your own computer only** (`127.0.0.1`). Then open http://localhost:8000 in your browser. Press `Ctrl + C` in the terminal to stop it.

---

## How to use it

1. **Overview**: read the warnings, then click **Add evidence**.
2. **Evidence vault**: drag files onto the box, or click **Choose files**. Wait for "Fingerprint ready". Copy a fingerprint if you need it.
3. **Incident details**: fill in what you know, then click **Save details**. Leave unknown fields blank. Saakshyaa never fills them in.
4. **Evidence report**: review it, then click **Print / Save as PDF** and choose "Save as PDF" as the printer.
5. **Complaint draft**: replace each `[PLACEHOLDER]` with your own details, edit freely, and click **Copy draft**.
6. **First 10 minutes**: tick off the steps, and read the verified official channels.

### Demo with fictional files

The [demo-evidence](demo-evidence) folder contains three made-up files. Add all three to the vault:

| File | Expected SHA-256 |
|---|---|
| `demo-chat-original.txt` | `4177f27967eb745385a8bc4a46fb405a3d4a9155505716c7887bac85136bfdea` |
| `demo-chat-exact-copy.txt` | `4177f27967eb745385a8bc4a46fb405a3d4a9155505716c7887bac85136bfdea` (identical, so the app flags "Identical content") |
| `demo-chat-one-character-changed.txt` | `7cb7e5815e6480bea05d46390cf16227b0e8368943ce79f76e5e4747f9edd166` (one character differs, so the fingerprint is completely different) |

**Only use fictional data in demonstrations. Never use real victim evidence. Never use any content involving minors.**

---

## Privacy and its limits

**What Saakshyaa does**

- Files are read **only inside your browser** to calculate fingerprints. They are **never uploaded**.
- No login, no accounts, no backend, no database, no analytics, no tracking, no external fonts or scripts, no AI processing.
- A **Content-Security-Policy** in `index.html` (`connect-src 'none'`) makes the browser **block every network connection** the page might try. This was tested: a deliberate test request was blocked.
- User text is inserted into the page with `textContent` / safe DOM building, never `innerHTML`. A `<script>` typed into a form shows up as plain text.

**What is kept, and for how long**

- Evidence, incident details, the draft and checklist ticks exist **only in this browser tab's memory**. **Refreshing or closing the tab erases them.** The browser warns before you leave if you have unsaved work. Print or copy your report and draft first.
- The **only** thing stored on the device is your language choice (`localStorage`, key `saakshyaa.lang`).

**Limits (please read)**

- Saakshyaa cannot protect against a compromised device, malicious browser extensions, screen-recording software, or someone with access to your unlocked computer.
- Printed and saved PDF reports are ordinary files. Store them carefully.
- "Last modified" dates come from your device and can be wrong or changed. The report labels them as device-reported and not verified.
- The official links on the checklist open the government website in a new tab. That website is outside Saakshyaa's control.
- No software can guarantee confidentiality. Saakshyaa is designed to minimise data exposure; it is **not** "completely secure".

---

## Deploy to GitHub Pages

1. Commit and push the project to GitHub (see below).
2. On GitHub, open the repository → **Settings** → **Pages**.
3. Under **Build and deployment**, choose **Source: Deploy from a branch**, then **Branch: `main`**, folder **`/ (root)`**, and click **Save**.
4. After a minute or two, the site appears at `https://<your-username>.github.io/<repository-name>/`. GitHub Pages uses HTTPS, so Web Crypto works there.

---

## Testing results (9 December 2026)

Tested in Chromium (Claude desktop app's built-in browser) served from `http://localhost:8000`, using **fictional test data only**. Every PASS below was actually run.

| Test | Result | How it was checked |
|---|---|---|
| Website loads without console errors | PASS | Console empty on load and in normal use. The only errors seen came from the deliberate blocked-connection test. |
| Navigation between all six sections (sidebar, cards, hash links, browser back) | PASS | Real clicks and hash changes |
| Multiple file selection (file input path) | PASS | Files assigned to the `<input type="file">` and its `change` event fired |
| Drag-and-drop | PASS | `dragenter`/`drop` events with a real `DataTransfer` carrying files; highlight state checked |
| SHA-256 correctness | PASS | App output matched Python `hashlib` for test files. Chunked engine matched Web Crypto on 5 MB of random data with irregular chunk sizes. Self-test vectors ("abc", empty string) pass on load. |
| Identical files → identical hashes | PASS | Two identical files gave the same hash and were flagged "Identical content" |
| Modified file → different hash | PASS | One-character change gave a completely different hash |
| Large file warning (> 200 MB) | PASS | 300 MB file showed the warning dialog. After confirming, a progress % was shown, the chunked engine was used, and the hash matched Python. |
| Unsupported file type rejected | PASS | `.exe` rejected with a message |
| Duplicate selection skipped | PASS | Re-adding the same file was skipped with a message |
| Copy hash / Copy all / Copy draft | PASS | Real mouse clicks; button showed "Copied", toast shown, copied text matched exactly |
| Remove file / Clear all (cancel and confirm) / Clear everything | PASS | Counts and dashboard updated |
| Incident validation | PASS | Empty required fields, short description, future date and invalid URL all showed messages. Valid data saved. |
| Incident details reflected in report | PASS | All fields, URLs and fingerprints present |
| User text cannot inject code | PASS | `<script>` in notes rendered as text; no script element created |
| Report label "Generated at (device clock, not verified)" | PASS | Present on screen and in print |
| Print / Save as PDF layout | PASS (rendered) | Printed to PDF with Chrome's print engine: A4, app interface hidden, readable full-length hashes, each file kept together across page breaks, disclaimers printed, in English and Hindi. The interactive print dialog itself was not clicked through. |
| Complaint draft generation, editing, regenerate-with-confirmation | PASS | Draft uses only saved data; 9 placeholders for missing details; edit tracking works |
| Checklist interactions | PASS | Ticking and unticking updates progress and the dashboard |
| English ↔ Hindi switching | PASS | All 251 strings exist in both languages; the interface, report and unedited draft switch; checklist state kept |
| Mobile (375 px) and tablet (768 px) layouts | PASS | No horizontal overflow in any section; mobile menu opens, closes and navigates |
| Long filenames and hashes | PASS | Wrap without breaking layout on screen and in print |
| No evidence uploaded externally | PASS | Network log showed only GET requests for the app's own files from localhost. A deliberate external `fetch` was blocked by the security policy. |

**Not tested automatically:** the operating system's own file-picker window, dragging from Windows File Explorer (simulated with real browser drag events instead), the interactive print dialog, and browsers other than Chromium. Please try these by hand before a demo, for example in Firefox and on a phone.

---

## Official information

All legal and procedural statements in the app are listed, with sources and check dates, in **[FACTS.md](FACTS.md)**. Notably, the National Cyber Crime Reporting Portal presents helpline **1930 for financial cyber fraud**, and Saakshyaa does not present it as a general harassment helpline.
