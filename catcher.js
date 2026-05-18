(function () {

    if (!window.__RM_NATIVES__) {
        window.__RM_NATIVES__ = {
            fetch: window.fetch,
            WebSocket: window.WebSocket,
            XHR: {
                open: XMLHttpRequest.prototype.open,
                setRequestHeader: XMLHttpRequest.prototype.setRequestHeader,
                send: XMLHttpRequest.prototype.send
            },
            formSubmit: HTMLFormElement.prototype.submit,
            sendBeacon: navigator.sendBeacon ? navigator.sendBeacon.bind(navigator) : null
        };
    }

    if (window.__RM_HOOKED__) {
        return;
    }

    var i, j, script,
        button,
        formCatcher,
        onClickCapture,
        onRmMessage,
        observer,

        getBoundary = function (data) {
            var i,
                chars = '0123456789AaBbCcDdEeFfGgHhIiJjKkLlMmNnOoPpQqRrSsTtUuVvWwXxYyZz',
                boundary = '----WebKitFormBoundary';

            for (i = 0; i < 16; i++) {
                boundary += chars[Math.floor(Math.random() * 62)];
            }

            for (i = 0; i < data.length; i++) {
                if (data[i][0].match(boundary) || data[i][1].match(boundary)) {
                    boundary = getBoundary(data);
                    break;
                }
            }

            return boundary;
        },

        array = function () {
            var a = window.Array.apply(window, arguments);
            a.toJSON = undefined;
            return a;
        },

        serializeForm = function (form) {
            var url = form.getAttribute('action') || '',
                method = form.getAttribute('method') && form.getAttribute('method').toUpperCase() == 'POST' ? 'POST' : 'GET',
                data = array(),
                multipart = form.getAttribute('enctype') &&
                    form.getAttribute('enctype').substr(0, 19).toLowerCase() == 'multipart/form-data'
                    ? true : false;

            for (i = 0; i < form.length; i++) {
                if (form[i].name && form[i].getAttribute('disabled') === null) {
                    if (multipart && method == 'POST' && form[i].nodeName == 'INPUT' && form[i].type.toUpperCase() == 'FILE' && form[i].files.length) {
                        for (j = 0; j < form[i].files.length; j++) {
                            data.push(
                                'Content-Disposition: form-data; name="' + encodeURIComponent(form[i].name) + '"; ' +
                                'filename="' + encodeURIComponent(form[i].files[j].name) + '"\n' +
                                'Content-Type: ' + (form[i].files[j].type || 'text/plain') + '\n\n' +
                                '[File contents not captured]'
                            );
                        }
                    } else if (
                        (form[i].nodeName == 'INPUT' &&
                            (form[i].type.toUpperCase() == 'RADIO' || form[i].type.toUpperCase() == 'CHECKBOX' ? form[i].checked : true) &&
                            (form[i].type.toUpperCase() == 'SUBMIT' ? form[i].isSameNode(button) : true)) ||
                        form[i].nodeName == 'SELECT' ||
                        form[i].nodeName == 'BUTTON' ||
                        form[i].nodeName == 'TEXTAREA'
                    ) {
                        data.push(array(form[i].name, form[i].value));
                    }
                }
            }

            if (method == 'GET') {
                if (url.indexOf('#') != -1) {
                    url = url.substr(0, url.indexOf('#'));
                }
                if (url.indexOf('?') != -1 && url.charAt(url.length - 1) != '&') {
                    url += '&';
                } else {
                    url += '?';
                }

                for (i = 0; i < data.length; i++) {
                    url += (i ? '&' : '') + encodeURIComponent(data[i][0]) + '=' + encodeURIComponent(data[i][1]);
                }

                data = array();
            }

            return {
                'type': 'Form',
                'method': method,
                'url': url,
                'headers': method == 'POST' ? array(array(
                    'Content-Type',
                    multipart ? 'multipart/form-data; boundary=' + getBoundary(data) : 'application/x-www-form-urlencoded'
                )) : array(),
                'data': data
            };
        };

    for (i = 0; i < document.scripts.length; i++) {
        if (document.scripts[i].dataset.anu === 'request-maker') {
            script = document.scripts[i];
            break;
        }
    }
    if (!script) {
        return;
    }

    var natives = window.__RM_NATIVES__;

    window.__RM_HOOKED__ = true;

    var EVT = script.dataset.rmEvent;
    var RM_TOKEN = script.dataset.rmToken || '';

    var previousFetch = window.fetch;
    var NativeWebSocket = natives.WebSocket || null;
    var previousWebSocket = window.WebSocket;
    var previousOpen = XMLHttpRequest.prototype.open;
    var previousSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
    var previousSend = XMLHttpRequest.prototype.send;
    var previousFormSubmit = HTMLFormElement.prototype.submit;
    var trueNativeSendBeacon = natives.sendBeacon;
    var previousSendBeacon = navigator.sendBeacon;

    var xhrMeta = new WeakMap();
    var _wsConnections = {};

    onRmMessage = function (e) {
        if (e.source !== window) { return; }
        if (!RM_TOKEN || !e.data || e.data.__rmWsSend !== RM_TOKEN) { return; }
        var pool = _wsConnections[String(e.data.url)] || [];
        if (pool.length) {
            try { pool[pool.length - 1].send(e.data.message); } catch (err) {}
        }
    };
    window.addEventListener('message', onRmMessage);

    function restoreXHRAndForm() {
        window.removeEventListener('message', onRmMessage);
        XMLHttpRequest.prototype.open = previousOpen;
        XMLHttpRequest.prototype.setRequestHeader = previousSetRequestHeader;
        XMLHttpRequest.prototype.send = previousSend;
        if (onClickCapture) {
            window.removeEventListener('click', onClickCapture, true);
        }
        if (formCatcher) {
            window.removeEventListener('submit', formCatcher, true);
        }
        HTMLFormElement.prototype.submit = previousFormSubmit;
        window.fetch = previousFetch;
        if (NativeWebSocket) {
            window.WebSocket = previousWebSocket;
        }
        if (previousSendBeacon) {
            navigator.sendBeacon = previousSendBeacon;
        }
        delete window.__RM_HOOKED__;
        if (observer) {
            observer.disconnect();
        }
    }

    observer = new MutationObserver(function (mutationsList) {
        for (var m = 0; m < mutationsList.length; m++) {
            var mutation = mutationsList[m];
            if (mutation.removedNodes.length) {
                for (var n = 0; n < mutation.removedNodes.length; n++) {
                    if (mutation.removedNodes[n].isSameNode(script)) {
                        restoreXHRAndForm();
                        return;
                    }
                }
            }
        }
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });

    if (window.EventSource) {
        var NativeEventSource = window.EventSource;
        window.EventSource = function (url, config) {
            var es = new NativeEventSource(url, config);
            var esUrl = url.toString();
            var esTs = Date.now();

            function dispatchSSE(method, bodyText, status) {
                var ev = document.createEvent('CustomEvent');
                ev.initCustomEvent(EVT, false, false, {
                    'type': 'SSE',
                    'method': method,
                    'url': esUrl,
                    'headers': array(),
                    'data': bodyText ? array(bodyText) : array(),
                    'ts': esTs,
                    'status': status !== undefined ? status : null,
                    'duration': Math.max(0, Date.now() - esTs)
                });
                script.dispatchEvent(ev);
            }

            es.addEventListener('open', function () {
                dispatchSSE('CONNECT', '', 200);
            });
            es.addEventListener('message', function (e) {
                var preview = (e.data || '').toString();
                if (preview.length > 4000) { preview = preview.slice(0, 4000) + '\u2026'; }
                dispatchSSE('MESSAGE', preview, null);
            });
            es.addEventListener('error', function () {
                if (es.readyState === NativeEventSource.CLOSED) {
                    dispatchSSE('CLOSE', '', 0);
                }
            });
            return es;
        };
        window.EventSource.prototype = NativeEventSource.prototype;
        window.EventSource.CONNECTING = NativeEventSource.CONNECTING;
        window.EventSource.OPEN = NativeEventSource.OPEN;
        window.EventSource.CLOSED = NativeEventSource.CLOSED;
    }

    if (NativeWebSocket) {
        window.WebSocket = function (url, protocols) {
            var ws = protocols ? new NativeWebSocket(url, protocols) : new NativeWebSocket(url);
            var self = this;
            var wsKey = String(url);

            if (!_wsConnections[wsKey]) { _wsConnections[wsKey] = []; }
            _wsConnections[wsKey].push(ws);

            ws.addEventListener('open', function () {
                var ev = document.createEvent('CustomEvent');
                ev.initCustomEvent(EVT, false, false, {
                    'type': 'WS', 'method': 'CONNECT', 'url': wsKey,
                    'headers': array(), 'data': array(), 'ts': Date.now(), 'status': 101
                });
                script.dispatchEvent(ev);
            });

            ws.addEventListener('close', function () {
                if (_wsConnections[wsKey]) {
                    _wsConnections[wsKey] = _wsConnections[wsKey].filter(function (w) { return w !== ws; });
                }
            });

            ['onopen', 'onmessage', 'onerror', 'onclose'].forEach(function (evt) {
                Object.defineProperty(self, evt, {
                    get: function () { return ws[evt]; },
                    set: function (v) { ws[evt] = v; },
                    configurable: true
                });
            });
            ['readyState', 'protocol', 'extensions', 'bufferedAmount',
             'binaryType', 'url', 'OPEN', 'CLOSED', 'CONNECTING', 'CLOSING'].forEach(function (prop) {
                Object.defineProperty(self, prop, {
                    get: function () { return ws[prop]; },
                    set: function (v) { try { ws[prop] = v; } catch (e) {} },
                    configurable: true
                });
            });

            self.addEventListener    = function () { ws.addEventListener.apply(ws, arguments); };
            self.removeEventListener = function () { ws.removeEventListener.apply(ws, arguments); };
            self.close = function (code, reason) { ws.close(code, reason); };

            self.send = function (data) {
                var bodyText;
                if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
                    bodyText = '[Binary, ' + (data.byteLength || (data.buffer && data.buffer.byteLength) || '?') + ' bytes]';
                } else if (typeof Blob !== 'undefined' && data instanceof Blob) {
                    bodyText = '[Blob, ' + data.size + ' bytes]';
                } else {
                    bodyText = data.toString();
                }
                var ev = document.createEvent('CustomEvent');
                ev.initCustomEvent(EVT, false, false, {
                    'type': 'WS', 'method': 'SEND', 'url': wsKey,
                    'headers': array(), 'data': array(bodyText), 'ts': Date.now(), 'status': null
                });
                script.dispatchEvent(ev);
                ws.send(data);
            };

            return self;
        };
        window.WebSocket.prototype  = NativeWebSocket.prototype;
        window.WebSocket.OPEN       = NativeWebSocket.OPEN;
        window.WebSocket.CLOSED     = NativeWebSocket.CLOSED;
        window.WebSocket.CONNECTING = NativeWebSocket.CONNECTING;
        window.WebSocket.CLOSING    = NativeWebSocket.CLOSING;
    }

    if (trueNativeSendBeacon) {
        navigator.sendBeacon = function (url, data) {
            var bodyText;
            if (!data) {
                bodyText = '';
            } else if (typeof data === 'string') {
                bodyText = data;
            } else if (data instanceof URLSearchParams) {
                bodyText = data.toString();
            } else if (data instanceof FormData) {
                bodyText = '[FormData]';
                try {
                    var _fd_parts = [];
                    data.forEach(function (val, key) {
                        if (typeof File !== 'undefined' && val instanceof File) {
                            _fd_parts.push(key + '=[File: ' + val.name + ', ' + val.size + ' bytes]');
                        } else {
                            _fd_parts.push(key + '=' + String(val));
                        }
                    });
                    if (_fd_parts.length) { bodyText = _fd_parts.join('\n'); }
                } catch (e) {}
            } else if (typeof Blob !== 'undefined' && data instanceof Blob) {
                bodyText = '[Blob, ' + data.size + ' bytes]';
            } else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
                bodyText = '[Binary]';
            } else {
                bodyText = data.toString();
            }
            var ev = document.createEvent('CustomEvent');
            ev.initCustomEvent(EVT, false, false, {
                'type': 'Beacon', 'method': 'POST', 'url': url.toString(),
                'headers': array(), 'data': bodyText ? array(bodyText) : array(),
                'ts': Date.now(), 'status': null
            });
            script.dispatchEvent(ev);
            return trueNativeSendBeacon(url, data);
        };
    }

    window.fetch = function (input, init) {
        var method, url, safeHeaders, bodyPromise;

        if (input instanceof Request) {
            var cloned = input.clone();
            method = input.method ? input.method.toUpperCase() : 'GET';
            url    = input.url;
            safeHeaders = array();
            input.headers.forEach(function (value, name) {
                safeHeaders.push(array(name, value));
            });
            if (init && init.headers) {
                var initHeaders = new Headers(init.headers);
                initHeaders.forEach(function (value, name) {
                    safeHeaders.push(array(name, value));
                });
            }
            bodyPromise = cloned.text().catch(function () { return ''; });
        } else {
            url    = (input || '').toString();
            method = (init && init.method ? init.method.toUpperCase() : 'GET');
            safeHeaders = array();
            if (init && init.headers) {
                var h = new Headers(init.headers);
                h.forEach(function (value, name) {
                    safeHeaders.push(array(name, value));
                });
            }
            var rawBody = (init && init.body !== undefined) ? init.body : null;
            if (rawBody === null || rawBody === undefined) {
                bodyPromise = Promise.resolve('');
            } else if (rawBody instanceof FormData) {
                var _fbd = array();
                try {
                    rawBody.forEach(function (val, key) {
                        _fbd.push(typeof File !== 'undefined' && val instanceof File
                            ? array(key, '[File: ' + val.name + ', ' + val.size + ' bytes]')
                            : array(key, String(val)));
                    });
                } catch (e) {}
                bodyPromise = Promise.resolve(_fbd.length ? _fbd : array('[FormData: empty]'));
            } else if (rawBody instanceof ArrayBuffer || ArrayBuffer.isView(rawBody)) {
                try {
                    bodyPromise = Promise.resolve(new TextDecoder('utf-8').decode(rawBody));
                } catch (e) {
                    bodyPromise = Promise.resolve('[Binary, ' + (rawBody.byteLength || (rawBody.buffer && rawBody.buffer.byteLength) || '?') + ' bytes]');
                }
            } else {
                bodyPromise = Promise.resolve(rawBody.toString());
            }
        }

        var fetchResult = previousFetch.apply(this, arguments);
        var captureTs = Date.now();

        function dispatchFetch(bodyData, status) {
            var data = Array.isArray(bodyData) ? bodyData : (bodyData ? array(bodyData) : array());
            var event = document.createEvent('CustomEvent');
            event.initCustomEvent(EVT, false, false, {
                'type': 'Fetch', 'method': method, 'url': url,
                'headers': safeHeaders, 'data': data,
                'status': status, 'ts': captureTs,
                'duration': Math.max(0, Date.now() - captureTs)
            });
            script.dispatchEvent(event);
        }

        fetchResult.then(function (res) {
            var status = res.status;
            bodyPromise.then(function (bodyText) { dispatchFetch(bodyText, status); });
        }).catch(function () {
            bodyPromise.then(function (bodyText) { dispatchFetch(bodyText, 0); });
        });

        return fetchResult;
    };

    XMLHttpRequest.prototype.open = function (method, url) {
        previousOpen.apply(this, arguments);
        xhrMeta.set(this, {
            'type': 'XHR',
            'method': method.toUpperCase(),
            'url': url.toString()
        });
    };

    XMLHttpRequest.prototype.setRequestHeader = function (header, value) {
        previousSetRequestHeader.apply(this, arguments);

        var meta = xhrMeta.get(this);
        if (!meta) { return; }

        header = header === null || header === undefined ? header : header.toString();
        value = value === null || value === undefined ? value : value.toString();

        if (!meta.headers) {
            meta.headers = array();
        }
        meta.headers.push(array(header, value));
    };

    XMLHttpRequest.prototype.send = function (data) {
        var meta = xhrMeta.get(this);
        if (!meta) {
            return previousSend.apply(this, arguments);
        }

        if (data === null || data === undefined) {
            meta.data = array();
        } else if (data instanceof FormData) {
            var _xfd = array();
            try {
                data.forEach(function (val, key) {
                    _xfd.push(typeof File !== 'undefined' && val instanceof File
                        ? array(key, '[File: ' + val.name + ', ' + val.size + ' bytes]')
                        : array(key, String(val)));
                });
            } catch (e) {}
            meta.data = _xfd.length ? _xfd : array('[FormData: empty]');
        } else if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
            try {
                meta.data = array(new TextDecoder('utf-8').decode(data));
            } catch (e) {
                meta.data = array('[Binary, ' + (data.byteLength || (data.buffer && data.buffer.byteLength) || '?') + ' bytes]');
            }
        } else {
            meta.data = array(data.toString());
        }
        meta.ts = Date.now();

        var captureData = meta;
        xhrMeta.delete(this);

        previousSend.apply(this, arguments);

        this.addEventListener('readystatechange', function () {
            if (this.readyState === 4) {
                captureData.status = this.status;
                captureData.duration = Math.max(0, Date.now() - (captureData.ts || Date.now()));
                var event = document.createEvent('CustomEvent');
                event.initCustomEvent(EVT, false, false, captureData);
                script.dispatchEvent(event);
            }
        });
    };

    onClickCapture = function (event) {
        if (
            (event.target.nodeName == 'INPUT' && event.target.type && event.target.type.toUpperCase() == 'SUBMIT') ||
            (event.target.nodeName == 'BUTTON' && (!event.target.type || (event.target.type.toUpperCase() != 'BUTTON' && event.target.type.toUpperCase() != 'RESET')))
        ) {
            button = event.target;
            setTimeout(function () {
                delete button;
            }, 0);
        }
    };
    window.addEventListener('click', onClickCapture, true);

    window.addEventListener('submit', formCatcher = function (event) {
        var data = serializeForm(event.target);
        data.ts = Date.now();
        data.status = null;
        var result = document.createEvent('CustomEvent');
        result.initCustomEvent(EVT, false, false, data);
        script.dispatchEvent(result);
    }, true);

    HTMLFormElement.prototype.submit = function () {
        previousFormSubmit.apply(this, arguments);
        formCatcher({ 'target': this });
    };

})();
