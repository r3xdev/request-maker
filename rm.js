var ui;

(function () {

	var widgets = [],
		onReadyFunctions = [],

		filter = function (array, filter) {
			var i, result = [];
			for (i = 0; i < array.length; i++) {
				if (filter(array[i], i)) {
					result.push(array[i]);
				}
			}
			return result;
		},

		widgetify = function (element) {
			var widget;

			widget = filter(widgets, function (widget) {
				if (widget.__proto__.isSameNode(element)) {
					return true;
				} else {
					return false;
				}
			})[0];

			if (typeof widget == 'undefined') {
				widget = new Widget(element);
				widgets.push(widget);
			}

			return widget;
		},

		sortChildren = function () {
			var i, children = filter(this.childNodes, function (node) {
				return node.nodeType == 1 ? true : false;
			});

			for (i = 0; i < arguments.length; i++) {
				this.appendChild(children[arguments[i]]);
			}
		},

		Widget = function (element) {
			if (!element) {
				this.__proto__ = null;
				this.getWidgets = function () { return []; };
				return;
			}

			this.__proto__ = element;

			this.getWidgets = function (name) {
				var i, widgets = [],

					elements = filter(this.__proto__.getElementsByTagName('*'), function (element) {
						return element.dataset['widget'] == name || (name == '*' && element.dataset['widget']) ? true : false;
					});

				for (i = 0; i < elements.length; i++) {
					widgets.push(widgetify(elements[i]));
				}

				return widgets;
			};

			if (!(this instanceof HTMLElement)) {
				return;
			}

			this.flags = (this.__proto__.dataset['flags'] || '') && this.__proto__.dataset['flags'].split(' ');

			switch (this.__proto__.dataset['widget']) {
				case 'notebook':
					Notebook.apply(this);
					break;
				case 'table':
					Table.apply(this);
					break;
				case 'sourceviewer':
					SourceViewer.apply(this);
					break;
				case 'split':
					Split.apply(this);
					break;
			}
		},

		Notebook = function () {
			var i, that = this;

			this.tabs = filter(this.__proto__.childNodes, function (node) {
				return node.nodeType == 1 ? true : false;
			});

			this.nav = widgetify(document.createElement('nav'));

			this.__proto__.insertBefore(this.nav.__proto__, this.__proto__.firstChild);

			for (i = 0; i < this.tabs.length; i++) {
				this.tabs[i] = widgetify(this.tabs[i]);

				this.tabs[i].button = widgetify(document.createElement('button'));
				this.tabs[i].button.__proto__.setAttribute('type', 'button');
				this.tabs[i].button.__proto__.innerText = this.tabs[i].__proto__.dataset['title'];
				if (filter(this.tabs[i].flags, function (flag) { return flag.toUpperCase() == 'DISABLED' }).length) {
					this.tabs[i].button.__proto__.setAttribute('disabled', 'disabled');
				}

				this.nav.__proto__.appendChild(this.tabs[i].button.__proto__);

				this.tabs[i].button.__proto__.addEventListener('click', (function (i) {
					return function () {
						var j;

						for (j = 0; j < that.tabs.length; j++) {
							if (j == i) {
								that.tabs[j].__proto__.style.display = 'block';
								that.tabs[j].button.__proto__.dataset['selected'] = 'yes';
							} else {
								that.tabs[j].__proto__.style.display = 'none';
								that.tabs[j].button.__proto__.dataset['selected'] = 'no';
							}
						}
					}
				})(i));
			}

			this.tabs[0].button.__proto__.click();

			this.showTab = function (i) {
				this.tabs[i].button.__proto__.click();
			};

			this.enableTab = function (i) {
				this.tabs[i].flags = filter(this.tabs[i].flags, function (flag) { return flag.toLowerCase() != 'disabled' });
				this.tabs[i].__proto__.dataset['flags'] = this.tabs[i].flags.join(' ');
				this.tabs[i].button.__proto__.removeAttribute('disabled');
			};

			this.disableTab = function (i) {
				if (filter(this.tabs[i].flags, function (flag) { return flag.toLowerCase() == 'disabled' }).length) {
					return;
				}
				this.tabs[i].flags.push('disabled');
				this.tabs[i].__proto__.dataset['flags'] = this.tabs[i].flags.join(' ');
				this.tabs[i].button.__proto__.setAttribute('disabled', 'disabled');
			};
		},

		Table = function () {
			var i, headers, that = this;

			this.head = filter(this.__proto__.childNodes, function (node) {
				return node.dataset && node.dataset['widget'] == 'table-head' ? true : false;
			})[0];
			if (typeof this.head == 'undefined') {
				return;
			}
			headers = filter(this.head.childNodes, function (node) {
				return node.nodeType == 1 ? true : false;
			});
			this.body = filter(this.__proto__.childNodes, function (node) {
				return node.dataset && node.dataset['widget'] == 'table-body' ? true : false;
			})[0];
			if (typeof this.body == 'undefined') {
				return;
			}

			for (i = 0; i < headers.length; i++) {
				headers[i].addEventListener('click', (function (column) {
					return function () {
						var i, sorter = [], rows = filter(that.body.childNodes, function (node) {
							return node.nodeType == 1 ? true : false;
						});

						for (i = 0; i < headers.length; i++) {
							headers[i].dataset['sort'] = 'none';
						}

						for (i = 0; i < rows.length; i++) {
							var cells = filter(rows[i].childNodes, function (node) {
								return node.nodeType == 1 ? true : false;
							});
							sorter.push([cells[column].innerText, i]);
						}

						if (sorter.toString() == sorter.sort().toString()) {
							sorter.reverse();
							headers[column].dataset['sort'] = 'desc';
						} else {
							headers[column].dataset['sort'] = 'asc';
						}

						for (i = 0; i < sorter.length; i++) {
							sorter[i] = sorter[i][1];
						}

						sortChildren.apply(that.body, sorter);
					}
				})(i));
			}
		},

		Split = function () {
			var first, second, handle, dragging = false;

			first = filter(this.__proto__.childNodes, function (node) {
				return node.nodeType == 1;
			});
			second = first[1];
			first = first[0];

			first.style.height = '50%';
			second.style.height = '50%';

			handle = document.createElement('div');
			this.__proto__.insertBefore(handle, second);
			handle.addEventListener('mousedown', function () {
				dragging = true;
			});
			window.addEventListener('mousemove', function (event) {
				var h, element;

				if (dragging) {
					h = event.clientY;
					element = first;
					while (element.offsetParent) {
						h -= element.offsetTop;
						element = element.offsetParent;
					}

					h = 100 * (h / first.parentNode.clientHeight);

					if (h < 0) {
						h = 0;
					} else if (h > 100) {
						h = 100;
					}

					first.style.height = h + '%';
					second.style.height = 100 - h + '%';
				}
			}, true);
			window.addEventListener('mouseup', function () {
				dragging = false;
			}, true);
		};

	ui = function (w) {
		var el = w instanceof HTMLElement ? w : document.getElementById(w);
		if (!el) {
			return null;
		}
		return widgetify(el);
	};

	ui.onReady = function (f) {
		onReadyFunctions.push(f);
	};

	window.addEventListener('DOMContentLoaded', function () {
		var i;

		widgetify(document).getWidgets('*');
		for (i = 0; i < onReadyFunctions.length; i++) {
			onReadyFunctions[i]();
		}
	});

})();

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

readThemeFromStorage(function (dark) { applyThemeEarly(dark); });

var _envVars = {};
var _parseQueryRetries = 0;
var _rmCoreBound = false;
var _rmStorageBootstrapped = false;
var _capturedHeaders = null;
var _sourceTabId = null;

function rmEl(id) {
    return document.getElementById(id);
}

function xhrProgressBar() {
    var root = rmEl('XHRStatus');
    return root ? root.firstElementChild : null;
}

function setXhrProgress(width, transition) {
    var bar = xhrProgressBar();
    if (!bar) { return; }
    if (transition !== undefined) {
        bar.style.webkitTransition = transition;
    }
    if (width !== undefined) {
        bar.style.width = width;
    }
}

function setCaptureNotice(text) {
    var notice = rmEl('capture-notice');
    if (notice) { notice.innerText = text || ''; }
}

function markUrlError(on) {
    var urlEl = rmEl('url');
    if (urlEl) { urlEl.style.backgroundColor = on ? '#FDD' : ''; }
}

function pushFormHistory(form) {
    try {
        var enc = encodeStateParam(form);
        if (enc.length < 7500) {
            history.pushState(null, null, '?' + enc);
        } else {
            history.pushState(null, null, '?session=1');
            chrome.storage.session.set({ rmPendingForm: form });
        }
    } catch (e) {}
}

function rmOn(id, event, handler, options) {
    var el = rmEl(id);
    if (el) {
        el.addEventListener(event, handler, options);
    }
    return el;
}

