'use strict';

function now() {
  const d = new Date();
  return d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0');
}

function log(sectionId, type, msg) {
  const box = document.getElementById('log-' + sectionId);
  if (!box) return;
  const entry = document.createElement('div');
  entry.className = 'log-entry';
  const badgeClass = type === 'ok' ? 'badge-ok'
                   : type === 'err' ? 'badge-err'
                   : type === 'warn' ? 'badge-warn'
                   : 'badge-info';
  entry.innerHTML =
    '<span class="log-time">' + now() + '</span>' +
    '<span class="log-badge ' + badgeClass + '">' + type.toUpperCase() + '</span>' +
    '<span class="log-msg">' + escHtml(msg) + '</span>';
  box.appendChild(entry);
  box.scrollTop = box.scrollHeight;
}

function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}


function checkExtension() {
  const dot   = document.getElementById('ext-dot');
  const label = document.getElementById('ext-label');
  const native  = Function.prototype.toString.call(window.fetch);
  const patched = !native.includes('[native code]');
  if (patched) {
    dot.className   = 'active';
    label.textContent = '✅ Extension aktif — request interception ON';
  } else {
    dot.className   = 'inactive';
    label.textContent = '❌ Extension tidak terdeteksi atau belum aktif di halaman ini';
  }
}

function fetchOptionsFromMode(mode) {
  switch (mode) {
    case 'json':
      return {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fetch: 'post', value: 42 })
      };
    case 'form':
      return {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'a=1&b=2&c=test'
      };
    case 'json-put':
      return {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ put: true })
      };
    case 'json-patch':
      return {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patch: true })
      };
    default:
      return {};
  }
}

function wireTestSiteButtons() {
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-test]');
    if (!btn || btn.disabled) { return; }

    var action = btn.dataset.test;
    if (action === 'xhr') {
      xhrTest(btn.dataset.method, btn.dataset.url, btn.dataset.ctype || undefined, btn.dataset.body || undefined);
    } else if (action === 'fetch') {
      var opts = fetchOptionsFromMode(btn.dataset.fetchMode);
      fetchTest(btn.dataset.method, btn.dataset.url, Object.keys(opts).length ? opts : undefined);
    } else if (action === 'beacon') {
      beaconTest(btn.dataset.beaconType);
    } else if (action === 'sse') {
      sseTest(btn.dataset.url);
    } else if (action === 'stress') {
      stressTest(parseInt(btn.dataset.n, 10), btn.dataset.mode);
    } else if (typeof window[action] === 'function') {
      window[action]();
    }
  });

  var formGet = document.getElementById('form-get');
  if (formGet) {
    formGet.addEventListener('submit', function () { logFormEvent('GET form submit'); });
  }
  var formPost = document.getElementById('form-post');
  if (formPost) {
    formPost.addEventListener('submit', function () { logFormEvent('POST form submit'); });
  }
  var formMultipart = document.getElementById('form-multipart');
  if (formMultipart) {
    formMultipart.addEventListener('submit', function () { logFormEvent('multipart form submit'); });
  }
}

window.addEventListener('DOMContentLoaded', function () {
  checkExtension();
  wireTestSiteButtons();
});


function xhrTest(method, url, contentType, body) {
  log('xhr', 'info', method + ' → ' + url);
  const xhr = new XMLHttpRequest();
  xhr.open(method, url);
  if (contentType) xhr.setRequestHeader('Content-Type', contentType);

  xhr.onload = function () {
    log('xhr', 'ok', method + ' ' + url + ' → ' + xhr.status);
  };
  xhr.onerror = function () {
    log('xhr', 'err', method + ' ' + url + ' → network error');
  };
  xhr.onabort = function () {
    log('xhr', 'warn', method + ' ' + url + ' → aborted');
  };
  xhr.send(body || null);
}

function xhrCustomHeaders() {
  log('xhr', 'info', 'GET + custom headers → https://httpbin.org/headers');
  const xhr = new XMLHttpRequest();
  xhr.open('GET', 'https://httpbin.org/headers');
  xhr.setRequestHeader('X-Custom-Header', 'RequestMakerTest');
  xhr.setRequestHeader('X-Version', '1.2.3');
  xhr.setRequestHeader('Accept', 'application/json');
  xhr.onload  = () => log('xhr', 'ok',  'Custom headers → ' + xhr.status);
  xhr.onerror = () => log('xhr', 'err', 'Custom headers → network error');
  xhr.send();
}

