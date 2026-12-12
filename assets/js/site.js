/* The Red platform hub. Reads the generated data files beside it; no network calls. */
(function () {
  'use strict';

  var platform = window.RED_PLATFORM || null;
  var publicationIndex = window.RED_PUBLICATIONS || { packages: [] };
  var publications = Array.isArray(publicationIndex.packages) ? publicationIndex.packages.slice() : [];
  var listingIndex = window.RED_LISTINGS || { listings: [] };
  var listings = Array.isArray(listingIndex.listings) ? listingIndex.listings.slice() : [];

  var LAYOUT_LABELS = {
    feature: 'Newsletter',
    guide: 'Guide',
    events: 'Events',
    promo: 'Offers'
  };
  var LAYOUT_ORDER = { feature: 0, guide: 1, events: 2, promo: 3 };
  var SVG_ICONS = {
    kofi: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h12a3 3 0 0 1 3 3v1h1.2a2.8 2.8 0 0 1 0 5.6H19A6 6 0 0 1 13 20H9a5 5 0 0 1-5-5V5zm15 4v1h1a1 1 0 0 0 0-2h-1v1zM5.5 8.5a1 1 0 0 0 0 2h9a1 1 0 0 0 0-2h-9z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5H16.7V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1v2.1H7.7v3h2.6V21h3.2z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z"/></svg>'
  };

  function $(selector, root) { return (root || document).querySelector(selector); }
  function $all(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }

  function setText(selector, value) {
    $all(selector).forEach(function (node) {
      if (value) { node.textContent = value; }
    });
  }

  function labelFor(pkg) {
    return pkg.label || LAYOUT_LABELS[pkg.layout] || 'Publication';
  }

  function layoutClass(pkg) {
    return LAYOUT_LABELS[pkg.layout] ? 'pub-card--' + pkg.layout : '';
  }

  function formatBytes(bytes) {
    var value = Number(bytes) || 0;
    if (value <= 0) { return ''; }
    if (value < 1024) { return value + ' B'; }
    if (value < 1024 * 1024) { return (value / 1024).toFixed(1) + ' KB'; }
    return (value / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function formatDate(iso) {
    if (!iso) { return ''; }
    var dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    var date = dateOnly
      ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
      : new Date(iso);
    if (isNaN(date.getTime())) { return ''; }
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function newestFirst(list) {
    return list.slice().sort(function (a, b) {
      return String(b.updatedUtc || '').localeCompare(String(a.updatedUtc || ''));
    });
  }

  function linkFor(pkg) {
    return 'publication.html?id=' + encodeURIComponent(pkg.id);
  }

  function applyPlatform() {
    if (!platform) { return; }

    var site = platform.site || {};
    setText('[data-site="eyebrow"]', site.eyebrow);
    setText('[data-site="tagline"]', site.tagline);
    setText('[data-site="description"]', site.description);
    setText('[data-site="notice"]', site.notice);

    var heroImage = $('[data-hero-image]');
    if (heroImage && site.heroImage) {
      heroImage.src = site.heroImage;
      if (site.heroImageAlt) { heroImage.alt = site.heroImageAlt; }
    }

    var region = platform.region || {};
    var regionImage = $('[data-region-image]');
    if (regionImage && region.image) {
      regionImage.src = region.image;
      if (region.imageAlt) { regionImage.alt = region.imageAlt; }
    }

    setText('[data-region="name"]', region.name);
    setText('[data-region="intro"]', region.intro);
    setText('[data-region="description"]', region.description);
    setText('[data-region="fieldNote"]', region.fieldNote);
    setText('[data-region="seasonTitle"]', region.seasonTitle);
    setText('[data-region="seasonBody"]', region.seasonBody);

    var regionHighlights = $('#region-highlights');
    if (regionHighlights && Array.isArray(region.highlights)) {
      regionHighlights.innerHTML = '';
      region.highlights.forEach(function (place) {
        var item = document.createElement('li');
        var name = document.createElement('strong');
        name.textContent = place.name || '';
        var note = document.createElement('span');
        note.textContent = place.note || '';
        item.appendChild(name);
        item.appendChild(note);
        regionHighlights.appendChild(item);
      });
    }

    var renderRegionList = function (target, rows, core) {
      if (!target || !Array.isArray(rows)) { return; }
      target.innerHTML = '';
      rows.forEach(function (place) {
        var item = document.createElement('li');
        var name = document.createElement('strong');
        name.textContent = place.name || '';
        var note = document.createElement('span');
        var parts = [];
        if (place.summary) { parts.push(place.summary); }
        if (place.features) { parts.push((core ? 'Features: ' : 'Role: ') + place.features + '.'); }
        if (place.bestFor) { parts.push((core ? 'Best for: ' : 'Notable: ') + place.bestFor + '.'); }
        note.textContent = parts.join(' ');
        item.appendChild(name);
        item.appendChild(note);
        target.appendChild(item);
      });
    };

    renderRegionList(document.getElementById('region-districts'), region.districts, true);
    renderRegionList(document.getElementById('region-communities'), region.communities, false);

    var setRegionCount = function (target, rows) {
      if (!target || !Array.isArray(rows)) { return; }
      var count = rows.length;
      target.textContent = count ? count + (count === 1 ? ' place' : ' places') : '';
    };

    setRegionCount(document.getElementById('region-districts-count'), region.districts);
    setRegionCount(document.getElementById('region-communities-count'), region.communities);

    var regionKnow = $('#region-know');
    if (regionKnow && Array.isArray(region.knowBefore)) {
      regionKnow.innerHTML = '';
      region.knowBefore.forEach(function (line) {
        var item = document.createElement('li');
        item.textContent = line;
        regionKnow.appendChild(item);
      });
    }

    var app = platform.app || {};
    setText('[data-app="name"]', app.name);
    setText('[data-app="summary"]', app.summary);
    setText('[data-app="note"]', app.note);

    var appStatus = $('#app-status');
    if (appStatus && app.status) { appStatus.textContent = app.status; }
    var platforms = $('#app-platforms');
    if (platforms && Array.isArray(app.platforms) && app.platforms.length) {
      platforms.textContent = app.platforms.join(' \u00b7 ');
      setText('[data-platforms]', app.platforms.join(' & '));
    }

    var featureList = $('#app-features');
    if (featureList && Array.isArray(app.features)) {
      featureList.innerHTML = '';
      app.features.forEach(function (feature) {
        var item = document.createElement('li');
        var title = document.createElement('strong');
        title.textContent = feature.title || '';
        var body = document.createElement('span');
        body.textContent = feature.body || '';
        item.appendChild(title);
        item.appendChild(body);
        featureList.appendChild(item);
      });
    }

    var offer = platform.offer || {};
    setText('[data-offer="eyebrow"]', offer.eyebrow);
    setText('[data-offer="title"]', offer.title);
    setText('[data-offer="summary"]', offer.summary);
    var offerLink = $('#offer-link');
    if (offerLink) {
      if (offer.publicationId) {
        offerLink.href = 'publication.html?id=' + encodeURIComponent(offer.publicationId);
      }
      if (offer.buttonLabel) { offerLink.textContent = offer.buttonLabel; }
    }

    setText('[data-pubs="intro"]', (platform.publications || {}).intro);
    setText('[data-pubs="webNote"]', (platform.publications || {}).webNote);
    setText('[data-pubs="appOnlyNote"]', (platform.publications || {}).appOnlyNote);

    renderPresenceLinks(platform.presences || []);
    renderProjects(platform.projects || []);
    renderUpdates(platform.updates || []);
  }

  function renderPresenceLinks(presences) {
    presences.forEach(function (presence) {
      if (!presence || !presence.url) { return; }
      $all('[data-presence="' + presence.key + '"]').forEach(function (node) {
        node.href = presence.url;
      });
    });

    var grid = $('#connect-grid');
    if (!grid) { return; }
    grid.innerHTML = '';
    presences.forEach(function (presence) {
      var card = document.createElement('a');
      card.className = 'connect-card';
      card.href = presence.url || '#';
      card.target = '_blank';
      card.rel = 'noopener';

      var icon = document.createElement('span');
      icon.className = 'connect-card__icon';
      icon.innerHTML = SVG_ICONS[presence.key] || SVG_ICONS.kofi;

      var body = document.createElement('span');
      body.className = 'connect-card__body';
      var label = document.createElement('span');
      label.className = 'connect-card__label';
      label.textContent = presence.label || '';
      var handle = document.createElement('strong');
      handle.textContent = presence.handle || '';
      var note = document.createElement('span');
      note.className = 'connect-card__note';
      note.textContent = presence.note || '';
      body.appendChild(label);
      body.appendChild(handle);
      body.appendChild(note);

      var arrow = document.createElement('span');
      arrow.className = 'connect-card__arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '\u2197';

      card.appendChild(icon);
      card.appendChild(body);
      card.appendChild(arrow);
      grid.appendChild(card);
    });
  }

  function renderProjects(projects) {
    var grid = $('#project-grid');
    if (!grid) { return; }
    grid.innerHTML = '';
    projects.forEach(function (project) {
      var card = document.createElement('article');
      card.className = 'project-card';

      var kind = document.createElement('p');
      kind.className = 'project-card__kind';
      kind.textContent = project.kind || '';

      var title = document.createElement('h3');
      title.textContent = project.title || '';

      var summary = document.createElement('p');
      summary.textContent = project.summary || '';

      var foot = document.createElement('div');
      foot.className = 'project-card__foot';

      var status = document.createElement('span');
      status.className = 'project-card__status';
      status.textContent = project.status || '';

      var link = document.createElement('a');
      link.className = 'project-card__link';
      link.href = project.url || '#';
      link.textContent = (project.label || 'Open') + ' \u2192';
      if (/^https?:/i.test(project.url || '')) {
        link.target = '_blank';
        link.rel = 'noopener';
      }

      foot.appendChild(status);
      foot.appendChild(link);
      card.appendChild(kind);
      card.appendChild(title);
      card.appendChild(summary);
      card.appendChild(foot);
      grid.appendChild(card);
    });
  }

  function renderUpdates(updates) {
    var list = $('#updates-list');
    if (!list) { return; }
    list.innerHTML = '';
    updates.slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    }).forEach(function (update) {
      var item = document.createElement('article');
      item.className = 'timeline__item';

      var time = document.createElement('time');
      time.dateTime = update.date || '';
      time.textContent = formatDate(update.date) || update.date || '';

      var body = document.createElement('div');
      var title = document.createElement('h3');
      title.textContent = update.title || '';
      var text = document.createElement('p');
      text.textContent = update.body || '';
      body.appendChild(title);
      body.appendChild(text);

      item.appendChild(time);
      item.appendChild(body);
      list.appendChild(item);
    });
  }

  function renderPublications() {
    var grid = $('#pub-grid');
    var filters = $('#pub-filters');
    if (!grid) { return; }

    publications.sort(function (a, b) {
      var orderA = LAYOUT_ORDER[a.layout] !== undefined ? LAYOUT_ORDER[a.layout] : 9;
      var orderB = LAYOUT_ORDER[b.layout] !== undefined ? LAYOUT_ORDER[b.layout] : 9;
      if (orderA !== orderB) { return orderA - orderB; }
      return String(b.updatedUtc || '').localeCompare(String(a.updatedUtc || ''));
    });

    var labels = [];
    publications.forEach(function (pkg) {
      var label = labelFor(pkg);
      if (labels.indexOf(label) === -1) { labels.push(label); }
    });

    var active = 'all';

    function draw() {
      grid.innerHTML = '';
      var shown = publications.filter(function (pkg) {
        return active === 'all' || labelFor(pkg) === active;
      });

      if (!shown.length) {
        var empty = document.createElement('p');
        empty.className = 'empty';
        empty.textContent = publications.length
          ? 'Nothing in this section yet.'
          : 'The first issues are on their way. Check back soon.';
        grid.appendChild(empty);
        return;
      }

      shown.forEach(function (pkg) {
        var card = document.createElement('article');
        card.className = 'pub-card ' + layoutClass(pkg);

        var top = document.createElement('div');
        top.className = 'pub-card__top';
        var tag = document.createElement('span');
        tag.className = 'tag';
        tag.textContent = labelFor(pkg);
        var date = document.createElement('span');
        date.className = 'pub-card__date';
        date.textContent = formatDate(pkg.updatedUtc);
        top.appendChild(tag);
        top.appendChild(date);

        var title = document.createElement('h3');
        var titleLink = document.createElement('a');
        titleLink.href = linkFor(pkg);
        titleLink.textContent = pkg.title || pkg.id;
        title.appendChild(titleLink);

        var summary = document.createElement('p');
        summary.textContent = pkg.summary || '';

        var foot = document.createElement('div');
        foot.className = 'pub-card__foot';
        var meta = document.createElement('span');
        meta.className = 'pub-card__meta';
        var parts = ['v' + (pkg.version || 1)];
        var size = formatBytes(pkg.sizeBytes);
        if (size) { parts.push(size); }
        meta.textContent = parts.join(' \u00b7 ');
        var read = document.createElement('a');
        read.className = 'pub-card__link';
        read.href = linkFor(pkg);
        read.innerHTML = 'Read online <span aria-hidden="true">&rarr;</span>';
        foot.appendChild(meta);
        foot.appendChild(read);

        card.appendChild(top);
        card.appendChild(title);
        card.appendChild(summary);
        card.appendChild(foot);
        grid.appendChild(card);
      });
    }

    if (filters) {
      filters.innerHTML = '';
      ['All'].concat(labels).forEach(function (label) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'chip' + (label === 'All' ? ' is-active' : '');
        button.textContent = label;
        button.setAttribute('aria-pressed', label === 'All' ? 'true' : 'false');
        button.addEventListener('click', function () {
          active = label === 'All' ? 'all' : label;
          $all('.chip', filters).forEach(function (chip) {
            var isActive = chip === button;
            chip.classList.toggle('is-active', isActive);
            chip.setAttribute('aria-pressed', isActive ? 'true' : 'false');
          });
          draw();
        });
        filters.appendChild(button);
      });
    }

    draw();
  }

  function renderDirectory() {
    var copy = (platform && platform.listings) || {};
    setText('[data-listings="eyebrow"]', copy.eyebrow);
    setText('[data-listings="intro"]', copy.intro);

    var query = $('#directory-q');
    if (query && copy.searchPlaceholder) { query.placeholder = copy.searchPlaceholder; }

    var count = $('#directory-count');
    var label = $('#directory-count-label');
    if (count) { count.textContent = String(listings.length); }
    if (label) {
      label.textContent = listings.length === 1 ? 'business listed' : 'businesses listed';
    }

    var chips = $('#directory-cats');
    if (chips) {
      chips.innerHTML = '';
      var seen = [];
      listings.forEach(function (listing) {
        var category = listing.category;
        if (category && seen.indexOf(category) === -1) { seen.push(category); }
      });
      seen.sort(function (a, b) { return a.localeCompare(b); });
      seen.slice(0, 5).forEach(function (category) {
        var link = document.createElement('a');
        link.className = 'directory-teaser__cat';
        link.href = 'listings.html?category=' + encodeURIComponent(category);
        link.textContent = category;
        chips.appendChild(link);
      });
    }

    var newest = listings.slice().sort(function (a, b) {
      return String(b.updatedUtc || '').localeCompare(String(a.updatedUtc || ''));
    })[0];

    var featured = $('#directory-featured');
    if (featured && newest) {
      featured.hidden = false;
      var name = $('#directory-featured-name');
      var link = $('#directory-featured-link');
      if (name) { name.textContent = newest.name || newest.id; }
      if (link) { link.href = 'listing.html?id=' + encodeURIComponent(newest.id); }
    }
  }

  function applyPublicationStats() {
    var stat = $('#stat-publications');
    if (stat) {
      stat.textContent = publications.length
        ? publications.length + (publications.length === 1 ? ' issue' : ' issues')
        : 'Coming soon';
    }

    var latest = newestFirst(publications)[0];
    var featured = publications.filter(function (pkg) { return pkg.layout === 'feature'; })[0];
    var heroPick = featured || latest;
    if (heroPick) {
      var title = $('#hero-latest-title');
      var link = $('#hero-latest-link');
      if (title) { title.textContent = heroPick.title || heroPick.id; }
      if (link) { link.href = linkFor(heroPick); }
    }

    var preview = $('#app-preview');
    if (preview) {
      var preferred = featured || latest;
      if (preferred && preferred.webPath) {
        preview.src = preferred.webPath;
      } else {
        var phone = preview.closest('.phone');
        if (phone) { phone.hidden = true; }
      }
    }
  }

  function init() {
    applyPlatform();
    renderPublications();
    applyPublicationStats();
    renderDirectory();
    var year = $('#year');
    if (year) { year.textContent = String(new Date().getFullYear()); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
