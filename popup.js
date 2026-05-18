function setStorage(key, value) {
	return new Promise(function(resolve, reject) {
		chrome.storage.local.set({ [key]: value }, function() {
			if (chrome.runtime.lastError) {
				reject(chrome.runtime.lastError);
			} else {
				resolve();
			}
		});
	});
}

function getStorage(key) {
	return new Promise(function(resolve, reject) {
		chrome.storage.local.get(key, function(result) {
			if (chrome.runtime.lastError) {
				reject(chrome.runtime.lastError);
			} else {
				resolve(result[key]);
			}
		});
	});
}

function delStorage(key) {
	return new Promise(function(resolve, reject) {
		chrome.storage.local.remove(key, function() {
			if (chrome.runtime.lastError) {
				reject(chrome.runtime.lastError);
			} else {
				resolve();
			}
		});
	});
}

function encodeStateParam(obj) {
	return btoa(unescape(encodeURI(JSON.stringify(obj))));
}

function decodeStateParam(encoded) {
	return JSON.parse(decodeURIComponent(escape(atob(encoded))));
}

function applyTheme(dark) {
    if (dark) {
        document.documentElement.classList.add('dark-mode');
    } else {
        document.documentElement.classList.remove('dark-mode');
    }
}

function readThemeFromStorage(cb) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get('darkMode', function (r) {
            cb(!!r.darkMode);
        });
        return;
    }
    cb(false);
}

function initTheme() {
    readThemeFromStorage(applyTheme);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (changes) {
            if ('darkMode' in changes) {
                applyTheme(!!changes.darkMode.newValue);
            }
        });
    }
}

function applyThemeEarly(dark) {
    applyTheme(dark);
}

function $(s) {
    return document.getElementById(s);
}

function openRmTab(form) {
    var payload = Object.assign({}, form);
    chrome.storage.session.set({ rmPendingForm: payload }, function () {
        if (chrome.runtime.lastError) {
            chrome.tabs.create({ url: chrome.runtime.getURL('rm.html') + '?' + encodeStateParam(payload) });
            return;
        }
        chrome.tabs.create({ url: chrome.runtime.getURL('rm.html?session=1') });
    });
}

function buildLogViewUrl() {
    var url = chrome.runtime.getURL('popup.html?mode=log');
    if ($tid != null) {
        url += '&tabId=' + $tid;
    }
    return url;
}

function findExistingLogPopupWindow(callback) {
    var logMarker = 'popup.html?mode=log';
    chrome.windows.getAll({ windowTypes: ['popup'], populate: true }, function(wins) {
        if (chrome.runtime.lastError || !wins) {
            callback(null);
            return;
        }
        var match = wins.find(function(win) {
            return win.tabs && win.tabs.some(function(t) {
                return t.url && t.url.indexOf(logMarker) >= 0;
            });
        });
        callback(match || null);
    });
}

function notifyLogPopupOpened(windowId, tabId) {
    if (windowId == null || tabId == null) { return; }
    chrome.runtime.sendMessage({
        action: 'logPopupOpened',
        windowId: windowId,
        tabId: tabId
    }, function() { if (chrome.runtime.lastError) {} });
}

function applyLogDetachedUI() {
    if (isLogTabMode() || $tid == null) { return; }
    chrome.runtime.sendMessage({ action: 'isLogPopupOpenForTab', tabId: $tid }, function(res) {
        if (chrome.runtime.lastError) { return; }
        var detached = !!(res && res.open);
        document.documentElement.classList.toggle('log-detached', detached);
        if (detached) {
            showPanel('control');
        }
    });
}

async function openLogInTab() {
    var url = buildLogViewUrl();
    var monitoredTabId = $tid;
    var popupW = await getStorage('popupWidth');
    var width = Math.max(480, parseInt(popupW, 10) || 560);
    var height = Math.min(900, Math.round(width * 1.35));

    findExistingLogPopupWindow(function(existing) {
        if (existing) {
            chrome.windows.update(existing.id, { focused: true, width: width, height: height });
            var logTab = existing.tabs.find(function(t) {
                return t.url && t.url.indexOf('popup.html?mode=log') >= 0;
            });
            if (logTab) {
                chrome.tabs.update(logTab.id, { url: url, active: true });
            }
            if (monitoredTabId != null) {
                notifyLogPopupOpened(existing.id, monitoredTabId);
                applyLogDetachedUI();
            }
            return;
        }
        chrome.windows.create({
            url: url,
            type: 'popup',
            width: width,
            height: height,
            focused: true
        }, function(win) {
            if (win && monitoredTabId != null) {
                notifyLogPopupOpened(win.id, monitoredTabId);
            }
            applyLogDetachedUI();
        });
    });
}

function isLogTabMode() {
    return document.documentElement.classList.contains('rm-log-tab') ||
        location.search.indexOf('mode=log') >= 0;
}

function resolveMonitoredTabWithoutUrl(callback) {
    chrome.tabs.getCurrent(function(selfTab) {
        var extPrefix = chrome.runtime.getURL('');
        function pickId(tabList) {
            var candidates = (tabList || []).filter(function(t) {
                if (selfTab && t.id === selfTab.id) { return false; }
                if (!t.url || t.url.indexOf(extPrefix) === 0) { return false; }
                return true;
            });
            candidates.sort(function(a, b) {
                return (b.lastAccessed || 0) - (a.lastAccessed || 0);
            });
            return candidates[0] ? candidates[0].id : null;
        }
        chrome.tabs.query({ lastFocusedWindow: true, active: true }, function(activeTabs) {
            var id = pickId(activeTabs);
            if (id != null) {
                callback(id);
                return;
            }
            chrome.tabs.query({ windowType: 'normal' }, function(normalTabs) {
                callback(pickId(normalTabs));
            });
        });
    });
}

function getMonitoredTabId(callback) {
    if (!isLogTabMode()) {
        chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
            callback(tabs[0] ? tabs[0].id : null);
        });
        return;
    }
    var fromUrl = parseInt(new URLSearchParams(location.search).get('tabId'), 10);
    if (!isNaN(fromUrl)) {
        chrome.tabs.get(fromUrl, function(tab) {
            if (chrome.runtime.lastError || !tab) {
                resolveMonitoredTabWithoutUrl(callback);
            } else {
                callback(fromUrl);
            }
        });
        return;
    }
    resolveMonitoredTabWithoutUrl(callback);
}

function updateMonitoredTabHint(tabId) {
    var el = document.getElementById('log-monitor-hint');
    if (!el || !isLogTabMode()) { return; }
    if (tabId == null) {
        el.textContent = 'No tab linked';
        el.title = 'Open log from the extension popup while on the page you want to capture.';
        return;
    }
    chrome.tabs.get(tabId, function(tab) {
        if (chrome.runtime.lastError || !tab) {
            el.textContent = 'Tab #' + tabId;
            return;
        }
        var label = tab.title ? tab.title.slice(0, 36) : (tab.url || '');
        el.textContent = label;
        el.title = tab.url || '';
    });
}

function applyPopupDimensions(width, height) {
    if (isLogTabMode()) { return; }
    var w = parseInt(width, 10) || 400;
    var h = parseInt(height, 10) || 600;
    document.documentElement.style.width = w + 'px';
    document.documentElement.style.height = h + 'px';
}

function updateEmptyState(visible, hasFilter) {
    var el = document.getElementById('log-empty-state');
    if (!el) { return; }
    el.classList.toggle('visible', !!visible);
    var pDefault = document.getElementById('empty-msg-default');
    var pFilter = document.getElementById('empty-msg-filter');
    if (pDefault) { pDefault.style.display = (visible && !hasFilter) ? '' : 'none'; }
    if (pFilter) { pFilter.style.display = (visible && hasFilter) ? '' : 'none'; }
}

function showPanel(name) {
    if (name === 'log' && document.documentElement.classList.contains('log-detached') && !isLogTabMode()) {
        name = 'control';
    }
    document.querySelectorAll('.tab-btn').forEach(function(btn) {
        btn.classList.toggle('active', btn.dataset.panel === name);
    });
    document.getElementById('panel-log').style.display     = (name === 'log')     ? 'flex' : 'none';
    document.getElementById('panel-control').style.display = (name === 'control') ? 'block' : 'none';
}

function updateBadge(count) {
    var badge = $('count-badge');
    if (count > 0) {
        badge.innerText = count > 9999 ? '9999+' : count;
        badge.style.display = 'inline-block';
    } else {
        badge.style.display = 'none';
    }
}

function updateStats(forms) {
    var all = forms || [];
    $('stat-total').innerText = all.length;
    $('stat-xhr').innerText   = all.filter(function(f){ return f.type === 'XHR'; }).length;
    $('stat-fetch').innerText = all.filter(function(f){ return f.type === 'Fetch'; }).length;
    $('stat-form').innerText  = all.filter(function(f){ return f.type === 'Form'; }).length;
    var statSse = $('stat-sse');
    if (statSse) { statSse.innerText = all.filter(function(f){ return f.type === 'SSE'; }).length; }
    var statWs = $('stat-ws');
    if (statWs) { statWs.innerText = all.filter(function(f){ return f.type === 'WS'; }).length; }
    updateBadge(all.length);
}

var $paused = false;

function updatePauseBtn(paused) {
    $paused = !!paused;
    var btn = $('pause-btn');
    if (paused) {
        btn.innerText = '▶  Resume Capture';
        btn.classList.add('paused');
    } else {
        btn.innerText = '⏸  Pause Capture';
        btn.classList.remove('paused');
    }
}