function whenRmDomReady(fn) {
    var headersTable = rmEl('requestheaders') ? ui('requestheaders') : null;
    var dataTable = rmEl('requestdata') ? ui('requestdata') : null;
    if (rmEl('url') && rmEl('request') && rmEl('tabs') && rmEl('method') &&
            headersTable && headersTable.body && dataTable && dataTable.body) {
        fn();
        return;
    }
    requestAnimationFrame(function() { whenRmDomReady(fn); });
}

function rmMethodText() {
    var el = rmEl('method');
    return el ? (el.innerText || el.textContent || 'GET').trim() : 'GET';
}

function rmSetMethodText(text) {
    var el = rmEl('method');
    if (el) { el.innerText = text; }
}

function applyHideTabsState(hidden) {
    var hiderEl = rmEl('hider');
    if (hidden) {
        document.body.style.left = '-130px';
        if (hiderEl) { hiderEl.style.height = '100%'; }
    } else {
        document.body.style.left = '';
        if (hiderEl) { hiderEl.style.height = ''; }
    }
}

function applyEnvVars(str) {
    if (!str || !Object.keys(_envVars).length) { return str; }
    return str.replace(/\{\{([^}]+)\}\}/g, function(m, name) {
        var v = _envVars[name.trim()];
        return v !== undefined ? v : m;
    });
}

function renderEnvVars() {
    var list = document.getElementById('env-var-list');
    if (!list) { return; }
    list.innerHTML = '';
    Object.keys(_envVars).forEach(function(name) {
        var row = document.createElement('div');
        row.className = 'env-var-row';
        var nm = document.createElement('span'); nm.className = 'env-var-name'; nm.innerText = '{{' + name + '}}'; nm.title = name;
        var eq = document.createElement('span'); eq.className = 'env-var-eq'; eq.innerText = ' = ';
        var vl = document.createElement('span'); vl.className = 'env-var-val'; vl.innerText = _envVars[name]; vl.title = _envVars[name];
        var dl = document.createElement('button'); dl.type = 'button'; dl.className = 'env-var-del'; dl.innerHTML = '&times;';
        dl.addEventListener('click', (function(n) { return function() {
            delete _envVars[n];
            setStorage('envVars', _envVars);
            renderEnvVars();
        }; })(name));
        row.appendChild(nm); row.appendChild(eq); row.appendChild(vl); row.appendChild(dl);
        list.appendChild(row);
    });
}

async function loadEnvVars() {
    _envVars = (await getStorage('envVars')) || {};
    renderEnvVars();
}

var _bookmarks = [];

function renderBookmarks() {
    var sel = document.getElementById('bookmark-select');
    if (!sel) { return; }
    var cur = sel.value;
    sel.innerHTML = '<option value="">\u2014 Load bookmark \u2014</option>';
    _bookmarks.forEach(function(bm, i) {
        var opt = document.createElement('option');
        opt.value = i;
        opt.innerText = bm.name;
        sel.appendChild(opt);
    });
    sel.value = cur;
}

async function loadBookmarks() {
    _bookmarks = (await getStorage('bookmarks')) || [];
    renderBookmarks();
}

var _rawResponseText = '';
var _rawResponseCt = '';
var _lastResponseData = null;
var _lastDocumentBaseUrl = '';

