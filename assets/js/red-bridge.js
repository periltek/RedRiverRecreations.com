/* The Red page bridge - UniWebView 5 URL messaging for the public pages.
   Page -> Unity: uniwebview://command?_rid=...&args
   Unity -> Page: window.RedBridge.receive({requestId, ok, error, data})

   On the open web nothing attaches, so RedBridge.isAttached() stays false and the radio
   keeps playing in the page. Inside the app the bridge attaches and the radio hands
   playback to the native tuner instead of opening a second stream. */
(function () {
  'use strict';

  var pending = Object.create(null);
  var sequence = 0;
  var attached = false;

  function toast(text) {
    if (!document.body) { return; }
    var element = document.createElement('div');
    element.className = 'red-toast';
    element.textContent = text;
    document.body.appendChild(element);
    window.requestAnimationFrame(function () { element.classList.add('is-visible'); });
    window.setTimeout(function () {
      element.classList.remove('is-visible');
      window.setTimeout(function () {
        if (element.parentNode) { element.parentNode.removeChild(element); }
      }, 220);
    }, 2600);
  }

  function request(command, args) {
    args = args || {};

    if (!attached) {
      return Promise.resolve({ ok: false, error: 'bridge_unavailable', command: command });
    }

    return new Promise(function (resolve) {
      var id = 'r' + (++sequence).toString(36) + Math.floor(Math.random() * 1000000).toString(36);
      var timer = window.setTimeout(function () {
        delete pending[id];
        resolve({ ok: false, error: 'timeout', command: command });
      }, 8000);

      pending[id] = { resolve: resolve, timer: timer };

      var query = '_rid=' + encodeURIComponent(id);
      Object.keys(args).forEach(function (key) {
        var value = args[key];
        if (value === undefined || value === null) { return; }
        query += '&' + encodeURIComponent(key) + '=' + encodeURIComponent(String(value));
      });

      var url = 'uniwebview://' + encodeURIComponent(command) + '?' + query;
      var link = document.createElement('a');
      link.href = url;
      link.style.display = 'none';
      link.setAttribute('aria-hidden', 'true');
      document.body.appendChild(link);
      link.click();
      window.setTimeout(function () {
        if (link.parentNode) { link.parentNode.removeChild(link); }
      }, 60);
    });
  }

  function receive(payload) {
    var data = payload;
    if (typeof payload === 'string') {
      try { data = JSON.parse(payload); } catch (error) { return false; }
    }
    if (!data || !data.requestId) { return false; }

    var entry = pending[data.requestId];
    if (!entry) { return false; }

    window.clearTimeout(entry.timer);
    delete pending[data.requestId];
    entry.resolve(data);
    return true;
  }

  function attach(version) {
    attached = true;
    document.documentElement.setAttribute('data-red-bridge', version || 'on');
  }

  function actionFor(node) {
    while (node && node !== document.body) {
      if (node.getAttribute) {
        var action = node.getAttribute('data-unity-action');
        if (action) { return { node: node, action: action }; }
      }
      node = node.parentNode;
    }
    return null;
  }

  document.addEventListener('click', function (event) {
    var found = actionFor(event.target);
    if (!found) { return; }

    event.preventDefault();

    var args = {};
    var attributes = found.node.attributes;
    for (var i = 0; i < attributes.length; i++) {
      var name = attributes[i].name;
      if (name.indexOf('data-') === 0 && name !== 'data-unity-action') {
        args[name.slice(5)] = attributes[i].value;
      }
    }

    request(found.action, args).then(function (response) {
      if (response && response.ok === false && response.error &&
          response.error !== 'bridge_unavailable' && response.error !== 'timeout') {
        toast('Unavailable: ' + String(response.error).replace(/_/g, ' '));
      }
    });
  }, false);

  window.RedBridge = {
    request: request,
    receive: receive,
    attach: attach,
    isAttached: function () { return attached; }
  };
})();