function formatTs(ts) {
    if (!ts) { return ''; }
    var d = new Date(ts);
    var hh = d.getHours().toString().padStart(2, '0');
    var mm = d.getMinutes().toString().padStart(2, '0');
    var ss = d.getSeconds().toString().padStart(2, '0');
    var ms = d.getMilliseconds().toString().padStart(3, '0');
    return hh + ':' + mm + ':' + ss + '.' + ms;
}

function formatRelative(ts) {
    if (!ts) { return ''; }
    var diff = Date.now() - ts;
    if (diff < 0) { diff = 0; }
    if (diff < 5000) { return 'now'; }
    if (diff < 60000) { return Math.floor(diff / 1000) + 's'; }
    if (diff < 3600000) { return Math.floor(diff / 60000) + 'm'; }
    if (diff < 86400000) { return Math.floor(diff / 3600000) + 'h'; }
    return Math.floor(diff / 86400000) + 'd';
}

function isUnsafeRequestHeader(name) {
    if (!name) { return false; }
    return !!String(name).match(/^Accept-Charset$/i) ||
        !!String(name).match(/^Accept-Encoding$/i) ||
        !!String(name).match(/^Connection$/i) ||
        !!String(name).match(/^Content-Length$/i) ||
        !!String(name).match(/^Cookie$/i) ||
        !!String(name).match(/^Cookie2$/i) ||
        !!String(name).match(/^Content-Transfer-Encoding$/i) ||
        !!String(name).match(/^Date$/i) ||
        !!String(name).match(/^Expect$/i) ||
        !!String(name).match(/^Host$/i) ||
        !!String(name).match(/^Keep-Alive$/i) ||
        !!String(name).match(/^Referer$/i) ||
        !!String(name).match(/^TE$/i) ||
        !!String(name).match(/^Trailer$/i) ||
        !!String(name).match(/^Transfer-Encoding$/i) ||
        !!String(name).match(/^Upgrade$/i) ||
        !!String(name).match(/^User-Agent$/i) ||
        !!String(name).match(/^Via$/i) ||
        !!String(name).match(/^Proxy-/i) ||
        !!String(name).match(/^Sec-/i) ||
        !!String(name).match(/^Origin$/i);
}

function headersForManualSend(headers) {
    return (headers || []).filter(function (h) {
        return h && h[0] && !isUnsafeRequestHeader(h[0]);
    });
}

function mergeHeaderLists(baseHeaders, overlayHeaders) {
    var map = Object.create(null);
    (baseHeaders || []).forEach(function (h) {
        if (!h || !h[0]) { return; }
        map[h[0].toLowerCase()] = [h[0], h[1] != null ? String(h[1]) : ''];
    });
    (overlayHeaders || []).forEach(function (h) {
        if (!h || !h[0]) { return; }
        map[h[0].toLowerCase()] = [h[0], h[1] != null ? String(h[1]) : ''];
    });
    return Object.keys(map).map(function (k) { return map[k]; });
}