function xhrWithCookieHeader() {
  log('xhr', 'info', 'GET + Authorization header');
  const xhr = new XMLHttpRequest();
  xhr.open('GET', 'https://httpbin.org/bearer');
  xhr.setRequestHeader('Authorization', 'Bearer test-token-abc123');
  xhr.onload  = () => log('xhr', 'ok',  'Auth header → ' + xhr.status);
  xhr.onerror = () => log('xhr', 'err', 'Auth header → network error');
  xhr.send();
}

function xhrMultipleHeaders() {
  log('xhr', 'info', 'POST + multiple headers');
  const xhr = new XMLHttpRequest();
  xhr.open('POST', 'https://httpbin.org/post');
  xhr.setRequestHeader('Content-Type', 'application/json');
  xhr.setRequestHeader('X-Request-ID', 'rm-' + Date.now());
  xhr.setRequestHeader('X-Source', 'request-maker-test');
  xhr.setRequestHeader('Cache-Control', 'no-cache');
  xhr.onload  = () => log('xhr', 'ok',  'Multiple headers → ' + xhr.status);
  xhr.onerror = () => log('xhr', 'err', 'Multiple headers → network error');
  xhr.send(JSON.stringify({ multi: true, ts: Date.now() }));
}

function xhrAbortTest() {
  log('xhr', 'info', 'XHR Abort test');
  const xhr = new XMLHttpRequest();
  xhr.open('GET', 'https://httpbin.org/delay/5');
  xhr.onabort = () => log('xhr', 'warn', 'XHR aborted setelah 300ms');
  xhr.onload  = () => log('xhr', 'ok',   'XHR selesai (tidak diabort)');
  xhr.send();
  setTimeout(() => xhr.abort(), 300);
}


function fetchTest(method, url, options) {
  log('fetch', 'info', method + ' → ' + url);
  const opts = Object.assign({ method }, options || {});
  fetch(url, opts)
    .then(r => log('fetch', r.ok ? 'ok' : 'warn', method + ' ' + url + ' → ' + r.status))
    .catch(e => log('fetch', 'err', method + ' ' + url + ' → ' + e.message));
}

function fetchWithRequestObject() {
  log('fetch', 'info', 'fetch(Request object) → https://httpbin.org/post');
  const req = new Request('https://httpbin.org/post', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Via': 'RequestObject' },
    body: JSON.stringify({ via: 'Request object', ts: Date.now() })
  });
  fetch(req)
    .then(r => log('fetch', r.ok ? 'ok' : 'warn', 'Request object → ' + r.status))
    .catch(e => log('fetch', 'err', 'Request object → ' + e.message));
}

function fetchWithCustomHeaders() {
  log('fetch', 'info', 'GET + custom Headers object');
  const headers = new Headers();
  headers.append('X-Fetch-Test', 'true');
  headers.append('X-Client', 'request-maker-test-site');
  headers.append('Accept', 'application/json');
  fetch('https://httpbin.org/headers', { headers })
    .then(r => log('fetch', r.ok ? 'ok' : 'warn', 'Custom Headers → ' + r.status))
    .catch(e => log('fetch', 'err', 'Custom Headers → ' + e.message));
}

function fetchWithFormData() {
  log('fetch', 'info', 'POST FormData → https://httpbin.org/post');
  const fd = new FormData();
  fd.append('username', 'testuser');
  fd.append('email',    'test@example.com');
  fd.append('action',   'form_data_fetch');
  fetch('https://httpbin.org/post', { method: 'POST', body: fd })
    .then(r => log('fetch', r.ok ? 'ok' : 'warn', 'FormData → ' + r.status))
    .catch(e => log('fetch', 'err', 'FormData → ' + e.message));
}

