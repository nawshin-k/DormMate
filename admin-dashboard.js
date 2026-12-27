/* Admin dashboard (Sprint 2: all real).
   - Listing verification queue: every pending listing, with automatic checks,
     owner details, photos and ownership proof. Approve or reject with a reason.
   - Reports from students: remove the listing, ask the owner, or dismiss. */
(function () {
  "use strict";
  document.addEventListener("DOMContentLoaded", function () {
    var d = DM.data, $ = DM.$, $$ = DM.$$, esc = DM.esc;
    var queue = [], reports = [];

    function loadCounts() {
      return DM.api.adminCounts().then(function (c) {
        $("#toVerify").textContent = c.toVerify;
        $("#openReports").textContent = c.openReports;
        $("#active").textContent = c.active;
        $("#users").textContent = c.users;
      });
    }

    // Automatic checks shown next to each listing
    function checksFor(l) {
      var warn = [], ok = [];
      var avg = (d.areaAverage[l.area] || {})[l.type];
      if (avg) {
        var diff = (l.rent - avg) / avg;
        if (diff < -0.4) warn.push("Rent far below area average (" + DM.money(avg) + ")");
        else if (diff > 0.6) warn.push("Rent far above area average (" + DM.money(avg) + ")");
        else ok.push("Rent normal");
      }
      if (l.photos.length < 3) warn.push(l.photos.length ? "Only " + l.photos.length + " photo" + (l.photos.length > 1 ? "s" : "") : "No photos");
      else ok.push(l.photos.length + " photos");
      if (!l.proofPath) warn.push("No ownership proof"); else ok.push("Ownership proof uploaded");
      var o = l.ownerInfo || {};
      if (!o.phone) warn.push("Owner has no phone number");
      return { warn: warn, ok: ok, risky: warn.length >= 2 || warn.some(function (w) { return /far below/.test(w); }) };
    }
    function ownerName(l) {
      var o = l.ownerInfo || {};
      return ((o.first_name || "") + " " + (o.last_name || "")).trim() || l.owner;
    }

    function renderQueue() {
      if (!queue.length) {
        $("#queue").innerHTML = '<tr><td colspan="5" class="muted">Nothing to check right now. New listings show up here.</td></tr>';
        return;
      }
      $("#queue").innerHTML = queue.map(function (l, i) {
        var c = checksFor(l), o = l.ownerInfo || {};
        var act = l.done
          ? '<span class="badge ' + (l.done === "Approved" ? "badge-ok" : "badge-grey") + '">' + l.done + "</span>"
          : '<button class="btn btn-outline btn-sm" data-review="' + i + '">Review</button> ' +
            (c.risky ? "" : '<button class="btn btn-primary btn-sm" data-approve="' + i + '">Approve</button> ') +
            '<button class="btn btn-outline btn-sm" data-reject="' + i + '">Reject</button>';
        return '<tr><td><a href="listing.html?id=' + l.id + '"><b>' + esc(l.title) + '</b></a><br><span class="small muted">' + esc(l.area) +
          " · submitted " + esc(DM.api.daysSince(l.createdAt) === 0 ? "today" : DM.api.daysSince(l.createdAt) + " days ago") + "</span></td>" +
          "<td>" + esc(ownerName(l)) + '<br><span class="small ' + (o.phone ? "text-ok" : "text-warn") + '">' + (o.phone ? esc(o.phone) : "No phone") + "</span></td>" +
          "<td>" + DM.money(l.rent) + '</td><td class="small ' + (c.warn.length ? "text-warn" : "text-ok") + '">' + esc((c.warn.length ? c.warn : c.ok).join(" · ")) + "</td>" +
          '<td style="text-align:right;white-space:nowrap">' + act + "</td></tr>";
      }).join("");

      $$("#queue [data-approve]").forEach(function (b) { b.addEventListener("click", function () { approve(queue[Number(b.dataset.approve)]); }); });
      $$("#queue [data-reject]").forEach(function (b) { b.addEventListener("click", function () { reject(queue[Number(b.dataset.reject)]); }); });
      $$("#queue [data-review]").forEach(function (b) { b.addEventListener("click", function () { review(queue[Number(b.dataset.review)]); }); });
    }

    function approve(l) {
      DM.api.setListingStatus(l.id, "approved")
        .then(function () { l.done = "Approved"; renderQueue(); loadCounts(); DM.toast("“" + l.title + "” is now live"); })
        .catch(function (e) { DM.toast(e.message); });
    }
    function reject(l) {
      DM.modal("Reject “" + l.title + "”",
        '<div class="field"><label for="why">Reason sent to the owner</label><textarea class="textarea" id="why" rows="3">Please upload real photos of the room and your ownership proof.</textarea></div>',
        [{ label: "Cancel" }, { label: "Reject listing", cls: "btn-dark", onClick: function (close, el) {
          var why = $("#why", el).value.trim();
          if (!why) { DM.toast("Please write a reason for the owner."); return false; }
          DM.api.setListingStatus(l.id, "rejected", why)
            .then(function () { close(); l.done = "Rejected"; renderQueue(); loadCounts(); DM.toast("Listing rejected. The owner can see why."); })
            .catch(function (e) { DM.toast(e.message); });
          return false;
        } }]);
    }
    function review(l) {
      var c = checksFor(l), o = l.ownerInfo || {};
      var pics = l.photos.length
        ? '<div style="display:flex;gap:8px;flex-wrap:wrap">' + l.photos.map(function (p) { return '<a href="' + esc(p) + '" target="_blank" rel="noopener"><img src="' + esc(p) + '" alt="" style="width:96px;height:72px;object-fit:cover;border-radius:6px"></a>'; }).join("") + "</div>"
        : '<p class="text-warn small">No photos</p>';
      var m = DM.modal("Review “" + l.title + "”",
        (c.warn.length ? '<p class="text-warn" style="font-weight:600">Things to check</p><p>' + esc(c.warn.join(" · ")) + "</p>" : '<p class="text-ok" style="font-weight:600">All automatic checks passed</p>') +
        '<p class="small"><b>Owner:</b> ' + esc(ownerName(l)) + " · " + esc(o.email || "") + " · " + esc(o.phone || "no phone") + "</p>" +
        '<p class="small"><b>Rent:</b> ' + DM.money(l.rent) + " · <b>Seats:</b> " + l.seatsLeft + " of " + l.totalSeats + " free · <b>Address:</b> " + esc(l.address + ", " + l.area) + "</p>" +
        '<p class="small muted">' + esc(l.description) + "</p>" + pics +
        '<p class="small" id="proofLine">' + (l.proofPath ? "Loading ownership proof…" : '<span class="text-warn">No ownership proof uploaded</span>') + "</p>",
        [{ label: "Close" }, { label: "Reject", cls: "btn-dark", onClick: function () { reject(l); } }, { label: "Approve", cls: "btn-primary", onClick: function () { approve(l); } }]);
      if (l.proofPath) {
        DM.api.proofUrl(l.proofPath)
          .then(function (url) { var p = $("#proofLine", m.el); if (p) p.innerHTML = '<a href="' + esc(url) + '" target="_blank" rel="noopener">Open ownership proof</a> (link works for 10 minutes)'; })
          .catch(function (e) { var p = $("#proofLine", m.el); if (p) p.textContent = e.message; });
      }
    }

    function renderReports() {
      if (!reports.length) {
        $("#reports").innerHTML = '<p class="muted">No open reports.</p>';
        return;
      }
      $("#reports").innerHTML = reports.map(function (r, i) {
        var removeFirst = /money|advance|scam|fake/i.test(r.reason + " " + r.details);
        var right = r.done ? '<span class="badge badge-grey">' + esc(r.done) + "</span>"
          : '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button class="btn ' + (removeFirst ? "btn-dark" : "btn-outline") + ' btn-sm" data-r="' + i + '" data-a="listing_removed">Remove listing</button>' +
            '<button class="btn ' + (removeFirst ? "btn-outline" : "btn-primary") + ' btn-sm" data-r="' + i + '" data-a="owner_asked">Ask owner</button>' +
            '<button class="btn btn-outline btn-sm" data-r="' + i + '" data-a="dismissed">Dismiss</button></div>';
        var who = r.reporter ? ((r.reporter.first_name || "") + " " + (r.reporter.last_name || "")).trim() : "a student";
        var listing = r.listing ? '<a href="listing.html?id=' + r.listing.id + '">' + esc(r.listing.title) + "</a>" : "(listing deleted)";
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;border:1px solid var(--line);border-radius:10px;padding:14px 16px">' +
          '<div style="min-width:0"><p style="font-weight:600">“' + esc(r.reason) + "”</p>" + (r.details ? '<p class="small">' + esc(r.details) + "</p>" : "") +
          '<p class="small muted">Listing: ' + listing + " · reported by " + esc(who || "a student") + "</p></div>" + right + "</div>";
      }).join("");
      $$("#reports [data-r]").forEach(function (b) {
        b.addEventListener("click", function () {
          var r = reports[Number(b.dataset.r)], action = b.dataset.a;
          DM.api.handleReport(r, action)
            .then(function () {
              r.done = { listing_removed: "Listing removed", owner_asked: "Owner asked", dismissed: "Dismissed" }[action];
              renderReports(); loadCounts(); DM.toast("Report: " + r.done.toLowerCase());
            })
            .catch(function (e) { DM.toast(e.message); });
        });
      });
    }

    $("#queue").innerHTML = '<tr><td colspan="5" class="loading">Loading…</td></tr>';
    $("#reports").innerHTML = '<p class="loading">Loading…</p>';
    DM.ready.then(function () {
      loadCounts().catch(function (e) { DM.toast(e.message); });
      DM.api.adminQueue().then(function (rows) { queue = rows; renderQueue(); })
        .catch(function (e) { $("#queue").innerHTML = '<tr><td colspan="5" class="muted">' + esc(e.message) + "</td></tr>"; });
      DM.api.openReports().then(function (rows) { reports = rows; renderReports(); })
        .catch(function (e) { $("#reports").innerHTML = '<p class="muted">' + esc(e.message) + "</p>"; });
    });
  });
})();
