function setStorage(key, value) {
	return new Promise(function (resolve, reject) {
		chrome.storage.local.set({ [key]: value }, function () {
			if (chrome.runtime.lastError) {
				reject(chrome.runtime.lastError);
			} else {
				resolve();
			}
		});
	});
}

function getStorage(key) {
	return new Promise(function (resolve, reject) {
		chrome.storage.local.get(key, function (result) {
			if (chrome.runtime.lastError) {
				reject(chrome.runtime.lastError);
			} else {
				resolve(result[key]);
			}
		});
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

const tabs = {};

function _isNoTabError(e) {
	return e && String(e.message || e).indexOf('No tab with id') !== -1;
}

function _purgeTab(tabId) {
	if (tabId === undefined || tabId === null || tabId < 0) { return; }
	chrome.action.setBadgeText({ text: '', tabId: tabId }).catch(function() {});
	delete tabs[tabId];
	chrome.storage.session.remove('tab_' + tabId).catch(function() {});
}

function safeActionEnable(tabId) {
	if (tabId === undefined || tabId === null || tabId < 0) { return; }
	chrome.action.enable(tabId).catch(function(e) {
		if (_isNoTabError(e)) { _purgeTab(tabId); }
	});
}

function updateActionBadge(tabId) {
	if (tabId === undefined || tabId === null || tabId < 0) { return; }
	var count = (tabs[tabId] && tabs[tabId].forms) ? tabs[tabId].forms.length : 0;
	var text = count > 0 ? (count > 9999 ? '9999+' : String(count)) : '';
	chrome.action.setBadgeText({ text: text, tabId: tabId }).catch(function(e) {
		if (_isNoTabError(e)) { _purgeTab(tabId); }
	});
	if (count > 0) {
		chrome.action.setBadgeBackgroundColor({ color: '#1a73e8', tabId: tabId }).catch(function() {});
		chrome.action.setBadgeTextColor({ color: '#FFFFFF', tabId: tabId }).catch(function() {});
	}
}

var _netHeaderQueue = Object.create(null);

function _pushNetHeaders(tabId, details) {
	if (tabId < 0) { return; }
	if (!_netHeaderQueue[tabId]) { _netHeaderQueue[tabId] = []; }
	_netHeaderQueue[tabId].push({
		url: details.url,
		method: details.method,
		headers: (details.requestHeaders || []).map(function (h) { return [h.name, h.value]; }),
		ts: Date.now()
	});
	if (_netHeaderQueue[tabId].length > 120) {
		_netHeaderQueue[tabId].shift();
	}
}

function _takeMatchingNetHeaders(tabId, entry) {
	var q = _netHeaderQueue[tabId];
	if (!q || !q.length) { return null; }
	var method = (entry.method || 'GET').toUpperCase();
	var url = entry.url;
	var ts = entry.ts || Date.now();
	var best = -1;
	var bestDiff = Infinity;
	var i;
	for (i = 0; i < q.length; i++) {
		var p = q[i];
		if (p.url === url && p.method.toUpperCase() === method) {
			var diff = Math.abs(p.ts - ts);
			if (diff < bestDiff) {
				bestDiff = diff;
				best = i;
			}
		}
	}
	if (best >= 0 && bestDiff < 15000) {
		return q.splice(best, 1)[0].headers;
	}
	return null;
}

function _enrichEntryHeaders(tabId, entry) {
	var netH = _takeMatchingNetHeaders(tabId, entry);
	if (netH && netH.length) {
		entry.headers = mergeHeaderLists(netH, entry.headers || []);
	}
	return entry;
}

var _logPopupByTab = Object.create(null);
var _logPopupWindowTab = Object.create(null);

function _isLogPopupOpenForTab(tabId) {
	var set = _logPopupByTab[tabId];
	return !!(set && set.size > 0);
}

function _broadcastLogPopupState(tabId) {
	chrome.runtime.sendMessage({
		action: 'logPopupStateChanged',
		tabId: tabId,
		open: _isLogPopupOpenForTab(tabId)
	}).catch(function() {});
}

function onLogPopupOpened(tabId, windowId) {
	if (tabId === undefined || tabId === null || tabId < 0 || windowId == null) { return; }
	if (!_logPopupByTab[tabId]) { _logPopupByTab[tabId] = new Set(); }
	var wasEmpty = _logPopupByTab[tabId].size === 0;
	_logPopupByTab[tabId].add(windowId);
	_logPopupWindowTab[windowId] = tabId;
	if (wasEmpty) {
		_broadcastLogPopupState(tabId);
	}
}

function onLogPopupClosed(windowId) {
	var tabId = _logPopupWindowTab[windowId];
	delete _logPopupWindowTab[windowId];
	if (tabId === undefined || tabId === null) { return; }
	var set = _logPopupByTab[tabId];
	if (!set) { return; }
	set.delete(windowId);
	if (set.size === 0) {
		delete _logPopupByTab[tabId];
		_broadcastLogPopupState(tabId);
	}
}

function safeTabsSendMessage(tabId, message) {
	if (tabId === undefined || tabId === null || tabId < 0) { return; }
	chrome.tabs.sendMessage(tabId, message).catch(function(e) {
		if (_isNoTabError(e)) { _purgeTab(tabId); }
	});
}

var _blacklist = [];
const _blacklistReady = chrome.storage.local.get('blacklist').then(function(r) {
	_blacklist = r.blacklist || [];
}).catch(function() {});

var _fileBlacklist = [];
const _fileBlacklistReady = chrome.storage.local.get('fileBlacklist').then(function(r) {
	_fileBlacklist = r.fileBlacklist || [];
}).catch(function() {});

chrome.storage.onChanged.addListener(function(changes) {
	if (changes.blacklist) { _blacklist = changes.blacklist.newValue || []; }
	if (changes.fileBlacklist) { _fileBlacklist = changes.fileBlacklist.newValue || []; }
});

function _matchBLHostname(entry, hostname) {
	if (entry.includeSubdomains) {
		return hostname === entry.hostname || hostname.endsWith('.' + entry.hostname);
	}
	return hostname === entry.hostname;
}

function _matchBLPath(entryPath, pathname) {
	if (!entryPath) { return true; }
	var ep = entryPath.startsWith('/') ? entryPath : '/' + entryPath;
	ep = ep.replace(/\/+$/, '') || '/';
	return pathname === ep || pathname.startsWith(ep + '/') || pathname.startsWith(ep + '?') || pathname.startsWith(ep + '#');
}

function _isBlacklisted(url) {
	if (!_blacklist.length) { return false; }
	var parsed;
	try { parsed = new URL(url); } catch (e) { return false; }
	var hostname = parsed.hostname;
	var pathname = parsed.pathname || '/';
	var matched = _blacklist.some(function(entry) {
		return !entry.exclude && _matchBLHostname(entry, hostname) && _matchBLPath(entry.path, pathname);
	});
	if (!matched) { return false; }
	var excluded = _blacklist.some(function(entry) {
		return entry.exclude && _matchBLHostname(entry, hostname) && _matchBLPath(entry.path, pathname);
	});
	return !excluded;
}

function _getUrlExtension(url) {
	try {
		var pathname = new URL(url).pathname;
		var last = pathname.substring(pathname.lastIndexOf('/') + 1);
		var dot = last.lastIndexOf('.');
		return dot === -1 ? '' : last.substring(dot + 1).toLowerCase();
	} catch (e) { return ''; }
}

function _isFileBlacklisted(url) {
	if (!_fileBlacklist.length) { return false; }
	var ext = _getUrlExtension(url);
	return ext !== '' && _fileBlacklist.indexOf(ext) !== -1;
}

const _restored = chrome.storage.session.get(null).then(function(all) {
	Object.keys(all).forEach(function(key) {
		if (key.startsWith('tab_')) {
			var id = parseInt(key.slice(4), 10);
			if (!isNaN(id)) { tabs[id] = all[key]; }
		}
	});
}).catch(function() {});

function _pruneClosedTabs(openIds) {
	Object.keys(tabs).forEach(function(k) {
		var tid = parseInt(k, 10);
		if (!isNaN(tid) && !openIds.has(tid)) { _purgeTab(tid); }
	});
}

const _pruneDeadTabs = _restored.then(function() {
	return chrome.tabs.query({});
}).then(function(openTabs) {
	_pruneClosedTabs(new Set(openTabs.map(function(t) { return t.id; })));
	openTabs.forEach(function(t) {
		var data = tabs[t.id];
		if (data && data.forms && data.forms.length) {
			safeActionEnable(t.id);
			updateActionBadge(t.id);
		}
	});
}).catch(function() {});

async function _persistTab(id) {
	if (!tabs[id]) { return; }
	try {
		await chrome.storage.session.set({ ['tab_' + id]: tabs[id] });
	} catch (e) {}
}

chrome.action.disable();

chrome.runtime.onInstalled.addListener(async function() {
	if (!await getStorage('tabAutoFocus')) {
		await setStorage('tabAutoFocus', 'true');
	}
});

chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
	const id = sender.tab?.id;

	if (id !== undefined && !tabs[id]) {
		tabs[id] = {};
	}

	if (request.action === 'getTabData') {
		_pruneDeadTabs.then(function() {
			if (request.tabId !== undefined) {
				var result = {};
				result[request.tabId] = tabs[request.tabId] || {};
				sendResponse(result);
			} else {
				var wsOnly = {};
				Object.keys(tabs).forEach(function(k) {
					var t = tabs[k];
					if (t && t.forms) {
						var wsForms = t.forms.filter(function(f) { return f.type === 'WS'; });
						if (wsForms.length) { wsOnly[k] = { forms: wsForms }; }
					}
				});
				sendResponse(wsOnly);
			}
		});
		return true;
	}

	if (request.action === 'updateBlacklist') {
		_blacklist = request.blacklist || [];
		sendResponse({ ok: true });
		return;
	}

	if (request.action === 'updateFileBlacklist') {
		_fileBlacklist = request.fileBlacklist || [];
		sendResponse({ ok: true });
		return;
	}

	if (request.action === 'wsSend') {
		var wsMsg = { action: 'wsSend', wsUrl: request.wsUrl, message: request.message };
		if (request.tabId !== undefined && request.tabId !== null) {
			safeTabsSendMessage(request.tabId, wsMsg);
		} else {
			chrome.tabs.query({ active: true, currentWindow: true }, function(queried) {
				if (queried[0]) { safeTabsSendMessage(queried[0].id, wsMsg); }
			});
		}
		sendResponse({ ok: true });
		return;
	}

	if (request.action === 'clearOrphanedSessions') {
		chrome.tabs.query({}, function(openTabs) {
			var openIds = new Set(openTabs.map(function(t) { return t.id; }));
			_pruneClosedTabs(openIds);
			chrome.storage.session.get(null, function(all) {
				var orphanKeys = Object.keys(all).filter(function(k) {
					if (!k.startsWith('tab_')) { return false; }
					var tid = parseInt(k.slice(4), 10);
					return !isNaN(tid) && !openIds.has(tid);
				});
				if (orphanKeys.length) {
					chrome.storage.session.remove(orphanKeys, function() {
						sendResponse({ removed: orphanKeys.length });
					});
				} else {
					sendResponse({ removed: 0 });
				}
			});
		});
		return true;
	}

	if (request.action === 'logPopupOpened') {
		onLogPopupOpened(request.tabId, request.windowId);
		sendResponse({ ok: true });
		return;
	}

	if (request.action === 'isLogPopupOpenForTab') {
		sendResponse({ open: _isLogPopupOpenForTab(request.tabId) });
		return;
	}

	if (request.action === 'togglePause') {
		const tabId = request.tabId;
		if (!tabs[tabId]) { tabs[tabId] = {}; }
		tabs[tabId].paused = !tabs[tabId].paused;
		_persistTab(tabId).catch(function() {});
		sendResponse({ paused: !!tabs[tabId].paused });
		return;
	}

	if (request.action === 'clearForms') {
		const tabId = request.tabId;
		if (tabs[tabId]) {
			tabs[tabId].forms = [];
			_persistTab(tabId).catch(function() {});
		} else {
			chrome.storage.session.remove('tab_' + tabId).catch(function() {});
		}
		updateActionBadge(tabId);
		sendResponse({ ok: true });
		return;
	}

	if (request.action === 'setForms') {
		const tabId = request.tabId;
		if (!tabs[tabId]) { tabs[tabId] = {}; }
		tabs[tabId].forms = request.forms || [];
		_persistTab(tabId).catch(function() {});
		updateActionBadge(tabId);
		sendResponse({ ok: true });
		return;
	}

	if (request.action === 'pageFetch') {
		var fetchTabId = request.tabId;
		if (fetchTabId === undefined || fetchTabId === null || fetchTabId < 0) {
			sendResponse({ ok: false, error: 'No monitored tab' });
			return;
		}
		chrome.tabs.sendMessage(fetchTabId, {
			action: 'pageFetch',
			payload: request.payload
		}, function (res) {
			if (chrome.runtime.lastError) {
				sendResponse({ ok: false, error: chrome.runtime.lastError.message });
			} else {
				sendResponse(res || { ok: false, error: 'No response from page' });
			}
		});
		return true;
	}

	if (request.action === 'setFormNote') {
		const tabId = request.tabId;
		if (tabs[tabId] && tabs[tabId].forms) {
			var noteForm = tabs[tabId].forms.find(function(f) { return f._id === request.formId; });
			if (noteForm) {
				noteForm.note = request.note || '';
				_persistTab(tabId).catch(function() {});
			}
		}
		sendResponse({ ok: true });
		return;
	}

	(function() {
		(async function() {
			try {
				if (id === undefined) { return; }
				if (request.action === 'noScripts' && !(await getStorage('disableRequestLogging'))) {
					if (!tabs[id]) { return; }
					tabs[id].noScripts = true;
					safeActionEnable(id);
				} else if (request.action === 'yesScripts') {
					if (!tabs[id]) { return; }
					delete tabs[id].noScripts;
					if (await getStorage('disableRequestLogging')) {
						sendResponse(true);
					}
				} else if (!(await getStorage('disableRequestLogging'))) {
					if (!tabs[id]) { return; }
					await _blacklistReady;
					await _fileBlacklistReady;
					if (!tabs[id]) { return; }
					if (!tabs[id].paused && !_isBlacklisted(request.url) && !_isFileBlacklisted(request.url)) {
						if (!tabs[id].forms) { tabs[id].forms = []; }
						var entry = _enrichEntryHeaders(id, request);
						if (entry._id === undefined) {
							entry._id = tabs[id].forms.length;
						}
						tabs[id].forms.push(entry);
						safeActionEnable(id);
						updateActionBadge(id);
						await _persistTab(id);
					}
				}
			} catch (error) {
				console.error(error);
			} finally {
				try { sendResponse(); } catch (e) {}
			}
		})();
	})();

	return true;
});

chrome.tabs.onUpdated.addListener(function(id) {
	if (tabs[id] && tabs[id].forms) {
		safeActionEnable(id);
		updateActionBadge(id);
	}
});

chrome.tabs.onRemoved.addListener(function(id) {
	if (_logPopupByTab[id]) {
		delete _logPopupByTab[id];
		_broadcastLogPopupState(id);
	}
	_purgeTab(id);
});

chrome.windows.onRemoved.addListener(function(windowId) {
	onLogPopupClosed(windowId);
});

chrome.webRequest.onBeforeSendHeaders.addListener(
	function (details) {
		_pushNetHeaders(details.tabId, details);
	},
	{ urls: ['<all_urls>'] },
	['requestHeaders']
);

chrome.webRequest.onCompleted.addListener(
	function(details) {
		var tabId = details.tabId;
		if (tabId < 0 || !tabs[tabId] || !tabs[tabId].forms || !tabs[tabId].forms.length) { return; }
		var url = details.url;
		var contentLen = null, contentType = null;
		(details.responseHeaders || []).forEach(function(h) {
			var n = h.name.toLowerCase();
			if (n === 'content-length') { contentLen = parseInt(h.value) || 0; }
			if (n === 'content-type') { contentType = h.value.split(';')[0].trim(); }
		});
		var forms = tabs[tabId].forms;
		for (var i = forms.length - 1; i >= 0; i--) {
			if (forms[i].url === url && (forms[i].status === null || forms[i].status === undefined)) {
				forms[i].status = details.statusCode;
				if (forms[i].ts) {
					forms[i].duration = Math.max(0, Date.now() - forms[i].ts);
				}
				if (contentLen !== null && contentLen > 0) { forms[i].size = contentLen; }
				if (contentType) { forms[i].contentType = contentType; }
				_persistTab(tabId).catch(function() {});
				chrome.runtime.sendMessage({
					action: 'formUpdated',
					tabId: tabId,
					formId: forms[i]._id,
					patch: {
						status: forms[i].status,
						duration: forms[i].duration,
						size: forms[i].size,
						contentType: forms[i].contentType
					}
				}).catch(function() {});
				break;
			}
		}
	},
	{ urls: ['<all_urls>'] },
	['responseHeaders']
);
