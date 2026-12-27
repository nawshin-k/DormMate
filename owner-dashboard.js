/* Owner dashboard.
   Sprint 2: your name, occupied seats and the "My properties" table are real
   (status from the admin, "Still available", edit, drafts, rejected reasons).
   Sprint 3: visit and booking requests are real (accepting a booking takes a seat).
   Sprint 4: rent collected, pending rent, the rent chart and complaints are real. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var d = DM.data, $ = DM.$, $$ = DM.$$, esc = DM.esc;

    // Visit and booking requests from students (Sprint 3: real)
    var requests = [];
    function fmtDay(iso) { return iso ? new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : ""; }
    function renderRequests() {
      if (!requests.length) {
        $("#requests").innerHTML = '<p class="muted">No new requests. Students’ visit and booking requests show up here.</p>';
        return;
      }
      $("#requests").innerHTML = requests.map(function (r, i) {
        var detail = r.kind === "Visit"
          ? r.listing_title + " · " + fmtDay(r.visit_date) + ", " + r.visit_time
          : r.listing_title + (r.move_in ? " · move in " + fmtDay(r.move_in) : "") + (r.note ? " · “" + r.note + "”" : "");
        if (r.kind === "Complaint") detail = r.listing_title + " · " + r.title + " · " + (r.status === "in_progress" ? "In progress" : "New");
        var msg = '<a class="btn btn-outline btn-sm" href="messages.html?as=owner&to=' + encodeURIComponent(r.student_id) + '">Message</a>';
        var actions = r.done
          ? '<span class="badge ' + (r.done === "Declined" ? "badge-grey" : "badge-ok") + '">' + esc(r.done) + "</span>"
          : r.kind === "Complaint"
          ? '<div style="display:flex;gap:8px"><button class="btn btn-primary btn-sm" data-act="status" data-i="' + i + '">Update status</button>' + msg + "</div>"
          : '<div style="display:flex;gap:8px"><button class="btn btn-primary btn-sm" data-act="accept" data-i="' + i + '">Accept</button>' +
            '<button class="btn btn-outline btn-sm" data-act="decline" data-i="' + i + '">Decline</button>' + msg + "</div>";
        return '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;padding:14px">' +
          '<div class="avatar ' + ["", "dark", "soft"][i % 3] + '">' + esc(DM.api.initials(r.student_name)) + "</div>" +
          '<div style="flex:1 1 160px;min-width:0"><p style="font-weight:600;font-size:14px">' + esc(r.student_name || "A student") + ' · <span class="text-purple">' + esc(r.kind) + "</span></p>" +
          '<p class="small muted">' + esc(detail) + "</p></div>" + actions + "</div>";
      }).join("");
      $$("#requests [data-act]").forEach(function (b) {
        b.addEventListener("click", function () {
          var r = requests[Number(b.dataset.i)], accept = b.dataset.act === "accept";
          if (b.dataset.act === "status") return complaintStatus(r);
          $$("#requests [data-i='" + b.dataset.i + "']").forEach(function (x) { x.disabled = true; });
          var call = r.kind === "Visit" ? DM.api.respondVisit(r.id, accept) : DM.api.respondBooking(r.id, accept);
          call.then(function () {
            r.done = accept ? "Accepted" : "Declined";
            renderRequests();
            DM.toast(r.kind + " " + r.done.toLowerCase() + " · " + (r.student_name || "the student") + " will see it on their dashboard");
            if (r.kind === "Booking" && accept) { loadProps(); loadMoney(); } // a seat was taken and a move-in invoice made
          }).catch(function (e) { DM.toast(e.message); renderRequests(); });
        });
      });
    }
    // Complaints from tenants: move them along with a note the tenant sees
    function complaintStatus(r) {
      DM.modal("Update: " + r.title,
        '<p class="muted">' + esc(r.student_name || "Your tenant") + " · " + esc(r.listing_title) + (r.details ? "<br>" + esc(r.details) : "") + "</p>" +
        (r.photo_path ? '<p><a href="#" id="cPhotoLink">See the photo</a></p>' : "") +
        '<div class="field"><label for="st">New status</label><select class="select" id="st"><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></div>' +
        '<div class="field"><label for="stNote">Note to the tenant</label><textarea class="textarea" id="stNote" rows="3" placeholder="e.g. Plumber is booked for Wednesday"></textarea></div>',
        [{ label: "Cancel" }, { label: "Save", cls: "btn-primary", onClick: function (close, el) {
          var st = $("#st", el).value;
          DM.api.updateComplaint(r.id, st, $("#stNote", el).value.trim()).then(function () {
            close(); r.done = st === "resolved" ? "Resolved" : "In progress"; renderRequests(); loadMoney();
            DM.toast("Tenant notified: " + r.done.toLowerCase());
          }).catch(function (e) { DM.toast(e.message); });
          return false;
        } }]);
      var link = $("#cPhotoLink");
      if (link) link.addEventListener("click", function (e) {
        e.preventDefault();
        DM.api.complaintPhotoUrl(r.photo_path).then(function (url) { window.open(url, "_blank", "noopener"); }).catch(function (err) { DM.toast(err.message); });
      });
    }

    // Rent collected this month, pending rent, chart of the last 4 months, open complaints
    function loadMoney() {
      return DM.api.ensureInvoices()
        .then(function () { return Promise.all([DM.api.ownerInvoices(), DM.api.ownerComplaints()]); })
        .then(function (r) {
          var inv = r[0], comp = r[1], now = new Date();
          var ym = function (d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
          var thisMonth = ym(now);
          var paid = inv.filter(function (i) { return i.status === "paid"; });
          $("#collectedLabel").textContent = "Collected in " + now.toLocaleDateString("en-GB", { month: "long" });
          $("#collected").textContent = DM.money(paid.filter(function (i) { return i.paid_at.slice(0, 7) === thisMonth; }).reduce(function (s, i) { return s + i.amount; }, 0));
          $("#pendingRent").textContent = DM.money(inv.filter(function (i) { return i.status === "due"; }).reduce(function (s, i) { return s + i.amount; }, 0));
          $("#openComplaints").textContent = comp.filter(function (c) { return c.status !== "resolved"; }).length;
          earnings = [];
          for (var k = 3; k >= 0; k--) {
            var d = new Date(now.getFullYear(), now.getMonth() - k, 1), key = ym(d);
            earnings.push([d.toLocaleDateString("en-GB", { month: "short" }), paid.filter(function (i) { return i.paid_at.slice(0, 7) === key; }).reduce(function (s, i) { return s + i.amount; }, 0)]);
          }
          renderChart();
          return comp.filter(function (c) { return c.status !== "resolved"; }).map(function (c) { c.kind = "Complaint"; return c; });
        });
    }

    function loadRequests() {
      $("#requests").innerHTML = '<p class="loading">Loading requests…</p>';
      DM.ready.then(function () { return Promise.all([DM.api.ownerRequests(), loadMoney()]); })
        .then(function (r) { requests = r[1].concat(r[0]); renderRequests(); })
        .catch(function (e) { $("#requests").innerHTML = '<p class="muted">' + esc(e.message) + "</p>"; });
    }

    var earnings = [];
    function renderChart() {
      if (!earnings.length) { $("#chart").innerHTML = '<p class="small muted">Loading…</p>'; return; }
      var max = Math.max.apply(null, earnings.map(function (e) { return e[1]; })) || 1;
      $("#chart").innerHTML = earnings.map(function (e, i) {
        var last = i === earnings.length - 1;
        return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px">' +
          '<span style="font-size:12px;' + (last ? "font-weight:600" : "") + '">৳' + Math.round(e[1] / 1000) + "k</span>" +
          '<div style="width:100%;height:' + Math.max(2, Math.round(e[1] / max * 150)) + 'px;background:' + (last ? "#6355D8" : "#8A80E3") + ';border-radius:6px 6px 0 0"></div>' +
          '<span class="small muted">' + e[0] + "</span></div>";
      }).join("");
    }

    var mine = [];
    var STATUS = {
      active: ["Live", "badge-ok"], stale: ["Needs confirming", "badge-warn"], pending: ["Waiting for admin", "badge-purple"],
      draft: ["Draft", "badge-grey"], rejected: ["Not approved", "badge-warn"]
    };
    function stateOf(l) {
      if (l.status === "approved") return DM.api.daysSince(l.lastConfirmedAt) > 14 ? "stale" : "active";
      return l.status;
    }

    function renderProps() {
      if (!mine.length) {
        $("#props").innerHTML = '<tr><td colspan="5" class="muted">No listings yet. <a href="add-listing.html">Add your first listing</a>.</td></tr>';
        return;
      }
      $("#props").innerHTML = mine.map(function (l, i) {
        var st = stateOf(l), lab = STATUS[st] || [l.status, "badge-grey"];
        var btn = st === "stale" ? '<button class="btn btn-primary btn-sm" data-confirm="' + i + '">Still available</button>'
          : st === "rejected" ? '<button class="btn btn-outline btn-sm" data-why="' + i + '">See why</button> <a class="btn btn-outline btn-sm" href="add-listing.html?id=' + l.id + '">Fix and resend</a>'
          : st === "draft" ? '<a class="btn btn-primary btn-sm" href="add-listing.html?id=' + l.id + '">Continue</a>'
          : '<a class="btn btn-outline btn-sm" href="listing.html?id=' + l.id + '">View</a> <a class="btn btn-outline btn-sm" href="add-listing.html?id=' + l.id + '">Edit</a>';
        var filled = l.totalSeats - l.seatsLeft;
        return '<tr><td style="font-weight:600">' + esc(l.title) + "</td><td>" + filled + " of " + l.totalSeats + '</td><td><span class="badge ' + lab[1] + '">' + esc(lab[0]) +
          "</span></td><td>" + (l.status === "approved" ? esc(l.lastConfirmed) : "–") + '</td><td style="text-align:right;white-space:nowrap">' + btn + "</td></tr>";
      }).join("");
      $$("[data-confirm]").forEach(function (b) {
        b.addEventListener("click", function () {
          var l = mine[Number(b.dataset.confirm)];
          b.disabled = true;
          DM.api.confirmAvailable(l.id)
            .then(function () { l.lastConfirmedAt = new Date().toISOString(); l.lastConfirmed = "today"; renderProps(); DM.toast("Thanks! The listing shows as confirmed today."); })
            .catch(function (e) { b.disabled = false; DM.toast(e.message); });
        });
      });
      $$("[data-why]").forEach(function (b) {
        b.addEventListener("click", function () {
          var l = mine[Number(b.dataset.why)];
          DM.modal("Why “" + l.title + "” wasn’t approved", "<p>" + esc(l.rejectReason || "No reason given.") + '</p><p class="muted small">Fix it and send it again. An admin will check it again.</p>',
            [{ label: "Close" }, { label: "Fix and resend", cls: "btn-primary", onClick: function () { location.href = "add-listing.html?id=" + l.id; } }]);
        });
      });
    }

    function loadProps() {
      $("#props").innerHTML = '<tr><td colspan="5" class="loading">Loading your listings…</td></tr>';
      DM.ready
        .then(function () {
          $("#ownerHello").textContent = "Welcome back, " + DM.user().first;
          return DM.api.myListings();
        })
        .then(function (rows) {
          mine = rows;
          var live = rows.filter(function (l) { return l.status === "approved"; });
          var total = live.reduce(function (s, l) { return s + l.totalSeats; }, 0);
          var filled = live.reduce(function (s, l) { return s + (l.totalSeats - l.seatsLeft); }, 0);
          $("#occSeats").textContent = live.length ? filled + " of " + total : "–";
          var areas = rows.map(function (l) { return l.area; }).filter(function (a, i, arr) { return arr.indexOf(a) === i; });
          $("#ownerSub").textContent = rows.length + (rows.length === 1 ? " listing" : " listings") + (areas.length ? " · " + areas.join(", ") : "");
          renderProps();
        })
        .catch(function (e) { $("#props").innerHTML = '<tr><td colspan="5" class="muted">' + esc(e.message) + "</td></tr>"; });
    }

    loadRequests(); renderChart(); loadProps();
  });
})();
