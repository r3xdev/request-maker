<p align="center">
  <img src="images/128.png" alt="Request Maker Remake" width="80px">
  <h1 align="center">Request Maker Remake</h1>
  <p align="center">A web request logger and editor for penetration testers, bug bounty hunters, and web developers.</p>
  <p align="center">
    <img src="https://img.shields.io/badge/version-1.0.0-blue.svg?style=flat-square" alt="version">
    <img src="https://img.shields.io/badge/manifest-v3-green.svg?style=flat-square" alt="MV3">
    <img src="https://img.shields.io/badge/browser-chromium-orange.svg?style=flat-square" alt="chromium">
    <img src="https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square" alt="MIT license">
  </p>
  <p align="center">
    <a href="https://github.com/r3xdev">
      <img src="https://img.shields.io/badge/-Github-black.svg?style=for-the-badge&logo=github&colorB=555" alt="r3xdev" width="100px" height="30px">
    </a>
    <a href="https://t.me/r3xdev">
      <img src="https://img.shields.io/badge/-Telegram-black.svg?style=for-the-badge&logo=telegram&colorB=555" alt="r3xdev" width="100px" height="30px">
    </a>
  </p>
</p>

---

This project is a continuation of the [Request Maker](https://chrome.google.com/webstore/detail/kajfghlhfkcocafkcjlajldicbikpgnp) extension originally made by Juho Nurminen, rebuilt from the ground up for Manifest V3 with many new features.

> **Note:** This project is still under active development. Some features may change between versions.

---

## Features

### Request capture

- Logs **XHR**, **Fetch**, **HTML form** submits, **WebSocket** (connect / send / receive frames), **SSE** (`EventSource`), and **`sendBeacon`**
- Runs in **all frames** on the active tab; extension **badge** shows captured count per tab
- Stores method, URL, request body (string, form fields, or placeholders for binary / files), and **merged headers** (script + `webRequest`)
- Records **response status**, **duration**, **size**, and **Content-Type** when available
- **Pause** capture or **clear** the log without leaving the page

### Popup log

- **Log** and **Control** tabs; optional **detached log window** (toolbar popup stays on Control while log is open separately)
- Table with **sortable** columns: type, method, status, URL, time, size, duration
- **Pin** rows to the top; **expand** a row for full headers, body, GraphQL view, notes, and actions
- **Quick filters** (XHR, Fetch, Form, POST, GraphQL, 4xx) plus an advanced filter bar, e.g. `type:XHR`, `method:POST`, `status:4xx`, `domain:api.com`, `hasbody`, `duration:>100`, `graphql`, `-keyword`
- **Filter presets** — save and remove named filter chips
- Row actions: **copy cURL**, **copy `fetch()` snippet**, **replay**, **open in Request Maker**
- **Context menu**: blacklist URL, copy URL / cURL, replay, compare with selection
- **Bulk mode**: select rows, delete, **compare two requests**, export
- **Stats** panel (totals by XHR / Fetch / Form / SSE / WS)
- **Empty state** with shortcuts to the test site or Request Maker
- Adjustable **popup width**; optional **default scrollbar** in the log

### Replay & export

- **Replay** in the **monitored tab** (same cookies / origin as the page) with modes: include cookies + headers, headers only, omit all, or custom header
- **Export** JSON, **HAR**, **Postman Collection v2.1**, or **CSV** — scope: auto, all, filtered only, or selected rows
- **Import** captured requests from **JSON** or **HAR**

### Request Maker editor (`rm.html`)

- Edit **method**, **URL**, **headers**, and **body** (raw or key–value; multipart / urlencoded via Content-Type)
- **Send** from the logged tab when opened from capture (`_tabId`); otherwise send from the extension page
- **Import cURL** and **copy as cURL**
- **Response headers** — line-numbered inline view
- **Source code** tab — **Raw** / **Decoded** / **JSON** (pretty-printed + syntax highlight)
- **Document** tab — sandboxed HTML preview with favicon, title, optional **JavaScript** (and capture from embedded page)
- **WebSocket** — `ws://` / `wss://` URLs switch to **Connect / Disconnect**; **WS Frames** tab and **send** messages
- **Bookmarks** — save / load requests (optional last response snapshot)
- **Environment variables** — `{{name}}` in URL and headers
- **Repeat** send (count + delay) and **send delay** before first request
- Capture metadata bar (type, status, timestamp, send hints for browser-managed headers)

### Blacklists & options

- **Link blacklist** — per hostname (optional subdomains) and path; `#` prefix for allow/exclude rules
- **File blacklist** — skip logging by URL extension (e.g. jpg, css, woff)
- **Dark mode**, auto-focus response tab, hide unused editor tabs, disable logging globally
- Clear **orphaned** session cache from Control panel

### Analysis helpers

- **GraphQL** detection in log and detail (formatted query / variables)
- **Compare requests** — diff two selected entries (headers + body)
- Warnings for **non-replayable** bodies (binary / file placeholders)

---

## Installation

1. Clone or download ZIP of this repository
2. If downloaded as ZIP, extract it
3. Open Chrome, Brave, or any Chromium-based browser
4. Navigate to `chrome://extensions` and enable **Developer mode**
5. Click **Load unpacked** and select the repository folder

---

## Usage

After installation, browse any website. The extension icon shows a **badge** with the number of captured requests on that tab. Click the icon to open the popup:

1. **Log** — watch traffic, filter, expand details, replay, or open **Request Maker**
2. **Control** — pause capture, blacklists, export/import, stats, and settings

Use **Open log in popup window** (icon on the log tab bar) for a larger detached log; the toolbar popup then focuses on Control only.

From a captured row you can **Open in Request Maker** to edit and resend (in the same tab context when launched from the log).

---

<details>
  <summary>Screenshot / Preview</summary>
  <br>
  <img src="ss/ss1.png" alt="popup log">
  <img src="ss/ss2.png" alt="popup control">
  <img src="ss/ss1-dark.png" alt="popup log">
  <img src="ss/ss2-dark.png" alt="popup control">
  <img src="ss/ss3.png" alt="request detail">
  <img src="ss/ss4.png" alt="request editor">
  <img src="ss/ss5.png" alt="request editor">
  <img src="ss/ss6.png" alt="request editor">
</details>

---

## Changelog

<details open>
<summary><strong>v1.0.0</strong> — 2026-05-19</summary>

Initial stable release of **Request Maker Remake** (Manifest V3).

- Request logging for XHR, Fetch, Form, WebSocket, SSE, and `sendBeacon`
- Popup log with filters, presets, bulk actions, inline detail, export (JSON / HAR / Postman / CSV), and import
- Request Maker editor with response viewer (Raw / Decoded / JSON), document tab, bookmarks, env vars, repeat send, and cURL import
- Replay and send from captured requests in the monitored tab (same cookies/context as the page)
- Full request headers merged from page script + `webRequest` where available
- Link and file blacklists, dark mode, detached log window, extension badge per tab
- GraphQL detection, request diff, advanced filters, replay auth modes, scoped export

</details>

---

## License

This project is licensed under the [MIT License](LICENSE).

Request Maker Remake is based on the original [Request Maker](https://chrome.google.com/webstore/detail/kajfghlhfkcocafkcjlajldicbikpgnp) extension by Juho Nurminen.

---

<p align="center">Copyright &copy; 2026 <a href="https://github.com/r3xdev">r3xdev</a></p>