/* Page tools for The Red website.
   - "Check for Content Update": a hard refresh that fetches the newest HTML, bypasses the
     browser cache and re-enters the page.
   - "Help": a guided tour of the main sections.
   - A first-visit offer card that reuses the regional alert style, then hand the tour to Help.
   No dependencies. Paired with assets/css/site-help.css. */
(function () {
  'use strict';

  var TOUR_KEY = 'red.help.tour';
  var ALERT_KEY = 'red.ad.alerts';

  /* The four house preview alerts. The tour offer takes the place of these on a first visit,
     so the visitor meets one card, not two. Real published alerts are untouched. */
  var PREVIEW_ALERTS = [
    'promo.house.regional',
    'promo.house.app',
    'promo.house.system',
    'promo.house.awareness'
  ];

  var STEPS = [
    {
      target: '.red-radio__toggle',
      title: 'The Red Radio',
      text: 'The tuner sits at the corner of the page. Tap it to open the set, then play the station. You can drag it to another corner and it remembers nothing between visits.'
    },
    {
      target: '#directory',
      title: 'The business directory',
      text: 'Search the places around the gorge, filter by category, and open a listing for hours, contact details, directions and this week\'s offers.'
    },
    {
      target: '#region',
      title: 'The regional breakdown',
      text: 'The core gorge districts and the gateway towns that serve them, plus what to know before you drive out and how the season changes the trip.'
    },
    {
      target: '#publications',
      title: 'The issues',
      text: 'Short issues from The Red. Filter them by kind, then read one online. Every issue also installs in the app for reading without a signal.'
    },
    {
      target: '.red-ad-premier, #offers',
      title: 'Premier and support',
      text: 'The bar at the bottom of the screen carries a paid Premier placement. The offers panel shows the in-house promos, packages and the Ko-fi tip jar.'
    },
    {
      target: '.red-ad-flash, .red-test-banner',
      title: 'The notice bar',
      text: 'Road, trail and weather notes appear here. A notice keeps to one line, opens when you tap it, and stays out of the way when it closes.'
    }
  ];

  var tour = null;
  var offer = null;
  var lastFocus = null;

  // ---- Small helpers ---------------------------------------------------------

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $all(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text) { node.appendChild(document.createTextNode(text)); }
    return node;
  }

  function storeGet(key) {
    try { return window.localStorage.getItem(key); } catch (error) { return null; }
  }

  function storeSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch (error) { /* private mode */ }
  }

  function firstVisit() {
    return storeGet(TOUR_KEY) !== 'done';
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

  // ---- Alert handoff ---------------------------------------------------------

  /* Mark the house preview alerts as seen so the regional modal does not open over the
     tour offer. Runs before ad-layer.js reads the same map. */
  function quietPreviewAlerts() {
    var map = {};
    try {
      map = JSON.parse(storeGet(ALERT_KEY) || '{}') || {};
    } catch (error) {
      map = {};
    }

    var now = new Date().toISOString();
    PREVIEW_ALERTS.forEach(function (id) {
      if (!map[id]) { map[id] = now; }
    });

    storeSet(ALERT_KEY, JSON.stringify(map));
  }

  // ---- Check for Content Update ---------------------------------------------

  function hardRefresh(button) {
    var label = button.querySelector('.red-chrome__label');
    var original = button.getAttribute('data-label') || (label ? label.textContent : '');
    button.setAttribute('data-label', original);
    button.setAttribute('data-busy', 'true');
    button.disabled = true;

    if (label) { label.textContent = 'Checking\u2026'; }
    button.setAttribute('aria-label', 'Checking for the newest content');

    var target;
    try {
      target = new window.URL(window.location.href);
    } catch (error) {
      window.location.reload();
      return;
    }

    var stamp = String(Date.now());
    var done = false;

    function enter() {
      if (done) { return; }
      done = true;
      // A new query value, with the same hash, makes the browser ask the server again.
      target.searchParams.set('v', stamp);
      window.location.replace(target.toString());
    }

    // A cache bypass of the page itself, then a fresh navigation. The timer makes sure a
    // slow or blocked request never leaves the button stuck on "Checking".
    window.setTimeout(enter, 2600);

    try {
      if (window.caches && window.caches.keys) {
        window.caches.keys().then(function (keys) {
          return Promise.all(keys.map(function (key) { return window.caches.delete(key); }));
        }).catch(function () { /* no caches to clear */ });
      }
    } catch (error) { /* the Cache API can be blocked */ }

    try {
      var page = window.location.pathname + window.location.search;
      window.fetch(page, { cache: 'reload', credentials: 'same-origin' })
        .then(enter, enter);
    } catch (error) {
      enter();
    }
  }

  // ---- Guided tour -----------------------------------------------------------

  function availableSteps() {
    return STEPS.filter(function (step) {
      return !!$(step.target);
    });
  }

  function startTour() {
    if (tour) { return; }

    var steps = availableSteps();
    if (!steps.length) { return; }

    lastFocus = document.activeElement;

    var root = el('div', 'red-tour');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Guided tour of The Red');

    var catcher = el('div', 'red-tour__catcher');
    var spot = el('div', 'red-tour__spot');

    var card = el('div', 'red-tour__card');
    var kicker = el('p', 'red-tour__kicker', 'Guided tour');
    var title = el('h2', 'red-tour__title', '');
    var text = el('p', 'red-tour__text', '');
    text.setAttribute('aria-live', 'polite');

    var foot = el('div', 'red-tour__foot');
    var count = el('span', 'red-tour__count', '');
    var skip = el('button', 'red-tour__skip', 'Skip the tour');
    skip.type = 'button';
    var back = el('button', 'red-tour__back', 'Back');
    back.type = 'button';
    var next = el('button', 'red-tour__next', 'Next');
    next.type = 'button';

    foot.appendChild(count);
    foot.appendChild(skip);
    foot.appendChild(back);
    foot.appendChild(next);

    card.appendChild(kicker);
    card.appendChild(title);
    card.appendChild(text);
    card.appendChild(foot);

    root.appendChild(catcher);
    root.appendChild(spot);
    root.appendChild(card);
    document.body.appendChild(root);

    tour = {
      root: root,
      catcher: catcher,
      spot: spot,
      card: card,
      title: title,
      text: text,
      count: count,
      back: back,
      next: next,
      steps: steps,
      index: 0
    };

    skip.addEventListener('click', closeTour);
    back.addEventListener('click', function () { goTo(tour.index - 1); });
    next.addEventListener('click', function () {
      if (tour.index >= tour.steps.length - 1) {
        closeTour();
        return;
      }

      goTo(tour.index + 1);
    });

    catcher.addEventListener('click', function (event) { event.stopPropagation(); });
    card.addEventListener('keydown', trapTab);
    document.addEventListener('keydown', onTourKey);
    window.addEventListener('resize', positionTour);
    window.addEventListener('scroll', positionTour, true);

    goTo(0);
  }

  function onTourKey(event) {
    if (!tour) { return; }

    if (event.key === 'Escape' || event.keyCode === 27) {
      event.preventDefault();
      closeTour();
      return;
    }

    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (tour.index >= tour.steps.length - 1) { closeTour(); } else { goTo(tour.index + 1); }
      return;
    }

    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (tour.index > 0) { goTo(tour.index - 1); }
    }
  }

  function trapTab(event) {
    if (event.key !== 'Tab' || !tour) { return; }

    var buttons = $all('button', tour.card).filter(function (button) {
      return !button.disabled;
    });

    if (!buttons.length) { return; }

    var first = buttons[0];
    var last = buttons[buttons.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function goTo(index) {
    if (!tour) { return; }

    if (index < 0) { index = 0; }
    if (index > tour.steps.length - 1) { index = tour.steps.length - 1; }

    tour.index = index;
    var step = tour.steps[index];
    var target = $(step.target);

    tour.title.textContent = step.title;
    tour.text.textContent = step.text;
    tour.count.textContent = (index + 1) + ' / ' + tour.steps.length;
    tour.back.disabled = index === 0;
    tour.next.textContent = index === tour.steps.length - 1 ? 'Finish' : 'Next';

    if (target) {
      var rect = target.getBoundingClientRect();
      var room = window.innerHeight - rect.height;
      var y = window.scrollY + rect.top - Math.max(12, room / 2);
      window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
    }

    window.requestAnimationFrame(function () {
      positionTour();
      try { tour.next.focus({ preventScroll: true }); } catch (error) { /* embedded views */ }
    });
  }

  function positionTour() {
    if (!tour) { return; }

    var step = tour.steps[tour.index];
    var target = step ? $(step.target) : null;
    var spot = tour.spot;
    var card = tour.card;
    var pad = 10;

    if (target) {
      var rect = target.getBoundingClientRect();
      var width = Math.max(36, Math.min(rect.width + pad * 2, window.innerWidth - 16));
      var height = Math.max(36, Math.min(rect.height + pad * 2, window.innerHeight - 16));
      var top = Math.max(8, Math.min(rect.top - pad, window.innerHeight - height - 8));
      var left = Math.max(8, Math.min(rect.left - pad, window.innerWidth - width - 8));

      spot.style.display = '';
      spot.style.left = left + 'px';
      spot.style.top = top + 'px';
      spot.style.width = width + 'px';
      spot.style.height = height + 'px';
    } else {
      spot.style.display = 'none';
    }

    var cardWidth = card.offsetWidth;
    var cardHeight = card.offsetHeight;
    var left = 12;
    var top = window.innerHeight - cardHeight - 12;

    if (target && window.innerWidth > 620) {
      var box = target.getBoundingClientRect();
      var below = box.bottom + pad + 14;

      top = below + cardHeight <= window.innerHeight - 12
        ? below
        : Math.max(12, box.top - pad - 14 - cardHeight);
      left = Math.min(Math.max(12, box.left), window.innerWidth - cardWidth - 12);
    }

    card.style.left = Math.max(12, Math.min(left, window.innerWidth - cardWidth - 12)) + 'px';
    card.style.top = Math.max(12, Math.min(top, window.innerHeight - cardHeight - 12)) + 'px';
  }

  function closeTour() {
    if (!tour) { return; }

    var root = tour.root;

    document.removeEventListener('keydown', onTourKey);
    window.removeEventListener('resize', positionTour);
    window.removeEventListener('scroll', positionTour, true);

    if (root.parentNode) { root.parentNode.removeChild(root); }
    tour = null;

    storeSet(TOUR_KEY, 'done');

    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (error) { /* embedded views */ }
    }

    lastFocus = null;
  }

  // ---- First-visit offer -----------------------------------------------------

  function showOffer() {
    if (offer || !firstVisit() || !availableSteps().length) { return; }

    lastFocus = document.activeElement;

    var root = el('div', 'red-ad-modal red-tour-offer');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'red-tour-offer-title');

    var card = el('div', 'red-ad-modal__card red-tour-offer__card');
    card.appendChild(el('p', 'red-ad-modal__kicker', 'First time here?'));

    var title = el('h2', 'red-ad-modal__title', 'Want a quick tour of The Red?');
    title.id = 'red-tour-offer-title';
    card.appendChild(title);

    var line = el('p', 'red-ad-modal__line',
      'A short guided walkthrough points out the radio, the directory, the regional breakdown, the issues, the notices and the support options. Stop it at any time.');
    card.appendChild(line);

    var note = el('p', 'red-tour-offer__note',
      'It lives in the Help button, at the top right of the page, whenever you want it.');
    card.appendChild(note);

    var actions = el('div', 'red-ad-modal__actions');
    var take = el('button', 'red-ad-modal__cta', 'Take the tour');
    take.type = 'button';
    var decline = el('button', 'red-ad-modal__close', 'No thanks');
    decline.type = 'button';

    actions.appendChild(take);
    actions.appendChild(decline);
    card.appendChild(actions);
    root.appendChild(card);
    document.body.appendChild(root);

    offer = { root: root, card: card, note: note, line: line, actions: actions };

    take.addEventListener('click', function () {
      closeOffer();
      startTour();
    });

    decline.addEventListener('click', function () {
      handOffToHelp();
    });

    root.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' || event.keyCode === 27) {
        event.preventDefault();
        handOffToHelp();
      }
    });

    window.setTimeout(function () {
      try { take.focus({ preventScroll: true }); } catch (error) { /* embedded views */ }
    }, 40);
  }

  /* The declined card says where the tour is, waits a beat, then slides into the Help button. */
  function handOffToHelp() {
    if (!offer) { return; }

    var help = $('[data-red-action="help"]');

    offer.line.textContent = 'No problem. The tour stays in the Help button, at the top right of the page.';
    offer.note.textContent = 'Tap Help whenever you want the walkthrough.';
    offer.actions.hidden = true;

    storeSet(TOUR_KEY, 'done');

    window.setTimeout(function () {
      if (!offer) { return; }

      var card = offer.card;
      var helpBox = help ? help.getBoundingClientRect() : null;
      var cardBox = card.getBoundingClientRect();

      if (helpBox) {
        var dx = (helpBox.left + helpBox.width / 2) - (cardBox.left + cardBox.width / 2);
        var dy = (helpBox.top + helpBox.height / 2) - (cardBox.top + cardBox.height / 2);
        card.style.transform = 'translate(' + dx + 'px, ' + dy + 'px) scale(0.08)';
        card.style.opacity = '0';
      } else {
        card.style.opacity = '0';
      }

      window.setTimeout(function () {
        closeOffer();
        pulseHelp();
      }, 600);
    }, 2200);
  }

  function closeOffer() {
    if (!offer) { return; }

    if (offer.root.parentNode) { offer.root.parentNode.removeChild(offer.root); }
    offer = null;

    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (error) { /* embedded views */ }
    }

    lastFocus = null;
  }

  function pulseHelp() {
    var help = $('[data-red-action="help"]');
    if (!help) { return; }

    help.classList.add('is-pulsing');
    window.setTimeout(function () {
      help.classList.remove('is-pulsing');
    }, 3000);
  }

  // ---- Wiring ----------------------------------------------------------------

  function bind() {
    $all('[data-red-action="refresh"]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (button.getAttribute('data-busy') === 'true') { return; }
        hardRefresh(button);
      });
    });

    $all('[data-red-action="help"]').forEach(function (button) {
      button.classList.add('red-help-launch');
      button.addEventListener('click', function () {
        startTour();
      });
    });

    // The tour offer stands in for the house preview alerts, so mark them as met here, before
    // ad-layer.js reads the same map. Only on a first visit; real alerts are never touched.
    if (firstVisit()) { quietPreviewAlerts(); }

    whenGateClear(function () {
      window.setTimeout(showOffer, 900);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
})();
