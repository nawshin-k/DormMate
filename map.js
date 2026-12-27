/* =========================================================
   DormMate – maps and distances (Sprint 4)
   - Real map: Leaflet + OpenStreetMap tiles (loaded from a CDN on the
     pages that show a map). If it can't load, pages fall back to the
     simple demo map, so nothing breaks offline.
   - Distances are worked out from latitude / longitude, so search works
     around any university in js/data.js.
   Needs: data.js, layout.js and api.js first.
   ========================================================= */
(function () {
  "use strict";
  var D = window.DM_DATA;
  var geo = DM.geo = {};

  geo.km = DM.api.km;
  geo.hasMap = function () { return !!(window.L && window.L.map); };
  geo.uni = function (id) { return D.universities.filter(function (u) { return u.id === id; })[0] || D.universities[0]; };
  geo.area = function (name) { return D.areas.filter(function (a) { return a.name === name; })[0] || null; };
  geo.short = function (u) { return u.id.toUpperCase(); };
  geo.nearestUni = function (p) {
    var best = null, bestKm = Infinity;
    D.universities.forEach(function (u) { var k = geo.km(p, u); if (k < bestKm) { bestKm = k; best = u; } });
    return { uni: best, km: Math.round(bestKm * 10) / 10 };
  };

  // The university the student last searched around (remembered in this browser)
  geo.myUniId = function () {
    var id = null;
    try { id = localStorage.getItem("dm_uni"); } catch (e) { /* private mode */ }
    if (id && D.universities.some(function (u) { return u.id === id; })) return id;
    var mine = DM.profile && DM.profile.university;
    var match = mine && D.universities.filter(function (u) { return u.name === mine; })[0];
    return match ? match.id : "nsu";
  };
  geo.setMyUniId = function (id) { try { localStorage.setItem("dm_uni", id); } catch (e) { /* ignore */ } };

  // <option> lists grouped by city
  geo.optionsByCity = function (items, valueOf, labelOf, first) {
    var cities = [];
    items.forEach(function (it) { if (cities.indexOf(it.city) === -1) cities.push(it.city); });
    return (first || "") + cities.map(function (c) {
      return '<optgroup label="' + DM.esc(c) + '">' + items.filter(function (it) { return it.city === c; }).map(function (it) {
        return '<option value="' + DM.esc(valueOf(it)) + '">' + DM.esc(labelOf(it)) + "</option>";
      }).join("") + "</optgroup>";
    }).join("");
  };

  // Make a Leaflet map inside a .map box (the demo drawing underneath is hidden)
  geo.makeMap = function (box, center, zoom) {
    var host = document.createElement("div");
    host.className = "leaflet-host";
    box.appendChild(host);
    box.classList.add("map-live");
    var m = window.L.map(host, { scrollWheelZoom: false }).setView([center.lat, center.lng], zoom);
    window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(m);
    setTimeout(function () { m.invalidateSize(); }, 50);
    return m;
  };
  geo.icon = function (html) { return window.L.divIcon({ className: "dm-icon", html: html, iconSize: null }); };
  geo.campusIcon = function (label) {
    return geo.icon('<div class="campus-pin"><span>' + DM.esc(label) + '</span><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path fill="#2D2D2D" d="M12 22s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="10" r="2.5" fill="#fff"/></svg></div>');
  };
  geo.homeIcon = function () {
    return geo.icon('<div class="home-pin"><svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path fill="#6355D8" d="M12 22s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="10" r="2.5" fill="#fff"/></svg></div>');
  };
  // Zoom that fits a search radius in km
  geo.zoomFor = function (km) { return km <= 1 ? 15 : km <= 3 ? 14 : km <= 5 ? 13 : 12; };
})();
