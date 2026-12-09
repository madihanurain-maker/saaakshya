# Saakshyaa — Verified Facts Register

Every legal or procedural statement shown inside Saakshyaa must appear in this file with its official source.
If a statement is not listed here as **Verified**, the app must not present it as fact.

All facts below were checked on **2026-12-09** by reading the official pages directly in a browser.
Official websites change: re-check each source before a demonstration or release.

---

## Verified facts used in the app

| # | Fact (as used in Saakshyaa) | Official source | Source URL | Date checked |
|---|---|---|---|---|
| F1 | The National Cyber Crime Reporting Portal is an initiative of the Government of India to help victims/complainants report cybercrime complaints online. | National Cyber Crime Reporting Portal: FAQ ("What is the purpose of National Cybercrime Reporting Portal?") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F2 | The portal's home page states: "Any victim of financial cyber fraud can dial helpline number 1930". Saakshyaa therefore presents **1930 only for financial cyber fraud**, not as a general cyber-harassment helpline. | National Cyber Crime Reporting Portal: home page | https://cybercrime.gov.in/home | 2026-12-09 |
| F3 | The portal offers two reporting options: "Report Crime related to Women/ Child" and "Report Other Cybercrimes". The second covers, among others, "online and social media crimes". | National Cyber Crime Reporting Portal: FAQ ("Which type of cybercrimes I can report on the portal?") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F4 | Anonymous reporting is available for online Rape/Gang Rape (RGR) or sexually explicit content. Anonymous reports do not need personal information, but the complaint details should be accurate and complete. | National Cyber Crime Reporting Portal: FAQ ("What kind of information, should I provide to report complaint?") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F5 | For "Report and Track" and "Report Other Cybercrimes", the complainant registers with a name and a valid Indian mobile number and receives an OTP that, according to the FAQ, "remains valid for 30 minutes only". | National Cyber Crime Reporting Portal: FAQ | https://cybercrime.gov.in/faq | 2026-12-09 |
| F6 | The portal's FAQ advises keeping evidence related to the complaint. Its list includes: copy of email, URL of webpage, chat transcripts, suspect mobile number, screenshot, videos, images and other documents. | National Cyber Crime Reporting Portal: FAQ ("What type of information would be considered as evidence…?") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F7 | The FAQ notes that most social media websites let users report or flag objectionable content, and that platforms may act on it under their content policy. | National Cyber Crime Reporting Portal: FAQ ("…alternative ways to remove objectionable content…") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F8 | Complaints filed through "Report and Track" or "Report Other Cybercrime" receive an acknowledgement number, which can be used to check status on the portal. | National Cyber Crime Reporting Portal: FAQ ("Can I check the status of my complaint?") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F9 | Complaints reported on the portal are handled by the State/UT police authorities chosen when reporting. | National Cyber Crime Reporting Portal: FAQ ("What happens once I report a complaint?") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F10 | The FAQ warns that providing false information could make the complainant liable to penal action. | National Cyber Crime Reporting Portal: FAQ ("What action will be taken if complainant reports any false complaint/information?") | https://cybercrime.gov.in/faq | 2026-12-09 |
| F11 | The Indian Cyber Crime Coordination Centre (I4C) was established by the Ministry of Home Affairs and "is envisaged to act as the nodal point to curb Cybercrime in the country". | I4C, Ministry of Home Affairs: home page | https://i4c.mha.gov.in/ | 2026-12-09 |

---

## Statements deliberately NOT made by Saakshyaa

- Saakshyaa does **not** claim that 1930 is a general cyber-harassment, deepfake or impersonation helpline (see F2).
- Saakshyaa does **not** state any reporting deadline, time limit or required evidence format.
- Saakshyaa does **not** name specific sections of law as applicable to a user's situation.
- Saakshyaa does **not** claim that its SHA-256 fingerprint is accepted by any portal, police authority or court. The portal computes its own hash values for files uploaded to it (portal FAQ, "What is Hash value…"). Saakshyaa's fingerprint is a separate, local calculation.
- Saakshyaa does **not** list the national emergency number. The official page https://112.gov.in/ could not be loaded on 2026-12-09, so the app says "contact local police or emergency services" instead.

## Technical facts (not legal)

These are technical references, not legal facts. They were not re-fetched on 2026-12-09. They were confirmed by behaviour instead: the app's hashes were tested against known SHA-256 test vectors (see README, "Testing results").

| # | Fact | Reference | URL | Status |
|---|---|---|---|---|
| T1 | `SubtleCrypto.digest()` supports SHA-256 and is available only in secure contexts (HTTPS or localhost). | MDN Web Docs | https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest | Reference; behaviour tested on localhost |
| T2 | A SHA-256 hash shows whether two files have identical bytes. It does not show who made a file, when it was made, or whether its content is true. | NIST FIPS 180-4 (Secure Hash Standard) | https://csrc.nist.gov/pubs/fips/180-4/upd1/final | Reference |

## Standard disclaimer (shown in the app and printed report)

> Saakshyaa helps organise digital information. It does not authenticate evidence, establish facts, provide legal advice or guarantee any legal outcome.