function hlEsc(s) {
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function highlightJsonLine(line) {
    var out = '';
    var i = 0;
    while (i < line.length) {
        var ch = line[i];
        if (/\s/.test(ch)) {
            out += ch;
            i++;
            continue;
        }
        if (ch === '"' || ch === "'") {
            var q = ch;
            var j = i + 1;
            var s = q;
            while (j < line.length) {
                if (line[j] === '\\') {
                    s += line[j] + (line[j + 1] || '');
                    j += 2;
                    continue;
                }
                s += line[j];
                if (line[j] === q) { j++; break; }
                j++;
            }
            out += '<span class="hl-str">' + hlEsc(s) + '</span>';
            i = j;
            continue;
        }
        if (/[-\d]/.test(ch)) {
            var num = '';
            while (i < line.length && /[-+.\deE0-9]/.test(line[i])) { num += line[i]; i++; }
            out += '<span class="hl-num">' + hlEsc(num) + '</span>';
            continue;
        }
        if (line.slice(i, i + 4) === 'true') {
            out += '<span class="hl-bool">true</span>'; i += 4; continue;
        }
        if (line.slice(i, i + 5) === 'false') {
            out += '<span class="hl-bool">false</span>'; i += 5; continue;
        }
        if (line.slice(i, i + 4) === 'null') {
            out += '<span class="hl-null">null</span>'; i += 4; continue;
        }
        out += hlEsc(ch);
        i++;
    }
    return out;
}

function highlightHtmlLine(line) {
    var esc = hlEsc(line);
    return esc.replace(/(&lt;)(\/?)([\w:-]+)([^&]*?)(&gt;)/g, function (_, o, slash, tag, rest, c) {
        var attrs = rest.replace(/([\w:-]+)(=)(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, function (_m, name, eq, val) {
            return '<span class="hl-attr">' + name + '</span>' + eq + '<span class="hl-str">' + val + '</span>';
        });
        return '<span class="hl-punct">' + o + '</span><span class="hl-tag">' + slash + tag + '</span>' + attrs + '<span class="hl-punct">' + c + '</span>';
    });
}

function detectHighlightLang(text, contentType, activeBtnId) {
    if (activeBtnId === 'resp-json-btn') { return 'json'; }
    if (contentType && contentType.indexOf('json') > -1 && activeBtnId !== 'resp-raw-btn') { return 'json'; }
    if (contentType && (contentType.indexOf('html') > -1 || contentType.indexOf('xml') > -1)) { return 'html'; }
    var t = (text || '').trim();
    if (activeBtnId === 'resp-json-btn' || ((t.charAt(0) === '{' || t.charAt(0) === '[') && activeBtnId !== 'resp-raw-btn')) {
        return 'json';
    }
    if (t.charAt(0) === '<') { return 'html'; }
    return 'plain';
}

function _respLineHtml(innerHtml) {
    return '<span><span class="resp-line-code">' + innerHtml + '</span></span>';
}

function setPreHighlighted(pre, text, lang) {
    if (!pre) { return; }
    var lines = String(text).split('\n');
    if (lang === 'json') {
        pre.innerHTML = lines.map(function (line) {
            return _respLineHtml(highlightJsonLine(line));
        }).join('');
    } else if (lang === 'html') {
        pre.innerHTML = lines.map(function (line) {
            return _respLineHtml(highlightHtmlLine(line));
        }).join('');
    } else {
        pre.innerHTML = lines.map(function (line) {
            return _respLineHtml(hlEsc(line));
        }).join('');
    }
}

function _activeRespBtnId() {
    var active = document.querySelector('.resp-btn.active');
    return active ? active.id : 'resp-raw-btn';
}

function _setPreLines(pre, text, lang) {
    if (!pre) { return; }
    if (lang && lang !== 'plain') {
        setPreHighlighted(pre, text, lang);
        return;
    }
    pre.innerHTML = text.split('\n').map(function (line) {
        return _respLineHtml(hlEsc(line));
    }).join('');
}
var _currentWsUrl = null;
var _currentWsTabId = null;
var _rmWs = null;
var _savedHttpMethod = null;

function beautifyJsonText(text) {
    if (text == null || text === undefined) { return ''; }
    var s = String(text).replace(/^\uFEFF/, '').trim();
    if (!s) { return s; }
    if (s.charAt(0) !== '{' && s.charAt(0) !== '[') {
        var extracted = s.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
        if (extracted) { s = extracted[1].trim(); }
    }
    try {
        return JSON.stringify(JSON.parse(s), null, 2);
    } catch (e) {
        return String(text);
    }
}

function _looksLikeJson(text) {
    var t = String(text || '').replace(/^\uFEFF/, '').trim();
    return t.charAt(0) === '{' || t.charAt(0) === '[';
}

function _responseViewModeFromCt(ct) {
    var c = (ct || '').toLowerCase();
    if (c.indexOf('json') > -1) { return 'json'; }
    if (c.indexOf('x-www-form-urlencoded') > -1) { return 'decode'; }
    return 'raw';
}

function _textForResponseView(mode) {
    var raw = _rawResponseText != null ? String(_rawResponseText) : '';
    if (mode === 'json') {
        return beautifyJsonText(raw);
    }
    if (mode === 'decode') {
        try { return decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) { return raw; }
    }
    return raw;
}

function _btnIdForResponseView(mode) {
    if (mode === 'json') { return 'resp-json-btn'; }
    if (mode === 'decode') { return 'resp-decode-btn'; }
    return 'resp-raw-btn';
}

function _applyResponseView(mode) {
    var pre = document.getElementById('response-body-pre');
    if (!pre) { return; }
    var display = _textForResponseView(mode);
    var btnId = _btnIdForResponseView(mode);
    var lang = mode === 'json' ? 'json' : detectHighlightLang(display, _rawResponseCt, btnId);
    _setPreLines(pre, display, lang);
    document.querySelectorAll('.resp-btn').forEach(function (b) { b.classList.remove('active'); });
    var activeBtn = document.getElementById(btnId);
    if (activeBtn) { activeBtn.classList.add('active'); }
}

function _showResponseBody(text, ct) {
    _rawResponseText = text;
    _rawResponseCt = ct || '';
    var pre = document.getElementById('response-body-pre');
    var ctBadge = document.getElementById('resp-ct-badge');
    if (!pre) { return; }
    if (ctBadge) { ctBadge.innerText = _rawResponseCt.split(';')[0] || ''; }
    var mode = _responseViewModeFromCt(_rawResponseCt);
    if (mode === 'raw' && _looksLikeJson(text)) {
        mode = 'json';
    }
    _applyResponseView(mode);
    try { ui('tabs').enableTab(4); } catch (e) {}
}

function formatTs(ts) {
    var d = new Date(ts);
    return d.toLocaleTimeString('en-GB', { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0');
}

function _isWsUrl(url) {
    return /^wss?:\/\//i.test((url || '').trim());
}

function _appendWsFrame(method, data) {
    var framesList = document.getElementById('ws-frames-list');
    if (!framesList) { return; }
    var div = document.createElement('div');
    div.className = 'ws-frame';
    var dir = document.createElement('span');
    var ts  = document.createElement('span');
    var txt = document.createElement('span');
    dir.className = 'ws-frame-dir ' + (method === 'CONNECT' ? 'conn' : method === 'SEND' ? 'send' : 'recv');
    dir.innerText  = method === 'CONNECT' ? 'OPEN' : method === 'SEND' ? '\u2191 SEND' : '\u2193 RECV';
    ts.className   = 'ws-frame-ts';
    ts.innerText   = formatTs(Date.now());
    txt.className  = 'ws-frame-data';
    txt.innerText  = data || '';
    div.appendChild(dir);
    div.appendChild(ts);
    div.appendChild(txt);
    framesList.appendChild(div);
    framesList.scrollTop = framesList.scrollHeight;
}

function _updateWsUi() {
    var urlEl       = document.getElementById('url');
    var sendBtn     = document.getElementById('send-btn');
    var methodEl    = document.getElementById('method');
    var wsSendBtn   = document.getElementById('ws-send-btn');
    var copyCurlBtn = document.getElementById('copy-curl-btn');
    if (!sendBtn || !methodEl || !urlEl) { return; }
    var url = urlEl.value || '';
    if (_isWsUrl(url)) {
        if (!methodEl.dataset.wsMode) {
            _savedHttpMethod = methodEl.innerText;
        }
        methodEl.innerText    = 'WS';
        methodEl.dataset.wsMode = '1';
        if (copyCurlBtn) { copyCurlBtn.style.display = 'none'; }
        var isConnected = _rmWs && (_rmWs.readyState === WebSocket.OPEN || _rmWs.readyState === WebSocket.CONNECTING);
        sendBtn.disabled = false;
        if (isConnected) {
            sendBtn.innerText  = 'Disconnect';
            sendBtn.className  = 'ws-disconnect-btn';
        } else {
            sendBtn.innerText  = 'Connect';
            sendBtn.className  = 'ws-connect-btn';
        }
        if (wsSendBtn) { wsSendBtn.disabled = !(_rmWs && _rmWs.readyState === WebSocket.OPEN); }
    } else {
        if (methodEl.dataset.wsMode) {
            delete methodEl.dataset.wsMode;
            methodEl.innerText = _savedHttpMethod || 'GET';
        }
        if (copyCurlBtn) { copyCurlBtn.style.display = ''; }
        sendBtn.innerText  = 'Send';
        sendBtn.className  = '';
        sendBtn.disabled   = false;
        if (wsSendBtn) { wsSendBtn.disabled = true; }
    }
}

function _wsConnect() {
    var urlEl  = document.getElementById('url');
    var statEl = document.getElementById('HTTPStatusText');
    var url    = (urlEl ? urlEl.value : '').trim();
    if (!url || !_isWsUrl(url)) { return; }
    if (_rmWs) { try { _rmWs.close(); } catch(e) {} _rmWs = null; }
    _currentWsUrl   = url;
    _currentWsTabId = null;
    if (statEl) { statEl.innerText = 'Connecting…'; }
    if (urlEl)  { urlEl.style.backgroundColor = ''; }
    try { _rmWs = new WebSocket(url); } catch(e) {
        if (statEl) { statEl.innerText = 'WS Error: ' + e.message; }
        if (urlEl)  { urlEl.style.backgroundColor = '#FDD'; }
        return;
    }
    _updateWsUi();
    _rmWs.onopen = function() {
        if (statEl) { statEl.innerText = 'WS 101 Connected'; }
        if (urlEl)  { urlEl.style.backgroundColor = ''; }
        var framesList = document.getElementById('ws-frames-list');
        if (framesList) { framesList.innerHTML = ''; }
        _appendWsFrame('CONNECT', url);
        try { ui('tabs').enableTab(1); ui('tabs').showTab(1); } catch(e) {}
        _updateWsUi();
    };
    _rmWs.onmessage = function(e) {
        var data = e.data;
        if (data instanceof ArrayBuffer) { data = '[Binary, ' + data.byteLength + ' bytes]'; }
        else if (typeof Blob !== 'undefined' && data instanceof Blob) { data = '[Blob, ' + data.size + ' bytes]'; }
        _appendWsFrame('RECV', String(data));
    };
    _rmWs.onerror = function() {
        if (statEl) { statEl.innerText = 'WS Error'; }
        if (urlEl)  { urlEl.style.backgroundColor = '#FDD'; }
    };
    _rmWs.onclose = function(e) {
        _rmWs = null;
        if (statEl) { statEl.innerText = 'WS Closed (' + e.code + ')'; }
        _appendWsFrame('RECV', '[Connection closed — code: ' + e.code + (e.reason ? ', reason: ' + e.reason : '') + ']');
        _updateWsUi();
    };
}

function _wsDisconnect() {
    if (_rmWs) { try { _rmWs.close(1000, 'Manual disconnect'); } catch(e) {} }
}

function toCurl(form) {
    var i, lines = ['curl'];
    if (form.method && form.method.toUpperCase() !== 'GET') {
        lines.push('-X ' + form.method.toUpperCase());
    }
    for (i = 0; i < form.headers.length; i++) {
        lines.push("-H '" + form.headers[i][0].replace(/'/g, "'\\''")
            + ': ' + form.headers[i][1].replace(/'/g, "'\\''")
            + "'");
    }
    if (form.data && form.data.length) {
        var i, ct = '', body = '';
        for (i = 0; i < form.headers.length; i++) {
            if (form.headers[i][0].toLowerCase() === 'content-type') ct = form.headers[i][1];
        }
        if (ct.split(';')[0].toLowerCase() === 'application/x-www-form-urlencoded') {
            body = form.data.map(function(d) {
                return d instanceof Array ? encodeURIComponent(d[0]) + '=' + encodeURIComponent(d[1]) : d;
            }).join('&');
        } else {
            body = form.data.map(function(d) {
                return d instanceof Array ? d[0] + '=' + d[1] : d;
            }).join('&');
        }
        lines.push("--data-raw '" + body.replace(/'/g, "'\\''")
 + "'");
    }
    lines.push("'" + form.url.replace(/'/g, "'\\''")
 + "'");
    return lines.join(' ');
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

function headersForManualSend(headers) {
    return (headers || []).filter(function (h) {
        return h && h[0] && !isUnsafeRequestHeader(h[0]);
    });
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

function autoHeaderNames(headers) {
    return (headers || []).filter(function (h) {
        return h && h[0] && isUnsafeRequestHeader(h[0]);
    }).map(function (h) { return h[0]; });
}

function getForm() {
    var i, s, urlEl = rmEl('url');
    var rh = ui('requestheaders');
    var rd = ui('requestdata');
    if (!urlEl || !rh || !rh.body || !rd || !rd.body) {
        throw new Error('Request form is not ready');
    }
    var form = {
        'type': 'RM',
        'method': rmMethodText(),
        'url': urlEl.value,
        'headers': [],
        'data': []
    };

    for (i = 0; i < rh.body.childNodes.length; i++) {
        s = rh.body.childNodes[i].childNodes[0].innerText;
        if (isUnsafeRequestHeader(s)) {
            throw new Error('Unsafe request header');
        }
        form.headers.push([rh.body.childNodes[i].childNodes[0].innerText, rh.body.childNodes[i].childNodes[1].innerText]);
    }

    for (i = 0; i < rd.body.childNodes.length; i++) {
        if (rd.body.childNodes[i].childNodes[0].getAttribute('contenteditable') === null) {
            form.data.push(rd.body.childNodes[i].childNodes[1].innerText);
        } else {
            form.data.push([rd.body.childNodes[i].childNodes[0].innerText, rd.body.childNodes[i].childNodes[1].innerText]);
        }

    }

    form.url = applyEnvVars(form.url);
    form.headers = form.headers.map(function(h) { return [h[0], applyEnvVars(h[1])]; });

    return form;
}

function getEffectiveHeadersForSend(editedHeaders) {
    if (_capturedHeaders && _capturedHeaders.length) {
        return mergeHeaderLists(_capturedHeaders, editedHeaders || []);
    }
    return editedHeaders || [];
}

function buildFormForPageSend(editedForm) {
    return {
        method: editedForm.method,
        url: editedForm.url,
        headers: getEffectiveHeadersForSend(editedForm.headers),
        data: editedForm.data
    };
}

async function _applyHttpResponse(form, status, statusText, responseText, contentType) {
    var doctype, html, title;
    ui('tabs').enableTab(2);
    setXhrProgress('100%', undefined);
    ui('HTTPStatusText').__proto__.innerText = status + ' ' + (statusText || '');
    var _ct = contentType || '';
    var _respText = responseText || '';
    _lastResponseData = { text: _respText, ct: _ct, ts: Date.now() };
    _showResponseBody(_respText, _ct);
    if (await getStorage('tabAutoFocus')) {
        try { ui('tabs').showTab(4); } catch (e) {}
    }
    if (_ct && (
        _ct.substr(0, 9) === 'text/html' ||
        _ct.substr(0, 17) === 'application/xhtml'
    ) && _respText) {
        var _faviconUrl = 'chrome-extension://' + chrome.runtime.id + '/_favicon/?pageUrl=' + encodeURIComponent(form.url) + '&size=16';
        var _faviconImg = document.getElementById('doc-favicon');
        if (_faviconImg) { _faviconImg.src = _faviconUrl; }
        title = _respText.match(/(?:<title(?:\s[^>]*)?>)((?:\n|.)*)<\/title(?:\s[^>]*)*>/im);
        title = title ? title[1].replace(/\n/g, ' ')
            .replace(/&([^;]*);?/g, function ($0, $1) {
                switch ($1) {
                    case 'amp': return '&';
                    case 'lt': return '<';
                    case 'gt': return '>';
                    case 'quot': return '"';
                    default: if ($1.charAt(0) === '#') {
                        $1 = $1.substr(1);
                        if ($1.charAt(0).toLowerCase() === 'x') { $1 = '0' + $1; }
                        return String.fromCharCode($1);
                    }
                }
            }) : form.url;
        var _docTitleEl = document.getElementById('doc-title');
        if (_docTitleEl) { _docTitleEl.innerText = title; } else {
            ui('title').__proto__.replaceChild(document.createTextNode(title), ui('title').__proto__.firstChild);
        }
        html = _respText.replace(/^[\s\n]*<!DOCTYPE\s[^>]*>/im, function (s) {
            doctype = s;
            return '';
        });
        _lastDocumentBaseUrl = form.url;
        var _jsEnabled = ui('js').__proto__.checked;
        var _catcherInjection = '';
        if (_jsEnabled) {
            var _extId = chrome.runtime.id;
            _catcherInjection =
                '<script src="chrome-extension://' + _extId + '/catcher.js" id="__rm_catcher" data-rm-event="' + _extId + '"><\/script>' +
                '<script>(function(){var s=document.getElementById("__rm_catcher");if(!s){return;}' +
                's.addEventListener("' + _extId + '",function(e){window.parent.postMessage({__rmCapture:true,d:e.detail},"*");});' +
                '})();<\/script>';
        }
        replaceDocument('data:'
            + _ct.replace(/^application\/xhtml[^;]*/, 'text/html')
            + ';base64,'
            + btoa(unescape(encodeURI(
                (doctype ? doctype : '') +
                '<base href="' +
                form.url.replace(/&/g, '&amp;').replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;').replace(/"/g, '&quot;') +
                '" />' + _catcherInjection + html
            )))
        );
        ui('tabs').enableTab(3);
        if (await getStorage('tabAutoFocus')) {
            ui('tabs').showTab(3);
        }
    }
}

function _sendViaPageContext(editedForm, tabId, onDone) {
    if (isPlaceholderBody(editedForm)) {
        markUrlError(true);
        if (onDone) { onDone({ ok: false, error: 'Placeholder body' }); }
        return;
    }
    var payload = buildFetchPayload(buildFormForPageSend(editedForm), 'include');
    chrome.runtime.sendMessage({ action: 'pageFetch', tabId: tabId, payload: payload }, function (res) {
        if (chrome.runtime.lastError) {
            markUrlError(true);
            if (onDone) { onDone({ ok: false, error: chrome.runtime.lastError.message }); }
            return;
        }
        if (!res || !res.ok) {
            markUrlError(true);
            if (onDone) { onDone(res || { ok: false, error: 'No response from page' }); }
            return;
        }
        var rhLines = [];
        Object.keys(res.responseHeaders || {}).forEach(function (k) {
            rhLines.push(k + ': ' + res.responseHeaders[k]);
        });
        var pre = document.getElementById('response-headers-pre');
        if (pre) {
            pre.innerHTML = rhLines.join('\n').split('\n').filter(function (l) { return l; }).map(function (line) {
                return '<span>' + line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</span>';
            }).join('');
        }
        _applyHttpResponse(editedForm, res.status, res.statusText, res.body, res.contentType);
        if (onDone) { onDone(res); }
    });
}

function _pageSendUnavailableReason(errText) {
    var err = (errText || '').toString();
    return /establish connection|Receiving end does not exist|No response from page|Could not establish/i.test(err);
}

function executeExtensionXhrSend(request, editedForm, repeatN, repeatDelay) {
    var form;
    var i;
    try {
        form = editedForm;
        request.open(form.method, form.url);
        for (i = 0; i < form.headers.length; i++) {
            request.setRequestHeader(form.headers[i][0], form.headers[i][1]);
        }
        request.send(stringifyFormData(form));
    } catch (e) {
        markUrlError(true);
        setCaptureNotice(e.message || 'Send failed');
        return;
    }
    var repeatProg = document.getElementById('repeat-progress');
    if (repeatN > 1) {
        var repeatCount = 1;
        repeatProg.innerText = repeatCount + '/' + repeatN;
        var repeatTimer = setInterval(function () {
            if (repeatCount >= repeatN) {
                clearInterval(repeatTimer);
                setTimeout(function () { repeatProg.innerText = ''; }, 2000);
                return;
            }
            repeatCount++;
            repeatProg.innerText = repeatCount + '/' + repeatN;
            var r2 = new XMLHttpRequest();
            r2.open(form.method, form.url);
            for (var j = 0; j < form.headers.length; j++) {
                try { r2.setRequestHeader(form.headers[j][0], form.headers[j][1]); } catch (e2) {}
            }
            r2.send(stringifyFormData(form));
        }, repeatDelay);
    } else if (repeatProg) {
        repeatProg.innerText = '';
    }
}

function trySendRequest(request, editedForm, repeatN, repeatDelay) {
    var url = (editedForm.url || '').trim();
    if (!url) {
        markUrlError(true);
        setCaptureNotice('Enter a URL before sending.');
        return;
    }
    markUrlError(false);

    var persistForm = normalizeForm({
        method: editedForm.method,
        url: editedForm.url,
        headers: getEffectiveHeadersForSend(editedForm.headers),
        data: editedForm.data,
        type: editedForm.type || 'RM',
        _tabId: _sourceTabId
    });
    pushFormHistory(persistForm);
    chrome.runtime.sendMessage(editedForm);

    function runExtensionSend(noticeMsg) {
        if (noticeMsg) { setCaptureNotice(noticeMsg); }
        executeExtensionXhrSend(request, editedForm, repeatN, repeatDelay);
    }

    if (_sourceTabId == null || !/^https?:/i.test(url)) {
        runExtensionSend('');
        return;
    }

    chrome.tabs.get(_sourceTabId, function (tab) {
        if (chrome.runtime.lastError || !tab) {
            _sourceTabId = null;
            runExtensionSend('Logged tab closed — sending from extension context.');
            return;
        }
        if (!/^https?:/i.test(tab.url || '')) {
            _sourceTabId = null;
            runExtensionSend('Cannot send via this tab — using extension context.');
            return;
        }
        setXhrProgress('0', '0');
        _sendViaPageContext(editedForm, _sourceTabId, function (res) {
            if (res && res.ok) { return; }
            var err = (res && res.error) ? res.error : 'Page send failed';
            if (_pageSendUnavailableReason(err)) {
                _sourceTabId = null;
                runExtensionSend('Page script unavailable — reload the tab, or sending from extension.');
                return;
            }
            markUrlError(true);
            setCaptureNotice(err);
        });
    });
}

function addRow(table, data, before) {
    var i, name, value, special = false,
        row = document.createElement('div'),
        cells = [
            document.createElement('div'),
            document.createElement('div')
        ],
        toggler,
        closer = document.createElement('button');

    if (data instanceof Array) {
        name = data[0];
        value = data[1];
    } else {
        name = 'Raw data';
        value = data.toString();
        special = true;
    }

    if (!special) {
        cells[0].setAttribute('contenteditable', '');
    }
    cells[0].setAttribute('spellcheck', 'false');
    cells[0].innerText = name;

    cells[1].setAttribute('contenteditable', '');
    cells[1].setAttribute('spellcheck', 'false');
    cells[1].innerText = value;

    if (ui(table).__proto__.id == 'requestdata') {
        toggler = document.createElement('button');
        toggler.setAttribute('type', 'button');
        toggler.addEventListener('click', function () { toggleRowType(this.parentNode) });
    }

    closer.setAttribute('type', 'button');
    closer.addEventListener('click', function () { removeRow(this.parentNode) });

    row.appendChild(cells[0]);
    row.appendChild(cells[1]);
    if (ui(table).__proto__.id == 'requestdata') {
        row.appendChild(toggler);
    }
    row.appendChild(closer);

    if (before) {
        ui(table).body.insertBefore(row, before);
    } else {
        ui(table).body.appendChild(row);
        ui(table).body.scrollTop = ui(table).body.scrollHeight;
    }

    for (i = 0; i < ui(table).head.childNodes.length; i++) {
        if (ui(table).head.childNodes[i].dataset) {
            ui(table).head.childNodes[i].dataset['sort'] = 'none';
        }
    }
}

function removeRow(row) {
    row.parentNode.removeChild(row);
}

function toggleRowType(row) {
    var i, array, data, boundary,
        ct = 'text/plain';

    for (i = 0; i < ui('requestheaders').body.childNodes.length; i++) {
        if (ui('requestheaders').body.childNodes[i].childNodes[0].innerText.toLowerCase() == 'content-type') {
            ct = ui('requestheaders').body.childNodes[i].childNodes[1].innerText;
        }
    }

    if (row.childNodes[0].getAttribute('contenteditable') === null) { // raw to formatted
        switch (ct.split(';')[0].toLowerCase()) {
            case 'multipart/form-data':
                boundary = ct.replace(/^.*;\s*boundary=(?:"([^"]{0,70})"|([^;]{0,70})).*$/i, '$1$2');
                if (boundary == ct) {
                    boundary = '';
                }

                array = row.childNodes[1].innerText.replace(
                    new RegExp('\n--' + boundary.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&") + '--$', 'm'), ''
                ).split('\n--' + boundary + '\n');

                for (i = 0; i < array.length; i++) {
                    array[i] = array[i].split('\n\n'); // separate the headers from the content
                    if (array[i][0] == (array[i][0] = array[i][0].replace(/^[\s\S]*content-disposition:\s*form-data\s*;(?:.*;)*\s*name=(?:"([^"\n]*)"|([^;\n]*))[\s\S]*$/im, '$1$2'))) {
                        array[i][0] = '';
                    }
                    array[i][1] = array[i].slice(1).join('\n\n');

                    addRow('requestdata', [decodeURIComponent(array[i][0]), array[i][1]], row);
                }
                removeRow(row);
                break;

            case 'application/x-www-form-urlencoded':
                array = row.childNodes[1].innerText.split('&');
                for (i = 0; i < array.length; i++) {
                    addRow('requestdata', [
                        decodeURIComponent(array[i].substr(0, array[i].indexOf('=') != -1 ? array[i].indexOf('=') : undefined)),
                        array[i].indexOf('=') != -1 ? decodeURIComponent(array[i].substr(array[i].indexOf('=') + 1)) : ''
                    ], row);
                }
                removeRow(row);
                break;
        }
    } else {
        switch (ct.split(';')[0].toLowerCase()) {
            case 'multipart/form-data':
                addRow('requestdata', 'Content-Disposition: form-data; name="' + encodeURIComponent(row.childNodes[0].innerText) + '"\n\n' + row.childNodes[1].innerText, row);
                removeRow(row);
                break;

            case 'application/x-www-form-urlencoded':
            default:
                addRow('requestdata', encodeURIComponent(row.childNodes[0].innerText) + '=' + encodeURIComponent(row.childNodes[1].innerText), row)
                removeRow(row);
                break;
        }
    }
}

var _lastDocumentUri = null;

function replaceDocument(uri) {
    _lastDocumentUri = uri;
    var iframe = document.createElement('iframe');

    iframe.setAttribute('id', 'document');
    iframe.setAttribute('sandbox', ui('js').__proto__.checked ? 'allow-scripts allow-same-origin allow-forms allow-popups allow-modals' : '');
    iframe.setAttribute('src', uri);

    ui('document').__proto__.parentNode.replaceChild(iframe, ui('document').__proto__);

    ui('document').__proto__.addEventListener('beforeload', function (e) {
        if (e.url != this.src) {
            e.preventDefault();
        }
    });
}

function loadFormIntoEditor(form) {
    var i;
    var methodEl = rmEl('method');
    var urlEl = rmEl('url');
    var headersTable = rmEl('requestheaders') ? ui('requestheaders') : null;
    var dataTable = rmEl('requestdata') ? ui('requestdata') : null;
    if (!methodEl || !urlEl || !headersTable || !headersTable.body || !dataTable || !dataTable.body) {
        return false;
    }
    form = normalizeForm(form);
    _capturedHeaders = (form.headers || []).slice();
    rmSetMethodText(form.method);
    headersTable.body.innerHTML = '';
    dataTable.body.innerHTML = '';
    urlEl.value = form.url;
    for (i = 0; i < form.headers.length; i++) {
        if (!isUnsafeRequestHeader(form.headers[i][0])) {
            addRow('requestheaders', form.headers[i]);
        }
    }
    for (i = 0; i < form.data.length; i++) {
        addRow('requestdata', form.data[i]);
    }
    pushFormHistory(form);
    _updateWsUi();
    return true;
}

function parseCurl(text) {
    if (!text || typeof text !== 'string') { return null; }
    text = text.trim();
    if (!/^curl\b/i.test(text)) { return null; }

    text = text.replace(/\\\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
    text = text.replace(/^curl\s+/i, '');

    var method = 'GET';
    var url = '';
    var headers = [];
    var data = [];
    var tokens = [];
    var i = 0;
    var cur = '';
    var quote = null;

    function flushToken() {
        if (cur !== '') { tokens.push(cur); cur = ''; }
    }

    while (i < text.length) {
        var ch = text[i];
        if (quote) {
            if (ch === '\\' && i + 1 < text.length) {
                cur += text[i + 1];
                i += 2;
                continue;
            }
            if (ch === quote) {
                quote = null;
                i++;
                continue;
            }
            cur += ch;
            i++;
            continue;
        }
        if (ch === '"' || ch === "'") {
            flushToken();
            quote = ch;
            i++;
            continue;
        }
        if (/\s/.test(ch)) {
            flushToken();
            i++;
            continue;
        }
        cur += ch;
        i++;
    }
    flushToken();

    function nextValue(idx) {
        if (idx >= tokens.length) { return { idx: idx, val: '' }; }
        return { idx: idx + 1, val: tokens[idx] };
    }

    i = 0;
    while (i < tokens.length) {
        var t = tokens[i];
        var low = t.toLowerCase();
        var nv;

        if (low === '-x' || low === '--request') {
            nv = nextValue(i + 1);
            method = (nv.val || 'GET').toUpperCase();
            i = nv.idx;
        } else if (low === '-h' || low === '--header') {
            nv = nextValue(i + 1);
            var hp = nv.val.indexOf(':');
            if (hp > -1) {
                headers.push([nv.val.slice(0, hp).trim(), nv.val.slice(hp + 1).trim()]);
            }
            i = nv.idx;
        } else if (low === '-d' || low === '--data' || low === '--data-raw' || low === '--data-binary' || low === '--data-urlencode') {
            nv = nextValue(i + 1);
            if (nv.val) { data.push(nv.val); }
            i = nv.idx;
        } else if (low === '-g' || low === '--get') {
            method = 'GET';
            i++;
        } else if (low === '-i' || low === '--include' || low === '-s' || low === '--silent' ||
            low === '-k' || low === '--insecure' || low === '-l' || low === '--head' ||
            low === '--compressed' || low === '-v' || low === '--verbose' ||
            low === '-b' || low === '--cookie' || low === '-c' || low === '--cookie-jar' ||
            low === '-u' || low === '--user' || low === '-A' || low === '--user-agent' ||
            low === '--http1.1' || low === '--http2') {
            if (low === '-l' || low === '--head') { method = 'HEAD'; }
            if (low === '-b' || low === '--cookie' || low === '-c' || low === '--cookie-jar' ||
                low === '-u' || low === '--user' || low === '-A' || low === '--user-agent') {
                nv = nextValue(i + 1);
                i = nv.idx;
            } else {
                i++;
            }
        } else if (/^https?:\/\//i.test(t) || /^wss?:\/\//i.test(t)) {
            url = t;
            i++;
        } else if (t.indexOf('=') > -1 && !url && method === 'GET') {
            i++;
        } else {
            i++;
        }
    }

    if (!url) {
        for (i = 0; i < tokens.length; i++) {
            if (/^https?:\/\//i.test(tokens[i]) || /^wss?:\/\//i.test(tokens[i])) {
                url = tokens[i];
                break;
            }
        }
    }

    if (!url) { return null; }

    if (data.length && method === 'GET') { method = 'POST'; }

    return {
        type: 'RM',
        method: method,
        url: url,
        headers: headers,
        data: data
    };
}

function importCurlText(text) {
    var form = parseCurl(text);
    if (!form) { return false; }
    return loadFormIntoEditor(form);
}

function normalizeForm(form) {
    if (!form || typeof form !== 'object') {
        form = {};
    }
    form.method = (form.method || 'GET').toUpperCase();
    form.url = form.url != null ? String(form.url) : '';
    form.headers = Array.isArray(form.headers) ? form.headers : [];
    form.data = Array.isArray(form.data) ? form.data : [];
    if (!form.type) {
        form.type = 'RM';
    }
    return form;
}

function parseQueryString() {
    var form;
    var methodEl = rmEl('method');
    var urlEl = rmEl('url');
    var tabsWidget = rmEl('tabs') ? ui('tabs') : null;
    var headersTable = rmEl('requestheaders') ? ui('requestheaders') : null;
    var dataTable = rmEl('requestdata') ? ui('requestdata') : null;

    if (!methodEl || !urlEl || !tabsWidget || !headersTable || !headersTable.body || !dataTable || !dataTable.body) {
        if (_parseQueryRetries++ < 30) {
            window.requestAnimationFrame(parseQueryString);
        }
        return;
    }
    _parseQueryRetries = 0;

    if (location.search.indexOf('session=1') !== -1) {
        chrome.storage.session.get('rmPendingForm', function (r) {
            form = r.rmPendingForm || { method: 'GET', url: '', headers: [], data: [], type: 'RM' };
            chrome.storage.session.remove('rmPendingForm');
            applyLoadedForm(form);
        });
        return;
    }

    try {
        if (location.search && location.search.length > 1) {
            form = decodeStateParam(location.search.substring(1));
        } else {
            form = { method: 'GET', url: '', headers: [], data: [], type: 'RM' };
        }
    } catch (e) {
        console.error('[Request Maker] Invalid request state in URL:', e);
        form = { method: 'GET', url: '', headers: [], data: [], type: 'RM' };
    }

    if (!form.url) {
        chrome.storage.session.get('rmPendingForm', function (r) {
            if (r.rmPendingForm && r.rmPendingForm.url) {
                form = r.rmPendingForm;
                chrome.storage.session.remove('rmPendingForm');
            }
            applyLoadedForm(form);
        });
        return;
    }

    applyLoadedForm(form);
}

function applyLoadedForm(form) {
    var i;
    var tabsWidget = rmEl('tabs') ? ui('tabs') : null;
    if (!tabsWidget) { return; }

    form = normalizeForm(form);

    tabsWidget.disableTab(1);
    tabsWidget.disableTab(2);
    tabsWidget.disableTab(3);
    tabsWidget.disableTab(4);

    if (location.hash == '#options') {
        tabsWidget.showTab(5);
    } else {
        tabsWidget.showTab(0);
    }

    loadFormIntoEditor(form);
    _sourceTabId = (form._tabId != null && form._tabId >= 0) ? form._tabId : null;

    var captureMeta = document.getElementById('capture-meta');
    var typeBadge = document.getElementById('capture-type-badge');
    var statusBadge = document.getElementById('capture-status-badge');
    var tsBadge = document.getElementById('capture-ts-badge');
    var notice = document.getElementById('capture-notice');
    if (typeBadge) { typeBadge.innerText = ''; typeBadge.removeAttribute('data-type'); }
    if (statusBadge) { statusBadge.innerText = ''; statusBadge.className = ''; }
    if (tsBadge) { tsBadge.innerText = ''; }
    if (notice) { notice.innerText = ''; }

    if (form.type && form.type !== 'RM') {
        if (typeBadge) {
            typeBadge.innerText = form.type;
            typeBadge.dataset.type = form.type;
        }

        if (form.ts && tsBadge) {
            tsBadge.innerText = formatTs(form.ts);
        }

        if (form.status !== null && form.status !== undefined && statusBadge) {
            statusBadge.innerText = 'HTTP ' + form.status;
            var s = form.status;
            statusBadge.className = s === 101 ? 's101' : s >= 500 ? 's5xx' : s >= 400 ? 's4xx' : s >= 300 ? 's3xx' : 's2xx';
        }

        var noticeParts = [];
        var autoNames = autoHeaderNames(form.headers);
        if (autoNames.length) {
            noticeParts.push('Browser-managed headers (sent automatically): ' + autoNames.join(', '));
        }
        if (isPlaceholderBody(form)) {
            noticeParts.push('Body is a capture placeholder — edit before send.');
        }
        if (_sourceTabId != null && /^https?:/i.test(form.url)) {
            noticeParts.push('Send uses the logged tab when available (same cookies as capture).');
        }
        if (notice && noticeParts.length) {
            notice.innerText = noticeParts.join(' ');
        }

        if (_sourceTabId != null) {
            chrome.tabs.get(_sourceTabId, function (tab) {
                if (chrome.runtime.lastError || !tab) {
                    _sourceTabId = null;
                    setCaptureNotice('Original tab closed — Send uses extension context.');
                } else if (!/^https?:/i.test(tab.url || '')) {
                    _sourceTabId = null;
                    setCaptureNotice('Cannot send via this tab type — using extension context.');
                }
            });
        }

        if (form.type === 'Beacon') {
            var sendBtn = document.getElementById('send-btn');
            if (sendBtn) {
                sendBtn.disabled = true;
                sendBtn.title = 'Cannot replay Beacon requests';
            }
            if (notice) { notice.innerText = 'sendBeacon — view only'; }
        }
        if (form.type === 'WS') {
            _currentWsUrl = form.url;
            _currentWsTabId = form._tabId !== undefined ? form._tabId : null;
            var wsSendBtn = document.getElementById('ws-send-btn');
            if (wsSendBtn) { wsSendBtn.disabled = false; }
            var framesList = document.getElementById('ws-frames-list');
            if (framesList) {
                framesList.innerHTML = '';
                chrome.runtime.sendMessage({ action: 'getTabData' }, function(datas) {
                    if (chrome.runtime.lastError || !datas) { return; }
                    var allForms = [];
                    Object.keys(datas).forEach(function(k) {
                        if (datas[k] && datas[k].forms) {
                            allForms = allForms.concat(datas[k].forms);
                        }
                    });
                    var wsUrl = form.url;
                    var frames = allForms.filter(function(f) {
                        return f.type === 'WS' && f.url === wsUrl;
                    });
                    if (frames.length) {
                        tabsWidget.enableTab(1);
                        frames.forEach(function(f) {
                            var div = document.createElement('div');
                            div.className = 'ws-frame';
                            var dir = document.createElement('span');
                            var ts = document.createElement('span');
                            var data = document.createElement('span');
                            dir.className = 'ws-frame-dir ' + (f.method === 'CONNECT' ? 'conn' : f.method === 'SEND' ? 'send' : 'recv');
                            dir.innerText = f.method === 'CONNECT' ? 'OPEN' : f.method === 'SEND' ? '\u2191 SEND' : '\u2193 RECV';
                            ts.className = 'ws-frame-ts';
                            ts.innerText = f.ts ? formatTs(f.ts) : '';
                            data.className = 'ws-frame-data';
                            data.innerText = (f.data && f.data[0]) ? f.data[0] : '';
                            div.appendChild(dir);
                            div.appendChild(ts);
                            div.appendChild(data);
                            framesList.appendChild(div);
                        });
                    }
                });
            }
        }
    }

    chrome.runtime.sendMessage({ action: 'yesScripts' });
    _updateWsUi();
}

ui.onReady(function () {

    window.addEventListener('popstate', parseQueryString);

    whenRmDomReady(function () {
        if (!_rmCoreBound) {
            _rmCoreBound = true;

            rmOn('url', 'input', function () { _updateWsUi(); });

            rmOn('request', 'submit', function (e) {
        var i, form,
            request = new XMLHttpRequest();

        e.preventDefault();

        if (_isWsUrl(document.getElementById('url').value)) {
            if (_rmWs && (_rmWs.readyState === WebSocket.OPEN || _rmWs.readyState === WebSocket.CONNECTING)) {
                _wsDisconnect();
            } else {
                _wsConnect();
            }
            return;
        }

        ui('tabs').disableTab(1);
        ui('tabs').disableTab(2);
        ui('tabs').disableTab(3);
        ui('tabs').disableTab(4);

        ui('HTTPStatusText').__proto__.innerText = '';
        request.addEventListener('readystatechange', async function () {
            var doctype, html, title;

            setXhrProgress(this.readyState * 25 + '%', null);

            ui('url').__proto__.style.backgroundColor = '';
            switch (this.readyState) {
                case this.HEADERS_RECEIVED:
                    ui('tabs').enableTab(2);
                    if (await getStorage('tabAutoFocus')) {
                        ui('tabs').showTab(2);
                    }

                    ui('HTTPStatusText').__proto__.innerText = this.status + ' ' + this.statusText;
                    (function(headers) {
                        var pre = document.getElementById('response-headers-pre');
                        if (!pre) { return; }
                        pre.innerHTML = headers.replace(/\r/g, '').split('\n').filter(function(l) { return l; }).map(function(line) {
                            return '<span>' + line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</span>';
                        }).join('');
                    })(this.getAllResponseHeaders());
                    break;
                case this.DONE:
                    var _ct = this.getResponseHeader('Content-Type') || '';
                    var _respText = this.responseText || '';
                    _lastResponseData = {
                        text: _respText,
                        ct: _ct,
                        ts: Date.now()
                    };
                    _showResponseBody(_respText, _ct);
                    if (await getStorage('tabAutoFocus')) {
                        try { ui('tabs').showTab(4); } catch(e) {}
                    }
                    if (_ct && (
                        _ct.substr(0, 9) == 'text/html' ||
                        _ct.substr(0, 17) == 'application/xhtml'
                    ) && _respText) {
                        var _faviconUrl = 'chrome-extension://' + chrome.runtime.id + '/_favicon/?pageUrl=' + encodeURIComponent(form.url) + '&size=16';
                        var _faviconImg = document.getElementById('doc-favicon');
                        if (_faviconImg) { _faviconImg.src = _faviconUrl; }
                        title = _respText.match(/(?:<title(?:\s[^>]*)?>)((?:\n|.)*)<\/title(?:\s[^>]*)*>/im);
                        title = title ? title[1].replace(/\n/g, ' ')
                            .replace(/&([^;]*);?/g, function ($0, $1) {
                                switch ($1) {
                                    case 'amp': return '&';
                                    case 'lt': return '<';
                                    case 'gt': return '>';
                                    case 'quot': return '"';
                                    default: if ($1.charAt(0) == '#') {
                                        $1 = $1.substr(1);
                                        if ($1.charAt(0).toLowerCase() == 'x') {
                                            $1 = '0' + $1;
                                        }

                                        return String.fromCharCode($1);
                                    }
                                }
                            }) :
                            form.url;
                        var _docTitleEl = document.getElementById('doc-title');
                        if (_docTitleEl) { _docTitleEl.innerText = title; } else {
                            ui('title').__proto__.replaceChild(document.createTextNode(title), ui('title').__proto__.firstChild);
                        }

                        html = _respText.replace(/^[\s\n]*<!DOCTYPE\s[^>]*>/im, function (s) {
                            doctype = s;
                            return '';
                        });

                        _lastDocumentBaseUrl = form.url;
                        var _jsEnabled = ui('js').__proto__.checked;
                        var _catcherInjection = '';
                        if (_jsEnabled) {
                            var _extId = chrome.runtime.id;
                            _catcherInjection =
                                '<script src="chrome-extension://' + _extId + '/catcher.js" id="__rm_catcher" data-rm-event="' + _extId + '"><\/script>' +
                                '<script>(function(){var s=document.getElementById("__rm_catcher");if(!s){return;}' +
                                's.addEventListener("' + _extId + '",function(e){window.parent.postMessage({__rmCapture:true,d:e.detail},"*");});' +
                                '})();<\/script>';
                        }
                        replaceDocument('data:'
                            + _ct.replace(/^application\/xhtml[^;]*/, 'text/html')
                            + ';base64,'
                            + btoa(unescape(encodeURI(
                                (doctype ? doctype : '') +
                                '<base href="' +
                                form.url.replace(/&/g, '&amp;').replace(/</g, '&lt;')
                                    .replace(/>/g, '&gt;').replace(/"/g, '&quot;') +
                                '" />' + _catcherInjection + html
                            )))
                        );

                        ui('tabs').enableTab(3);
                        if (await getStorage('tabAutoFocus')) {
                            ui('tabs').showTab(3);
                        }
                    }
            }
        });

        request.addEventListener('error', function () {
            ui('url').__proto__.style.backgroundColor = '#FDD';
        });

        setXhrProgress('0', '0');

        var _sendDelay = Math.max(0, parseInt(document.getElementById('send-delay').value) || 0);
        function _doSend() {
            var editedForm;
            var repeatN = Math.max(1, parseInt(document.getElementById('repeat-n').value) || 1);
            var repeatDelay = Math.max(50, parseInt(document.getElementById('repeat-delay').value) || 500);
            try {
                editedForm = getForm();
            } catch (e) {
                markUrlError(true);
                setCaptureNotice(e.message || 'Invalid request headers');
                return;
            }
            trySendRequest(request, editedForm, repeatN, repeatDelay);
        }
        if (_sendDelay > 0) {
            setTimeout(_doSend, _sendDelay);
        } else {
            _doSend();
        }

    });

            var methodEl = rmEl('method');
            if (methodEl) {
                methodEl.addEventListener('contextmenu', function (e) {
                    e.preventDefault();
                });
                methodEl.addEventListener('mousedown', function (e) {
                    var i, methods = ['GET', 'POST', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'];

                    e.preventDefault();

                    for (i = 0; i < methods.length; i++) {
                        if (methods[i] == this.innerText) {
                            break;
                        }
                    }
                    if (e.button == 0) {
                        i++;
                    } else if (e.button == 2) {
                        i--;
                    }
                    this.innerText = methods[i + methods.length * (i < 0) - methods.length * (i >= methods.length)];
                });
            }

            var headerAdder = rmEl('headeradder');
            if (headerAdder) {
                headerAdder.addEventListener('submit', function (e) {
                    e.preventDefault();
                    addRow('requestheaders', [rmEl('headeradder_header').value, rmEl('headeradder_content').value]);
                    rmEl('headeradder_header').value = '';
                    rmEl('headeradder_content').value = '';
                });
            }

            var dataAdder = rmEl('dataadder');
            if (dataAdder) {
                dataAdder.addEventListener('submit', function (e) {
                    e.preventDefault();
                    addRow('requestdata', [rmEl('dataadder_name').value, rmEl('dataadder_value').value]);
                    rmEl('dataadder_name').value = '';
                    rmEl('dataadder_value').value = '';
                });
            }

            rmOn('import-curl-btn', 'click', function () {
                var modal = rmEl('curl-import-modal');
                var input = rmEl('curl-import-input');
                if (modal) { modal.hidden = false; }
                if (input) {
                    input.value = '';
                    input.focus();
                }
            });
            rmOn('curl-import-cancel', 'click', function () {
                var modal = rmEl('curl-import-modal');
                if (modal) { modal.hidden = true; }
            });
            rmOn('curl-import-apply', 'click', function () {
                var input = rmEl('curl-import-input');
                var modal = rmEl('curl-import-modal');
                var text = input ? input.value.trim() : '';
                if (!text) { return; }
                if (!importCurlText(text)) {
                    window.alert('Could not parse cURL. Paste a command that starts with curl.');
                    return;
                }
                if (modal) { modal.hidden = true; }
            });

            rmOn('bookmark-select', 'change', function () {
                var idx = parseInt(this.value, 10);
                var delBtn = rmEl('bookmark-delete-btn');
                if (isNaN(idx)) {
                    if (delBtn) { delBtn.style.display = 'none'; }
                    return;
                }
                var bm = _bookmarks[idx];
                if (!bm || !bm.form) { return; }
                var f = bm.form;
                var methodEl = rmEl('method');
                var urlEl = rmEl('url');
                if (methodEl) { methodEl.innerText = (f.method || 'GET').toUpperCase(); }
                if (urlEl) { urlEl.value = f.url || ''; }
                var rh = ui('requestheaders');
                var rd = ui('requestdata');
                if (rh && rh.body) { rh.body.innerHTML = ''; }
                if (rd && rd.body) { rd.body.innerHTML = ''; }
                (f.headers || []).forEach(function (h) { addRow('requestheaders', h); });
                (f.data || []).forEach(function (d) { addRow('requestdata', d); });
                history.pushState(null, null, '?' + encodeStateParam(f));
                if (delBtn) { delBtn.style.display = ''; }
                if (bm.lastResponse) {
                    _lastResponseData = bm.lastResponse;
                    _showResponseBody(bm.lastResponse.text || '', bm.lastResponse.ct || '');
                    var notice = rmEl('capture-notice');
                    if (notice) { notice.innerText = 'Saved response: ' + (bm.lastResponse.ct || '') + ' @ ' + new Date(bm.lastResponse.ts).toLocaleTimeString(); }
                }
            });

            rmOn('bookmark-save-btn', 'click', function () {
                var urlEl = rmEl('url');
                var methodEl = rmEl('method');
                var defaultName = (urlEl && urlEl.value.trim().slice(0, 60)) || ('Bookmark ' + (_bookmarks.length + 1));
                var name = window.prompt('Bookmark name:', defaultName);
                if (!name || !name.trim()) { return; }
                name = name.trim();
                var rawForm = {
                    type: 'RM',
                    method: methodEl ? methodEl.innerText : 'GET',
                    url: urlEl ? urlEl.value : '',
                    headers: [],
                    data: []
                };
                var rh = ui('requestheaders');
                var rd = ui('requestdata');
                if (rh && rh.body) {
                    for (var i = 0; i < rh.body.childNodes.length; i++) {
                        rawForm.headers.push([
                            rh.body.childNodes[i].childNodes[0].innerText,
                            rh.body.childNodes[i].childNodes[1].innerText
                        ]);
                    }
                }
                if (rd && rd.body) {
                    for (var j = 0; j < rd.body.childNodes.length; j++) {
                        if (rd.body.childNodes[j].childNodes[0].getAttribute('contenteditable') === null) {
                            rawForm.data.push(rd.body.childNodes[j].childNodes[1].innerText);
                        } else {
                            rawForm.data.push([
                                rd.body.childNodes[j].childNodes[0].innerText,
                                rd.body.childNodes[j].childNodes[1].innerText
                            ]);
                        }
                    }
                }
                var existing = _bookmarks.findIndex(function (b) { return b.name === name; });
                var savedResp = _lastResponseData ? { text: _lastResponseData.text.slice(0, 4000), ct: _lastResponseData.ct, ts: _lastResponseData.ts } : null;
                if (existing >= 0) {
                    _bookmarks[existing] = { name: name, form: rawForm, lastResponse: savedResp };
                } else {
                    _bookmarks.push({ name: name, form: rawForm, lastResponse: savedResp });
                }
                setStorage('bookmarks', _bookmarks);
                renderBookmarks();
            });

            rmOn('bookmark-delete-btn', 'click', function () {
                var sel = rmEl('bookmark-select');
                var idx = sel ? parseInt(sel.value, 10) : NaN;
                if (isNaN(idx)) { return; }
                _bookmarks.splice(idx, 1);
                setStorage('bookmarks', _bookmarks);
                renderBookmarks();
                var delBtn = rmEl('bookmark-delete-btn');
                if (delBtn) { delBtn.style.display = 'none'; }
                if (sel) { sel.value = ''; }
            });

            rmOn('env-var-adder', 'submit', function (e) {
                e.preventDefault();
                var nameInput = rmEl('env-name-input');
                var valueInput = rmEl('env-value-input');
                var name = nameInput ? nameInput.value.trim() : '';
                var value = valueInput ? valueInput.value : '';
                if (!name) { return; }
                _envVars[name] = value;
                setStorage('envVars', _envVars);
                renderEnvVars();
                if (nameInput) { nameInput.value = ''; }
                if (valueInput) { valueInput.value = ''; }
            });

            rmOn('resp-raw-btn', 'click', function () {
                _applyResponseView('raw');
            });
            rmOn('resp-decode-btn', 'click', function () {
                _applyResponseView('decode');
            });
            rmOn('resp-json-btn', 'click', function () {
                _applyResponseView('json');
            });

            rmOn('ws-send-btn', 'click', function () {
                var msgEl = rmEl('ws-message-input');
                var msg = msgEl ? msgEl.value : '';
                if (!msg) { return; }
                if (_rmWs && _rmWs.readyState === WebSocket.OPEN) {
                    try { _rmWs.send(msg); } catch (e) { return; }
                    _appendWsFrame('SEND', msg);
                } else if (_currentWsUrl) {
                    chrome.runtime.sendMessage({ action: 'wsSend', wsUrl: _currentWsUrl, message: msg, tabId: _currentWsTabId });
                    _appendWsFrame('SEND', msg);
                }
            });

            window.addEventListener('message', function (e) {
                if (!e.data || !e.data.__rmCapture) { return; }
                var d = e.data.d;
                var url = d.url || '';
                try { url = new URL(url, _lastDocumentBaseUrl).href; } catch (x) {}
                try {
                    chrome.runtime.sendMessage({
                        anu: true,
                        type: d.type,
                        method: d.method,
                        url: url,
                        headers: d.headers || [],
                        data: d.data,
                        ts: d.ts || Date.now(),
                        status: d.status !== undefined ? d.status : null
                    });
                } catch (x) {}
            });
        }

        parseQueryString();
        void bootstrapRmFromStorage();
    });
});

async function bootstrapRmFromStorage() {
    if (_rmStorageBootstrapped) { return; }
    _rmStorageBootstrapped = true;

    if (!(await getStorage('rmHideTabsAutoDefaultFix'))) {
        await setStorage('rmHideTabsAutoDefaultFix', true);
        if (await getStorage('hideTabs')) {
            await delStorage('hideTabs');
        }
    }

    var jsCheckbox = rmEl('js');
    if (jsCheckbox) {
        jsCheckbox.addEventListener('change', function () {
            if (_lastDocumentUri) {
                replaceDocument(_lastDocumentUri);
            }
        });
    }
    if (await getStorage('allowJavaScript')) {
        if (jsCheckbox) { jsCheckbox.click(); }
    }

    if (typeof initTheme === 'function') { initTheme(); }
    var darkModeEl = rmEl('darkMode');
    if (await getStorage('darkMode')) {
        if (typeof applyTheme === 'function') { applyTheme(true); }
        if (darkModeEl) { darkModeEl.checked = true; }
    }
    if (darkModeEl) {
        darkModeEl.addEventListener('change', async function () {
            if (this.checked) {
                if (typeof applyTheme === 'function') { applyTheme(true); }
                await setStorage('darkMode', true);
            } else {
                if (typeof applyTheme === 'function') { applyTheme(false); }
                await delStorage('darkMode');
            }
        });
    }

    var tabAutoFocusEl = rmEl('tabAutoFocus');
    if (await getStorage('tabAutoFocus')) {
        if (tabAutoFocusEl) { tabAutoFocusEl.checked = true; }
    }
    if (tabAutoFocusEl) {
        tabAutoFocusEl.addEventListener('change', async function () {
            if (this.checked) {
                await setStorage('tabAutoFocus', true);
            } else {
                await delStorage('tabAutoFocus');
            }
        });
    }

    var hideTabsEl = rmEl('hideTabs');
    var hiderEl = rmEl('hider');
    if (await getStorage('hideTabs')) {
        if (hideTabsEl) { hideTabsEl.checked = true; }
        document.body.style.webkitTransition = '0';
        applyHideTabsState(true);
        setTimeout(function () {
            document.body.style.webkitTransition = null;
        }, 0);
    }
    if (hideTabsEl) {
        hideTabsEl.addEventListener('change', async function () {
            if (this.checked) {
                await setStorage('hideTabs', true);
                applyHideTabsState(true);
            } else {
                await delStorage('hideTabs');
                applyHideTabsState(false);
            }
        });
    }

    var allowJsEl = rmEl('allowJavaScript');
    if (await getStorage('allowJavaScript')) {
        if (allowJsEl) { allowJsEl.checked = true; }
    }
    if (allowJsEl) {
        allowJsEl.addEventListener('change', async function () {
            if (this.checked) {
                await setStorage('allowJavaScript', true);
                if (jsCheckbox && !jsCheckbox.checked) { jsCheckbox.click(); }
            } else {
                await delStorage('allowJavaScript');
                if (jsCheckbox && jsCheckbox.checked) { jsCheckbox.click(); }
            }
        });
    }

    var disableLogEl = rmEl('disableRequestLogging');
    if (await getStorage('disableRequestLogging')) {
        if (disableLogEl) { disableLogEl.checked = true; }
    }
    if (disableLogEl) {
        disableLogEl.addEventListener('change', async function () {
            if (this.checked) {
                await setStorage('disableRequestLogging', true);
            } else {
                await delStorage('disableRequestLogging');
            }
        });
    }

    var defaultScrollEl = rmEl('useDefaultScrollbarInLog');
    if (await getStorage('useDefaultScrollbarInLog')) {
        if (defaultScrollEl) { defaultScrollEl.checked = true; }
    }
    if (defaultScrollEl) {
        defaultScrollEl.addEventListener('change', async function () {
            if (this.checked) {
                await setStorage('useDefaultScrollbarInLog', true);
            } else {
                await delStorage('useDefaultScrollbarInLog');
            }
        });
    }

    if (hiderEl) {
        hiderEl.addEventListener('click', function () {
            var hidden = document.body.style.left === '-130px';
            applyHideTabsState(!hidden);
        });
    }

    var copyCurlBtn = document.getElementById('copy-curl-btn');
    if (copyCurlBtn) {
        copyCurlBtn.addEventListener('click', function() {
            try {
                var curl = toCurl(getForm());
                navigator.clipboard.writeText(curl).catch(function(){});
                copyCurlBtn.innerText = '✔';
                setTimeout(function() { copyCurlBtn.innerText = '📋'; }, 1500);
            } catch (e) {}
        });
    }

    await loadBookmarks();
    await loadEnvVars();
}
