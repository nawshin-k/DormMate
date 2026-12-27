/* Listing details: reads ?id= from the address, loads the listing from
   Supabase, fills the page, runs the cost calculator and the pop-ups.
   Sprint 2: listing, photos and "Report this listing" are real.
   Sprint 3: save, request a visit, book a seat and "Current flatmates" are real. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var $ = DM.$, esc = DM.esc;
    var id = Number(DM.param("id"));
    var main = $(".main");
    var sections = Array.prototype.slice.call(main.children, 1);
    sections.forEach(function (el) { el.classList.add("hidden"); });
    var loading = document.createElement("p");
    loading.className = "loading"; loading.textContent = "Loading listing…";
    main.appendChild(loading);

    function notFound(msg) {
      loading.remove();
      var c = document.createElement("section");
      c.className = "card";
      c.innerHTML = '<p style="font-weight:600;font-size:18px">' + esc(msg) + '</p><p class="muted" style="margin-top:6px">It may have been taken down or isn’t approved yet.</p>' +
        '<a class="btn btn-primary" style="margin-top:16px" href="find-room.html">Back to search</a>';
      main.appendChild(c);
    }

    if (!id) return notFound("No listing chosen.");
    DM.ready
      .then(function () { return DM.api.getListing(id); })
      .then(function (l) {
        if (!l) return notFound("We couldn’t find this listing.");
        loading.remove();
        sections.forEach(function (el) { el.classList.remove("hidden"); });
        fill(l);
      })
      .catch(function (e) { notFound(e.message); });
  });

  function fill(l) {
    var $ = DM.$, $$ = DM.$$, esc = DM.esc;
    document.title = l.title + " · DormMate";

    // Owners and admins can open listings that aren't live yet: say so.
    if (l.status !== "approved") {
      var text = { pending: "Waiting for an admin to check it. Students can’t see this listing yet.", draft: "Draft. Students can’t see this listing.",
        rejected: "Not approved: " + (l.rejectReason || ""), removed: "Removed by an admin." }[l.status] || l.status;
      var b = document.createElement("p");
      b.className = "status-banner " + (l.status === "pending" || l.status === "draft" ? "setup-note" : "ok-note");
      b.textContent = text;
      $(".main").insertBefore(b, $(".main").children[1]);
    }

    $("#crumbArea").textContent = l.area;
    $("#crumbTitle").textContent = l.title;
    $("#title").textContent = l.title;
    // Distance from the university the student searches around (Sprint 4)
    var uni = DM.geo.uni(DM.geo.myUniId());
    var km = DM.geo.km(l, uni);
    if (km != null) { l.distanceKm = Math.round(km * 10) / 10; l.commute = DM.api.commute(km); }
    $("#address").textContent = [l.address, l.area].filter(Boolean).join(", ") + (km != null ? " · " + l.distanceKm + " km from " + uni.name : "");
    if (l.lat != null && DM.geo.hasMap()) {
      $("#locCard").classList.remove("hidden");
      var lm = DM.geo.makeMap($("#locMap"), l, 15);
      window.L.marker([l.lat, l.lng], { icon: DM.geo.homeIcon() }).addTo(lm);
      window.L.marker([uni.lat, uni.lng], { icon: DM.geo.campusIcon(DM.geo.short(uni)) }).addTo(lm);
      if (km != null && km < 8) lm.fitBounds([[l.lat, l.lng], [uni.lat, uni.lng]], { padding: [40, 40] });
      $("#locNote").textContent = "Pin is the building as marked by the owner. " + (km != null ? l.commute + " to " + DM.geo.short(uni) + "." : "");
    }
    $("#rent").textContent = DM.money(l.rent);
    $("#rentUnit").textContent = l.type === "flat" ? "per month for the whole flat" : "per month per seat";
    var f = DM.fairness(l);
    $("#fair").className = "small " + f.cls;
    $("#fair").textContent = f.text + (f.avg ? " (" + DM.money(f.avg) + ")" : "");
    $("#desc").textContent = l.description;

    // Photos
    var photos = l.photos;
    function showPhoto(n) {
      $("#mainPhoto").innerHTML = photos.length
        ? '<img class="cover-img" src="' + esc(photos[n - 1]) + '" alt="Photo ' + n + " of " + photos.length + '">'
        : DM.house(56) + '<span class="small text-purple">No photos yet</span>';
      $$("#thumbs button").forEach(function (b, i) { b.style.outline = i + 1 === n ? "2px solid #6355D8" : "none"; });
    }
    $("#thumbs").innerHTML = photos.length > 1 ? photos.map(function (p, i) {
      return '<button class="photo" style="flex:1;height:80px;border:0;cursor:pointer;padding:0;overflow:hidden" aria-label="Show photo ' + (i + 1) + '"><img class="cover-img" src="' + esc(p) + '" alt=""></button>';
    }).join("") : "";
    $$("#thumbs button").forEach(function (b, i) { b.addEventListener("click", function () { showPhoto(i + 1); }); });
    showPhoto(1);

    // Badges and facts
    var badges = [];
    if (l.verified) badges.push('<span class="badge badge-ok">Verified by DormMate</span>');
    badges.push('<span class="badge badge-purple">' + esc(DM.genderLabel[l.gender]) + "</span>");
    if (l.visitedBy) badges.push('<span class="badge badge-grey">Visited by ' + l.visitedBy + " student" + (l.visitedBy > 1 ? "s" : "") + "</span>");
    $("#badges").innerHTML = badges.join("");
    var facts = [["Seats left", l.seatsLeft + " of " + l.totalSeats], ["Available from", l.availableFrom], ["To " + DM.geo.short(uni), l.commute], ["Gate closes", l.gate]];
    $("#facts").innerHTML = facts.map(function (x) {
      return '<div style="background:#F7F6FC;border-radius:8px;padding:12px 14px"><p style="font-size:12px" class="muted">' + x[0] + '</p><p style="font-weight:600">' + esc(x[1]) + "</p></div>";
    }).join("");
    $("#amenities").innerHTML = l.amenities.map(function (a) {
      return '<span style="border:1px solid var(--field);border-radius:20px;padding:5px 12px;font-size:13px">' + esc(a) + "</span>";
    }).join("");
    if (l.type === "flat") $("#bookBtn").textContent = "Book this flat";
    // Message the owner (Sprint 4: real chat)
    $('a[aria-label="Message owner"]').href = "messages.html?to=" + encodeURIComponent(l.ownerId) + "&l=" + l.id;
    // Booking, visits, saving and reporting are for students
    if (DM.profile && DM.profile.role !== "student") {
      ["#bookBtn", "#visitBtn", "#saveBtn", "#reportBtn"].forEach(function (sel) { $(sel).classList.add("hidden"); });
      $('a[aria-label="Message owner"]').classList.add("hidden");
    }

    // Owner
    $("#ownerInitials").textContent = l.ownerInitials;
    $("#ownerName").textContent = l.owner;
    $("#confirmed").textContent = "Last confirmed available " + l.lastConfirmed + ". Contact details are shared once your booking is accepted.";

    // Cost calculator
    function calc() {
      var meals = Number($("#meals").value) || 0, bills = Number($("#bills").value) || 0, transport = Number($("#transport").value) || 0;
      $("#monthly").textContent = DM.money(l.rent + meals + bills + transport);
      $("#upfront").textContent = DM.money(l.rent * (1 + l.advanceMonths));
      $("#upfrontNote").textContent = "First month + " + l.advanceMonths + " month" + (l.advanceMonths > 1 ? "s" : "") + " advance";
    }
    $$(".cost").forEach(function (i) { i.addEventListener("input", calc); });
    calc();

    var isStudent = DM.profile && DM.profile.role === "student";
    var state = { saved: false, visit: null, booking: null, tenant: false };
    var today = DM.today();
    function fmtDate(iso) {
      if (!iso) return "";
      return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    }
    function errorBox(el, msg) {
      var p = $(".modal-error", el);
      if (!p) { p = document.createElement("p"); p.className = "error-text modal-error"; $(".modal-body", el) ? $(".modal-body", el).appendChild(p) : el.appendChild(p); }
      p.textContent = msg;
    }

    // Buttons show where you are: saved, visit requested, booking requested, living here
    function paint() {
      $("#saveBtn").setAttribute("aria-pressed", state.saved);
      $("#saveIcon").setAttribute("fill", state.saved ? "#6355D8" : "none");
      var book = $("#bookBtn"), visit = $("#visitBtn");
      book.disabled = false; visit.disabled = false;
      if (state.tenant) { book.textContent = "You live here"; book.disabled = true; }
      else if (state.booking) book.textContent = state.booking.status === "requested" ? "Booking requested" : "Booked";
      else if (l.seatsLeft < 1) { book.textContent = "No seats left"; book.disabled = true; }
      else book.textContent = l.type === "flat" ? "Book this flat" : "Book this seat";
      if (state.visit) visit.textContent = (state.visit.status === "accepted" ? "Visit on " : "Visit requested · ") + fmtDate(state.visit.visit_date);
      else visit.textContent = "Request a visit";
    }
    if (isStudent) {
      Promise.all([DM.api.mySaved(), DM.api.myVisits(), DM.api.myBookings(), DM.api.myTenancy()]).then(function (r) {
        state.saved = r[0].indexOf(l.id) !== -1;
        state.visit = r[1].filter(function (v) { return v.listing_id === l.id && (v.status === "requested" || v.status === "accepted"); })[0] || null;
        state.booking = r[2].filter(function (b) { return b.listing_id === l.id && (b.status === "requested" || b.status === "accepted"); })[0] || null;
        state.tenant = !!(r[3] && r[3].listing_id === l.id);
        paint();
      }).catch(function (e) { DM.toast(e.message); });
      paint();
    }

    // Save
    $("#saveBtn").addEventListener("click", function () {
      var on = !state.saved, btn = this;
      btn.disabled = true;
      DM.api.setSaved(l.id, on)
        .then(function () { state.saved = on; paint(); DM.toast(on ? "Saved to your list" : "Removed from saved"); })
        .catch(function (e) { DM.toast(e.message); })
        .finally(function () { btn.disabled = false; });
    });

    // Book (or cancel a booking request)
    $("#bookBtn").addEventListener("click", function () {
      if (state.booking && state.booking.status === "requested") {
        return DM.modal("Booking requested", "<p>You asked to book <b>" + esc(l.title) + "</b>. The owner hasn’t answered yet.</p>",
          [{ label: "Keep request", cls: "btn-primary" }, { label: "Cancel request", cls: "btn-outline", onClick: function (close) {
            DM.api.cancelRequest("booking", state.booking.id)
              .then(function () { close(); state.booking = null; paint(); DM.toast("Booking request cancelled"); })
              .catch(function (e) { DM.toast(e.message); });
            return false;
          } }]);
      }
      var moveIn = l.availableFromRaw && l.availableFromRaw > today ? l.availableFromRaw : today;
      DM.modal("Book " + l.title,
        '<p class="muted">The owner reviews your request. If they accept, the seat is yours and you pay the move-in amount.</p>' +
        '<div style="background:#F7F6FC;border-radius:8px;padding:14px"><div style="display:flex;justify-content:space-between"><span>Move-in amount</span><b>' + $("#upfront").textContent + "</b></div></div>" +
        '<div class="field"><label for="bookDate">Move-in date</label><input class="input" id="bookDate" type="date" min="' + today + '" value="' + moveIn + '"></div>' +
        '<div class="field"><label for="bookNote">Message to the owner (optional)</label><textarea class="textarea" id="bookNote" rows="3">Hi, I’m a student and would like to book this place.</textarea></div>',
        [{ label: "Cancel" }, { label: "Send booking request", cls: "btn-primary", onClick: function (close, el) {
          DM.api.requestBooking(l.id, $("#bookDate", el).value, $("#bookNote", el).value.trim())
            .then(function (b) { close(); state.booking = b; paint(); DM.toast("Booking request sent to " + l.owner); })
            .catch(function (e) { errorBox(el, e.message); });
          return false;
        } }]);
    });

    // Visit (or cancel a visit)
    $("#visitBtn").addEventListener("click", function () {
      if (state.visit) {
        return DM.modal(state.visit.status === "accepted" ? "Your visit is booked" : "Visit requested",
          "<p><b>" + esc(fmtDate(state.visit.visit_date)) + ", " + esc(state.visit.visit_time) + "</b></p><p class=\"muted\">" +
          (state.visit.status === "accepted" ? "The owner accepted. Take a friend if you can, and check the checklist on the dashboard." : "Waiting for the owner to answer.") + "</p>",
          [{ label: "Keep it", cls: "btn-primary" }, { label: "Cancel visit", cls: "btn-outline", onClick: function (close) {
            DM.api.cancelRequest("visit", state.visit.id)
              .then(function () { close(); state.visit = null; paint(); DM.toast("Visit cancelled"); })
              .catch(function (e) { DM.toast(e.message); });
            return false;
          } }]);
      }
      DM.modal("Request a visit",
        '<div class="form-grid two"><div class="field"><label for="vDate">Date</label><input class="input" id="vDate" type="date" min="' + today + '"></div>' +
        '<div class="field"><label for="vTime">Time</label><select class="select" id="vTime"><option>10:00 AM</option><option>12:00 PM</option><option>4:00 PM</option><option>6:00 PM</option></select></div></div>' +
        '<p class="small muted">The owner accepts or declines. You’ll see the answer on your dashboard.</p>',
        [{ label: "Cancel" }, { label: "Send request", cls: "btn-primary", onClick: function (close, el) {
          if (!$("#vDate", el).value) { errorBox(el, "Please choose a date."); return false; }
          DM.api.requestVisit(l.id, $("#vDate", el).value, $("#vTime", el).value)
            .then(function (v) { close(); state.visit = v; paint(); DM.toast("Visit request sent for " + fmtDate(v.visit_date) + ", " + v.visit_time); })
            .catch(function (e) { errorBox(el, e.message); });
          return false;
        } }]);
    });

    // Current flatmates, with your match % if you both filled in roommate preferences
    Promise.all([DM.api.flatmates(l.id), isStudent ? DM.api.myRoommateProfile() : Promise.resolve(null)]).then(function (r) {
      var mates = r[0] || [], me = r[1];
      if (!mates.length) { $("#flatmates").innerHTML = '<p class="small muted">Nobody has moved in through DormMate yet.</p>'; return; }
      $("#flatmates").innerHTML = mates.map(function (m) {
        var right = '<span class="small muted">Lifestyle not shared</span>';
        if (me && m.has_profile) {
          var c = DM.api.compatibility(me, Object.assign({ area: me.area, roommate_gender: "same" }, m));
          right = '<b class="text-purple">' + c.score + "% match</b>";
        } else if (m.has_profile && isStudent) right = '<span class="small muted">Fill in your preferences to compare</span>';
        return '<div style="display:flex;justify-content:space-between;gap:10px"><span>' + esc(m.first_name || "A student") + (m.university ? " · " + esc(m.university.replace("North South University", "NSU")) : "") + "</span>" + right + "</div>";
      }).join("");
    }).catch(function () { $("#flatmates").innerHTML = '<p class="small muted">Couldn’t load flatmates.</p>'; });

    // Report
    $("#reportBtn").addEventListener("click", function () {
      DM.modal("Report this listing",
        '<div class="field"><label for="rReason">What’s wrong?</label><select class="select" id="rReason"><option>Photos don’t match the place</option><option>Asked for money before a visit</option><option>Place is no longer available</option><option>Something else</option></select></div>' +
        '<div class="field"><label for="rMore">Details</label><textarea class="textarea" id="rMore" rows="3"></textarea></div>',
        [{ label: "Cancel" }, { label: "Send report", cls: "btn-primary", onClick: function (close, el) {
          DM.api.reportListing(l.id, $("#rReason", el).value, $("#rMore", el).value.trim())
            .then(function () { close(); DM.toast("Thanks. An admin will review this listing."); })
            .catch(function (e) { DM.toast(e.message); });
          return false;
        } }]);
    });
  }
})();