function fetchWithBlob() {
  log('fetch', 'info', 'POST Blob → https://httpbin.org/post');
  const blob = new Blob([JSON.stringify({ blob: true, size: 'small' })], { type: 'application/json' });
  fetch('https://httpbin.org/post', { method: 'POST', body: blob })
    .then(r => log('fetch', r.ok ? 'ok' : 'warn', 'Blob body → ' + r.status))
    .catch(e => log('fetch', 'err', 'Blob body → ' + e.message));
}

function fetchAbortTest() {
  log('fetch', 'info', 'Fetch AbortController → https://httpbin.org/delay/5');
  const ctrl = new AbortController();
  fetch('https://httpbin.org/delay/5', { signal: ctrl.signal })
    .then(r => log('fetch', 'ok',   'Fetch selesai (tidak diabort) → ' + r.status))
    .catch(e => e.name === 'AbortError'
      ? log('fetch', 'warn', 'Fetch dibatalkan via AbortController')
      : log('fetch', 'err',  e.message));
  setTimeout(() => ctrl.abort(), 400);
}


var _ws = null;

function wsSetButtons(connected) {
  document.getElementById('ws-connect-btn').disabled    =  connected;
  document.getElementById('ws-disconnect-btn').disabled = !connected;
  ['ws-send-text','ws-send-json','ws-send-bin','ws-send-multi','ws-send-custom']
    .forEach(id => { document.getElementById(id).disabled = !connected; });
}

function wsStatus(msg, cls) {
  const el = document.getElementById('ws-status');
  el.textContent  = msg;
  el.className    = 'ws-status ' + (cls || '');
}

function wsConnect() {
  const url = document.getElementById('ws-url').value.trim();
  if (!url) return;
  wsStatus('Connecting…', 'connecting');
  log('ws', 'info', 'Connecting → ' + url);
  try {
    _ws = new WebSocket(url);
  } catch(e) {
    log('ws', 'err', 'new WebSocket() gagal: ' + e.message);
    wsStatus('Error', 'disconnected');
    return;
  }
  _ws.onopen = function () {
    wsStatus('Connected ✓ — ' + url, 'connected');
    log('ws', 'ok', 'Connected → ' + url);
    wsSetButtons(true);
  };
  _ws.onmessage = function (e) {
    var preview = typeof e.data === 'string' ? e.data.slice(0, 120) : '[binary]';
    log('ws', 'info', '← ' + preview);
  };
  _ws.onerror = function () {
    log('ws', 'err', 'WebSocket error');
    wsStatus('Error', 'disconnected');
    wsSetButtons(false);
  };
  _ws.onclose = function (e) {
    log('ws', 'warn', 'Closed — code ' + e.code + ' reason: ' + (e.reason || '—'));
    wsStatus('Disconnected', 'disconnected');
    wsSetButtons(false);
    _ws = null;
  };
}

function wsDisconnect() {
  if (_ws) { _ws.close(1000, 'manual close'); }
}

function wsSendText() {
  if (!_ws || _ws.readyState !== WebSocket.OPEN) return;
  var msg = 'Hello from Request Maker Test Site ' + now();
  _ws.send(msg);
  log('ws', 'info', '→ (text) ' + msg);
}

function wsSendJSON() {
  if (!_ws || _ws.readyState !== WebSocket.OPEN) return;
  var msg = JSON.stringify({ event: 'test', ts: Date.now(), source: 'request-maker' });
  _ws.send(msg);
  log('ws', 'info', '→ (JSON) ' + msg);
}

function wsSendBinary() {
  if (!_ws || _ws.readyState !== WebSocket.OPEN) return;
  var buf = new Uint8Array([0x52, 0x4d, 0x54, 0x45, 0x53, 0x54]); // RMTEST
  _ws.send(buf.buffer);
  log('ws', 'info', '→ (binary) 6 bytes [0x52 0x4d 0x54 0x45 0x53 0x54]');
}

function wsSendMultiple() {
  if (!_ws || _ws.readyState !== WebSocket.OPEN) return;
  var count = 0;
  var iv = setInterval(function () {
    if (!_ws || _ws.readyState !== WebSocket.OPEN) { clearInterval(iv); return; }
    count++;
    var msg = JSON.stringify({ seq: count, ts: Date.now() });
    _ws.send(msg);
    log('ws', 'info', '→ burst #' + count + ' ' + msg);
    if (count >= 5) clearInterval(iv);
  }, 150);
}