function isPlaceholderBody(form) {
    if (!form || !form.data || !form.data.length) { return false; }
    for (var i = 0; i < form.data.length; i++) {
        var d = form.data[i];
        if (typeof d === 'string') {
            if (/^\[(Binary|Blob|FormData: empty)/i.test(d)) { return true; }
            if (/^\[File:/i.test(d)) { return true; }
        } else if (Array.isArray(d) && d[1] != null && /^\[File:/i.test(String(d[1]))) {
            return true;
        }
    }
    return false;
}

function stringifyFormData(form) {
    var i, ct = 'text/plain', boundary, data = '';
    var headers = form.headers || [];

    for (i = 0; i < headers.length; i++) {
        if (headers[i][0].toLowerCase() === 'content-type') {
            ct = headers[i][1];
        }
    }

    switch (ct.split(';')[0].toLowerCase()) {
        case 'multipart/form-data':
            boundary = ct.replace(/^.*;\s*boundary=(?:"([^"]{0,70})"|([^;]{0,70})).*$/i, '$1$2');
            if (boundary === ct) { boundary = ''; }
            for (i = 0; i < form.data.length; i++) {
                data += (i ? '\n' : '') + '--' + boundary + '\n';
                if (form.data[i] instanceof Array) {
                    data += 'Content-Disposition: form-data; name="' + encodeURIComponent(form.data[i][0]) + '"\n\n' + form.data[i][1];
                } else {
                    data += form.data[i];
                }
            }
            data += '\n--' + boundary + '--';
            break;
        case 'application/x-www-form-urlencoded':
        default:
            for (i = 0; i < form.data.length; i++) {
                if (form.data[i] instanceof Array) {
                    data += (i ? '&' : '') + encodeURIComponent(form.data[i][0]) + '=' + encodeURIComponent(form.data[i][1]);
                } else {
                    data += (i ? '&' : '') + form.data[i];
                }
            }
    }

    return data;
}

function buildFetchPayload(form, authMode, customHeaderLine) {
    var method = (form.method || 'GET').toUpperCase();
    var headers = {};
    var body;

    if (authMode === 'original' || authMode === 'include') {
        headersForManualSend(form.headers || []).forEach(function (h) {
            headers[h[0]] = h[1];
        });
    }
    if (authMode === 'custom' && customHeaderLine) {
        var colon = customHeaderLine.indexOf(':');
        if (colon > -1) {
            headers[customHeaderLine.slice(0, colon).trim()] = customHeaderLine.slice(colon + 1).trim();
        }
    }

    var credentials = 'omit';
    if (authMode === 'include') { credentials = 'include'; }

    if (!isPlaceholderBody(form) && method !== 'GET' && method !== 'HEAD') {
        body = stringifyFormData(form);
    }

    return {
        url: form.url,
        method: method,
        headers: headers,
        body: body,
        credentials: credentials
    };
}

function toCurl(form) {
    var parts = ['curl'];
    if (form.method && form.method !== 'GET') {
        parts.push('-X ' + form.method);
    }
    (form.headers || []).forEach(function (h) {
        parts.push("-H '" + h[0] + ': ' + (h[1] || '') + "'");
    });
    if (form.data && form.data.length && !isPlaceholderBody(form)) {
        var body = stringifyFormData(form);
        if (body) {
            parts.push("--data-raw '" + body.replace(/'/g, "'\\''") + "'");
        }
    }
    parts.push("'" + form.url + "'");
    return parts.join(' \\\n  ');
}

function toFetchSnippet(form) {
    var payload = buildFetchPayload(form, 'include');
    var opts = {
        method: payload.method,
        credentials: payload.credentials,
        headers: payload.headers
    };
    if (payload.body != null && payload.body !== '') {
        opts.body = payload.body;
    }
    var optsStr = JSON.stringify(opts, null, 2);
    return 'fetch(' + JSON.stringify(form.url) + ', ' + optsStr + ');';
}

function statusClass(status) {
    if (status === null || status === undefined) { return ''; }
    if (status === 0)   { return 's0'; }
    if (status === 101) { return 's101'; }
    if (status >= 200 && status < 300) { return 's2xx'; }
    if (status >= 300 && status < 400) { return 's3xx'; }
    if (status >= 400 && status < 500) { return 's4xx'; }
    if (status >= 500) { return 's5xx'; }
    return '';
}

function fmtSize(bytes) {
    if (!bytes || bytes <= 0) { return ''; }
    if (bytes < 1024) { return bytes + ' B'; }
    if (bytes < 1048576) { return (bytes / 1024).toFixed(1) + ' KB'; }
    return (bytes / 1048576).toFixed(1) + ' MB';
}

function escHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildDetailHTML(form) {
    var html = '<div class="detail-panel">';
    html += '<div class="detail-url">' + escHtml(form.url) + '</div>';
    html += '<div class="detail-meta">';
    if (form.type)   { html += '<span>Type: <b>' + escHtml(form.type) + '</b></span>'; }
    if (form.method) { html += '<span>Method: <b>' + escHtml(form.method) + '</b></span>'; }
    if (form.status !== null && form.status !== undefined) { html += '<span>Status: <b>' + form.status + '</b></span>'; }
    if (form.size)   { html += '<span>Size: <b>' + fmtSize(form.size) + '</b></span>'; }
    if (form.contentType) { html += '<span>' + escHtml(form.contentType) + '</span>'; }
    if (form.duration)    { html += '<span>Duration: <b>' + form.duration + 'ms</b></span>'; }
    if (form.ts) {
        html += '<span>Time: ' + formatTs(form.ts) + ' (' + formatRelative(form.ts) + ' ago)</span>';
    }
    html += '</div>';
    html += '<div class="detail-section">Your note</div>';
    html += '<textarea class="detail-note-input" rows="2" placeholder="Add a note for this request…">' + escHtml(form.note || '') + '</textarea>';
    if (form.headers && form.headers.length) {
        html += '<div class="detail-section">Request Headers</div><div class="detail-kv">';
        form.headers.slice(0, 30).forEach(function(h) {
            html += '<div class="detail-kv-row"><span class="kv-name">' + escHtml(h[0]) + '</span><span class="kv-colon">: </span><span class="kv-val">' + escHtml(h[1]) + '</span></div>';
        });
        if (form.headers.length > 30) { html += '<div style="color:#aaa">\u2026' + (form.headers.length - 30) + ' more</div>'; }
        html += '</div>';
    }
    if (isPlaceholderBody(form)) {
        html += '<p class="detail-capture-warn">Body is a capture placeholder (binary/file) — replay may not match the original.</p>';
    }
    if (isGraphQLRequest(form)) {
        html += '<div class="detail-section">GraphQL</div>';
        html += '<pre class="detail-gql-body">' + escHtml(formatGraphQLBody(getFormBodyText(form)).slice(0, 8000)) + '</pre>';
    } else if (form.data && form.data.length) {
        html += '<div class="detail-section">Body</div><div class="detail-kv">';
        form.data.slice(0, 8).forEach(function(d) {
            if (Array.isArray(d)) {
                html += '<div class="detail-kv-row"><span class="kv-name">' + escHtml(d[0]) + '</span><span class="kv-colon">=</span><span class="kv-val">' + escHtml(String(d[1]).slice(0, 200)) + '</span></div>';
            } else {
                html += '<span class="kv-val">' + escHtml(String(d).slice(0, 500)) + '</span>';
            }
        });
        html += '</div>';
    }
    html += '<div class="detail-actions">';
    html += '<button class="detail-copy-curl-btn" type="button">Copy cURL</button>';
    html += '<button class="detail-replay-btn" type="button">Replay…</button>';
    html += '<button class="detail-open-btn" type="button">Open in Request Maker →</button>';
    html += '</div>';
    html += '</div>';
    return html;
}

var $db = {};
var $tid = null;
var showForms = null;
var $sort = { col: null, dir: 1 };
var $bulkMode = false;
var _presets = [];
var _ctxForm = null;

function showContextMenu(x, y, form) {
    _ctxForm = form;
    var menu = document.getElementById('ctx-menu');
    menu.style.left = Math.min(x, 358) + 'px';
    menu.style.top  = Math.min(y, 540) + 'px';
    menu.style.display = 'block';
}

function updateBulkBar() {
    var n = document.querySelectorAll('tr.row-sel').length;
    var cnt = document.getElementById('bulk-count');
    if (cnt) { cnt.innerText = n + ' selected'; }
}

function toggleBulkMode(on) {
    $bulkMode = on;
    var bar = document.getElementById('bulk-bar');
    var bAll = document.getElementById('bulk-all');
    if (!on) {
        if (bar) { bar.classList.remove('visible'); }
        if (bAll) { bAll.checked = false; }
        document.querySelectorAll('tr.row-sel').forEach(function(r) { r.classList.remove('row-sel'); });
    } else {
        if (bar) { bar.classList.add('visible'); }
    }
    updateBulkBar();
}

function renderPresets() {
    var bar = document.getElementById('preset-bar');
    if (!bar) { return; }
    var filterVal = ($('filter').value || '').trim();
    var showSave = filterVal && !_presets.some(function(p) { return p === filterVal; });
    if (!_presets.length && !showSave) { bar.className = ''; bar.innerHTML = ''; return; }
    bar.className = 'visible';
    bar.innerHTML = '';
    _presets.forEach(function(p) {
        var chip = document.createElement('span');
        chip.className = 'preset-chip';
        var lbl = document.createElement('span');
        lbl.innerText = p.length > 24 ? p.slice(0, 22) + '\u2026' : p;
        lbl.title = p;
        lbl.addEventListener('click', function(e) {
            $('filter').value = p;
            if (showForms) { showForms(); }
            renderPresets();
            e.stopPropagation();
        });
        var del = document.createElement('button');
        del.className = 'preset-del';
        del.type = 'button';
        del.innerHTML = '&times;';
        del.title = 'Remove preset';
        del.addEventListener('click', function(e) {
            _presets = _presets.filter(function(x) { return x !== p; });
            chrome.storage.local.set({ filterPresets: _presets });
            renderPresets();
            e.stopPropagation();
        });
        chip.appendChild(lbl);
        chip.appendChild(del);
        bar.appendChild(chip);
    });
    if (showSave) {
        var save = document.createElement('button');
        save.className = 'preset-chip save-preset';
        save.type = 'button';
        save.innerText = '+ Save filter';
        save.title = 'Save "' + filterVal + '" as preset';
        save.addEventListener('click', function() {
            if (!_presets.includes(filterVal)) {
                _presets.push(filterVal);
                chrome.storage.local.set({ filterPresets: _presets });
                renderPresets();
            }
        });
        bar.appendChild(save);
    }
}

function getFormBodyText(form) {
    if (!form || !form.data || !form.data.length) { return ''; }
    var d = form.data[0];
    if (typeof d === 'string') { return d; }
    if (Array.isArray(d)) { return d.map(function (p) { return p[0] + '=' + p[1]; }).join('&'); }
    return String(d);
}

function isGraphQLRequest(form) {
    if (!form) { return false; }
    var body = getFormBodyText(form);
    if (!body) { return false; }
    if (/\bquery\s*[\({]/.test(body) || /\bmutation\s*[\({]/.test(body) || /\bsubscription\s*[\({]/.test(body)) {
        return true;
    }
    try {
        var j = JSON.parse(body);
        if (j && (j.query || j.operationName)) { return true; }
    } catch (e) {}
    if ((form.url || '').toLowerCase().indexOf('graphql') > -1) { return true; }
    var ct = (form.headers || []).find(function (h) {
        return h[0].toLowerCase() === 'content-type';
    });
    if (ct && ct[1].toLowerCase().indexOf('graphql') > -1) { return true; }
    return false;
}

function formatGraphQLBody(text) {
    if (!text) { return ''; }
    try {
        var j = JSON.parse(text);
        if (j.query) {
            var out = j.query;
            if (j.variables) {
                out += '\n\n// variables:\n' + JSON.stringify(j.variables, null, 2);
            }
            if (j.operationName) {
                out = '// operation: ' + j.operationName + '\n' + out;
            }
            return out;
        }
        return JSON.stringify(j, null, 2);
    } catch (e) {
        return text;
    }
}

function hasActiveFilter() {
    return !!(($('filter') && $('filter').value) || '').trim();
}

function getFilteredForms() {
    return ($db.forms || []).filter(matchesWithFilter);
}

function getSelectedForms() {
    var selected = [];
    document.querySelectorAll('tr.row-sel').forEach(function (r) {
        var id = parseInt(r.dataset.formId, 10);
        var f = ($db.forms || []).find(function (x) { return x._id === id; });
        if (f) { selected.push(f); }
    });
    return selected;
}

function getFormsForExport(scope) {
    if (scope === 'selected') {
        return getSelectedForms();
    }
    if (scope === 'filtered' || (scope === 'auto' && hasActiveFilter())) {
        var filtered = getFilteredForms();
        if (filtered.length) { return filtered; }
    }
    return $db.forms || [];
}

function parseAdvancedFilter(input) {
    var types = [], methods = [], statuses = [], excludes = [], words = [];
    var domain = null, hasBody = null, minDuration = null, maxDuration = null;
    var graphqlOnly = false;

    var re = /"([^"]*)"|\btype:([A-Za-z0-9]+)|\bmethod:([A-Za-z0-9]+)|\bstatus:([A-Za-z0-9x><=-]+)|\bdomain:([^\s]+)|\bhasbody\b|\bbody:yes\b|\bbody:no\b|\bduration:([><]=?)(\d+)|\bgraphql\b|-([A-Za-z0-9]+)|(\S+)/gi;
    var m;
    while ((m = re.exec(input)) !== null) {
        if (m[1] !== undefined) {
            words.push(m[1].replace(/[^A-Za-z0-9]+/g, ' ').trim());
        } else if (m[2]) {
            types.push(m[2]);
        } else if (m[3]) {
            methods.push(m[3]);
        } else if (m[4]) {
            statuses.push(m[4]);
        } else if (m[5]) {
            domain = m[5].toLowerCase();
        } else if (m[0].toLowerCase() === 'hasbody' || m[0].toLowerCase() === 'body:yes') {
            hasBody = true;
        } else if (m[0].toLowerCase() === 'body:no') {
            hasBody = false;
        } else if (m[6]) {
            var op = m[6];
            var val = parseInt(m[7], 10);
            if (op === '>' || op === '>=') { minDuration = val + (op === '>' ? 1 : 0); }
            else if (op === '<' || op === '<=') { maxDuration = val - (op === '<' ? 1 : 0); }
        } else if (m[0].toLowerCase() === 'graphql') {
            graphqlOnly = true;
        } else if (m[8]) {
            excludes.push(m[8]);
        } else if (m[9]) {
            words.push(m[9]);
        }
    }
    return {
        types: types, methods: methods, statuses: statuses, excludes: excludes, words: words,
        domain: domain, hasBody: hasBody, minDuration: minDuration, maxDuration: maxDuration,
        graphqlOnly: graphqlOnly
    };
}

function formMatchesStatusPattern(status, pattern) {
    if (status === null || status === undefined) { return false; }
    var s = status.toString();
    var p = pattern.toLowerCase();
    if (p.indexOf('-') > -1) {
        var parts = p.split('-');
        var lo = parseInt(parts[0], 10);
        var hi = parseInt(parts[1], 10);
        if (!isNaN(lo) && !isNaN(hi)) { return status >= lo && status <= hi; }
    }
    if (p.indexOf('>=') === 0) { return status >= parseInt(p.slice(2), 10); }
    if (p.indexOf('<=') === 0) { return status <= parseInt(p.slice(2), 10); }
    if (p.indexOf('>') === 0) { return status > parseInt(p.slice(1), 10); }
    if (p.indexOf('<') === 0) { return status < parseInt(p.slice(1), 10); }
    var rePat = '^' + p.replace(/x/gi, '\\d') + '$';
    return new RegExp(rePat).test(s);
}

function replayRequest(form, authMode, customHeaderLine, tabId) {
    if (!form || !form.url) { return Promise.resolve({ ok: false, error: 'Invalid form' }); }
    if (isPlaceholderBody(form)) {
        return Promise.resolve({ ok: false, error: 'Body cannot be replayed (binary/file placeholder).' });
    }
    var tid = tabId != null ? tabId : $tid;
    if (tid == null || tid < 0) {
        return Promise.resolve({ ok: false, error: 'No monitored tab for page replay.' });
    }
    var payload = buildFetchPayload(form, authMode, customHeaderLine);
    return new Promise(function (resolve) {
        chrome.runtime.sendMessage({
            action: 'pageFetch',
            tabId: tid,
            payload: payload
        }, function (res) {
            if (chrome.runtime.lastError) {
                resolve({ ok: false, error: chrome.runtime.lastError.message });
            } else {
                resolve(res || { ok: false, error: 'No response from page' });
            }
        });
    });
}

var _replayTargetForm = null;

function openReplayModal(form) {
    _replayTargetForm = form;
    var modal = document.getElementById('replay-modal');
    var custom = document.getElementById('replay-custom-header');
    var mode = document.getElementById('replay-auth-mode');
    var warn = document.getElementById('replay-body-warning');
    var confirmBtn = document.getElementById('replay-confirm');
    var placeholder = isPlaceholderBody(form);
    if (modal) { modal.hidden = false; }
    if (mode) { mode.value = 'include'; }
    if (custom) { custom.value = ''; custom.style.display = 'none'; }
    if (warn) {
        if (placeholder) {
            warn.hidden = false;
            warn.textContent = 'Body cannot be replayed (binary/file placeholder). Open in Request Maker to edit body manually.';
        } else {
            warn.hidden = true;
            warn.textContent = 'Replay runs in the monitored page (same cookies as the original request).';
        }
    }
    if (confirmBtn) { confirmBtn.disabled = placeholder; }
}

function closeReplayModal() {
    var modal = document.getElementById('replay-modal');
    var confirmBtn = document.getElementById('replay-confirm');
    if (modal) { modal.hidden = true; }
    if (confirmBtn) { confirmBtn.disabled = false; }
    _replayTargetForm = null;
}

function confirmReplay() {
    if (!_replayTargetForm) { return; }
    var mode = document.getElementById('replay-auth-mode');
    var custom = document.getElementById('replay-custom-header');
    var form = _replayTargetForm;
    closeReplayModal();
    replayRequest(
        form,
        mode ? mode.value : 'include',
        custom ? custom.value.trim() : '',
        form._tabId != null ? form._tabId : $tid
    ).then(function () {
        if (typeof showForms === 'function') {
            setTimeout(showForms, 400);
        }
    });
}

function getExportScope() {
    var sel = document.getElementById('export-scope');
    return sel ? sel.value : 'auto';
}

function exportJSON() {
    var forms = getFormsForExport(getExportScope());
    if (!forms.length) { return; }
    var json = JSON.stringify(forms, null, 2);
    var blob = new Blob([json], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'request-log-' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-') + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function exportPostman() {
    var forms = getFormsForExport(getExportScope());
    if (!forms.length) { return; }
    var col = {
        info: { name: 'Request Maker Export', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
        item: forms.map(function(f) {
            var hdrs = (f.headers || []).map(function(h) { return { key: h[0], value: h[1] }; });
            var bodyRaw = (f.data && f.data.length && typeof f.data[0] === 'string') ? f.data[0] : '';
            return { name: f.url, request: { method: f.method || 'GET', url: { raw: f.url }, header: hdrs, body: bodyRaw ? { mode: 'raw', raw: bodyRaw } : undefined } };
        })
    };
    var blob = new Blob([JSON.stringify(col, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'postman-collection-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(a.href);
}

function exportCSV() {
    var forms = getFormsForExport(getExportScope());
    if (!forms.length) { return; }
    var rows = [['Type', 'Method', 'Status', 'Size', 'ContentType', 'Duration(ms)', 'URL', 'Timestamp']];
    forms.forEach(function(f) {
        rows.push([
            f.type || '', f.method || '',
            f.status !== null && f.status !== undefined ? f.status : '',
            f.size || '', f.contentType || '',
            f.duration || '',
            '"' + (f.url || '').replace(/"/g, '""') + '"',
            f.ts ? new Date(f.ts).toISOString() : ''
        ]);
    });
    var csv = rows.map(function(r) { return r.join(','); }).join('\n');
    var blob = new Blob([csv], { type: 'text/csv' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'request-log-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(a.href);
}

function exportHAR() {
    var forms = getFormsForExport(getExportScope());
    if (!forms.length) { return; }
    var entries = forms.map(function(f) {
        var mimeType = (f.headers || []).reduce(function(ct, h) {
            return h[0].toLowerCase() === 'content-type' ? h[1] : ct;
        }, '');
        return {
            startedDateTime: f.ts ? new Date(f.ts).toISOString() : new Date().toISOString(),
            time: f.duration || 0,
            request: {
                method: f.method || 'GET', url: f.url, httpVersion: 'HTTP/1.1',
                headers: (f.headers || []).map(function(h) { return { name: h[0], value: h[1] }; }),
                queryString: [], cookies: [], headersSize: -1,
                bodySize: (f.data && f.data.length) ? -1 : 0,
                postData: (f.data && f.data.length) ? {
                    mimeType: mimeType,
                    text: typeof f.data[0] === 'string' ? f.data[0] : JSON.stringify(f.data)
                } : undefined
            },
            response: {
                status: f.status || 0, statusText: '', httpVersion: 'HTTP/1.1',
                headers: [], cookies: [],
                content: { size: f.size || 0, mimeType: f.contentType || '' },
                redirectURL: '', headersSize: -1, bodySize: f.size || -1
            },
            cache: {}, timings: { send: 0, wait: f.duration || 0, receive: 0 }
        };
    });
    var manifest = chrome.runtime.getManifest();
    var har = { log: { version: '1.2', creator: { name: 'Request Maker Remake', version: manifest.version }, entries: entries } };
    var blob = new Blob([JSON.stringify(har, null, 2)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'request-log-' + new Date().toISOString().slice(0, 10) + '.har';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(a.href);
}

function importJSONFile(file) {
    if (!file) { return; }
    var reader = new FileReader();
    reader.onload = function(e) {
        try {
            var imported = JSON.parse(e.target.result);
            if (!Array.isArray(imported)) { return; }
            if (!$db.forms) { $db.forms = []; }
            $db.forms = $db.forms.concat(imported);
            updateStats($db.forms);
            chrome.runtime.sendMessage({ action: 'setForms', tabId: $tid, forms: $db.forms }, function() {
                if (chrome.runtime.lastError) {}
            });
            if (showForms) { showForms(); }
        } catch (err) {}
    };
    reader.readAsText(file);
}

function importHARFile(file) {
    if (!file) { return; }
    var reader = new FileReader();
    reader.onload = function(e) {
        try {
            var har = JSON.parse(e.target.result);
            var entries = (har.log || har).entries || [];
            var imported = entries.map(function(entry) {
                var req = entry.request || {};
                var res = entry.response || {};
                var headers = (req.headers || []).map(function(h) { return [h.name, h.value]; });
                var bodyText = '';
                if (req.postData) { bodyText = req.postData.text || ''; }
                var duration = entry.time ? Math.round(entry.time) : undefined;
                var ts = entry.startedDateTime ? new Date(entry.startedDateTime).getTime() : Date.now();
                var size = (res.content && res.content.size > 0) ? res.content.size : (res.bodySize > 0 ? res.bodySize : undefined);
                var ctype = (res.content && res.content.mimeType) ? res.content.mimeType.split(';')[0].trim() : undefined;
                return {
                    type: 'HAR',
                    method: (req.method || 'GET').toUpperCase(),
                    url: req.url || '',
                    headers: headers,
                    data: bodyText ? [bodyText] : [],
                    status: res.status || null,
                    size: size,
                    contentType: ctype,
                    ts: ts,
                    duration: duration
                };
            }).filter(function(f) { return f.url; });
            if (!$db.forms) { $db.forms = []; }
            $db.forms = $db.forms.concat(imported);
            updateStats($db.forms);
            chrome.runtime.sendMessage({ action: 'setForms', tabId: $tid, forms: $db.forms }, function() {
                if (chrome.runtime.lastError) {}
            });
            if (showForms) { showForms(); }
        } catch (err) {}
    };
    reader.readAsText(file);
}

function addForm(form, opts) {
    var row, type, method, status, url, tdPin, tdCopy, tdFetch, tdReplay, newtab;
    opts = opts || {};

    row = document.createElement('tr');
    if (opts.prepend) {
        $('forms').insertBefore(row, $('forms').firstChild);
    } else {
        $('forms').appendChild(row);
    }
    if (form._id !== undefined) { row.dataset.formId = form._id; }

    if (opts.isNew) { row.classList.add('row-new'); }
    if (form._pinned) { row.classList.add('row-pinned'); }
    if (form.status !== null && form.status !== undefined) {
        var _sc = statusClass(form.status);
        if (_sc) { row.classList.add('row-' + _sc); }
    }
    row.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        showContextMenu(e.clientX, e.clientY, form);
    });
    tdPin = document.createElement('td');
    tdPin.className = 'td-icon td-pin';
    tdPin.title = form._pinned ? 'Unpin' : 'Pin to top';
    tdPin.innerText = form._pinned ? '📌' : '·';
    tdPin.addEventListener('click', function (e) {
        form._pinned = !form._pinned;
        if (form._pinned) {
            $db.pinned = $db.pinned || new Set();
            $db.pinned.add(form._id);
        } else {
            if ($db.pinned) { $db.pinned.delete(form._id); }
        }
        if (showForms) { showForms(); }
        e.stopPropagation();
    });
    row.appendChild(tdPin);

    type = document.createElement('td');
    var typeLabel = form.type || '';
    if (isGraphQLRequest(form)) {
        type.className = 'td-type-gql';
        type.innerText = typeLabel + ' GQL';
        type.title = 'GraphQL request';
    } else {
        type.innerText = typeLabel;
    }
    if (form.ts) {
        var tip = formatTs(form.ts);
        if (form.duration) { tip += '  (' + form.duration + 'ms)'; }
        type.title = tip;
    }
    row.appendChild(type);

    method = document.createElement('td');
    method.innerText = form.method;
    row.appendChild(method);

    status = document.createElement('td');
    status.className = 'td-status';
    if (form.status !== null && form.status !== undefined) {
        status.title = form.status.toString();
        var sc = statusClass(form.status);
        if (sc) { status.classList.add(sc); }
    }
    row.appendChild(status);

    var tdStatusCode = document.createElement('td');
    tdStatusCode.className = 'td-status-code';
    if (form.status !== null && form.status !== undefined) {
        tdStatusCode.innerText = form.status;
        tdStatusCode.title = 'HTTP ' + form.status;
        var scCode = statusClass(form.status);
        if (scCode) { tdStatusCode.classList.add(scCode); }
    }
    row.appendChild(tdStatusCode);

    url = document.createElement('td');
    url.className = 'td-url';
    url.innerText = form.url;
    row.appendChild(url);
    if (url.clientWidth < url.scrollWidth) { url.title = form.url; }
    if (form.note) {
        url.title = (url.title ? url.title + '\n' : '') + 'Note: ' + form.note;
        row.classList.add('row-has-note');
    }

    var tdTime = document.createElement('td');
    tdTime.className = 'td-time';
    tdTime.innerText = form.ts ? formatRelative(form.ts) : '';
    tdTime.title = form.ts ? formatTs(form.ts) : '';
    row.appendChild(tdTime);

    var tdSize = document.createElement('td');
    tdSize.className = 'td-size';
    tdSize.innerText = fmtSize(form.size);
    row.appendChild(tdSize);

    var tdDur = document.createElement('td');
    tdDur.className = 'td-dur';
    tdDur.innerText = form.duration ? form.duration + 'ms' : '';
    row.appendChild(tdDur);

    tdCopy = document.createElement('td');
    tdCopy.className = 'td-icon';
    tdCopy.title = 'Copy as cURL';
    tdCopy.innerText = '\u29c9';
    tdCopy.addEventListener('click', function (e) {
        navigator.clipboard.writeText(toCurl(form)).catch(function () {});
        tdCopy.innerText = '\u2714';
        setTimeout(function () { tdCopy.innerText = '\u29c9'; }, 1200);
        e.stopPropagation();
    });
    row.appendChild(tdCopy);

    tdFetch = document.createElement('td');
    tdFetch.className = 'td-icon';
    tdFetch.title = 'Copy as fetch()';
    tdFetch.innerText = '\u{1F4E6}';
    tdFetch.addEventListener('click', function (e) {
        navigator.clipboard.writeText(toFetchSnippet(form)).catch(function () {});
        tdFetch.innerText = '\u2714';
        setTimeout(function () { tdFetch.innerText = '\u{1F4E6}'; }, 1200);
        e.stopPropagation();
    });
    row.appendChild(tdFetch);

    tdReplay = document.createElement('td');
    tdReplay.className = 'td-icon';
    tdReplay.title = 'Replay request';
    tdReplay.innerText = '\u21ba';
    tdReplay.addEventListener('click', function (e) {
        openReplayModal(form);
        e.stopPropagation();
    });
    row.appendChild(tdReplay);

    newtab = document.createElement('td');
    newtab.className = 'td-newtab';
    newtab.title = 'Open in a new tab';
    newtab.addEventListener('click', function (e) {
        openRmTab(Object.assign({}, form, { _tabId: $tid }));
        e.stopPropagation();
    });
    row.appendChild(newtab);

    row.addEventListener('click', function () {
            if ($bulkMode) {
                row.classList.toggle('row-sel');
                updateBulkBar();
                return;
            }
            var next = row.nextElementSibling;
            if (next && next.classList.contains('detail-row')) {
                next.remove();
                row.classList.remove('row-expanded');
            } else {
                document.querySelectorAll('.detail-row').forEach(function(r) { r.remove(); });
                document.querySelectorAll('.row-expanded').forEach(function(r) { r.classList.remove('row-expanded'); });
                var dr = document.createElement('tr');
                dr.className = 'detail-row';
                var dtd = document.createElement('td');
                dtd.colSpan = 13;
                dtd.innerHTML = buildDetailHTML(form);
                dr.appendChild(dtd);
                row.classList.add('row-expanded');
                row.parentNode.insertBefore(dr, row.nextSibling);
                dtd.querySelector('.detail-open-btn').addEventListener('click', function(e) {
                    openRmTab(Object.assign({}, form, { _tabId: $tid }));
                    e.stopPropagation();
                });
                var curlBtn = dtd.querySelector('.detail-copy-curl-btn');
                if (curlBtn) {
                    curlBtn.addEventListener('click', function(e) {
                        navigator.clipboard.writeText(toCurl(form)).catch(function () {});
                        curlBtn.innerText = 'Copied!';
                        setTimeout(function () { curlBtn.innerText = 'Copy cURL'; }, 1200);
                        e.stopPropagation();
                    });
                }
                var replayBtn = dtd.querySelector('.detail-replay-btn');
                if (replayBtn) {
                    replayBtn.addEventListener('click', function (e) {
                        openReplayModal(form);
                        e.stopPropagation();
                    });
                }
                var noteInput = dtd.querySelector('.detail-note-input');
                if (noteInput) {
                    var saveNote = function () {
                        form.note = noteInput.value.trim();
                        chrome.runtime.sendMessage({
                            action: 'setFormNote',
                            tabId: $tid,
                            formId: form._id,
                            note: form.note
                        }, function () { if (chrome.runtime.lastError) {} });
                        if (showForms) { showForms(); }
                    };
                    noteInput.addEventListener('blur', saveNote);
                    noteInput.addEventListener('keydown', function (ev) {
                        if (ev.key === 'Enter' && !ev.shiftKey) {
                            ev.preventDefault();
                            noteInput.blur();
                        }
                        ev.stopPropagation();
                    });
                    noteInput.addEventListener('click', function (ev) { ev.stopPropagation(); });
                }
            }
        });

    if ($('scroller').scrollTop >= $('scroller').scrollHeight - $('scroller').clientHeight - row.offsetHeight) {
        $('scroller').scrollTop = $('scroller').scrollHeight;
    }
}

function matchesWithFilter(form) {
    var i, f = parseAdvancedFilter(($('filter') && $('filter').value) || '');

    if (f.graphqlOnly && !isGraphQLRequest(form)) { return false; }

    if (f.domain) {
        try {
            var host = new URL(form.url).hostname.toLowerCase();
            if (host.indexOf(f.domain) === -1) { return false; }
        } catch (e) { return false; }
    }

    if (f.hasBody === true && !getFormBodyText(form)) { return false; }
    if (f.hasBody === false && getFormBodyText(form)) { return false; }

    if (f.minDuration != null) {
        if (form.duration == null || form.duration < f.minDuration) { return false; }
    }
    if (f.maxDuration != null) {
        if (form.duration == null || form.duration > f.maxDuration) { return false; }
    }

    for (i = 0; i < f.types.length; i++) {
        if (form.type.toLowerCase().indexOf(f.types[i].toLowerCase()) > -1) {
            f.types.match = true;
        }
    }
    if (f.types.length && !f.types.match) { return false; }

    for (i = 0; i < f.methods.length; i++) {
        if (form.method.toLowerCase().indexOf(f.methods[i].toLowerCase()) > -1) {
            f.methods.match = true;
        }
    }
    if (f.methods.length && !f.methods.match) { return false; }

    if (f.statuses.length) {
        f.statuses.match = false;
        for (i = 0; i < f.statuses.length; i++) {
            if (formMatchesStatusPattern(form.status, f.statuses[i])) {
                f.statuses.match = true;
            }
        }
        if (!f.statuses.match) { return false; }
    }

    var haystack = (
        JSON.stringify(form.headers) +
        JSON.stringify(form.data) +
        '\n' + form.type + '\n' + form.method + '\n' + form.url +
        '\n' + ((form.status !== null && form.status !== undefined) ? form.status : '') +
        '\n' + (form.note || '')
    ).replace(/[^A-Za-z0-9\n]+/g, ' ').toLowerCase();

    for (i = 0; i < f.excludes.length; i++) {
        if (haystack.indexOf(f.excludes[i].toLowerCase()) > -1) { return false; }
    }

    for (i = 0; i < f.words.length; i++) {
        if (f.words[i] && !(new RegExp(f.words[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')).test(haystack)) {
            return false;
        }
    }
    return true;
}

function renderDiffSection(title, leftVal, rightVal) {
    var same = leftVal === rightVal;
    var cls = same ? 'diff-same' : 'diff-changed';
    return '<div class="diff-block ' + cls + '">' +
        '<div class="diff-block-title">' + escHtml(title) + '</div>' +
        '<div class="diff-side diff-side-a"><span class="diff-label">A</span><pre>' + escHtml(leftVal || '(empty)') + '</pre></div>' +
        '<div class="diff-side diff-side-b"><span class="diff-label">B</span><pre>' + escHtml(rightVal || '(empty)') + '</pre></div>' +
        '</div>';
}

function headersToText(headers) {
    return (headers || []).map(function (h) { return h[0] + ': ' + h[1]; }).join('\n');
}

function showDiffModal(formA, formB) {
    var modal = document.getElementById('diff-modal');
    var body = document.getElementById('diff-modal-body');
    if (!modal || !body || !formA || !formB) { return; }

    var html = '';
    html += renderDiffSection('URL', formA.url, formB.url);
    html += renderDiffSection('Method', formA.method, formB.method);
    html += renderDiffSection('Status', String(formA.status != null ? formA.status : ''), String(formB.status != null ? formB.status : ''));
    html += renderDiffSection('Headers', headersToText(formA.headers), headersToText(formB.headers));
    html += renderDiffSection('Body', getFormBodyText(formA), getFormBodyText(formB));

    body.innerHTML = html;
    modal.hidden = false;
}

function closeDiffModal() {
    var modal = document.getElementById('diff-modal');
    if (modal) { modal.hidden = true; }
}

function tryCompareSelected() {
    var sel = getSelectedForms();
    if (sel.length !== 2) {
        window.alert('Select exactly 2 requests to compare (use bulk select checkboxes).');
        return;
    }
    showDiffModal(sel[0], sel[1]);
}

(function () {
    if (location.search.indexOf('mode=log') >= 0) {
        document.documentElement.classList.add('rm-log-tab');
    }
    readThemeFromStorage(function (dark) { applyThemeEarly(dark); });
})();

window.addEventListener('load', async function() {
    var style;

    var manifest = chrome.runtime.getManifest();
    var verEl = document.getElementById('app-footer-ver');
    if (verEl && manifest && manifest.version) {
        verEl.innerText = 'v ' + manifest.version;
    }

    if (typeof initTheme === 'function') { initTheme(); }

    if (!isLogTabMode()) {
        var popupW = await getStorage('popupWidth');
        applyPopupDimensions(popupW || 400, 600);
        var widthSelect = document.getElementById('popup-width-select');
        if (widthSelect) {
            widthSelect.value = String(popupW || 400);
            widthSelect.addEventListener('change', async function () {
                var w = parseInt(this.value, 10) || 400;
                await setStorage('popupWidth', w);
                applyPopupDimensions(w, 600);
            });
        }
    }

    var btnLogTab = document.getElementById('btn-open-log-tab');
    if (btnLogTab) {
        btnLogTab.addEventListener('click', openLogInTab);
    }
    if (!(await getStorage('rmOnboardingDone'))) {
        var banner = document.getElementById('onboarding-banner');
        if (banner) { banner.classList.add('visible'); }
    }
    var dismissOb = document.getElementById('onboarding-dismiss');
    if (dismissOb) {
        dismissOb.addEventListener('click', async function () {
            await setStorage('rmOnboardingDone', true);
            var banner = document.getElementById('onboarding-banner');
            if (banner) { banner.classList.remove('visible'); }
        });
    }
    var emptyTest = document.getElementById('empty-open-test');
    if (emptyTest) {
        emptyTest.addEventListener('click', function () {
            chrome.tabs.create({ url: chrome.runtime.getURL('test-site/index.html') });
        });
    }
    var emptyRm = document.getElementById('empty-open-rm');
    if (emptyRm) {
        emptyRm.addEventListener('click', function () {
            chrome.tabs.create({ url: chrome.runtime.getURL('rm.html') });
        });
    }

    if (!(await getStorage('useDefaultScrollbarInLog'))) {
        style = document.createElement('style');
        style.setAttribute('type', 'text/css');
        style.innerText = [
            '::-webkit-scrollbar { width: 4px; border-left: solid 1px #F0F0F0; }',
            '::-webkit-scrollbar-button { height: 0; }',
            '::-webkit-scrollbar-thumb { border: solid 1px #BBB; border-right: none;',
            '  background: #F0F0F0; -webkit-box-shadow: inset 1px 0 3px #AAA; }'
        ].join('\n');
        document.head.appendChild(style);
    }

    document.querySelectorAll('.tab-btn').forEach(function(btn) {
        btn.addEventListener('click', function() { showPanel(btn.dataset.panel); });
    });

    $('pause-btn').addEventListener('click', function() {
        if ($tid === null) { return; }
        chrome.runtime.sendMessage({ action: 'togglePause', tabId: $tid }, function(result) {
            if (chrome.runtime.lastError) { return; }
            updatePauseBtn(result.paused);
        });
    });

    document.querySelectorAll('.qf-btn').forEach(function(btn) {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.qf-btn').forEach(function(b) { b.classList.remove('active'); });
            btn.classList.add('active');
            $('filter').value = btn.dataset.filter;
            showPanel('log');
            if (showForms) { showForms(); }
        });
    });

    document.querySelectorAll('th[data-sort-col]').forEach(function(th) {
        th.addEventListener('click', function() {
            var col = th.dataset.sortCol;
            if ($sort.col === col) {
                if ($sort.dir === 1) { $sort.dir = -1; }
                else { $sort.col = null; $sort.dir = 1; }
            } else {
                $sort.col = col;
                $sort.dir = 1;
            }
            if (showForms) { showForms(); }
        });
    });

    $('btn-open-rm').addEventListener('click', function() {
        chrome.tabs.create({ url: chrome.runtime.getURL('rm.html') });
    });

    $('btn-clear-cache').addEventListener('click', function() {
        var btn = $('btn-clear-cache');
        btn.disabled = true;
        chrome.runtime.sendMessage({ action: 'clearOrphanedSessions' }, function(result) {
            if (chrome.runtime.lastError || !result) {
                btn.innerText = '\u274C Error';
            } else if (result.removed === 0) {
                btn.innerText = '\u2714 No orphans found';
            } else {
                btn.innerText = '\u2714 Removed ' + result.removed + ' orphan' + (result.removed > 1 ? 's' : '');
            }
            setTimeout(function() {
                btn.innerText = '\uD83E\uDDF9 Clear Orphaned Cache';
                btn.disabled = false;
            }, 2500);
        });
    });

    document.getElementById('bulk-all').addEventListener('change', function() {
        $bulkMode = true;
        document.getElementById('bulk-bar').classList.add('visible');
        if (this.checked) {
            document.querySelectorAll('#forms tr:not(.detail-row)').forEach(function(r) {
                r.classList.add('row-sel');
            });
        } else {
            document.querySelectorAll('tr.row-sel').forEach(function(r) { r.classList.remove('row-sel'); });
            $bulkMode = false;
            document.getElementById('bulk-bar').classList.remove('visible');
        }
        updateBulkBar();
    });

    document.getElementById('bulk-cancel').addEventListener('click', function() { toggleBulkMode(false); });

    document.getElementById('bulk-delete').addEventListener('click', function() {
        var sel = new Set();
        document.querySelectorAll('tr.row-sel').forEach(function(r) {
            var id = parseInt(r.dataset.formId);
            if (!isNaN(id)) { sel.add(id); }
        });
        $db.forms = ($db.forms || []).filter(function(f) { return !sel.has(f._id); });
        chrome.runtime.sendMessage({ action: 'setForms', tabId: $tid, forms: $db.forms }, function() { if (chrome.runtime.lastError) {} });
        updateStats($db.forms);
        toggleBulkMode(false);
        if (showForms) { showForms(); }
    });

    document.getElementById('bulk-compare').addEventListener('click', function() {
        tryCompareSelected();
    });

    document.getElementById('bulk-export').addEventListener('click', function() {
        var selected = getFormsForExport('selected');
        if (!selected.length) { return; }
        var blob = new Blob([JSON.stringify(selected, null, 2)], { type: 'application/json' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = 'selected-requests-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(a.href);
    });

    var replayMode = document.getElementById('replay-auth-mode');
    var replayCustom = document.getElementById('replay-custom-header');
    if (replayMode && replayCustom) {
        replayMode.addEventListener('change', function() {
            replayCustom.style.display = replayMode.value === 'custom' ? 'block' : 'none';
        });
    }
    var replayConfirm = document.getElementById('replay-confirm');
    if (replayConfirm) { replayConfirm.addEventListener('click', confirmReplay); }
    var replayCancel = document.getElementById('replay-cancel');
    if (replayCancel) { replayCancel.addEventListener('click', closeReplayModal); }
    var replayClose = document.getElementById('replay-modal-close');
    if (replayClose) { replayClose.addEventListener('click', closeReplayModal); }
    var diffClose = document.getElementById('diff-modal-close');
    if (diffClose) { diffClose.addEventListener('click', closeDiffModal); }
    var diffModal = document.getElementById('diff-modal');
    if (diffModal) {
        diffModal.addEventListener('click', function(e) {
            if (e.target === diffModal) { closeDiffModal(); }
        });
    }
    var replayModal = document.getElementById('replay-modal');
    if (replayModal) {
        replayModal.addEventListener('click', function(e) {
            if (e.target === replayModal) { closeReplayModal(); }
        });
    }

    var _blacklist = [];

    chrome.storage.local.get('filterPresets', function(r) {
        _presets = r.filterPresets || [];
        renderPresets();
    });

    function saveBlacklist(list) {
        chrome.storage.local.set({ blacklist: list });
        chrome.runtime.sendMessage({ action: 'updateBlacklist', blacklist: list }).catch(function(){});
    }

    function blacklistToText(list) {
        return list.map(function(e) {
            var line = (e.includeSubdomains ? '*.' : '') + e.hostname + (e.path || '');
            return e.exclude ? '#' + line : line;
        }).join('\n');
    }

    function textToBlacklist(text) {
        var seen = {};
        var result = [];
        text.split('\n').forEach(function(line) {
            var trimmed = line.trim();
            if (!trimmed) { return; }
            var exclude = trimmed.startsWith('#');
            if (exclude) { trimmed = trimmed.slice(1).trim(); }
            if (!trimmed) { return; }
            trimmed = trimmed.toLowerCase().replace(/^https?:\/\//, '');
            var slashIdx = trimmed.indexOf('/');
            var hostname, path;
            if (slashIdx === -1) {
                hostname = trimmed;
                path = '';
            } else {
                hostname = trimmed.slice(0, slashIdx);
                path = trimmed.slice(slashIdx);
            }
            var includeSubdomains = hostname.startsWith('*.');
            if (includeSubdomains) { hostname = hostname.slice(2); }
            if (!hostname) { return; }
            var key = (exclude ? '#' : '') + (includeSubdomains ? '*.' : '') + hostname + path;
            if (seen[key]) { return; }
            seen[key] = true;
            result.push({ hostname: hostname, path: path, includeSubdomains: includeSubdomains, exclude: exclude });
        });
        return result;
    }

    function updateBlacklistBadge(list) {
        var count  = document.getElementById('blacklist-count');
        var count2 = document.getElementById('blacklist-count2');
        var bar    = document.getElementById('blacklist-bar');
        var barCnt = document.getElementById('blacklist-bar-count');
        var blocked = list.filter(function(e) { return !e.exclude; }).length;
        if (blocked > 0) {
            count.innerText  = blocked;
            count.classList.add('active');
            count2.innerText = blocked;
            count2.classList.add('active');
            barCnt.innerText = blocked;
            bar.style.display = '';
        } else {
            count.classList.remove('active');
            count2.classList.remove('active');
            bar.style.display = 'none';
        }
    }

    chrome.storage.local.get('blacklist', function(r) {
        _blacklist = r.blacklist || [];
        updateBlacklistBadge(_blacklist);
    });

    chrome.storage.onChanged.addListener(function(changes) {
        if (changes.blacklist) {
            _blacklist = changes.blacklist.newValue || [];
            updateBlacklistBadge(_blacklist);
        }
    });

    var modal = document.getElementById('blacklist-modal');

    document.getElementById('btn-blacklist-edit').addEventListener('click', function() {
        document.getElementById('blacklist-textarea').value = blacklistToText(_blacklist);
        modal.classList.add('open');
        document.getElementById('blacklist-textarea').focus();
    });

    function closeModal() { modal.classList.remove('open'); }

    document.getElementById('blacklist-cancel').addEventListener('click', closeModal);
    modal.addEventListener('click', function(e) {
        if (e.target === modal) { closeModal(); }
    });

    document.getElementById('blacklist-save').addEventListener('click', function() {
        _blacklist = textToBlacklist(document.getElementById('blacklist-textarea').value);
        saveBlacklist(_blacklist);
        updateBlacklistBadge(_blacklist);
        closeModal();
    });

    document.getElementById('blacklist-textarea').addEventListener('keydown', function(e) {
        if (e.key === 'Escape') { closeModal(); }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            document.getElementById('blacklist-save').click();
        }
    });

    var _fileBlacklist = [];

    function saveFileBlacklist(list) {
        chrome.storage.local.set({ fileBlacklist: list });
        chrome.runtime.sendMessage({ action: 'updateFileBlacklist', fileBlacklist: list }).catch(function(){});
    }

    function fileBlacklistToText(list) {
        return list.join('\n');
    }

    function textToFileBlacklist(text) {
        var seen = {};
        var result = [];
        text.split('\n').forEach(function(line) {
            var ext = line.trim().toLowerCase().replace(/^\./, '');
            if (!ext || seen[ext]) { return; }
            seen[ext] = true;
            result.push(ext);
        });
        return result;
    }

    function renderFileBlacklistChips(list) {
        var chips = document.getElementById('file-blacklist-chips');
        chips.innerHTML = '';
        list.forEach(function(ext) {
            var chip = document.createElement('span');
            chip.className = 'fbl-chip';
            chip.innerText = '.' + ext;
            var del = document.createElement('button');
            del.className = 'fbl-chip-del';
            del.innerText = '\u00d7';
            del.title = 'Remove';
            del.addEventListener('click', function() {
                _fileBlacklist = _fileBlacklist.filter(function(e) { return e !== ext; });
                document.getElementById('file-blacklist-textarea').value = fileBlacklistToText(_fileBlacklist);
                renderFileBlacklistChips(_fileBlacklist);
            });
            chip.appendChild(del);
            chips.appendChild(chip);
        });
    }

    function updateFileBlacklistBadge(list) {
        var count  = document.getElementById('file-blacklist-count');
        var count2 = document.getElementById('file-blacklist-count2');
        var bar    = document.getElementById('file-blacklist-bar');
        var barCnt = document.getElementById('file-blacklist-bar-count');
        if (list.length > 0) {
            count.innerText  = list.length;
            count.classList.add('active');
            count2.innerText = list.length;
            count2.classList.add('active');
            barCnt.innerText = list.length;
            bar.style.display = '';
        } else {
            count.classList.remove('active');
            count2.classList.remove('active');
            bar.style.display = 'none';
        }
    }

    chrome.storage.local.get('fileBlacklist', function(r) {
        _fileBlacklist = r.fileBlacklist || [];
        updateFileBlacklistBadge(_fileBlacklist);
    });
    chrome.storage.onChanged.addListener(function(changes) {
        if (changes.fileBlacklist) {
            _fileBlacklist = changes.fileBlacklist.newValue || [];
            updateFileBlacklistBadge(_fileBlacklist);
        }
    });

    var fileModal = document.getElementById('file-blacklist-modal');

    document.getElementById('btn-file-blacklist-edit').addEventListener('click', function() {
        document.getElementById('file-blacklist-textarea').value = fileBlacklistToText(_fileBlacklist);
        renderFileBlacklistChips(_fileBlacklist);
        fileModal.classList.add('open');
        document.getElementById('file-blacklist-textarea').focus();
    });

    function closeFileModal() { fileModal.classList.remove('open'); }

    document.getElementById('file-blacklist-cancel').addEventListener('click', closeFileModal);
    fileModal.addEventListener('click', function(e) {
        if (e.target === fileModal) { closeFileModal(); }
    });

    document.getElementById('file-blacklist-save').addEventListener('click', function() {
        _fileBlacklist = textToFileBlacklist(document.getElementById('file-blacklist-textarea').value);
        saveFileBlacklist(_fileBlacklist);
        updateFileBlacklistBadge(_fileBlacklist);
        closeFileModal();
    });

    document.getElementById('file-blacklist-textarea').addEventListener('keydown', function(e) {
        if (e.key === 'Escape') { closeFileModal(); }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            document.getElementById('file-blacklist-save').click();
        }
    });

    document.getElementById('file-blacklist-textarea').addEventListener('input', function() {
        var preview = textToFileBlacklist(this.value);
        renderFileBlacklistChips(preview);
    });

    function _popupMatchBLHostname(entry, hostname) {
        if (entry.includeSubdomains) {
            return hostname === entry.hostname || hostname.endsWith('.' + entry.hostname);
        }
        return hostname === entry.hostname;
    }

    function _popupMatchBLPath(entryPath, pathname) {
        if (!entryPath) { return true; }
        var ep = entryPath.startsWith('/') ? entryPath : '/' + entryPath;
        ep = ep.replace(/\/+$/, '') || '/';
        return pathname === ep || pathname.startsWith(ep + '/') || pathname.startsWith(ep + '?') || pathname.startsWith(ep + '#');
    }

    function _popupIsBlacklisted(url) {
        if (!_blacklist.length) { return false; }
        var parsed; try { parsed = new URL(url); } catch(e) { return false; }
        var hostname = parsed.hostname;
        var pathname = parsed.pathname || '/';
        var matched = _blacklist.some(function(entry) {
            return !entry.exclude && _popupMatchBLHostname(entry, hostname) && _popupMatchBLPath(entry.path, pathname);
        });
        if (!matched) { return false; }
        var excluded = _blacklist.some(function(entry) {
            return entry.exclude && _popupMatchBLHostname(entry, hostname) && _popupMatchBLPath(entry.path, pathname);
        });
        return !excluded;
    }

    function _popupIsFileBlacklisted(url) {
        if (!_fileBlacklist.length) { return false; }
        try {
            var pathname = new URL(url).pathname;
            var last = pathname.substring(pathname.lastIndexOf('/') + 1);
            var dot = last.lastIndexOf('.');
            if (dot === -1) { return false; }
            var ext = last.substring(dot + 1).toLowerCase();
            return _fileBlacklist.indexOf(ext) !== -1;
        } catch(e) { return false; }
    }

    $('btn-export').addEventListener('click', exportJSON);
    $('btn-export-har').addEventListener('click', exportHAR);
    $('btn-export-postman').addEventListener('click', exportPostman);
    $('btn-export-csv').addEventListener('click', exportCSV);

    document.getElementById('ctx-add-blacklist').addEventListener('click', function() {
        document.getElementById('ctx-menu').style.display = 'none';
        if (!_ctxForm || !_ctxForm.url) { return; }
        var parsed; try { parsed = new URL(_ctxForm.url); } catch(e) { return; }
        var hostname = parsed.hostname;
        var already = _blacklist.some(function(e) { return !e.exclude && e.hostname === hostname && !e.path; });
        if (!already) {
            _blacklist = _blacklist.concat([{ hostname: hostname, path: '', includeSubdomains: false, exclude: false }]);
            saveBlacklist(_blacklist);
            updateBlacklistBadge(_blacklist);
        }
    });
    document.getElementById('ctx-copy-url').addEventListener('click', function() {
        document.getElementById('ctx-menu').style.display = 'none';
        if (_ctxForm && _ctxForm.url) { navigator.clipboard.writeText(_ctxForm.url).catch(function(){}); }
    });
    document.getElementById('ctx-copy-curl').addEventListener('click', function() {
        document.getElementById('ctx-menu').style.display = 'none';
        if (_ctxForm) { navigator.clipboard.writeText(toCurl(_ctxForm)).catch(function(){}); }
    });
    document.getElementById('ctx-replay').addEventListener('click', function() {
        document.getElementById('ctx-menu').style.display = 'none';
        if (_ctxForm) { openReplayModal(_ctxForm); }
    });
    document.getElementById('ctx-compare').addEventListener('click', function() {
        document.getElementById('ctx-menu').style.display = 'none';
        if (!_ctxForm) { return; }
        var sel = getSelectedForms();
        if (sel.length === 1) {
            showDiffModal(sel[0], _ctxForm);
        } else if (sel.length === 2) {
            showDiffModal(sel[0], sel[1]);
        } else {
            window.alert('Select one other request (bulk select), or select exactly two rows, then use Compare.');
        }
    });
    document.addEventListener('click', function() {
        document.getElementById('ctx-menu').style.display = 'none';
    });

    $('btn-import').addEventListener('click', function() {
        document.getElementById('import-file').click();
    });
    document.getElementById('import-file').addEventListener('change', function() {
        importJSONFile(this.files[0]);
        this.value = '';
    });

    $('btn-import-har').addEventListener('click', function() {
        document.getElementById('import-har-file').click();
    });
    document.getElementById('import-har-file').addEventListener('change', function() {
        importHARFile(this.files[0]);
        this.value = '';
    });

    document.addEventListener('keydown', function(e) {
        if (e.ctrlKey && !e.shiftKey && (e.key === 'l' || e.key === 'L')) {
            e.preventDefault();
            showPanel('log');
            $('filter').focus();
            $('filter').select();
            return;
        }
        if (e.ctrlKey && e.shiftKey && (e.key === 'x' || e.key === 'X')) {
            e.preventDefault();
            $('clear').click();
            return;
        }
        if (e.key === 'Escape') {
            var dm = document.getElementById('diff-modal');
            var rm = document.getElementById('replay-modal');
            if (dm && !dm.hidden) { closeDiffModal(); return; }
            if (rm && !rm.hidden) { closeReplayModal(); return; }
            $('filter').blur();
            return;
        }
        if (e.key === 'Enter' && document.activeElement === $('filter')) {
            var firstRow = Array.from($('forms').querySelectorAll('tr')).find(function(tr) {
                return tr.style.display !== 'none';
            });
            if (firstRow) { firstRow.click(); }
        }
    });

    getMonitoredTabId(function(tid) {
        $tid = tid;
        updateMonitoredTabHint($tid);
        if ($tid == null) {
            $db.forms = [];
            updateStats($db.forms);
            updateEmptyState(true, false);
            return;
        }

        chrome.runtime.sendMessage({ action: 'getTabData', tabId: $tid }, function(datas) {
            if (chrome.runtime.lastError) { return; }

            $db.forms    = (datas[$tid] || {}).forms;
            $db.noScripts = (datas[$tid] || {}).noScripts;

            $('filter').value = $db.filter || '';

            if ($db.noScripts) { $('noScripts').style.display = 'block'; }

            updateStats($db.forms);
            updatePauseBtn(!!(datas[$tid] || {}).paused);

            showForms = function() {
                var filterVal = $('filter').value;
                $db.filter = filterVal;

                document.querySelectorAll('.qf-btn').forEach(function(b) {
                    b.classList.toggle('active', b.dataset.filter === filterVal);
                });

                $('forms').innerHTML = '';

                ($db.forms || []).forEach(function(form, i) {
                    if (form._id === undefined) { form._id = i; }
                });

                var filtered = ($db.forms || []).filter(matchesWithFilter);

                if ($sort.col) {
                    filtered = filtered.slice().sort(function(a, b) {
                        var va = (a[$sort.col] || '').toString().toLowerCase();
                        var vb = (b[$sort.col] || '').toString().toLowerCase();
                        if ($sort.col === 'status') {
                            va = a.status !== null && a.status !== undefined ? a.status : -1;
                            vb = b.status !== null && b.status !== undefined ? b.status : -1;
                        } else if ($sort.col === 'ts' || $sort.col === 'size' || $sort.col === 'duration') {
                            va = a[$sort.col] || 0;
                            vb = b[$sort.col] || 0;
                        }
                        if (va < vb) { return -$sort.dir; }
                        if (va > vb) { return $sort.dir; }
                        return 0;
                    });
                }

                var pinned = filtered.filter(function(f) { return f._pinned; });
                var normal = filtered.filter(function(f) { return !f._pinned; });
                var ordered = pinned.concat(normal);

                ordered.forEach(function(form) {
                    addForm(form);
                });

                updateEmptyState(ordered.length === 0, !!filterVal);
                var tableEl = $('forms').closest('table');
                if (tableEl) {
                    tableEl.style.display = ordered.length ? '' : 'none';
                }

                document.querySelectorAll('th[data-sort-col]').forEach(function(th) {
                    var col = th.dataset.sortCol;
                    th.dataset.sortDir = ($sort.col === col) ? ($sort.dir === 1 ? 'asc' : 'desc') : '';
                });

                var _visible = filtered.length;
                $('clear').innerText = filterVal
                    ? 'Clear Filtered (' + _visible + ')'
                    : 'Clear (' + ($db.forms || []).length + ')';

                setTimeout(function() {
                    $('scroller').scrollTop = $('scroller').scrollHeight;
                }, 0);
            };

            showForms();

            $('filter').addEventListener('keyup', function() { showForms(); renderPresets(); });
            $('filter').addEventListener('paste', function() { showForms(); renderPresets(); });
            $('filter').addEventListener('click', function() { showForms(); renderPresets(); });

            applyLogDetachedUI();

            chrome.runtime.onMessage.addListener(function(msg, sender) {
                if (!msg || typeof msg === 'string') { return; }
                if (msg.action === 'logPopupStateChanged' && msg.tabId === $tid) {
                    applyLogDetachedUI();
                    return;
                }
                if (msg.action === 'formUpdated' && msg.tabId === $tid) {
                    var target = ($db.forms || []).find(function(f) { return f._id === msg.formId; });
                    if (target && msg.patch) {
                        Object.assign(target, msg.patch);
                        showForms();
                    }
                    return;
                }
                if (msg.anu && sender.tab && sender.tab.id === $tid) {
                    if ($paused) { return; }
                    if (_popupIsBlacklisted(msg.url) || _popupIsFileBlacklisted(msg.url)) { return; }
                    if (!$db.forms) { $db.forms = []; }
                    if (msg._id === undefined) { msg._id = $db.forms.length; }
                    $db.forms.push(msg);
                    updateStats($db.forms);
                    showForms();
                }
            });

            setInterval(function() {
                if (document.getElementById('panel-log').style.display === 'none') { return; }
                document.querySelectorAll('td.td-time').forEach(function(td) {
                    var row = td.parentElement;
                    var fid = row && row.dataset.formId;
                    if (fid === undefined) { return; }
                    var f = ($db.forms || []).find(function(x) { return String(x._id) === String(fid); });
                    if (f && f.ts) {
                        td.innerText = formatRelative(f.ts);
                        td.title = formatTs(f.ts);
                    }
                });
            }, 10000);

            $('clear').addEventListener('click', function() {
                if ($('filter').value) {
                    $db.forms = ($db.forms || []).filter(function(form) { return !matchesWithFilter(form); });
                    chrome.runtime.sendMessage({ action: 'setForms', tabId: $tid, forms: $db.forms }, function() {
                        if (chrome.runtime.lastError) {}
                    });
                } else {
                    $db.forms = [];
                    chrome.runtime.sendMessage({ action: 'clearForms', tabId: $tid }, function() {
                        if (chrome.runtime.lastError) {}
                    });
                }
                updateStats($db.forms);
                showForms();
            });
        });
    });
});
