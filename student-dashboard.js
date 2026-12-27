/* Student dashboard.
   Sprint 2: your name and recommended listings are real.
   Sprint 3: saved listings, roommate matches, visits, booking status and "My home" are real.
   Sprint 4: the rent card shows your next invoice. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var $ = DM.$, esc = DM.esc;
    var DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    var today = DM.today();

    // Date and greeting based on the time of day
    var now = new Date();
    $("#today").textContent = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    var h = now.getHours();
    var hello = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
    $("#greeting").textContent = hello;
    $("#recommended").innerHTML = '<p class="loading">Loading…</p>';
    $("#visits").innerHTML = '<p class="small muted">Loading…</p>';

    function listingCard(l) {
      var tag = l.seatsLeft < 1 ? "Full" : l.seatsLeft === 1 ? "1 seat left" : "Verified · " + DM.genderLabel[l.gender];
      return '<a class="listing-card" href="listing.html?id=' + l.id + '">' +
        '<div class="photo">' + (l.photos[0] ? '<img src="' + esc(l.photos[0]) + '" alt="" loading="lazy">' : DM.house(40)) + "</div>" +
        '<div class="body"><span class="badge ' + (l.seatsLeft === 1 ? "badge-purple" : l.seatsLeft < 1 ? "badge-grey" : "badge-ok") + '" style="align-self:flex-start">' + esc(tag) + "</span>" +
        '<span class="l-title">' + esc(l.title) + "</span>" +
        '<span class="small muted">' + esc(l.area) + " · " + esc(l.commute) + "</span>" +
        '<span class="price">' + DM.money(l.rent) + "<span> / month</span></span></div></a>";
    }

    // Under the greeting: the student's own university, or a prompt to add it
    function showUniversity(me) {
      $("#studentSub").innerHTML = (me.university ? esc(me.university) + ' · <a href="#" id="uniEdit" style="color:inherit">change</a>'
        : '<a href="#" id="uniEdit" style="color:inherit">Add your university</a> so we can show rooms near it');
      $("#uniEdit").addEventListener("click", function (e) {
        e.preventDefault();
        DM.modal("Your university",
          '<p class="muted small">Rooms and roommates are shown near the university you choose. You can still search anywhere.</p>' +
          '<div class="field"><label for="uniPick">University</label><select class="select" id="uniPick">' + DM.universityOptions(me.university) + "</select></div>",
          [{ label: "Cancel" }, { label: "Save", cls: "btn-primary", onClick: function (close, el) {
            var v = $("#uniPick", el).value;
            if (!v) { DM.toast("Please choose a university."); return false; }
            var name = v === "__other" ? null : v;
            DM.api.setUniversity(name).then(function () {
              var u = name && DM_DATA.universities.filter(function (x) { return x.name === name; })[0];
              if (u && DM.geo) DM.geo.setMyUniId(u.id);
              close(); DM.toast("Saved"); location.reload();
            }).catch(function (err) { DM.toast(err.message); });
            return false;
          } }]);
      });
    }

    DM.ready.then(function () {
      var me = DM.profile;
      $("#greeting").textContent = hello + ", " + DM.user().first;
      showUniversity(me);

      return Promise.all([DM.api.listApproved(), DM.api.mySaved(), DM.api.myVisits(), DM.api.myBookings(), DM.api.myTenancy(),
        DM.api.myRoommateProfile(), DM.api.roommateCandidates()]);
    }).then(function (r) {
      var all = r[0], saved = r[1], visits = r[2], bookings = r[3], home = r[4], mine = r[5], others = r[6];

      // Saved
      $("#savedCount").textContent = saved.length;
      $("#savedNote").innerHTML = saved.length ? '<a href="find-room.html?saved=1">See them</a>' : "Tap the bookmark on a listing";

      // Roommate matches above 80%
      if (mine) {
        var by = "either";
        try { by = localStorage.getItem("dm_rm_by") || "either"; } catch (e) { /* private mode */ }   // same "Match by" as the roommate page
        var strong = others.filter(function (o) { var c = DM.api.compatibility(mine, o, by); return c.ok && c.score >= 80; }).length;
        $("#matchCount").textContent = strong;
        $("#matchNote").innerHTML = '<a href="roommates.html">Above 80% compatibility</a>';
      } else {
        $("#matchCount").textContent = "–";
        $("#matchNote").innerHTML = '<a href="roommates.html">Fill in your preferences</a>';
      }

      // Recommended: open places this student can book (gender fits), closest first
      var g = (DM.profile.gender || "").toLowerCase();
      var open = all.filter(function (l) {
        var fits = l.gender === "any" || (g !== "female" && g !== "male") || l.gender === g;
        return fits && l.seatsLeft > 0 && (!home || home.listing_id !== l.id);
      });
      // closest to the university the student searches around
      var uni = DM.geo.uni(DM.geo.myUniId());
      open.forEach(function (l) { var k = DM.geo.km(l, uni); if (k != null) { l.distanceKm = Math.round(k * 10) / 10; l.commute = DM.api.commute(k); } });
      open.sort(function (a, b) { return a.distanceKm - b.distanceKm; });
      $("#recommended").innerHTML = open.length ? open.slice(0, 3).map(listingCard).join("")
        : all.length ? '<p class="muted">No open places that fit you right now. <a href="find-room.html">Search all listings</a></p>'
        : '<p class="muted">No listings yet. They show up here once an admin approves them.</p>';

      // Upcoming visits (requested or accepted, today or later)
      var upcoming = visits.filter(function (v) { return (v.status === "requested" || v.status === "accepted") && v.visit_date >= today; });
      $("#visitCount").textContent = upcoming.length;
      if (upcoming[0]) {
        var d0 = new Date(upcoming[0].visit_date + "T00:00:00");
        $("#nextVisit").textContent = "Next: " + d0.toLocaleDateString("en-GB", { weekday: "short" }) + ", " + upcoming[0].visit_time;
      } else $("#nextVisit").textContent = "Request one from a listing";
      $("#visits").innerHTML = upcoming.length ? upcoming.map(function (v) {
        var d = new Date(v.visit_date + "T00:00:00");
        return '<a href="listing.html?id=' + v.listing_id + '" style="display:flex;gap:14px;align-items:center;text-decoration:none;color:inherit">' +
          '<div style="width:52px;height:56px;border-radius:8px;background:var(--primary-soft);display:flex;flex-direction:column;align-items:center;justify-content:center;flex-shrink:0">' +
          '<span style="font-size:11px;font-weight:600;color:var(--primary-dark)">' + DAYS[d.getDay()] + '</span><span style="font-size:18px;font-weight:600">' + d.getDate() + "</span></div>" +
          '<div><p style="font-weight:600">' + esc(v.listing_title) + '</p><p class="small ' + (v.status === "accepted" ? "text-ok" : "muted") + '">' + esc(v.visit_time) + " · " +
          (v.status === "accepted" ? "Accepted by owner" : "Waiting for owner") + "</p></div></a>";
      }).join("") : '<p class="small muted">No visits yet. Open a listing and tap “Request a visit”.</p>';

      // My home: tenancy, or a booking waiting for the owner, or nothing yet
      var pending = bookings.filter(function (b) { return b.status === "requested"; })[0];
      if (home) {
        var l = home.listing || {};
        $("#homeTitle").textContent = l.title || "Your home";
        $("#homeSub").textContent = (l.area ? l.area + " · " : "") + "Tenancy since " + new Date(home.start_date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" });
        $("#homeActions").innerHTML = '<a class="btn btn-primary" style="flex:1 1 120px" href="payments.html">Pay rent</a>' +
          '<a class="btn btn-ghost-dark" style="flex:1 1 120px" href="complaints.html">Raise complaint</a>';
        $("#rentDue").textContent = DM.money(home.rent);
        $("#rentDate").textContent = "Checking invoices…";
        DM.api.ensureInvoices().then(DM.api.myInvoices).then(function (inv) {
          var due = inv.filter(function (i) { return i.status === "due"; }).sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; })[0];
          if (due) {
            $("#rentDue").textContent = DM.money(due.amount);
            $("#rentDate").innerHTML = '<a href="payments.html">Due ' + new Date(due.due_date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " · pay now</a>";
          } else $("#rentDate").textContent = "All paid · " + DM.money(home.rent) + " a month";
        }).catch(function () { $("#rentDate").textContent = DM.money(home.rent) + " a month"; });
      } else if (pending) {
        $("#homeTitle").textContent = pending.listing_title;
        $("#homeSub").textContent = "Booking requested · waiting for the owner to accept";
        $("#homeActions").innerHTML = '<a class="btn btn-primary" style="flex:1 1 120px" href="listing.html?id=' + pending.listing_id + '">View listing</a>';
        $("#rentDate").textContent = "After your booking is accepted";
      } else {
        $("#homeTitle").textContent = "No home yet";
        $("#homeSub").textContent = "Book a seat and it shows up here once the owner accepts.";
        $("#homeActions").innerHTML = '<a class="btn btn-primary" style="flex:1 1 120px" href="find-room.html">Find a room</a>';
        $("#rentDate").textContent = "After you move in";
      }
    }).catch(function (e) {
      $("#recommended").innerHTML = '<p class="muted small">' + esc(e.message) + "</p>";
    });
  });
})();
