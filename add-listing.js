/* Add a listing: 5-step form with live preview, map pin, rent hint and photos.
   Sprint 2: photos and ownership proof upload to Supabase Storage, and the
   listing is saved to the database as "pending" (waits for an admin) or "draft".
   Open with ?id=123 to continue a draft or edit a listing (edits are checked again). */
(function () {
  "use strict";
  var AMENITIES = ["Wi-Fi", "Gas line", "Security guard", "CCTV", "Generator", "Lift", "Attached bath", "Meals included"];
  var MAX_PHOTOS = 5, MAX_MB = 5;

  document.addEventListener("DOMContentLoaded", function () {
    var d = DM.data, $ = DM.$, $$ = DM.$$, esc = DM.esc;
    var step = 1, type = "seat", gender = "female", photos = [], pinPlaced = false, proof = null;
    var pinX = 50, pinY = 50, editId = Number(DM.param("id")) || null, existingProof = null, saving = false;
    var geo = DM.geo, point = null, marker = null, map = null;   // point = {lat, lng} of the building

    // Area list grouped by city
    $("#area").innerHTML = geo.optionsByCity(DM.data.areas, function (a) { return a.name; }, function (a) { return a.name; });

    // Amenity checkboxes
    $("#amenities").innerHTML = AMENITIES.map(function (a, i) {
      return '<label class="check-chip"><input type="checkbox" value="' + a + '"' + (i < 2 ? " checked" : "") + "> " + a + "</label>";
    }).join("");

    // Toggle groups
    function single(id, set) {
      $$("#" + id + " .toggle").forEach(function (b) {
        b.setAttribute("aria-pressed", b.classList.contains("on"));
        b.addEventListener("click", function () {
          $$("#" + id + " .toggle").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
          set(b.dataset.v); update();
        });
      });
    }
    single("type", function (v) { type = v; });
    single("gender", function (v) { gender = v; });

    // Map pin. Real map: click (or drag the pin) to mark the building.
    // Without internet: the demo map, converted to a rough position.
    function setPoint(p) {
      point = { lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6 };
      pinPlaced = true;
      var near = geo.nearestUni(point);
      $("#pinNote").textContent = "Pin placed · " + near.km.toFixed(1) + " km from " + near.uni.name;
      if (map) {
        if (!marker) {
          marker = window.L.marker([point.lat, point.lng], { icon: geo.homeIcon(), draggable: true }).addTo(map);
          marker.on("dragend", function () { setPoint(marker.getLatLng()); update(); });
        } else marker.setLatLng([point.lat, point.lng]);
      }
    }
    if (geo.hasMap()) {
      var a0 = geo.area($("#area").value) || DM.data.areas[0];
      map = geo.makeMap($("#pinMap"), a0, 15);
      map.on("click", function (e) { setPoint(e.latlng); update(); });
      $("#area").addEventListener("change", function () {
        var a = geo.area(this.value);
        if (a) map.setView([a.lat, a.lng], 15);
      });
      $("#pinNote").textContent = "Zoom in and click your building to place the pin";
    } else {
      $("#pinMap").addEventListener("click", function (e) {
        var r = this.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
        placeDemoPin(x, y);
        update();
      });
    }
    function placeDemoPin(x, y) {
      pinX = Math.round(x * 10) / 10; pinY = Math.round(y * 10) / 10;
      $("#pinMarker").style.left = pinX + "%"; $("#pinMarker").style.top = pinY + "%";
      setPoint(DM.api.pinToLatLng(pinX, pinY));
    }

    // Photos
    function addFiles(files) {
      Array.prototype.forEach.call(files, function (f) {
        if (photos.length >= MAX_PHOTOS) return DM.toast("You can add up to " + MAX_PHOTOS + " photos.");
        if (!/image\/(png|jpeg)/.test(f.type)) return DM.toast(f.name + " isn’t a JPG or PNG.");
        if (f.size > MAX_MB * 1024 * 1024) return DM.toast(f.name + " is bigger than " + MAX_MB + " MB.");
        var reader = new FileReader();
        reader.onload = function () { photos.push({ name: f.name, url: reader.result, file: f }); renderPhotos(); update(); };
        reader.readAsDataURL(f);
      });
    }
    function renderPhotos() {
      $("#photoCount").textContent = photos.length + " of " + MAX_PHOTOS + " added · the first photo is the cover";
      $("#thumbs").innerHTML = photos.map(function (p, i) {
        return '<div class="thumb"><img src="' + p.url + '" alt="Photo ' + (i + 1) + '">' + (i === 0 ? '<span class="cover">Cover</span>' : "") +
          '<button type="button" class="x" data-i="' + i + '" aria-label="Remove photo ' + (i + 1) + '">×</button></div>';
      }).join("");
      $$("#thumbs .x").forEach(function (b) {
        b.addEventListener("click", function () { photos.splice(Number(b.dataset.i), 1); renderPhotos(); update(); });
      });
    }
    $("#photos").addEventListener("change", function () { addFiles(this.files); this.value = ""; });
    var dz = $("#dropzone");
    ["dragenter", "dragover"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("drag"); }); });
    ["dragleave", "drop"].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("drag"); }); });
    dz.addEventListener("drop", function (e) { addFiles(e.dataTransfer.files); });

    $("#proof").addEventListener("change", function () {
      var f = this.files[0] || null;
      if (f && f.size > MAX_MB * 1024 * 1024) { this.value = ""; return DM.toast(f.name + " is bigger than " + MAX_MB + " MB."); }
      proof = f; update(); if (proof) DM.toast("Ownership proof added");
    });

    // Live preview, rent hint and checklist
    function values() {
      return {
        title: $("#title").value.trim(), desc: $("#desc").value.trim(), address: $("#address").value.trim(), area: $("#area").value,
        rent: Number($("#rent").value) || 0, seats: Number($("#seats").value) || 0, free: Number($("#free").value) || 0,
        advance: Number($("#advance").value) || 0, from: $("#from").value, gate: $("#gate").value,
        amenities: $$("#amenities input:checked").map(function (i) { return i.value; })
      };
    }
    function update() {
      var v = values();
      $("#pvTitle").textContent = v.title || "Your listing title";
      $("#pvArea").textContent = v.area + (pinPlaced ? " · " + $("#pinNote").textContent.replace("Pin placed · ", "") : "");
      $("#pvRent").innerHTML = v.rent ? DM.money(v.rent) + "<span> / month</span>" : "<span>Add your rent</span>";
      $("#pvTag").textContent = DM.genderLabel[gender] + (v.free ? " · " + v.free + (v.free === 1 ? " seat left" : " seats left") : "");
      $("#pvPhoto").innerHTML = photos[0] ? '<img src="' + photos[0].url + '" alt="" style="width:100%;height:100%;object-fit:cover">' : DM.house(40);

      var avg = (d.areaAverage[v.area] || {})[type];
      var hint = $("#fairHint");
      if (v.rent && avg) {
        var diff = (v.rent - avg) / avg;
        hint.className = "small " + (Math.abs(diff) <= 0.1 ? "text-ok" : "text-warn");
        hint.textContent = DM.money(v.rent) + (diff < -0.1 ? " is below" : diff > 0.1 ? " is above" : " is around") +
          " the " + v.area + " average for a " + DM.typeLabel[type].toLowerCase() + " (" + DM.money(avg) + ")." +
          (diff < -0.4 ? " Very low rents are flagged for extra checks." : "");
      } else hint.textContent = "";

      var checks = [
        [v.title && v.desc, "Basics filled in"],
        [v.address && pinPlaced, "Address and map pin set"],
        [v.rent && v.seats, "Rent and seats filled in"],
        [photos.length >= 3, "At least 3 photos (" + photos.length + " added)"],
        [!!(DM.profile && DM.profile.phone), "Phone number added"],
        [!!(proof || existingProof), "Ownership proof (optional, helps the admin approve faster)"]
      ];
      $("#checklist").innerHTML = checks.map(function (c, i) {
        var optional = i === 5 && !c[0];
        return '<p class="small ' + (c[0] ? "text-ok" : optional ? "muted" : "text-warn") + '">' + (c[0] ? "✓ " : "• ") + esc(c[1]) + "</p>";
      }).join("");
    }
    $$("#listingForm input, #listingForm textarea, #listingForm select").forEach(function (el) {
      el.addEventListener("input", update); el.addEventListener("change", update);
    });

    // Step validation
    function validate(s) {
      var v = values();
      if (s === 1 && (!v.title || !v.desc)) return "Please add a title and a short description.";
      if (s === 2 && !v.address) return "Please add the address.";
      if (s === 2 && !pinPlaced) return "Please click the map to place the pin on your building.";
      if (s === 3 && (!v.rent || !v.seats)) return "Please add the rent and number of seats.";
      if (s === 3 && v.free > v.seats) return "Seats available can’t be more than total seats.";
      if (s === 4 && photos.length < 1) return "Please add at least one photo.";
      return "";
    }
    function showStep(n) {
      step = n;
      $$(".step").forEach(function (s) { s.classList.toggle("hidden", Number(s.dataset.step) !== n); });
      $$("#stepper li").forEach(function (li) {
        var s = Number(li.dataset.step);
        li.className = s < n ? "done" : s === n ? "now" : "";
        li.querySelector(".num").textContent = s < n ? "✓" : s;
        if (s === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
      $("#backBtn").classList.toggle("hidden", n === 1);
      $("#nextBtn").textContent = n === 5 ? "Submit for review" : n === 4 ? "Continue to review" : "Continue";
      $("#formError").classList.add("hidden");
      if (n === 5) renderReview();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    function renderReview() {
      var v = values();
      var rows = [
        ["Title", v.title], ["Type", DM.typeLabel[type] + " · " + DM.genderLabel[gender]], ["Address", v.address + ", " + v.area],
        ["Rent", DM.money(v.rent) + " per month"], ["Seats", v.free + " available of " + v.seats], ["Advance", v.advance + " month(s)"],
        ["Available from", v.from || "Now"], ["Gate closes", v.gate || "No curfew"], ["Amenities", v.amenities.join(", ") || "None"], ["Photos", photos.length + " added"]
      ];
      $("#review").innerHTML = rows.map(function (r) {
        return '<div style="display:flex;gap:16px;border-bottom:1px solid var(--line);padding:8px 0"><span class="muted" style="width:140px;flex-shrink:0">' + r[0] + "</span><span>" + esc(r[1]) + "</span></div>";
      }).join("") + '<p class="small muted" style="margin-top:6px">After you submit, an admin checks the listing. You’ll get a notification when it goes live.</p>';
    }

    function formError(msg) { $("#formError").textContent = msg; $("#formError").classList.toggle("hidden", !msg); }

    // Upload new photos and proof, then save the listing as "pending" or "draft"
    async function save(status) {
      if (saving) return;
      saving = true;
      var nextBtn = $("#nextBtn"), draftBtn = $("#draftBtn"), label = nextBtn.textContent;
      nextBtn.disabled = draftBtn.disabled = true;
      try {
        var v = values();
        for (var i = 0; i < photos.length; i++) {
          if (!photos[i].path) {
            nextBtn.textContent = "Uploading photo " + (i + 1) + " of " + photos.length + "…";
            photos[i].path = await DM.api.uploadPhoto(photos[i].file);
          }
        }
        var proofPath = existingProof;
        if (proof) { nextBtn.textContent = "Uploading proof…"; proofPath = await DM.api.uploadProof(proof); }
        nextBtn.textContent = "Saving…";
        var saved = await DM.api.saveListing({
          title: v.title, type: type, gender: gender, description: v.desc, address: v.address, area: v.area,
          lat: point ? point.lat : null, lng: point ? point.lng : null, pin_x: null, pin_y: null,
          distance_km: point ? geo.nearestUni(point).km : null,
          rent: v.rent, total_seats: Math.max(1, v.seats), seats_left: Math.min(v.free, Math.max(1, v.seats)), advance_months: v.advance,
          available_from: v.from || null, gate_time: v.gate || null, amenities: v.amenities,
          photos: photos.map(function (p) { return p.path; }), proof_path: proofPath, status: status
        }, editId);
        editId = saved.id; existingProof = proofPath; proof = null;
        return saved;
      } finally {
        saving = false;
        nextBtn.disabled = draftBtn.disabled = false;
        nextBtn.textContent = label;
      }
    }

    $("#nextBtn").addEventListener("click", async function () {
      var err = validate(step);
      if (err) return formError(err);
      if (step < 5) return showStep(step + 1);
      formError("");
      try {
        var saved = await save("pending");
        DM.modal("Sent for review",
          "<p>Thanks! <b>" + esc(saved.title) + "</b> is waiting for an admin to check it. This usually takes less than 24 hours.</p>",
          [{ label: "Back to dashboard", cls: "btn-primary", onClick: function () { location.href = "owner-dashboard.html"; } }]);
      } catch (e) { formError(e.message); }
    });
    $("#backBtn").addEventListener("click", function () { if (step > 1) showStep(step - 1); });
    $("#draftBtn").addEventListener("click", async function (e) {
      e.preventDefault();
      if (values().title.length < 3) return formError("Give the listing a title first, then save the draft.");
      formError("");
      try { await save("draft"); DM.toast("Draft saved. Find it under My properties."); }
      catch (err) { formError(err.message); }
    });

    // Continue a draft or edit a listing: fill the form from the database
    function setToggle(id, value) {
      $$("#" + id + " .toggle").forEach(function (x) { var on = x.dataset.v === value; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
    }
    function prefill(l) {
      $(".page-title").textContent = l.status === "draft" ? "Finish your listing" : "Edit listing";
      $(".page-sub").textContent = l.status === "approved"
        ? "Your listing stays hidden while an admin checks the changes, usually within 24 hours."
        : "An admin checks every listing before students can see it, usually within 24 hours.";
      $("#title").value = l.title; $("#desc").value = l.description;
      type = l.type; gender = l.gender; setToggle("type", type); setToggle("gender", gender);
      $("#address").value = l.address; $("#area").value = l.area;
      if (l.lat != null) {
        setPoint({ lat: l.lat, lng: l.lng });
        if (map) map.setView([l.lat, l.lng], 16);
      }
      $("#rent").value = l.rent || ""; $("#seats").value = l.totalSeats; $("#free").value = l.seatsLeft; $("#advance").value = l.advanceMonths;
      $("#from").value = l.availableFromRaw || ""; $("#gate").value = l.gateRaw || "";
      $$("#amenities input").forEach(function (i) { i.checked = l.amenities.indexOf(i.value) !== -1; });
      photos = l.photoPaths.map(function (p, i) { return { name: "Photo " + (i + 1), url: l.photos[i], path: p }; });
      existingProof = l.proofPath || null;
      renderPhotos(); update();
    }

    showStep(1);
    update();
    DM.ready.then(function () {
      update();
      if (!editId) return;
      DM.api.getListing(editId).then(function (l) {
        if (!l || l.ownerId !== DM.profile.id) { editId = null; return formError("That listing isn’t yours, so a new one will be created instead."); }
        if (l.status === "removed") { editId = null; return formError("That listing was removed by an admin. You can add a new one."); }
        prefill(l);
      }).catch(function (e) { formError(e.message); });
    });
  });
})();