function wsSendCustom() {
  if (!_ws || _ws.readyState !== WebSocket.OPEN) return;
  var msg = document.getElementById('ws-custom-msg').value;
  _ws.send(msg);
  log('ws', 'info', '→ (custom) ' + msg);
}


function beaconTest(type) {
  var url  = 'https://httpbin.org/post';
  var data = null;
  var desc = '';

  switch (type) {
    case 'string':
      data = 'event=pageview&user=testuser&ts=' + Date.now();
      desc = 'string: "' + data.slice(0, 40) + '"';
      break;
    case 'formdata':
      data = new FormData();
      data.append('event',  'click');
      data.append('target', 'buy-btn');
      data.append('ts',     String(Date.now()));
      desc = 'FormData {event=click, target=buy-btn}';
      break;
    case 'blob':
      data = new Blob([JSON.stringify({ beacon: true, ts: Date.now() })], { type: 'application/json' });
      desc = 'Blob JSON (' + data.size + ' bytes)';
      break;
    case 'urlsearchparams':
      data = new URLSearchParams({ a: '1', b: 'hello', c: 'request-maker' });
      desc = 'URLSearchParams: ' + data.toString();
      break;
    case 'empty':
    default:
      data = null;
      desc = 'no body';
  }

  var ok = navigator.sendBeacon(url, data);
  log('beacon', ok ? 'ok' : 'warn', 'sendBeacon(' + url + ') [' + type + '] → queued: ' + ok + ' — ' + desc);
}


function logFormEvent(msg) {
  log('form', 'info', msg);
}

function jsSubmitForm() {
  log('form', 'info', 'JS .submit() called on #form-post');
  document.getElementById('form-post').submit();
}


function stressTest(n, mode) {
  var bar  = document.getElementById('stress-bar');
  var done = 0;
  bar.style.width = '0%';

  function tick() {
    done++;
    bar.style.width = Math.round((done / n) * 100) + '%';
    if (done === n) {
      log('concurrent', 'ok', 'Semua ' + n + ' request selesai (' + mode + ')');
    }
  }

  log('concurrent', 'info', 'Memulai ' + n + 'x parallel ' + mode.toUpperCase());

  for (var i = 0; i < n; i++) {
    (function (idx) {
      var url = 'https://httpbin.org/get?i=' + idx + '&mode=' + mode + '&ts=' + Date.now();
      if (mode === 'xhr' || (mode === 'mixed' && idx % 2 === 0)) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url);
        xhr.onload  = function () { log('concurrent', 'ok',   '#' + idx + ' XHR → ' + xhr.status); tick(); };
        xhr.onerror = function () { log('concurrent', 'err',  '#' + idx + ' XHR → error'); tick(); };
        xhr.send();
      } else {
        fetch(url)
          .then(r  => { log('concurrent', r.ok ? 'ok' : 'warn', '#' + idx + ' Fetch → ' + r.status); tick(); })
          .catch(e => { log('concurrent', 'err', '#' + idx + ' Fetch → ' + e.message); tick(); });
      }
    })(i);
  }
}


var _sseSource = null;

function sseTest(url) {
  sseClose();
  log('sse', 'info', 'Opening EventSource → ' + url);
  try {
    _sseSource = new EventSource(url);
    _sseSource.addEventListener('open', function () {
      log('sse', 'ok', 'SSE connected');
    });
    _sseSource.addEventListener('message', function (e) {
      var preview = (e.data || '').slice(0, 120);
      log('sse', 'ok', 'message: ' + preview);
    });
    _sseSource.addEventListener('error', function () {
      if (_sseSource && _sseSource.readyState === EventSource.CLOSED) {
        log('sse', 'warn', 'SSE closed');
      } else {
        log('sse', 'err', 'SSE error (readyState=' + (_sseSource ? _sseSource.readyState : '?') + ')');
      }
    });
  } catch (e) {
    log('sse', 'err', 'Failed: ' + e.message);
  }
}

function sseClose() {
  if (_sseSource) {
    _sseSource.close();
    _sseSource = null;
    log('sse', 'info', 'SSE connection closed by user');
  }
}
