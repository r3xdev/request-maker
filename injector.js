var script, noscript;

function absolutify(url) {
	if (!/^(https?|wss?):\/\//.test(url)) {
		if (url === '') {
			url = location.origin + location.pathname;
		} else if (!url) {
			url = location.origin + location.pathname + location.search;
		} else if (/^\?/.test(url)) {
			url = location.origin + location.pathname + url;
		} else if (/^\/\//.test(url)) {
			url = location.protocol + url;
		} else if (/^\//.test(url)) {
			url = location.origin + url;
		} else {
			url = location.origin + location.pathname.substring(0, location.pathname.lastIndexOf('/') + 1) + url;
		}
	}

	return url.replace(/(^(https?|wss?):\/\/[^\/]+)(\/[^\?]+)(\?|$)/i, function ($0, $1, _proto, $3, $4) {
		$3 = $3.replace(/\\/g, '/');
		while ($3 != ($3 = $3.replace(/\/\.(\/|$)/g, '/')));
		while ($3 != ($3 = $3.replace(/(^|\/[^\/]+)\/\.\.(\/|$)/g, '/')));
		return $1 + $3 + $4;
	});
}

function injectCatcher() {
	if (document.querySelector('script[data-anu="request-maker"]')) {
		return;
	}

	script = document.createElement('script');
	script.type = 'text/javascript';
	script.dataset.anu = 'request-maker';
	script.dataset.rmEvent = chrome.runtime.id;
	script.dataset.rmToken = Math.random().toString(36).slice(2) + Date.now().toString(36);
	script.src = chrome.runtime.getURL('catcher.js');

	script.addEventListener(chrome.runtime.id, function (event) {
		try {
			if (!chrome.runtime?.id) { return; }
			chrome.runtime.sendMessage({
				anu: true,
				type: event.detail.type,
				method: event.detail.method,
				url: absolutify(event.detail.url),
				headers: event.detail.headers ? event.detail.headers : [],
				data: event.detail.data,
				ts: event.detail.ts || Date.now(),
				status: event.detail.status !== undefined ? event.detail.status : null
			});
		} catch (e) {
			if (e.message && e.message.includes('Extension context invalidated')) { return; }
			throw e;
		}
	});

	chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
		if (msg.action === 'wsSend' && script && script.dataset.rmToken) {
			window.postMessage({
				__rmWsSend: script.dataset.rmToken,
				url: msg.wsUrl,
				message: msg.message
			}, '*');
			return;
		}
		if (msg.action === 'pageFetch' && msg.payload) {
			var p = msg.payload;
			var opts = {
				method: p.method || 'GET',
				credentials: p.credentials || 'include',
				headers: p.headers || {}
			};
			if (p.body != null && p.body !== '' && opts.method !== 'GET' && opts.method !== 'HEAD') {
				opts.body = p.body;
			}
			fetch(p.url, opts).then(function (res) {
				return res.text().then(function (text) {
					var rh = {};
					res.headers.forEach(function (v, k) { rh[k] = v; });
					sendResponse({
						ok: true,
						status: res.status,
						statusText: res.statusText,
						responseHeaders: rh,
						body: text,
						contentType: res.headers.get('content-type') || ''
					});
				});
			}).catch(function (err) {
				sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
			});
			return true;
		}
	});

	document.documentElement.prepend(script);
}

try {
	noscript = document.createElement('noscript');
	noscript.innerText = 'no scripts?';
	noscript.style.display = 'block';
	noscript.style.visibility = 'hidden';
	noscript.style.position = 'fixed';
	document.documentElement.appendChild(noscript);
	if (noscript.clientHeight) {
		if (window == window.top) {
			chrome.runtime.sendMessage({ action: 'noScripts' });
		}
		document.documentElement.removeChild(noscript);
		throw new Error('JavaScript is disabled');
	}
	document.documentElement.removeChild(noscript);

	chrome.runtime.sendMessage({ action: 'yesScripts' }, function(data) {
		if (chrome.runtime.lastError) { return; }
		if (data) { return; }
		injectCatcher();
	});
} catch (e) {
	if (e.message != 'JavaScript is disabled') {
		throw e;
	}
}
