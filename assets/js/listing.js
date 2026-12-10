/* The Red - one Public Listing, rendered from the generated directory index. */
(function () {
  'use strict';

  var index = window.RED_LISTINGS || { listings: [] };
  var listings = Array.isArray(index.listings) ? index.listings : [];
  var id = new URLSearchParams(window.location.search).get('id');

  var listing = null;
  for (var i = 0; i < listings.length; i++) {
    if (listings[i].id === id) {
      listing = listings[i];
      break;
    }
  }

  function $(selector) { return document.querySelector(selector); }

  function photoUrl(src) {
    var path = String(src || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
    return 'listings/' + encodeURIComponent(listing.id) + '/' + path;
  }

  function formatDate(value) {
    if (!value) { return ''; }
    var dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    var date = dateOnly
      ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
      : new Date(value);
    if (isNaN(date.getTime())) { return value; }
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text) { node.textContent = text; }
    return node;
  }

  function section(title) {
    var node = element('section', 'detail__section');
    if (title) { node.appendChild(element('h2', '', title)); }
    return node;
  }

  function card(title, body, note) {
    var node = element('article', 'detail__card');
    if (title) { node.appendChild(element('h3', '', title)); }
    if (body) { node.appendChild(element('p', '', body)); }
    if (note) { node.appendChild(element('p', 'detail__card-note', note)); }
    return node;
  }

  function cardGrid(items) {
    var grid = element('div', 'detail__cards');
    items.forEach(function (item) { grid.appendChild(item); });
    return grid;
  }

  if (!listing) {
    var missing = $('#detail-missing');
    var grid = $('#detail-grid');
    if (missing) { missing.hidden = false; }
    if (grid) { grid.hidden = true; }
    return;
  }

  var phone = String(listing.phone || '').replace(/[^0-9+]/g, '');
  var mapsUrl = listing.address
    ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(listing.address)
    : '';

  document.title = listing.name + ' - The Red';

  var updated = $('#detail-updated');
  if (updated && listing.updatedUtc) {
    updated.textContent = 'Updated ' + formatDate(listing.updatedUtc);
  }

  // ---- Hero ------------------------------------------------------------------

  var hero = $('#detail-hero');
  var photos = listing.photos || [];

  var figure = element('figure', 'detail__photo');
  if (photos.length && photos[0].src) {
    var image = document.createElement('img');
    image.src = photoUrl(photos[0].src);
    image.alt = photos[0].alt || listing.name || '';
    figure.appendChild(image);
  } else {
    figure.className = 'detail__photo detail__photo--empty';

    // No art ships with the site either, so the space explains where a photo goes.
    var note = element('div', 'detail__photo__note');
    note.appendChild(element('strong', '', 'No photograph yet'));
    note.appendChild(element('p', '',
      'Send one and it may join this listing\u2019s album, a later edition, or our yearly reel. Sending does not promise a place in the app.'));
    var send = element('a', 'btn btn--line', 'Send a photo');
    send.href = 'mailto:AppSupport@RedRiverRecreations.com?subject=' +
      encodeURIComponent('Photo for The Red: ' + (listing.name || ''));
    note.appendChild(send);
    figure.appendChild(note);
  }
  hero.appendChild(figure);

  var copy = element('div');
  var kind = element('p', 'eyebrow detail__kind');
  var pip = element('span', 'pip');
  pip.setAttribute('aria-hidden', 'true');
  kind.appendChild(pip);
  kind.appendChild(element('span', '', listing.category || 'Business'));
  copy.appendChild(kind);

  copy.appendChild(element('h1', '', listing.name || listing.id));
  if (listing.summary) {
    copy.appendChild(element('p', 'detail__summary', listing.summary));
  }

  if ((listing.tags || []).length) {
    var tagList = element('ul', 'detail__tags');
    listing.tags.forEach(function (tag) {
      var item = element('li', 'business-card__tag', tag);
      tagList.appendChild(item);
    });
    copy.appendChild(tagList);
  }

  var actions = element('div', 'detail__actions');
  function action(label, href, solid) {
    var link = element('a', 'btn ' + (solid ? 'btn--solid' : 'btn--line'), label);
    link.href = href;
    if (/^https?:/i.test(href)) {
      link.target = '_blank';
      link.rel = 'noopener';
    }
    actions.appendChild(link);
  }
  if (phone) { action('Call', 'tel:' + phone, true); }
  if (listing.website) { action('Website', listing.website, !phone); }
  if (mapsUrl) { action('Directions', mapsUrl, !phone && !listing.website); }
  if (actions.childNodes.length) { copy.appendChild(actions); }
  hero.appendChild(copy);

  // ---- Main column -----------------------------------------------------------

  var main = $('#detail-main');

  if (listing.intro) {
    var about = section('About');
    about.appendChild(element('p', '', listing.intro));
    main.appendChild(about);
  }

  var promotions = listing.promotions || [];
  if (promotions.length) {
    var promoSection = section('Current promotions');
    promoSection.appendChild(cardGrid(promotions.map(function (entry) {
      return card(entry.title, entry.body, entry.until ? 'Until ' + entry.until : '');
    })));
    main.appendChild(promoSection);
  }

  var events = listing.events || [];
  if (events.length) {
    var eventSection = section('Events and announcements');
    eventSection.appendChild(cardGrid(events.map(function (entry) {
      return card(entry.title, entry.body, formatDate(entry.date));
    })));
    main.appendChild(eventSection);
  }

  var offers = listing.offers || [];
  if (offers.length) {
    var offerSection = section('Special offers');
    offerSection.appendChild(cardGrid(offers.map(function (entry) {
      return card(entry.title, entry.body, entry.until ? 'Until ' + entry.until : '');
    })));
    main.appendChild(offerSection);
  }

  if (photos.length > 1) {
    var gallerySection = section('Photographs');
    var gallery = element('div', 'detail__gallery');
    photos.forEach(function (photo) {
      if (!photo.src) { return; }
      var img = document.createElement('img');
      img.src = photoUrl(photo.src);
      img.alt = photo.alt || listing.name || '';
      img.loading = 'lazy';
      gallery.appendChild(img);
    });
    gallerySection.appendChild(gallery);
    main.appendChild(gallerySection);
  }

  var media = listing.media || [];
  if (media.length) {
    var mediaSection = section('Watch & explore');
    var list = element('ul', 'detail__media');
    media.forEach(function (entry) {
      var item = document.createElement('li');
      item.appendChild(element('span', 'business-card__tag', entry.kind || 'media'));
      if (entry.url) {
        var link = element('a', '', entry.title || entry.url);
        link.href = entry.url;
        link.target = '_blank';
        link.rel = 'noopener';
        item.appendChild(link);
      } else {
        item.appendChild(element('strong', '', entry.title || ''));
      }
      if (entry.note) { item.appendChild(element('span', '', entry.note)); }
      list.appendChild(item);
    });
    mediaSection.appendChild(list);
    main.appendChild(mediaSection);
  }

  if (listing.packageId) {
    var packageSection = section('More from this business');
    packageSection.appendChild(element('p', '',
      'There is a longer read from this business too. Open it here, or keep it on your phone in The Red app for when the signal drops.'));
    var packageLink = element('a', 'btn btn--line', listing.packageLabel || 'Open the package');
    packageLink.href = 'publication.html?id=' + encodeURIComponent(listing.packageId);
    packageSection.appendChild(packageLink);
    main.appendChild(packageSection);
  }

  // ---- Aside -----------------------------------------------------------------

  var aside = $('#detail-aside');

  var hours = listing.hours || [];
  var hoursPanel = element('div', 'detail__panel');
  hoursPanel.appendChild(element('h2', '', 'Hours'));
  if (hours.length) {
    var table = element('table', 'detail__hours');
    var body = document.createElement('tbody');
    hours.forEach(function (entry) {
      var row = document.createElement('tr');
      row.appendChild(element('th', '', entry.days || ''));
      row.appendChild(element('td', '', entry.time || ''));
      body.appendChild(row);
    });
    table.appendChild(body);
    hoursPanel.appendChild(table);
  } else {
    hoursPanel.appendChild(element('p', 'lookup__hint', 'Hours aren\u2019t listed yet - a quick call is the surest answer.'));
  }
  aside.appendChild(hoursPanel);

  var contact = element('div', 'detail__panel');
  contact.appendChild(element('h2', '', 'Contact & directions'));
  var contactList = element('ul', 'detail__contact');

  function contactRow(label, value, href) {
    if (!value) { return; }
    var item = document.createElement('li');
    item.appendChild(element('b', '', label));
    if (href) {
      var link = document.createElement('a');
      link.href = href;
      if (/^https?:/i.test(href)) {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      link.textContent = value;
      item.appendChild(link);
    } else {
      item.appendChild(element('span', '', value));
    }
    contactList.appendChild(item);
  }

  contactRow('Address', listing.address, mapsUrl);
  if (phone) { contactRow('Phone', listing.phone, 'tel:' + phone); }
  if (listing.email) { contactRow('Email', listing.email, 'mailto:' + listing.email); }
  if (listing.website) { contactRow('Website', listing.website, listing.website); }
  contactRow('Directions', listing.directions, '');
  contact.appendChild(contactList);

  if (listing.website) {
    var websiteLink = element('a', 'btn btn--line', 'Visit website');
    websiteLink.href = listing.website;
    websiteLink.target = '_blank';
    websiteLink.rel = 'noopener';
    websiteLink.style.marginTop = '1rem';
    contact.appendChild(websiteLink);
  }

  aside.appendChild(contact);
})();
