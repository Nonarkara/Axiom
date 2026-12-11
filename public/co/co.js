/* ============================================================
   co.nonarkara.org — Community places directory behaviour
   ============================================================ */

(function () {
  'use strict';

  /* ── Place data ── */
  const places = [
    {
      id: 'wang-mai',
      name: 'Wang Mai',
      thai: 'วังใหม่',
      cat: 'cafe',
      rating: 95,
      badge: 'GREAT GOOD PLACE INDEX · TOP 1% OF BANGKOK',
      lat: 13.7563,
      lng: 100.5018,
      fields: [
        { label: 'Access', value: '~1 min to rail (straight line)' },
        { label: 'Scene', value: '133 third places within 250 m' },
        { label: 'Character', value: 'independent' },
        { label: 'Footprint', value: 'listed by 4 sources' },
        { label: 'Work', value: 'Wi-Fi not tagged · hours known' },
        { label: 'Notable', value: 'no record' },
      ],
      hours: 'Closed now · Mo–Fr 07:30–18:30; Sa 08:30–17:30',
      address: '154 ซุ้มกอพิจิตร สวนหลวงราชินีวัฒนากร',
      addressLang: 'th',
      facebook: 'https://facebook.com/742506365781243',
      phone: '+66942205366',
    },
    {
      id: 'the-mustang-blu',
      name: 'The Mustang Blu Café',
      thai: 'เดอะ มัสแตง บลู คาเฟ่',
      cat: 'cafe',
      rating: 88,
      badge: 'TOP 5% OF BANGKOK',
      lat: 13.7450,
      lng: 100.4950,
      fields: [
        { label: 'Access', value: '~3 min to rail' },
        { label: 'Scene', value: '98 third places within 250 m' },
        { label: 'Character', value: 'independent' },
        { label: 'Footprint', value: 'listed by 3 sources' },
        { label: 'Work', value: 'Wi-Fi · hours known' },
        { label: 'Notable', value: 'outdoor seating' },
      ],
      hours: 'Open now · Daily 08:00–19:00',
      address: 'Sukhumvit 71, Bangkok',
      facebook: null,
      phone: null,
    },
    {
      id: 'hor-hidden-cafe',
      name: 'Hor Hidden Café',
      thai: 'หอซ่อนคาเฟ่',
      cat: 'cafe',
      rating: 82,
      badge: 'TOP 10% OF BANGKOK',
      lat: 13.7620,
      lng: 100.5100,
      fields: [
        { label: 'Access', value: '~5 min to rail' },
        { label: 'Scene', value: '76 third places within 250 m' },
        { label: 'Character', value: 'independent' },
        { label: 'Footprint', value: 'listed by 2 sources' },
        { label: 'Work', value: 'Wi-Fi not tagged' },
        { label: 'Notable', value: 'courtyard seating' },
      ],
      hours: 'Open now · Daily 09:00–18:00',
      address: 'Ari, Bangkok',
      facebook: null,
      phone: null,
    },
    {
      id: 'ban-rak-library',
      name: 'Ban Rak Library',
      thai: 'บ้านรักห้องสมุด',
      cat: 'library',
      rating: 91,
      badge: 'TOP 3% OF BANGKOK',
      lat: 13.7380,
      lng: 100.4800,
      fields: [
        { label: 'Access', value: '~8 min to rail' },
        { label: 'Scene', value: '44 third places within 250 m' },
        { label: 'Character', value: 'community-run' },
        { label: 'Footprint', value: 'listed by 5 sources' },
        { label: 'Work', value: 'quiet · power outlets' },
        { label: 'Notable', value: 'Thai literature section' },
      ],
      hours: 'Open now · Tue–Sun 10:00–18:00',
      address: 'Bang Kapi, Bangkok',
      facebook: null,
      phone: null,
    },
    {
      id: 'sam-yan-cowork',
      name: 'Sam Yan Co-work',
      thai: 'สามย่านควอร์ก',
      cat: 'cowork',
      rating: 87,
      badge: 'TOP 7% OF BANGKOK',
      lat: 13.7420,
      lng: 100.4780,
      fields: [
        { label: 'Access', value: '~2 min to rail' },
        { label: 'Scene', value: '156 third places within 250 m' },
        { label: 'Character', value: 'students · freelancers' },
        { label: 'Footprint', value: 'listed by 6 sources' },
        { label: 'Work', value: 'Wi-Fi · desks · meeting rooms' },
        { label: 'Notable', value: 'student discount' },
      ],
      hours: 'Open now · Daily 08:00–22:00',
      address: 'Sam Yan, Bangkok',
      facebook: null,
      phone: null,
    },
    {
      id: 'drink-coffee-ho',
      name: 'Drink Coffee Ho',
      thai: 'ดริงก์คอฟฟี่โฮ',
      cat: 'food',
      rating: 79,
      badge: 'TOP 15% OF BANGKOK',
      lat: 13.7500,
      lng: 100.5150,
      fields: [
        { label: 'Access', value: '~4 min to rail' },
        { label: 'Scene', value: '67 third places within 250 m' },
        { label: 'Character', value: 'street food adjacent' },
        { label: 'Footprint', value: 'listed by 2 sources' },
        { label: 'Work', value: 'limited seating' },
        { label: 'Notable', value: ' Thai coffee beans' },
      ],
      hours: 'Closed now · Mo–Sa 07:00–15:00',
      address: 'Phaya Thai, Bangkok',
      facebook: null,
      phone: null,
    },
    {
      id: 'reno-espresso-bar',
      name: 'Reno Espresso Bar',
      thai: 'เรโน่ เอสเพรสโซ่ บาร์',
      cat: 'cafe',
      rating: 84,
      badge: 'TOP 8% OF BANGKOK',
      lat: 13.7480,
      lng: 100.5050,
      fields: [
        { label: 'Access', value: '~6 min to rail' },
        { label: 'Scene', value: '89 third places within 250 m' },
        { label: 'Character', value: 'specialty coffee' },
        { label: 'Footprint', value: 'listed by 3 sources' },
        { label: 'Work', value: 'Wi-Fi · power outlets' },
        { label: 'Notable', value: 'single-origin beans' },
      ],
      hours: 'Open now · Daily 07:30–18:30',
      address: 'Siam, Bangkok',
      facebook: null,
      phone: null,
    },
    {
      id: 'unicorn-cafe',
      name: 'Unicorn Cafe',
      thai: 'ยูนิคอร์นคาเฟ่',
      cat: 'cafe',
      rating: 76,
      badge: 'TOP 20% OF BANGKOK',
      lat: 13.7350,
      lng: 100.4850,
      fields: [
        { label: 'Access', value: '~10 min to rail' },
        { label: 'Scene', value: '52 third places within 250 m' },
        { label: 'Character', value: 'themed' },
        { label: 'Footprint', value: 'listed by 2 sources' },
        { label: 'Work', value: 'not recommended' },
        { label: 'Notable', value: 'unicorn decor' },
      ],
      hours: 'Open now · Daily 10:00–20:00',
      address: 'Bang Kapi, Bangkok',
      facebook: null,
      phone: null,
    },
  ];

  /* ── Map ── */
  // MO-07 — the pan to a pin is a second of decorative motion, and a reader who
  // has asked their system for less motion was getting it at full length. The
  // query is read at call time, so a reader who changes the setting mid-session
  // is honoured without a reload.
  //
  // setView with animate:false, not flyTo with duration:0 — Leaflet treats a
  // zero duration as "unset" and falls back to its default, so the first
  // version of this still flew for a full second. Measured by
  // .qa/co-details.mjs: 20 distinct zoom transforms under reduce before,
  // 1 after.
  const reduceMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };
  const flyToPlace = (lat, lng) => {
    if (reduceMotion.matches) {
      map.setView([lat, lng], 16, { animate: false });
      return;
    }
    map.flyTo([lat, lng], 16, { duration: 1 });
  };

  const map = L.map('coMap', {
    zoomControl: false,
    attributionControl: true,
  }).setView([13.7500, 100.5000], 13);

  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 19,
    attribution: 'Tiles &copy; Esri &mdash; Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), NOSTRA, &copy; OpenStreetMap contributors, GIS User Community',
  }).addTo(map);

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  const markers = {};
  const markerIcons = {
    cafe: '#a51931',
    cowork: '#8f8b80',
    library: '#00247d',
    food: '#d8d4ca',
  };

  places.forEach((place) => {
    const marker = L.circleMarker([place.lat, place.lng], {
      radius: 6,
      color: markerIcons[place.cat],
      fillColor: markerIcons[place.cat],
      fillOpacity: 0.9,
      weight: 1.5,
    }).addTo(map);

    marker.place = place;
    markers[place.id] = marker;

    marker.on('click', (e) => {
      // Leaflet fires the marker's click and then the map's, and the map
      // handler closes the panel the marker has just opened — so a pin could
      // never open anything. Stopping propagation here is what makes the pin
      // work; the guard in the map handler below is the belt to this brace.
      L.DomEvent.stopPropagation(e);
      openPlace(place);
      flyToPlace(place.lat, place.lng);
    });
  });

  /* ── Panel ── */
  const panel = document.getElementById('coPanel');
  const panelInner = document.getElementById('coPanelInner');
  const closeBtn = document.querySelector('.co-panel__close');

  // Opening a place replaces the panel's whole content. Nothing announced it:
  // focus stayed on the map container and the page had no live region, so a
  // screen-reader user got no signal that a place had opened. The region sits
  // outside the panel because a live region inside a hidden panel is silent.
  const live = document.getElementById('coAnnounce');
  function announce(text) {
    if (live) live.textContent = text;
  }

  function openPlace(place) {
    panelInner.innerHTML = placeMarkup(place);
    panel.classList.add('co-panel--open');
    // The panel appearing takes 340px off the map. Leaflet caches its size and
    // only listens to window resizes, so without this the freed strip stays
    // grey until the reader happens to resize the window.
    map.invalidateSize();
    announce(place.name);
  }

  function closePlace() {
    panel.classList.remove('co-panel--open');
    panelInner.innerHTML = '';
    map.invalidateSize();
    announce('');
  }

  closeBtn.addEventListener('click', closePlace);

  /* ── Saved places ── */
  // The Save button shipped on every place card and did nothing. It now keeps
  // a set in localStorage and says which state it is in. Storage can throw
  // (private mode, blocked cookies) — then Save is simply not offered rather
  // than pretending.
  const SAVED_KEY = 'co:saved';
  let saved = new Set();
  let canSave = true;
  try {
    saved = new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'));
  } catch { canSave = false; }

  function toggleSaved(id) {
    if (!canSave) return;
    if (saved.has(id)) saved.delete(id); else saved.add(id);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify([...saved])); } catch { canSave = false; }
  }

  panelInner.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="save"]');
    if (!btn) return;
    toggleSaved(btn.dataset.place);
    const place = places.find((p) => p.id === btn.dataset.place);
    if (place) panelInner.innerHTML = placeMarkup(place);
  });

  /* ── Markup ── */
  function placeMarkup(p) {
    const isSaved = saved.has(p.id);
    const fieldsHtml = p.fields
      .map(
        (f) => `
        <div class="co-place__field">
          <span class="co-place__field-label">${f.label}</span>
          <span class="co-place__field-value">${f.value}</span>
        </div>`
      )
      .join('');

    const facebookHtml = p.facebook
      ? `<a href="${p.facebook}" target="_blank" rel="noopener">facebook</a>`
      : '';
    const phoneHtml = p.phone ? `<a href="tel:${p.phone}">${p.phone}</a>` : '';
    const contactHtml = [facebookHtml, phoneHtml].filter(Boolean).join(' &middot; ');

    return `
      <div class="co-place__facts">
      <div class="co-place__name">${p.name}</div>
      <div class="co-place__thai" lang="th">${p.thai}</div>
      <div class="co-place__meta">
        <span class="co-place__rating">${p.rating}</span>
        <span class="co-place__rating-sub">${p.badge}</span>
      </div>
      <hr class="co-place__divider">
      <div class="co-place__field">
        <span class="co-place__field-label">Category</span>
        <span class="co-place__field-value">${p.cat}</span>
      </div>
      ${fieldsHtml}
      ${contactHtml ? `<div class="co-place__field"><span class="co-place__field-value">${contactHtml}</span></div>` : ''}
      <div class="co-place__field">
        <span class="co-place__field-label">Hours</span>
        <span class="co-place__field-value">${p.hours}</span>
      </div>
      <div class="co-place__field">
        <span class="co-place__field-label">Address</span>
        <span class="co-place__field-value"${p.addressLang ? ` lang="${p.addressLang}"` : ''}>${p.address}</span>
      </div>
      </div>
      <!-- The facts scroll; the two actions below them do not, and they are a
           sibling rather than a sticky row inside the scroller. A sticky row
           floats over whatever is at the bottom of the scrollport, which hid
           the contact links behind Save and Directions on a short window. -->
      <div class="co-place__actions">
        ${canSave ? `<button class="co-place__btn co-place__btn--ghost" type="button" data-action="save" data-place="${p.id}" aria-pressed="${isSaved}">${isSaved ? 'Saved' : 'Save'}</button>` : ''}
        <a class="co-place__btn" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}" target="_blank" rel="noopener">Directions</a>
      </div>
    `;
  }

  /* ── Filters ── */
  const chips = document.querySelectorAll('.co-chip');

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const cat = chip.dataset.cat;

      chips.forEach((c) => c.classList.remove('co-chip--active'));
      chip.classList.add('co-chip--active');

      places.forEach((place) => {
        const marker = markers[place.id];
        if (cat === 'all' || place.cat === cat) {
          marker.addTo(map);
        } else {
          map.removeLayer(marker);
        }
      });
    });
  });

  /* ── Search ── */
  const searchInput = document.getElementById('coSearch');
  const searchBtn = document.querySelector('.co-search__btn');

  function doSearch() {
    const q = searchInput.value.toLowerCase().trim();
    if (!q) return;

    const match = places.find(
      (p) => p.name.toLowerCase().includes(q) || p.thai.includes(q)
    );
    if (match) {
      openPlace(match);
      flyToPlace(match.lat, match.lng);
      return;
    }
    // A search that finds nothing used to do nothing at all, which reads as a
    // broken box. Say so. The text goes in as a text node, never as markup —
    // the query is whatever the reader typed.
    panelInner.textContent = '';
    const empty = document.createElement('div');
    empty.className = 'co-place__empty';
    empty.textContent = `No place matches “${searchInput.value.trim()}”.`;
    panelInner.appendChild(empty);
    panel.classList.add('co-panel--open');
    // The panel opening takes width off the map here too. Without this the
    // map kept its old size and rendered mis-framed — tiles past the panel's
    // new edge, attribution band cut short — until the reader resized.
    map.invalidateSize();
    announce(empty.textContent);
  }

  searchBtn.addEventListener('click', doSearch);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
  });

  /* ── Click map background closes panel ── */
  map.on('click', (e) => {
    // Only a click on the map itself closes the panel. A click that started on
    // a pin has already been handled above and must not undo it.
    if (e.originalEvent && e.originalEvent.target && e.originalEvent.target.closest('.leaflet-interactive')) return;
    if (e.target === map) closePlace();
  });

  /* ── Stage height ── */
  // The stage assumed a 46px masthead; the real one is 58px, so the stage ran
  // 12px past the fold and pushed the category chips off the first screen
  // entirely. Measure the chrome instead of guessing it.
  const setChromeHeight = () => {
    const mast = document.querySelector('.masthead');
    const filters = document.querySelector('.co-filters');
    const mh = mast ? mast.getBoundingClientRect().height : 58;
    const h = mh + (filters ? filters.getBoundingClientRect().height : 49);
    document.documentElement.style.setProperty('--co-masthead-h', `${Math.round(mh)}px`);
    document.documentElement.style.setProperty('--co-chrome-h', `${Math.round(h)}px`);
    map.invalidateSize();
  };
  setChromeHeight();
  window.addEventListener('resize', setChromeHeight);

  /* ── ESC closes panel ── */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePlace();
  });
})();
