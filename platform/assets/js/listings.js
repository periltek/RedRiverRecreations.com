/* The Red - public business directory. Reads data/listings.js; no network calls.
   Matching mirrors PublicListingSearch in the app: every query word must appear. */
(function () {
  'use strict';

  var index = window.RED_LISTINGS || { listings: [] };
  var platform = window.RED_PLATFORM || {};
  var copy = platform.listings || {};
  var all = Array.isArray(index.listings) ? index.listings.slice() : [];

  all.sort(function (a, b) {
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  var state = {
    query: '',
    mode: 'all',
    category: '',
    offers: false,
    events: false,
    media: false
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

  function badgeCount(count, singular, plural) {
    return count + ' ' + (count === 1 ? singular : plural);
  }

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

  function draw() {
    var grid = $('#business-grid');
    var count = $('#lookup-count');
    var empty = $('#lookup-empty');
    if (!grid) { return; }

    var shown = all.filter(matches);

    grid.innerHTML = '';
    shown.forEach(function (listing) {
      grid.appendChild(buildCard(listing));
    });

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
          : 'No businesses are mirrored here yet. Run The Red > Red Platform Editor > Sync publications.';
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
