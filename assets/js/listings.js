/* The Red - public business directory. Reads data/listings.js; no network calls.
   Matching mirrors PublicListingSearch in the app: every query word must appear.

   Two views share the same filters and result set:
   - List (default): one category group after another, each business a scannable row.
     The first click on a row opens an inline preview; clicking the open row again,
     or "Open full listing", loads listing.html for the complete page.
   - Preview mode: the photo/card grid the directory has always used. */
(function () {
  'use strict';

  var index = window.RED_LISTINGS || { listings: [] };
  var platform = window.RED_PLATFORM || {};
  var copy = platform.listings || {};
  var all = Array.isArray(index.listings) ? index.listings.slice() : [];
  var STORAGE_KEY = 'red.directory.view';

  all.sort(function (a, b) {
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  var state = {
    query: '',
    mode: 'all',
    category: '',
    offers: false,
    events: false,
    media: false,
    view: 'list',
    open: {}
  };

  function $(selector) { return document.querySelector(selector); }

  function setText(selector, value) {
    if (!value) { return; }
    Array.prototype.forEach.call(document.querySelectorAll(selector), function (node) {
      node.textContent = value;
    });
  }

  function normalize(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .replace(/[^a-z0-9'&]+/g, ' ')
      .trim();
  }

  function tokens(query) {
    var normalized = normalize(query);
    return normalized ? normalized.split(' ') : [];
  }

  function haystack(listing, mode) {
    var parts = [];
    function add(value) { if (value) { parts.push(value); } }

    if (mode === 'name') {
      add(listing.name);
    } else if (mode === 'category') {
      add(listing.category);
      add((listing.tags || []).join(' '));
    } else if (mode === 'description') {
      add(listing.summary);
      add(listing.intro);
      add(listing.address);
      add(listing.directions);
    } else {
      add(listing.name);
      add(listing.category);
      add((listing.tags || []).join(' '));
      add(listing.summary);
      add(listing.intro);
      add(listing.address);
      add(listing.directions);
      ['promotions', 'events', 'offers'].forEach(function (key) {
        (listing[key] || []).forEach(function (entry) {
          add(entry.title);
          add(entry.body);
        });
      });
      (listing.media || []).forEach(function (entry) {
        add(entry.title);
        add(entry.note);
      });
    }

    return normalize(parts.join(' '));
  }

  function matches(listing) {
    if (state.category && listing.category !== state.category) { return false; }

    if (state.offers && !((listing.offers || []).length || (listing.promotions || []).length)) {
      return false;
    }

    if (state.events && !(listing.events || []).length) { return false; }
    if (state.media && !(listing.media || []).length) { return false; }

    var words = tokens(state.query);
    if (!words.length) { return true; }

    var text = haystack(listing, state.mode);
    for (var i = 0; i < words.length; i++) {
      if (text.indexOf(words[i]) === -1) { return false; }
    }

    return true;
  }

  function photoUrl(listing, src) {
    var path = String(src || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return 'listings/' + encodeURIComponent(listing.id) + '/' + path;
  }

  function firstPhoto(listing) {
    var photos = listing.photos || [];
    return photos.length ? photos[0] : null;
  }

  function listingUrl(listing) {
    return 'listing.html?id=' + encodeURIComponent(listing.id);
  }

  function mapsUrl(listing) {
    return listing.address
      ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(listing.address)
      : '';
  }

  function phoneUrl(listing) {
    var phone = String(listing.phone || '').replace(/[^0-9+]/g, '');
    return phone ? 'tel:' + phone : '';
  }

  function badgeCount(count, singular, plural) {
    return count + ' ' + (count === 1 ? singular : plural);
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text) { node.textContent = text; }
    return node;
  }

  function actionLink(label, href, solid) {
    var link = element('a', 'btn ' + (solid ? 'btn--solid' : 'btn--line'), label);
    link.href = href;
    if (/^https?:/i.test(href)) {
      link.target = '_blank';
      link.rel = 'noopener';
    }
    return link;
  }

  // ---- Preview mode: the original photo/card grid ----------------------------

  function buildCard(listing) {
    var card = document.createElement('article');
    card.className = 'business-card';

    var media = document.createElement('div');
    media.className = 'business-card__media';
    var photo = firstPhoto(listing);
    if (photo && photo.src) {
      var img = document.createElement('img');
      img.src = photoUrl(listing, photo.src);
      img.alt = photo.alt || listing.name || '';
      img.loading = 'lazy';
      media.appendChild(img);
    }

    var kind = document.createElement('span');
    kind.className = 'business-card__kind';
    kind.textContent = listing.category || 'Business';
    media.appendChild(kind);

    var body = document.createElement('div');
    body.className = 'business-card__body';

    var title = document.createElement('h3');
    var link = document.createElement('a');
    link.href = listingUrl(listing);
    link.textContent = listing.name || listing.id;
    title.appendChild(link);
    body.appendChild(title);

    if (listing.summary) {
      var summary = document.createElement('p');
      summary.className = 'business-card__summary';
      summary.textContent = listing.summary;
      body.appendChild(summary);
    }

    var tags = (listing.tags || []).slice(0, 4);
    if (tags.length) {
      var tagList = document.createElement('ul');
      tagList.className = 'business-card__tags';
      tags.forEach(function (tag) {
        var item = document.createElement('li');
        item.className = 'business-card__tag';
        item.textContent = tag;
        tagList.appendChild(item);
      });
      body.appendChild(tagList);
    }

    var foot = document.createElement('div');
    foot.className = 'business-card__foot';

    var badges = document.createElement('span');
    badges.className = 'business-card__badges';
    var parts = [];
    var offerCount = (listing.offers || []).length + (listing.promotions || []).length;
    if (offerCount) { parts.push(badgeCount(offerCount, 'offer', 'offers')); }
    if ((listing.events || []).length) { parts.push(badgeCount(listing.events.length, 'event', 'events')); }
    if ((listing.media || []).length) { parts.push('video'); }
    badges.textContent = parts.join(' \u00b7 ') || 'Listing';

    var open = document.createElement('a');
    open.className = 'business-card__link';
    open.href = listingUrl(listing);
    open.innerHTML = 'Open listing <span aria-hidden="true">&rarr;</span>';

    foot.appendChild(badges);
    foot.appendChild(open);
    body.appendChild(foot);

    card.appendChild(media);
    card.appendChild(body);
    return card;
  }

  // ---- List view: grouped rows with an inline preview ------------------------

  function buildFacts(listing) {
    var list = element('ul', 'dir-row__facts');
    var rows = [
      ['Address', listing.address],
      ['Phone', listing.phone],
      ['Email', listing.email],
      ['Website', listing.website]
    ];

    rows.forEach(function (row) {
      if (!row[1]) { return; }
      var item = document.createElement('li');
      item.appendChild(element('b', '', row[0]));
      var value;
      if (row[0] === 'Phone') {
        value = element('a', '', row[1]);
        value.href = phoneUrl(listing);
      } else if (row[0] === 'Email') {
        value = element('a', '', row[1]);
        value.href = 'mailto:' + row[1];
      } else if (row[0] === 'Website') {
        value = element('a', '', row[1]);
        value.href = row[1];
        value.target = '_blank';
        value.rel = 'noopener';
      } else {
        value = element('span', '', row[1]);
      }
      item.appendChild(value);
      list.appendChild(item);
    });

    if (listing.directions) {
      var directions = document.createElement('li');
      directions.className = 'dir-row__directions';
      directions.appendChild(element('b', '', 'Directions'));
      directions.appendChild(element('span', '', listing.directions));
      list.appendChild(directions);
    }

    return list;
  }

  function buildHours(listing) {
    var hours = listing.hours || [];
    if (!hours.length) { return null; }

    var block = element('div', 'dir-row__hours');
    block.appendChild(element('b', '', 'Hours'));
    var table = element('table');
    var body = document.createElement('tbody');
    hours.slice(0, 6).forEach(function (entry) {
      var row = document.createElement('tr');
      row.appendChild(element('th', '', entry.days || ''));
      row.appendChild(element('td', '', entry.time || ''));
      body.appendChild(row);
    });
    table.appendChild(body);
    block.appendChild(table);

    if (hours.length > 6) {
      block.appendChild(element('p', 'dir-row__more',
        (hours.length - 6) + ' more hours rows on the full listing'));
    }

    return block;
  }

  function buildBadges(listing) {
    var parts = [];
    var offers = (listing.offers || []).length + (listing.promotions || []).length;
    if (offers) { parts.push(badgeCount(offers, 'offer', 'offers')); }
    if ((listing.events || []).length) {
      parts.push(badgeCount(listing.events.length, 'event', 'events'));
    }
    if ((listing.media || []).length) { parts.push(badgeCount(listing.media.length, 'video', 'videos')); }
    return parts.join(' \u00b7 ');
  }

  function buildPanel(listing, close) {
    var inner = element('div', 'dir-row__panel-inner');

    var story = element('div', 'dir-row__story');
    if (listing.summary) {
      story.appendChild(element('p', 'dir-row__lede', listing.summary));
    }
    if (listing.intro) {
      story.appendChild(element('p', 'dir-row__intro', listing.intro));
    }
    if ((listing.tags || []).length) {
      var tagList = element('ul', 'business-card__tags');
      listing.tags.slice(0, 8).forEach(function (tag) {
        tagList.appendChild(element('li', 'business-card__tag', tag));
      });
      story.appendChild(tagList);
    }

    var badges = buildBadges(listing);
    if (badges) {
      story.appendChild(element('p', 'dir-row__badges', badges));
    }

    var aside = element('div', 'dir-row__aside');
    aside.appendChild(buildFacts(listing));
    var hours = buildHours(listing);
    if (hours) { aside.appendChild(hours); }

    inner.appendChild(story);
    inner.appendChild(aside);

    var actions = element('div', 'dir-row__actions');
    if (phoneUrl(listing)) { actions.appendChild(actionLink('Call', phoneUrl(listing), true)); }
    if (mapsUrl(listing)) { actions.appendChild(actionLink('Directions', mapsUrl(listing), false)); }
    if (listing.website) { actions.appendChild(actionLink('Website', listing.website, false)); }
    actions.appendChild(actionLink('Open full listing', listingUrl(listing), false));

    var closeButton = element('button', 'btn btn--line dir-row__close', 'Close preview');
    closeButton.type = 'button';
    closeButton.addEventListener('click', function (event) {
      event.preventDefault();
      close();
    });
    actions.appendChild(closeButton);

    inner.appendChild(actions);
    return inner;
  }

  function buildRow(listing) {
    var row = element('article', 'dir-row');
    if (listing.id) { row.setAttribute('data-listing', listing.id); }

    var panelId = 'dir-panel-' + String(listing.id || Math.random())
      .replace(/[^a-z0-9_-]+/gi, '-');

    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'dir-row__toggle';
    toggle.setAttribute('aria-controls', panelId);

    var chevron = element('span', 'dir-row__chev');
    chevron.setAttribute('aria-hidden', 'true');
    toggle.appendChild(chevron);

    var text = element('span', 'dir-row__text');
    text.appendChild(element('span', 'dir-row__title', listing.name || listing.id || ''));
    text.appendChild(element('span', 'dir-row__cat', listing.category || 'Business'));
    if (listing.summary) {
      text.appendChild(element('span', 'dir-row__summary', listing.summary));
    }
    toggle.appendChild(text);

    var panel = element('div', 'dir-row__panel');
    panel.id = panelId;

    function setOpen(open) {
      panel.hidden = !open;
      row.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (listing.id) { state.open[listing.id] = open; }
    }

    panel.appendChild(buildPanel(listing, function () {
      setOpen(false);
      toggle.focus();
    }));

    setOpen(!!(listing.id && state.open[listing.id]));

    toggle.addEventListener('click', function () {
      var expanded = toggle.getAttribute('aria-expanded') === 'true';
      if (!expanded) {
        setOpen(true);
      } else {
        window.location.href = listingUrl(listing);
      }
    });

    row.appendChild(toggle);
    row.appendChild(panel);
    return row;
  }

  function groupByCategory(listings) {
    var groups = [];
    var byName = {};
    listings.forEach(function (listing) {
      var key = listing.category || 'Other';
      if (!byName[key]) {
        byName[key] = { name: key, listings: [] };
        groups.push(byName[key]);
      }
      byName[key].listings.push(listing);
    });
    groups.sort(function (a, b) { return a.name.localeCompare(b.name); });
    return groups;
  }

  function drawList(shown, container) {
    container.className = 'business-grid business-grid--list';
    groupByCategory(shown).forEach(function (group) {
      var section = element('section', 'dir-group');
      var heading = element('h2', 'dir-group__title', group.name);
      heading.appendChild(element('span', 'dir-group__count',
        badgeCount(group.listings.length, 'listing', 'listings')));
      section.appendChild(heading);
      group.listings.forEach(function (listing) {
        section.appendChild(buildRow(listing));
      });
      container.appendChild(section);
    });
  }

  function drawGrid(shown, container) {
    container.className = 'business-grid';
    shown.forEach(function (listing) {
      container.appendChild(buildCard(listing));
    });
  }

  function drawView() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (button) {
      var active = button.getAttribute('data-view') === state.view;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.classList.toggle('is-active', active);
    });
  }

  function draw() {
    var grid = $('#business-grid');
    var count = $('#lookup-count');
    var empty = $('#lookup-empty');
    if (!grid) { return; }

    var shown = all.filter(matches);

    grid.innerHTML = '';
    drawView();
    if (state.view === 'preview') {
      drawGrid(shown, grid);
    } else {
      drawList(shown, grid);
    }

    if (count) {
      if (!all.length) {
        count.textContent = 'No businesses listed yet';
      } else if (shown.length === all.length) {
        count.textContent = all.length + (all.length === 1 ? ' business listed' : ' businesses listed');
      } else {
        count.textContent = shown.length + ' of ' + all.length + ' businesses';
      }
    }

    if (empty) {
      if (shown.length) {
        empty.hidden = true;
        empty.textContent = '';
      } else {
        empty.hidden = false;
        empty.textContent = all.length
          ? 'No business matches that search. Try fewer words, a different match mode, or clear the filters.'
          : 'The directory is still filling in. Check back soon, or search again later.';
      }
    }
  }

  function categories() {
    var seen = [];
    all.forEach(function (listing) {
      var category = listing.category;
      if (category && seen.indexOf(category) === -1) { seen.push(category); }
    });
    seen.sort(function (a, b) { return a.localeCompare(b); });
    return seen;
  }

  function drawCategories() {
    var chips = $('#lookup-categories');
    if (!chips) { return; }
    chips.innerHTML = '';

    ['All'].concat(categories()).forEach(function (name) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.textContent = name;
      var isActive = name === 'All' ? !state.category : state.category === name;
      if (isActive) { button.classList.add('is-active'); }
      button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      button.addEventListener('click', function () {
        state.category = name === 'All' ? '' : name;
        drawCategories();
        draw();
        updateUrl();
      });
      chips.appendChild(button);
    });
  }

  function updateUrl() {
    var params = new URLSearchParams();
    if (state.query) { params.set('q', state.query); }
    if (state.mode !== 'all') { params.set('mode', state.mode); }
    if (state.category) { params.set('category', state.category); }
    var features = [];
    if (state.offers) { features.push('offers'); }
    if (state.events) { features.push('events'); }
    if (state.media) { features.push('media'); }
    if (features.length) { params.set('feature', features.join(',')); }
    params.set('view', state.view);

    var query = params.toString();
    try {
      window.history.replaceState(null, '', 'listings.html' + (query ? '?' + query : ''));
    } catch (error) {
      /* file:// pages can refuse history updates; search still works. */
    }
  }

  function readUrl() {
    var params = new URLSearchParams(window.location.search);
    state.query = params.get('q') || '';
    var mode = params.get('mode');
    state.mode = mode === 'name' || mode === 'category' || mode === 'description' ? mode : 'all';
    state.category = params.get('category') || '';
    var features = (params.get('feature') || '').split(',');
    state.offers = features.indexOf('offers') !== -1;
    state.events = features.indexOf('events') !== -1;
    state.media = features.indexOf('media') !== -1;

    var view = params.get('view');
    if (view === 'list' || view === 'preview') {
      state.view = view;
      return;
    }

    try {
      var stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === 'list' || stored === 'preview') { state.view = stored; }
    } catch (error) {
      /* private mode or file:// can block storage; the list view is the default. */
    }
  }

  function rememberView() {
    try {
      window.localStorage.setItem(STORAGE_KEY, state.view);
    } catch (error) {
      /* storage is optional. */
    }
  }

  function syncInputs() {
    var query = $('#lookup-q');
    var mode = $('#lookup-mode');
    if (query) { query.value = state.query; }
    if (mode) { mode.value = state.mode; }
    var map = { offers: 'offers', events: 'events', media: 'media' };
    Object.keys(map).forEach(function (key) {
      var box = document.querySelector('[data-feature="' + key + '"]');
      if (box) { box.checked = state[key]; }
    });
  }

  function init() {
    setText('[data-listings="eyebrow"]', copy.eyebrow);
    setText('[data-listings="intro"]', copy.intro);
    setText('[data-listings="note"]', copy.note);
    setText('[data-site="description"]', (platform.site || {}).description);

    var query = $('#lookup-q');
    if (query && copy.searchPlaceholder) { query.placeholder = copy.searchPlaceholder; }

    readUrl();
    syncInputs();
    drawCategories();
    draw();
    updateUrl();

    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (button) {
      button.addEventListener('click', function () {
        var view = button.getAttribute('data-view');
        if (view !== 'list' && view !== 'preview') { return; }
        if (state.view === view) { return; }
        state.view = view;
        rememberView();
        draw();
        updateUrl();
      });
    });

    var form = $('#lookup-form');
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        state.query = query ? query.value : '';
        var mode = $('#lookup-mode');
        state.mode = mode ? mode.value : 'all';
        draw();
        updateUrl();
      });
    }

    var timer = 0;
    if (query) {
      query.addEventListener('input', function () {
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          state.query = query.value;
          draw();
          updateUrl();
        }, 160);
      });
    }

    var mode = $('#lookup-mode');
    if (mode) {
      mode.addEventListener('change', function () {
        state.mode = mode.value;
        draw();
        updateUrl();
      });
    }

    ['offers', 'events', 'media'].forEach(function (key) {
      var box = document.querySelector('[data-feature="' + key + '"]');
      if (!box) { return; }
      box.addEventListener('change', function () {
        state[key] = box.checked;
        draw();
        updateUrl();
      });
    });

    var reset = $('#lookup-reset');
    if (reset) {
      reset.addEventListener('click', function (event) {
        event.preventDefault();
        state.query = '';
        state.mode = 'all';
        state.category = '';
        state.offers = false;
        state.events = false;
        state.media = false;
        syncInputs();
        drawCategories();
        draw();
        updateUrl();
      });
    }

    var year = $('#year');
    if (year) { year.textContent = String(new Date().getFullYear()); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
