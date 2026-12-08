/*
 * The Red - promotion layer.
 *
 * One script, every page. It builds its own containers, reads data/promos.js and gives
 * each tier its own manner:
 *
 *   premier  - a fixed bar stacked directly above the public-testing notice. It opens as an
 *              enlarged bar, settles into the stack after a few seconds and stays there. One
 *              Premier is picked at random per page load rather than cycled, and the directory
 *              spotlight still contrasts it above the results (only when the directory is
 *              unfiltered, so it never pretends to be a search result)
 *   alert    - Regional, App, System and Awareness alerts keep the landing modal: it waits for
 *              the testing gate, opens after the landing delay and is remembered per promo
 *   premium  - a rich block inside that business's own listing, with gallery and pasted embed
 *   basic    - a bottom banner that shows one promo, folds to a drag tab and waits there until
 *              it is closed; a close starts a five-minute rest, plus a small rail of up to
 *              three icons
 *   flash    - a notice strip that outranks the banners and stays until dismissed
 *
 * The basic banner shows once per page load and never cycles on its own. The deck in
 * sessionStorage keeps a reload from opening with the promo it just showed, and a closed
 * banner stays away for five minutes (across reloads) before it may return.
 */
(function () {
  'use strict';

  if (window.RED_AD_LAYER_LOADED) { return; }
  window.RED_AD_LAYER_LOADED = true;

  var data = window.RED_PROMOS;
  if (!data || !Array.isArray(data.promos)) { return; }

  var DEFAULTS = {
    defaultHoldSeconds: 10,
    collapseAfterSeconds: 4,
    bannerCooldownSeconds: 300,
    fadeMs: 800,
    gapMs: 1500,
    premierHoldSeconds: 7,
    landingDelaySeconds: 5,
    landingRepeatHours: 24,
    railCount: 3
  };

  var config = {};
  Object.keys(DEFAULTS).forEach(function (key) {
    var value = data.config && data.config[key];
    config[key] = typeof value === 'number' && isFinite(value) ? value : DEFAULTS[key];
  });

  var promos = data.promos.slice();
  var reduceMotion = false;
  try {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (error) {
    reduceMotion = false;
  }

  var STORAGE = {
    deck: 'red.ad.deck.',
    banner: 'red.ad.banner',
    premier: 'red.ad.premier',
    alerts: 'red.ad.alerts',
    flash: 'red.ad.flash'
  };

  var page = document.body ? (document.body.getAttribute('data-red-page') || '') : '';
  var depth = Number((document.body && document.body.getAttribute('data-red-depth')) || 0);
  var preview = new URLSearchParams(window.location.search).get('adpreview');

  // ---- Small helpers ---------------------------------------------------------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text) { node.appendChild(document.createTextNode(text)); }
    return node;
  }

  function escapeAttribute(value) {
    return String(value == null ? '' : value).replace(/"/g, '&quot;');
  }

  /** Resolves a site-relative link from a page that may sit two folders down. */
  function resolveUrl(url) {
    var value = String(url || '').trim();
    if (!value) { return ''; }
    if (/^(https:|mailto:|tel:|#)/i.test(value)) { return value; }
    if (/^[a-z]+:/i.test(value) || value.charAt(0) === '/') { return value; }

    var prefix = '';
    for (var i = 0; i < depth; i++) { prefix += '../'; }
    return prefix + value.replace(/^\.\//, '');
  }

  function storageGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (error) {
      /* Private mode: the deck simply restarts on reload. */
    }
  }

  function localGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function localSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      /* Remembering a dismissal is optional. */
    }
  }

  function defaultSlots(tier) {
    switch (String(tier || '').toLowerCase()) {
      case 'premier': return ['directory', 'premier'];
      case 'regional':
      case 'app':
      case 'system':
      case 'awareness': return ['alert'];
      case 'premium': return ['listing'];
      case 'flash': return ['notice'];
      default: return ['banner', 'rail'];
    }
  }

  function allows(promo, slot) {
    var slots = promo.slots && promo.slots.length ? promo.slots : defaultSlots(promo.tier);
    return slots.indexOf(slot) !== -1;
  }

  function isActive(promo) {
    if (String(promo.status || '').toLowerCase() !== 'active') { return false; }
    var now = Date.now();
    if (promo.startsUtc) {
      var start = Date.parse(promo.startsUtc);
      if (!isNaN(start) && start > now) { return false; }
    }
    if (promo.endsUtc) {
      var end = Date.parse(promo.endsUtc);
      if (!isNaN(end) && end < now) { return false; }
    }
    return true;
  }

  function descending(a, b) {
    return (Number(b.priority) || 0) - (Number(a.priority) || 0);
  }

  function bySlot(slot) {
    return promos.filter(function (promo) { return isActive(promo) && allows(promo, slot); }).sort(descending);
  }

  function byId(id) {
    for (var i = 0; i < promos.length; i++) {
      if (promos[i].id === id) { return promos[i]; }
    }
    return null;
  }

  function shuffled(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var swap = copy[i];
      copy[i] = copy[j];
      copy[j] = swap;
    }
    return copy;
  }

  function listingIndex() {
    var index = window.RED_LISTINGS;
    return index && Array.isArray(index.listings) ? index.listings : [];
  }

  function listingById(id) {
    var listings = listingIndex();
    for (var i = 0; i < listings.length; i++) {
      if (listings[i].id === id) { return listings[i]; }
    }
    return null;
  }

  function photoUrl(listing, src) {
    var path = String(src || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return resolveUrl('listings/' + encodeURIComponent(listing.id) + '/' + path);
  }

  function phoneUrl(value) {
    var digits = String(value || '').replace(/[^0-9+]/g, '');
    return digits ? 'tel:' + digits : '';
  }

  function mapsUrl(listing) {
    return listing && listing.address
      ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(listing.address)
      : '';
  }

  function isExternal(url) {
    return /^https?:/i.test(String(url || ''));
  }

  /** Links leave the site, whether it is the browser or the app's web view. */
  function externalise(link, url) {
    link.href = url;
    if (isExternal(url)) {
      link.target = '_blank';
      link.rel = 'noopener';
    }
    return link;
  }

  function monogram(promo) {
    var source = String(promo.title || promo.id || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim();
    var words = source.split(/\s+/);
    var letters = (words[0] ? words[0].charAt(0) : '?') + (words[1] ? words[1].charAt(0) : '');
    return letters.toUpperCase();
  }

  function iconNode(promo, className) {
    if (promo.icon) {
      var img = document.createElement('img');
      img.className = className;
      img.src = resolveUrl(promo.icon);
      img.alt = '';
      img.loading = 'lazy';
      return img;
    }

    return el('span', className + ' ' + className + '--monogram', monogram(promo));
  }

  /**
   * A pasted embed, isolated. The frame has an opaque origin, so a client's code cannot read
   * the site, the directory data or another frame, while a YouTube or Vimeo embed still plays.
   */
  function embedFrame(promo) {
    var html = promo.embed && promo.embed.html;
    if (!html) { return null; }

    var frame = document.createElement('iframe');
    frame.className = 'red-ad-embed';
    frame.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation');
    frame.setAttribute('loading', 'lazy');
    frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    frame.setAttribute('title', (promo.embed && promo.embed.title) || promo.title || 'Promotion');
    frame.srcdoc =
      '<!DOCTYPE html><html><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>html,body{margin:0;padding:0;background:transparent;color:#f4ede4;' +
      'font-family:system-ui,-apple-system,Arial,sans-serif;font-size:16px;line-height:1.5}' +
      'img,iframe,video{max-width:100%}iframe{border:0;display:block;width:100%}a{color:#f0a0a0}' +
      '</style></head><body>' + html + '</body></html>';
    return frame;
  }

  function galleryNode(promo, className) {
    var photos = promo.gallery || [];
    if (!photos.length) { return null; }

    var strip = el('div', className);
    photos.forEach(function (photo) {
      if (!photo || !photo.src) { return; }
      var img = document.createElement('img');
      img.src = resolveUrl(photo.src);
      img.alt = photo.alt || '';
      img.loading = 'lazy';
      strip.appendChild(img);
    });

    return strip.childNodes.length ? strip : null;
  }

  function ctaNode(promo, className) {
    var cta = promo.cta || {};
    if (!cta.url) { return null; }

    var link = el('a', className, cta.label || (cta.external === false ? 'Read more' : 'Visit website'));
    externalise(link, resolveUrl(cta.url));
    return link;
  }

  function later(list, fn, ms) {
    list.push(window.setTimeout(fn, Math.max(0, ms)));
  }

  function clearAll(list) {
    list.forEach(function (timer) { window.clearTimeout(timer); });
    list.length = 0;
  }

  // ---- The bottom stack ------------------------------------------------------
  //
  // The Premier bar sits directly on top of the public-testing notice, and the Basic banner
  // and icon rail sit above both. Measuring the stack in one place keeps those three from
  // overlapping when either bar changes height.

  var stack = (function () {
    var timer = null;
    var watchers = [];

    function height(node) {
      return node ? Math.round(node.getBoundingClientRect().height) : 0;
    }

    function measure() {
      var notice = document.querySelector('.red-test-banner');
      var bar = document.querySelector('.red-ad-premier');
      var noticeHeight = height(notice);
      var premierHeight = height(bar);
      var root = document.documentElement.style;
      root.setProperty('--red-ad-test-h', noticeHeight + 'px');
      root.setProperty('--red-ad-premier-h', premierHeight + 'px');
      root.setProperty('--red-ad-bottom-lift', (noticeHeight + premierHeight) + 'px');
    }

    function watch(node) {
      if (!node || watchers.length > 4) { return; }
      if (typeof window.ResizeObserver !== 'function') { return; }
      watchers.push(new window.ResizeObserver(measure));
      watchers[watchers.length - 1].observe(node);
    }

    function start() {
      measure();
      window.addEventListener('resize', measure);
      window.addEventListener('orientationchange', measure);

      // The testing gate swaps its banner in when it closes, which changes the stack.
      if (typeof window.MutationObserver === 'function' && document.body) {
        new window.MutationObserver(measure).observe(document.body, { childList: true });
      }

      if (timer) { window.clearInterval(timer); }
      timer = window.setInterval(measure, 2000);
    }

    return { start: start, measure: measure, watch: watch };
  })();

  // ---- Deck: every promo once, then a fresh shuffle ---------------------------

  function Deck(slot) {
    this.slot = slot;
    this.key = STORAGE.deck + slot;
    this.state = this.read();
  }

  Deck.prototype.available = function () {
    return bySlot(this.slot).map(function (promo) { return promo.id; });
  };

  Deck.prototype.read = function () {
    var raw = storageGet(this.key);
    if (!raw) { return { remaining: [], last: '' }; }
    try {
      var parsed = JSON.parse(raw);
      var available = this.available();
      var remaining = Array.isArray(parsed.remaining)
        ? parsed.remaining.filter(function (id) { return available.indexOf(id) !== -1; })
        : [];
      return { remaining: remaining, last: parsed.last || '' };
    } catch (error) {
      return { remaining: [], last: '' };
    }
  };

  Deck.prototype.save = function () {
    storageSet(this.key, JSON.stringify(this.state));
  };

  Deck.prototype.next = function () {
    var available = this.available();
    if (!available.length) { return null; }

    this.state.remaining = this.state.remaining.filter(function (id) {
      return available.indexOf(id) !== -1;
    });

    if (!this.state.remaining.length) {
      this.state.remaining = shuffled(available);
      // A new shuffle should not open with the promo that just finished.
      if (this.state.remaining.length > 1 && this.state.remaining[0] === this.state.last) {
        this.state.remaining.push(this.state.remaining.shift());
      }
    }

    var id = this.state.remaining.shift();
    this.state.last = id;
    this.save();
    return byId(id);
  };

  // ---- Basic: the single bottom banner --------------------------------------

  var banner = (function () {
    var slot = null;
    var card = null;
    var deck = new Deck('banner');
    var timers = [];
    var current = null;
    var drag = null;
    var offsetTimer = null;
    var returnTimer = null;

    function build() {
      if (slot) { return; }
      slot = el('div', 'red-ad-slot');
      slot.setAttribute('data-red-ad', 'banner');
      slot.setAttribute('role', 'region');
      slot.setAttribute('aria-label', 'Supporting promotion');
      slot.hidden = true;
      document.body.appendChild(slot);
      watchTestBanner();
    }

    /**
     * The testing notice and the Premier bar own the bottom edge. The banner sits above
     * whatever the stack currently measures, and body padding keeps the footer clear.
     */
    function watchTestBanner() {
      applyOffset();
      if (offsetTimer) { window.clearInterval(offsetTimer); }
      offsetTimer = window.setInterval(applyOffset, 2000);
      window.addEventListener('resize', applyOffset);
      window.addEventListener('orientationchange', applyOffset);
    }

    function applyOffset() {
      if (!slot) { return; }
      var lift = parseFloat(window.getComputedStyle(document.documentElement)
        .getPropertyValue('--red-ad-bottom-lift'));
      slot.style.bottom = (isFinite(lift) ? lift : 0) + 'px';
    }

    function render(promo) {
      current = promo;
      slot.innerHTML = '';

      var support = String(promo.kicker || '').trim();
      var link = promo.cta && promo.cta.url ? el('a', 'red-ad__link') : el('div', 'red-ad__link');
      if (promo.cta && promo.cta.url) {
        externalise(link, resolveUrl(promo.cta.url));
      }

      link.appendChild(iconNode(promo, 'red-ad__icon'));

      var body = el('span', 'red-ad__body');
      body.appendChild(el('span', 'red-ad__title', promo.title || promo.id));
      if (promo.line) { body.appendChild(el('span', 'red-ad__line', promo.line)); }
      if (support) { body.appendChild(el('span', 'red-ad__kicker', support)); }
      link.appendChild(body);

      var cta = el('span', 'red-ad__cta', (promo.cta && promo.cta.label) || 'Visit');
      cta.appendChild(el('span', 'red-ad__cta-arrow', '\u2197'));
      cta.setAttribute('aria-hidden', 'true');
      link.appendChild(cta);

      var grab = el('button', 'red-ad__grab');
      grab.type = 'button';
      grab.setAttribute('aria-label', 'Drag to open or close this promotion');
      grab.setAttribute('tabindex', '-1');

      var close = el('button', 'red-ad__close', '\u00d7');
      close.type = 'button';
      close.setAttribute('aria-label', 'Hide this promotion');
      close.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        collapse(true);
      });

      card = el('div', 'red-ad');
      card.setAttribute('data-state', 'present');
      card.appendChild(grab);
      card.appendChild(link);
      card.appendChild(close);
      slot.appendChild(card);

      grab.addEventListener('pointerdown', onPointerDown);
      grab.addEventListener('click', function (event) {
        event.preventDefault();
        if (card.getAttribute('data-state') === 'stowed') { open(); }
      });

      slot.hidden = false;
      document.body.classList.add('red-ad-banner-on');
    }

    function onPointerDown(event) {
      if (!card || card.getAttribute('data-state') !== 'stowed') { return; }
      drag = { x: event.clientX, dx: 0 };
      card.classList.add('is-dragging');
      try { card.setPointerCapture(event.pointerId); } catch (error) { /* older web views */ }
      card.addEventListener('pointermove', onPointerMove);
      card.addEventListener('pointerup', onPointerUp);
      card.addEventListener('pointercancel', onPointerUp);
      event.preventDefault();
    }

    function onPointerMove(event) {
      if (!drag) { return; }
      drag.dx = Math.min(0, Math.max(-320, event.clientX - drag.x));
      card.style.transform = 'translateX(' + drag.dx + 'px)';
      card.style.setProperty('--red-ad-drag', drag.dx + 'px');
    }

    function onPointerUp() {
      if (!drag) { return; }
      var travelled = drag.dx;
      drag = null;
      card.classList.remove('is-dragging');
      card.style.transform = '';
      card.style.removeProperty('--red-ad-drag');
      card.removeEventListener('pointermove', onPointerMove);
      card.removeEventListener('pointerup', onPointerUp);
      card.removeEventListener('pointercancel', onPointerUp);
      if (travelled < -48) { open(); }
    }

    function holdSeconds(promo) {
      var value = Number(promo && promo.holdSeconds);
      return value > 0 ? value : config.defaultHoldSeconds;
    }

    function schedule() {
      clearAll(timers);
      // A hidden tab still paints the first banner, but the clock waits until it is seen.
      if (document.hidden) { return; }
      later(timers, function () { collapse(false); }, holdSeconds(current) * 1000);
    }

    /** Milliseconds left of the rest that follows a close; zero when the banner may show. */
    function cooldownLeft() {
      var at = Number(localGet(STORAGE.banner));
      if (!isFinite(at) || at <= 0) { return 0; }
      var left = at + Math.max(0, config.bannerCooldownSeconds) * 1000 - Date.now();
      return left > 0 ? left : 0;
    }

    function dismissed() {
      localSet(STORAGE.banner, String(Date.now()));
    }

    /** One return per rest, and only while the tab is being watched. */
    function scheduledReturn() {
      if (returnTimer) { window.clearTimeout(returnTimer); returnTimer = null; }
      var wait = cooldownLeft();
      if (wait <= 0) { return; }
      returnTimer = window.setTimeout(function () {
        returnTimer = null;
        if (document.hidden) { return; }
        present(deck.next());
      }, wait + 50);
    }

    function collapse(byHand) {
      if (!card) { return; }
      clearAll(timers);
      card.classList.remove('is-fading');
      card.setAttribute('data-state', 'stowed');
      card.setAttribute('data-by-hand', byHand ? 'true' : 'false');

      // Folding on its own is not a close: the tab waits until someone closes it.
      if (byHand) {
        dismissed();
        later(timers, fade, Math.max(1, config.collapseAfterSeconds) * 1000);
      }
    }

    function fade() {
      if (!card) { return; }
      card.classList.add('is-fading');
      later(timers, function () {
        if (!slot) { return; }
        slot.hidden = true;
        document.body.classList.remove('red-ad-banner-on');
        if (card) { card.classList.remove('is-fading'); }
        scheduledReturn();
      }, (reduceMotion ? 0 : Math.max(0, config.fadeMs)));
    }

    function open() {
      if (!card) { return; }
      clearAll(timers);
      card.classList.remove('is-fading');
      card.setAttribute('data-state', 'present');
      slot.hidden = false;
      document.body.classList.add('red-ad-banner-on');
      schedule();
    }

    function present(promo) {
      if (!promo) {
        if (slot) { slot.hidden = true; }
        document.body.classList.remove('red-ad-banner-on');
        return;
      }
      render(promo);
      schedule();
    }

    function start() {
      build();
      if (cooldownLeft() > 0) { scheduledReturn(); return; }
      var first = deck.next();
      if (!first) { return; }
      present(first);
    }

    document.addEventListener('visibilitychange', function () {
      if (!card) { return; }
      if (document.hidden) {
        clearAll(timers);
      } else if (card.getAttribute('data-state') === 'present') {
        schedule();
      }
    });

    return { start: start };
  })();

  // ---- Basic: the icon rail -------------------------------------------------

  function startRail() {
    var items = bySlot('rail').slice(0, Math.max(1, config.railCount));
    if (!items.length) { return; }

    var rail = el('aside', 'red-ad-rail');
    rail.setAttribute('data-red-ad', 'rail');
    rail.setAttribute('aria-label', 'Supporting promotions');

    items.forEach(function (promo) {
      var url = promo.cta && promo.cta.url ? resolveUrl(promo.cta.url) : '';
      var node = url ? el('a', 'red-ad-rail__item') : el('div', 'red-ad-rail__item');
      if (url) { externalise(node, url); }
      node.appendChild(iconNode(promo, 'red-ad-rail__icon'));
      node.setAttribute('title', promo.title || '');
      if (url) {
        node.setAttribute('aria-label', (promo.title || 'Promotion') + (promo.cta && promo.cta.label ? ': ' + promo.cta.label : ''));
      }
      rail.appendChild(node);
    });

    document.body.appendChild(rail);
  }

  // ---- Flash: the notice strip ---------------------------------------------

  function startFlash() {
    var candidates = bySlot('notice');
    if (!candidates.length) { return; }

    var promo = candidates[0];
    var rememberKey = promo.id + '@' + (promo.updatedUtc || '');
    var stored = localGet(STORAGE.flash);
    if (stored === rememberKey && preview !== '1') { return; }

    var strip = el('div', 'red-ad-flash');
    strip.setAttribute('data-red-ad', 'notice');
    strip.setAttribute('role', 'status');

    strip.appendChild(el('span', 'red-ad-flash__tag', 'Notice'));

    var body = el('div', 'red-ad-flash__body');
    body.appendChild(el('strong', 'red-ad-flash__title', promo.title || 'Notice'));
    if (promo.line) { body.appendChild(el('span', 'red-ad-flash__line', promo.line)); }
    strip.appendChild(body);

    var cta = ctaNode(promo, 'red-ad-flash__cta');
    if (cta) { strip.appendChild(cta); }

    // A notice with audio hands the track to the radio on the visitor's tap, never on load.
    if (promo.audio && promo.audio.src) {
      var play = el('button', 'red-ad-flash__play', 'Play the notice');
      play.type = 'button';
      play.addEventListener('click', function () {
        if (window.RedRadio && window.RedRadio.playNotice) {
          window.RedRadio.playNotice(promo.audio.src, promo.audio.title || promo.title);
        }
      });
      strip.appendChild(play);
    }

    var close = el('button', 'red-ad-flash__close', '\u00d7');
    close.type = 'button';
    close.setAttribute('aria-label', 'Dismiss this notice');
    close.addEventListener('click', function () {
      localSet(STORAGE.flash, rememberKey);
      if (strip.parentNode) { strip.parentNode.removeChild(strip); }
      if (window.RedRadio && window.RedRadio.clearNotice) { window.RedRadio.clearNotice(); }
    });
    strip.appendChild(close);

    var header = document.querySelector('header.topbar, header.top, header.detail__bar, header.reader__bar, header');
    if (header && header.parentNode) {
      header.parentNode.insertBefore(strip, header.nextSibling);
    } else {
      document.body.insertBefore(strip, document.body.firstChild);
    }
  }

  // ---- Alert kinds: the landing modal --------------------------------------
  // Regional, App, System and Awareness alerts keep the modal. Premier no longer uses it: a
  // modal for a paid placement read as intrusive, so Premier moved to the fixed bar below.

  var ALERT_TIERS = { regional: true, app: true, system: true, awareness: true };

  function alertSeen(promo) {
    var map = {};
    try {
      map = JSON.parse(localGet(STORAGE.alerts) || '{}') || {};
    } catch (error) {
      map = {};
    }

    if (!map[promo.id]) { return false; }
    var age = Date.now() - new Date(map[promo.id]).getTime();
    return age >= 0 && age < Math.max(1, config.landingRepeatHours) * 3600 * 1000;
  }

  function markAlertSeen(promo) {
    var map = {};
    try {
      map = JSON.parse(localGet(STORAGE.alerts) || '{}') || {};
    } catch (error) {
      map = {};
    }

    map[promo.id] = new Date().toISOString();
    localSet(STORAGE.alerts, JSON.stringify(map));
  }

  function gateIsUp() {
    return document.documentElement.className.indexOf('red-test-locked') !== -1 ||
      !!document.getElementById('red-test-gate');
  }

  function whenGateClear(callback) {
    var waited = 0;
    (function tick() {
      if (!gateIsUp()) { callback(); return; }
      waited += 400;
      if (waited > 60000) { callback(); return; }
      window.setTimeout(tick, 400);
    })();
  }

  function startAlerts() {
    if (page !== 'home' && preview !== '1') { return; }

    var alerts = promos.filter(function (promo) {
      return isActive(promo) &&
        ALERT_TIERS[String(promo.tier || '').toLowerCase()] === true &&
        allows(promo, 'alert');
    }).sort(descending);

    if (!alerts.length) { return; }

    var forced = preview === '1';
    var due = forced ? alerts : alerts.filter(function (promo) { return !alertSeen(promo); });
    if (!due.length) { return; }

    var promo = due[0];
    var delay = forced ? 600 : Math.max(0, config.landingDelaySeconds) * 1000;

    whenGateClear(function () {
      window.setTimeout(function () {
        openModal(promo);
        markAlertSeen(promo);
      }, delay);
    });
  }

  // ---- Premier: the fixed banner above the testing notice -------------------

  var premierBanner = (function () {
    var bar = null;
    var timers = [];

    /** One Premier per page load, at random; the same promo never follows itself. */
    function pick(list) {
      var last = storageGet(STORAGE.premier);
      var pool = list.length > 1
        ? list.filter(function (promo) { return promo.id !== last; })
        : list;
      if (!pool.length) { pool = list; }
      var chosen = pool[Math.floor(Math.random() * pool.length)] || list[0];
      storageSet(STORAGE.premier, chosen.id);
      return chosen;
    }

    function render(promo) {
      var url = promo.cta && promo.cta.url ? resolveUrl(promo.cta.url) : '';
      var link = url ? el('a', 'red-ad-premier__link') : el('div', 'red-ad-premier__link');
      if (url) { externalise(link, url); }

      link.appendChild(el('span', 'red-ad-premier__tag', 'Premier'));
      link.appendChild(iconNode(promo, 'red-ad-premier__icon'));

      var body = el('span', 'red-ad-premier__body');
      if (promo.kicker) { body.appendChild(el('span', 'red-ad-premier__kicker', promo.kicker)); }
      body.appendChild(el('span', 'red-ad-premier__title', promo.title || promo.id));
      if (promo.line) { body.appendChild(el('span', 'red-ad-premier__line', promo.line)); }
      link.appendChild(body);

      var cta = el('span', 'red-ad-premier__cta', (promo.cta && promo.cta.label) || 'Visit');
      cta.appendChild(el('span', 'red-ad-premier__cta-arrow', '\u2197'));
      cta.setAttribute('aria-hidden', 'true');
      link.appendChild(cta);

      bar = el('div', 'red-ad-premier');
      bar.setAttribute('data-red-ad', 'premier');
      bar.setAttribute('data-state', 'enlarged');
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Premier promotion');
      bar.appendChild(link);

      document.body.appendChild(bar);
      document.body.classList.add('red-ad-premier-on');
      stack.watch(bar);
      stack.measure();

      // A hidden tab holds the enlarged state until someone can actually see it.
      if (document.hidden) {
        document.addEventListener('visibilitychange', whenVisible);
      } else {
        settle();
      }
    }

    function whenVisible() {
      if (document.hidden) { return; }
      document.removeEventListener('visibilitychange', whenVisible);
      settle();
    }

    function settle() {
      clearAll(timers);
      later(timers, function () {
        if (!bar) { return; }
        bar.setAttribute('data-state', 'stacked');
        stack.measure();
        later(timers, stack.measure, 700);
      }, Math.max(1, config.premierHoldSeconds) * 1000);
    }

    function start() {
      var candidates = bySlot('premier');
      if (!candidates.length) { return; }
      render(pick(candidates));
    }

    return { start: start };
  })();

  function openModal(promo) {
    if (document.querySelector('.red-ad-modal')) { return; }

    var previousFocus = document.activeElement;
    var overlay = el('div', 'red-ad-modal');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'red-ad-modal-title');

    var card = el('div', 'red-ad-modal__card');
    card.appendChild(el('p', 'red-ad-modal__kicker', promo.kicker || 'A note from The Red'));

    var title = el('h2', 'red-ad-modal__title', promo.title || promo.id);
    title.id = 'red-ad-modal-title';
    card.appendChild(title);

    if (promo.line) { card.appendChild(el('p', 'red-ad-modal__line', promo.line)); }

    var embed = embedFrame(promo);
    if (embed) { card.appendChild(embed); }

    var gallery = galleryNode(promo, 'red-ad-modal__gallery');
    if (gallery) { card.appendChild(gallery); }

    var actions = el('div', 'red-ad-modal__actions');
    var cta = ctaNode(promo, 'red-ad-modal__cta');
    if (cta) { actions.appendChild(cta); }

    var close = el('button', 'red-ad-modal__close', 'Continue to the site');
    close.type = 'button';
    actions.appendChild(close);
    card.appendChild(actions);

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    document.documentElement.classList.add('red-ad-locked');

    function dismiss() {
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('red-ad-locked');
      if (overlay.parentNode) { overlay.parentNode.removeChild(overlay); }
      if (previousFocus && previousFocus.focus) {
        try { previousFocus.focus(); } catch (error) { /* focus is a courtesy */ }
      }
    }

    function onKey(event) {
      if (event.key === 'Escape') { dismiss(); }
    }

    close.addEventListener('click', dismiss);
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) { dismiss(); }
    });
    document.addEventListener('keydown', onKey);
    window.setTimeout(function () {
      try { close.focus(); } catch (error) { /* embedded viewers may refuse focus */ }
    }, 60);
  }

  // ---- Premier: the directory spotlight -------------------------------------

  function directoryFiltered() {
    var params = new URLSearchParams(window.location.search);
    return !!(params.get('q') || params.get('category') || params.get('feature'));
  }

  function startSpotlight() {
    if (page !== 'directory' || directoryFiltered()) { return; }

    var grid = document.getElementById('business-grid');
    if (!grid || !grid.parentNode) { return; }

    var premiers = promos.filter(function (promo) {
      return isActive(promo) && allows(promo, 'directory');
    }).sort(descending);

    if (!premiers.length) { return; }

    var section = el('section', 'red-ad-spotlight');
    section.setAttribute('data-red-ad', 'directory');
    section.setAttribute('aria-label', 'Premier listings');

    var built = 0;
    premiers.forEach(function (promo) {
      if (built >= 3) { return; }
      var listing = promo.listingId ? listingById(promo.listingId) : null;
      if (!listing && !promo.line && !promo.embed) { return; }

      var card = el('article', 'red-ad-spotlight__card');
      var badge = el('p', 'red-ad-spotlight__badge', 'Premier listing');
      card.appendChild(badge);

      if (listing) {
        var photo = (listing.photos || [])[0];
        if (photo && photo.src) {
          var figure = el('figure', 'red-ad-spotlight__photo');
          var img = document.createElement('img');
          img.src = photoUrl(listing, photo.src);
          img.alt = photo.alt || listing.name || '';
          img.loading = 'lazy';
          figure.appendChild(img);
          card.appendChild(figure);
        }

        var body = el('div', 'red-ad-spotlight__body');
        body.appendChild(el('h2', 'red-ad-spotlight__title', listing.name || listing.id));
        if (listing.summary) { body.appendChild(el('p', 'red-ad-spotlight__line', listing.summary)); }

        var facts = el('p', 'red-ad-spotlight__facts');
        var parts = [];
        if (listing.category) { parts.push(listing.category); }
        if (listing.address) { parts.push(listing.address); }
        facts.textContent = parts.join(' \u00b7 ');
        if (facts.textContent) { body.appendChild(facts); }

        var actions = el('div', 'red-ad-spotlight__actions');
        var open = el('a', 'btn btn--solid', 'Open listing');
        open.href = resolveUrl('listing.html?id=' + encodeURIComponent(listing.id));
        actions.appendChild(open);

        if (phoneUrl(listing.phone)) {
          var call = el('a', 'btn btn--line', 'Call');
          call.href = phoneUrl(listing.phone);
          actions.appendChild(call);
        }

        if (mapsUrl(listing)) {
          var directions = el('a', 'btn btn--line', 'Directions');
          externalise(directions, mapsUrl(listing));
          actions.appendChild(directions);
        }

        var promoter = ctaNode(promo, 'red-ad-spotlight__link');
        if (promoter) { actions.appendChild(promoter); }

        body.appendChild(actions);
        card.appendChild(body);
      } else {
        var promoBody = el('div', 'red-ad-spotlight__body');
        promoBody.appendChild(el('h2', 'red-ad-spotlight__title', promo.title || promo.id));
        if (promo.line) { promoBody.appendChild(el('p', 'red-ad-spotlight__line', promo.line)); }

        var promoEmbed = embedFrame(promo);
        if (promoEmbed) { promoBody.appendChild(promoEmbed); }

        var promoGallery = galleryNode(promo, 'red-ad-spotlight__gallery');
        if (promoGallery) { promoBody.appendChild(promoGallery); }

        var promoActions = el('div', 'red-ad-spotlight__actions');
        var promoLink = ctaNode(promo, 'btn btn--solid');
        if (promoLink) { promoActions.appendChild(promoLink); }
        if (promoActions.childNodes.length) { promoBody.appendChild(promoActions); }

        card.appendChild(promoBody);
      }

      if (promo.kicker) {
        card.appendChild(el('p', 'red-ad-spotlight__kicker', promo.kicker));
      }

      section.appendChild(card);
      built++;
    });

    if (!built) { return; }
    grid.parentNode.insertBefore(section, grid);
  }

  // ---- Premium: the rich block inside its own listing ----------------------

  function pageListingId() {
    var descriptor = document.getElementById('red-listing');
    if (descriptor) {
      try {
        var parsed = JSON.parse(descriptor.textContent || '{}');
        if (parsed && parsed.id) { return parsed.id; }
      } catch (error) {
        /* Fall through to the query string. */
      }
    }
    return new URLSearchParams(window.location.search).get('id') || '';
  }

  function startPremium() {
    if (page !== 'listing' && page !== 'listing-page') { return; }

    var id = pageListingId();
    if (!id) { return; }

    var matches = promos.filter(function (promo) {
      return isActive(promo) && allows(promo, 'listing') &&
        promo.listingId && promo.listingId === id;
    }).sort(descending);

    if (!matches.length) { return; }

    var main = document.getElementById('detail-main');
    if (!main) {
      main = document.querySelector('main .wrap') || document.querySelector('main');
    }
    if (!main) { return; }

    var promo = matches[0];
    var block = el('section', 'red-ad-premium');
    block.setAttribute('data-red-ad', 'listing');

    block.appendChild(el('p', 'red-ad-premium__kicker',
      promo.kicker || 'Brought to you with the support of this business'));

    var title = el('h2', 'red-ad-premium__title', promo.title || promo.id);
    block.appendChild(title);

    if (promo.line) { block.appendChild(el('p', 'red-ad-premium__line', promo.line)); }

    var embed = embedFrame(promo);
    if (embed) { block.appendChild(embed); }

    var gallery = galleryNode(promo, 'red-ad-premium__gallery');
    if (gallery) { block.appendChild(gallery); }

    var cta = ctaNode(promo, 'btn btn--solid red-ad-premium__cta');
    if (cta) { block.appendChild(cta); }

    main.insertBefore(block, main.firstChild);
  }

  // ---- Start -----------------------------------------------------------------

  function start() {
    try { stack.start(); } catch (error) { report(error); }
    try { premierBanner.start(); } catch (error) { report(error); }
    try { startFlash(); } catch (error) { report(error); }
    try { startRail(); } catch (error) { report(error); }
    try { startSpotlight(); } catch (error) { report(error); }
    try { startPremium(); } catch (error) { report(error); }
    try { banner.start(); } catch (error) { report(error); }
    try { startAlerts(); } catch (error) { report(error); }
  }

  function report(error) {
    if (window.console && window.console.warn) {
      window.console.warn('[RedPromos] A promotion could not be drawn:', error);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
