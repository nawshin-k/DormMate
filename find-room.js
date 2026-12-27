/* Find a room.
   Sprint 2: approved listings come from Supabase.
   Sprint 3: saved view (?saved=1), full places hidden, gender starts on yours.
   Sprint 4: search around any university or inside an area, on a real map
   (OpenStreetMap). Distances come from each listing's map position. */
(function () {
  "use strict";
  var state = { uni: "nsu", area: "", distance: 3, gender: "female", types: ["seat", "hostel"], maxRent: 8000, sort: "distance", q: "" };

  document.addEventListener("DOMContentLoaded", function () {
    var d = DM.data, $ = DM.$, $$ = DM.$$, esc = DM.esc, geo = DM.geo;
    var listings = null, loadError = "", savedIds = [];
    var savedOnly = DM.param("saved") === "1";
    if (savedOnly) {
      $(".page-title").textContent = "Your saved listings";
      $(".page-sub").innerHTML = 'Places you bookmarked. <a href="find-room.html" style="color:#fff">Search all listings</a>';
    }
    state.q = (DM.param("q") || "").trim().toLowerCase();
    state.uni = geo.myUniId();

    // University list (grouped by city, with how many places are nearby once loaded)
    function fillUnis() {
      $("#uni").innerHTML = geo.optionsByCity(d.universities, function (u) { return u.id; }, function (u) {
        if (!listings) return u.name;
        var n = listings.filter(function (l) { return l.lat != null && l.seatsLeft > 0 && geo.km(l, u) <= 5; }).length;
        return u.name + (n ? " · " + n + " nearby" : "");
      });
      $("#uni").value = state.uni;
    }
    // Area list (grouped by city, with how many places are in each)
    function fillAreas() {
      $("#area").innerHTML = geo.optionsByCity(d.areas, function (a) { return a.name; }, function (a) {
        if (!listings) return a.name;
        var n = listings.filter(function (l) { return l.area === a.name && l.seatsLeft > 0; }).length;
        return a.name + (n ? " · " + n : "");
      }, '<option value="">Any area (near the university)</option>');
      $("#area").value = state.area;
    }
    fillUnis(); fillAreas();

    // Single-choice toggle groups
    function single(groupId, key, cast) {
      $$("#" + groupId + " .toggle").forEach(function (b) {
        b.setAttribute("aria-pressed", b.classList.contains("on"));
        b.addEventListener("click", function () {
          $$("#" + groupId + " .toggle").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
          state[key] = cast ? cast(b.dataset.v) : b.dataset.v;
          render();
        });
      });
    }
    single("distance", "distance", Number);
    single("gender", "gender");

    // Multi-choice type toggles
    $$("#types .toggle").forEach(function (b) {
      b.setAttribute("aria-pressed", b.classList.contains("on"));
      b.addEventListener("click", function () {
        b.classList.toggle("on");
        b.setAttribute("aria-pressed", b.classList.contains("on"));
        state.types = $$("#types .toggle.on").map(function (x) { return x.dataset.v; });
        render();
      });
    });

    $("#rent").addEventListener("input", function () { state.maxRent = Number(this.value); render(); });
    $("#sort").addEventListener("change", function () { state.sort = this.value; render(); });
    $("#uni").addEventListener("change", function () { state.uni = this.value; geo.setMyUniId(state.uni); render(); });
    $("#area").addEventListener("change", function () { state.area = this.value; render(); });

    // ---------- Map ----------
    var map = null, layer = null, campus = null, circle = null, lastView = "";
    if (geo.hasMap()) {
      var u0 = geo.uni(state.uni);
      map = geo.makeMap($("#map"), u0, geo.zoomFor(state.distance));
      layer = window.L.layerGroup().addTo(map);
      $("#mapHint").textContent = "Tap a price to open the listing. Scroll the page normally; use + and − to zoom.";
    }
    function drawMap(list, uni, area) {
      if (!map) return;
      layer.clearLayers();
      if (campus) campus.remove();
      if (circle) circle.remove();
      campus = window.L.marker([uni.lat, uni.lng], { icon: geo.campusIcon(geo.short(uni) + " campus"), zIndexOffset: 1000 }).addTo(map);
      if (!area) circle = window.L.circle([uni.lat, uni.lng], { radius: state.distance * 1000, color: "#6355D8", weight: 2, dashArray: "6 6", fillOpacity: 0.08 }).addTo(map);
      list.forEach(function (l) {
        if (l.lat == null) return;
        window.L.marker([l.lat, l.lng], { icon: geo.icon('<a class="pin" data-id="' + l.id + '" href="listing.html?id=' + l.id + '">' + DM.money(l.rent) + "</a>") }).addTo(layer);
      });
      var view = area ? "a:" + area.name : "u:" + uni.id + ":" + state.distance;
      if (view !== lastView) {
        lastView = view;
        if (area) map.setView([area.lat, area.lng], 14);
        else map.setView([uni.lat, uni.lng], geo.zoomFor(state.distance));
      }
    }
    function drawDemoPins(list) {
      // No internet for the real map: old demo pins (positions are around NSU)
      $("#radius").style.width = $("#radius").style.height = (state.distance * 110) + "px";
      $("#campusName").textContent = geo.short(geo.uni(state.uni)) + " campus";
      $("#pins").innerHTML = list.map(function (l) {
        return '<a class="pin" data-id="' + l.id + '" href="listing.html?id=' + l.id + '" style="left:' + l.mapX + "%;top:" + l.mapY + '%">' + DM.money(l.rent) + "</a>";
      }).join("");
    }

    function render() {
      $("#rentLabel").textContent = DM.money(state.maxRent);
      var uni = geo.uni(state.uni), area = state.area ? geo.area(state.area) : null;
      $$("#distance .toggle").forEach(function (t) { t.disabled = !!area; });

      if (loadError) {
        $("#count").textContent = "";
        $("#results").innerHTML = '<div class="card"><p style="font-weight:600">Couldn’t load listings</p><p class="muted small" style="margin-top:4px">' + esc(loadError) + "</p></div>";
        return;
      }
      if (!listings) { $("#results").innerHTML = '<p class="loading">Loading listings…</p>'; return; }

      // Distance from the chosen university for every listing
      var withDist = listings.map(function (l) {
        var k = geo.km(l, uni);
        return Object.assign({}, l, { distanceKm: k == null ? 99 : Math.round(k * 10) / 10, commute: DM.api.commute(k == null ? null : k) });
      });
      var list = withDist.filter(function (l) {
        if (savedOnly) return savedIds.indexOf(l.id) !== -1;   // saved view: show all of them, full or not
        if (l.seatsLeft < 1) return false;                     // full places are hidden from search
        var genderOk = l.gender === "any" || l.gender === state.gender;
        var textOk = !state.q || (l.title + " " + l.area).toLowerCase().indexOf(state.q) !== -1;
        var whereOk = area ? l.area === area.name : l.distanceKm <= state.distance;
        return l.verified && genderOk && textOk && whereOk && state.types.indexOf(l.type) !== -1 && l.rent <= state.maxRent;
      }).sort(function (a, b) { return state.sort === "rent" ? a.rent - b.rent : a.distanceKm - b.distanceKm; });

      var places = list.length === 1 ? " place" : " places";
      if (savedOnly) $("#count").innerHTML = "<b>" + list.length + (list.length === 1 ? " saved place" : " saved places") + "</b>";
      else if (area) $("#count").innerHTML = "<b>" + list.length + places + "</b> in " + esc(area.name);
      else $("#count").innerHTML = "<b>" + list.length + places + "</b> within " + state.distance + " km of " + esc(uni.name);
      if (state.q && !savedOnly) $("#count").innerHTML += ' matching “' + esc(state.q) + '”';

      $("#results").innerHTML = list.length ? list.map(function (l) {
        var f = DM.fairness(l);
        var tag2 = '<span class="badge badge-purple">' + esc(DM.typeLabel[l.type]) + " · " + esc(DM.genderLabel[l.gender]) + "</span>";
        var dist = l.distanceKm < 99 ? l.distanceKm + " km from " + geo.short(uni) + " · " + esc(l.commute) : "Location not set";
        return '<a class="result" data-id="' + l.id + '" href="listing.html?id=' + l.id + '">' +
          '<div class="photo">' + (l.photos[0] ? '<img src="' + esc(l.photos[0]) + '" alt="" loading="lazy">' : DM.house(36)) + "</div>" +
          '<div class="info"><div class="badges"><span class="badge badge-ok">Verified</span>' + tag2 +
          (l.seatsLeft < 1 ? '<span class="badge badge-grey">Full</span>' : savedIds.indexOf(l.id) !== -1 ? '<span class="badge badge-purple">Saved</span>' : "") + "</div>" +
          '<span style="font-size:16px;font-weight:600">' + esc(l.title) + "</span>" +
          '<span class="small muted">' + esc(l.area) + " · " + dist + "</span>" +
          '<div class="bottom"><span class="price" style="font-size:18px">' + DM.money(l.rent) + "<span> / month</span></span>" +
          '<span class="small ' + f.cls + '" style="font-weight:600">' + f.text + "</span></div></div></a>";
      }).join("") : savedOnly
        ? '<div class="card"><p style="font-weight:600">You haven’t saved any listings yet.</p><p class="muted small" style="margin-top:4px">Open a listing and tap the bookmark to keep it here.</p></div>'
        : listings.length
        ? '<div class="card"><p style="font-weight:600">No places ' + (area ? "in " + esc(area.name) : "near " + esc(uni.name)) + " yet.</p>" +
          '<p class="muted small" style="margin-top:4px">' + (area ? "Try another area, or more types and a higher max rent." : "Try a bigger distance, another university or area, more types or a higher max rent.") + "</p></div>"
        : '<div class="card"><p style="font-weight:600">No listings yet.</p><p class="muted small" style="margin-top:4px">Owners’ listings show up here once an admin approves them.</p></div>';

      if (map) drawMap(list, uni, area); else drawDemoPins(list);

      var avgArea = area && d.areaAverage[area.name] ? area.name : "Bashundhara R/A";
      $("#avgNote").innerHTML = avgArea + " average, seat in flat: <b>" + DM.money(d.areaAverage[avgArea].seat) + "</b>";

      // Highlight the matching pin and card on hover
      $$(".result, .pin").forEach(function (el) {
        el.addEventListener("mouseenter", function () { highlight(el.dataset.id, true); });
        el.addEventListener("mouseleave", function () { highlight(el.dataset.id, false); });
      });
    }
    function highlight(id, on) {
      $$('.result[data-id="' + id + '"]').forEach(function (e) { e.classList.toggle("focus", on); });
      $$('.pin[data-id="' + id + '"]').forEach(function (e) { e.classList.toggle("on", on); });
    }

    render();
    DM.ready
      .then(function () {
        return Promise.all([DM.api.listApproved(), DM.profile && DM.profile.role === "student" ? DM.api.mySaved() : []]);
      })
      .then(function (r) {
        listings = r[0]; savedIds = r[1];
        state.uni = geo.myUniId();
        fillUnis(); fillAreas();
        // Start "Who can stay" on the student's own gender
        var g = DM.profile && (DM.profile.gender || "").toLowerCase();
        if (g === "male" || g === "female") {
          state.gender = g;
          $$("#gender .toggle").forEach(function (t) { var on = t.dataset.v === g; t.classList.toggle("on", on); t.setAttribute("aria-pressed", on); });
        }
        render();
      })
      .catch(function (e) { loadError = e.message; render(); });
  });
})();
