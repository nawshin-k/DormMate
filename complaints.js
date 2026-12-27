/* Complaints (Sprint 4: real).
   Tenants raise a complaint about the place they live in (with an optional photo,
   private to them and their owner), follow it Submitted -> In progress -> Resolved,
   read the owner's notes and reopen it if the problem comes back. */
(function () {
  "use strict";
  var tick = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
  var STEP = { submitted: 1, in_progress: 2, resolved: 3 };

  document.addEventListener("DOMContentLoaded", function () {
    var $ = DM.$, $$ = DM.$$, esc = DM.esc;
    var category = "Water", items = [], home = null;

    $$("#category .chip").forEach(function (c) {
      c.setAttribute("aria-pressed", c.classList.contains("on"));
      c.addEventListener("click", function () {
        $$("#category .chip").forEach(function (x) { x.classList.toggle("on", x === c); x.setAttribute("aria-pressed", x === c); });
        category = c.textContent;
      });
    });
    $("#cPhoto").addEventListener("change", function () {
      var f = this.files[0];
      if (f && f.size > 5 * 1024 * 1024) { this.value = ""; return DM.toast("That photo is bigger than 5 MB."); }
      $("#photoLabel").textContent = f ? "Photo added: " + f.name : "Add a photo (optional)";
    });

    function tracker(step) {
      var dot = function (n) { return '<div class="dot ' + (step > n ? "done" : step === n ? "now" : "") + '">' + (step > n || (step === 3 && n === 3) ? tick : "") + "</div>"; };
      return '<div class="tracker">' + dot(1) + '<div class="line ' + (step >= 2 ? "done" : "") + '"></div>' + dot(2) +
        '<div class="line ' + (step >= 3 ? "done" : "") + '"></div>' + dot(3) + "</div>" +
        '<div class="tracker-labels"><span' + (step === 1 ? ' style="font-weight:600"' : "") + ">Submitted</span><span" +
        (step === 2 ? ' style="font-weight:600"' : "") + ">In progress</span><span" + (step === 3 ? ' style="font-weight:600"' : "") + ">Resolved</span></div>";
    }
    function day(ts) { return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }

    function render() {
      if (!items.length) {
        $("#list").innerHTML = '<div class="card"><p style="font-weight:600">No complaints yet</p><p class="small muted" style="margin-top:4px">' +
          (home ? "If something in your place breaks, tell your owner here and follow it until it’s fixed." : "You can raise complaints once you live in a DormMate listing.") + "</p></div>";
        return;
      }
      $("#list").innerHTML = items.map(function (c, i) {
        var step = STEP[c.status];
        var status = step === 3 ? '<span class="badge badge-ok">Resolved</span>' : step === 2 ? '<span class="badge badge-purple">In progress</span>' : '<span class="badge badge-warn">Submitted</span>';
        var days = c.resolved_at ? Math.max(1, Math.round((new Date(c.resolved_at) - new Date(c.created_at)) / 86400000)) : 0;
        var sub = esc(c.category) + " · raised " + day(c.created_at) + (step === 3 ? " · fixed in " + days + (days === 1 ? " day" : " days") : "");
        var extra = "";
        if (c.details) extra += '<p class="small">' + esc(c.details) + "</p>";
        if (step < 3) extra += tracker(step);
        if (c.owner_note) extra += '<div style="background:#F7F6FC;border-radius:8px;padding:12px 14px"><p class="small muted">Owner update · ' + day(c.updated_at) + "</p><p>" + esc(c.owner_note) + "</p></div>";
        var btns = [];
        if (c.photo_path) btns.push('<button class="btn btn-outline btn-sm photo-btn" data-i="' + i + '">See photo</button>');
        if (step === 3) btns.push('<button class="btn btn-outline btn-sm reopen" data-i="' + i + '">Still a problem? Reopen</button>');
        if (btns.length) extra += '<div style="display:flex;gap:8px;flex-wrap:wrap">' + btns.join("") + "</div>";
        return '<article class="card stack-sm" style="gap:14px"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
          '<div><p style="font-size:17px;font-weight:600">' + esc(c.title) + '</p><p class="small muted">' + sub + "</p></div>" + status + "</div>" + extra + "</article>";
      }).join("");
      $$(".reopen").forEach(function (b) {
        b.addEventListener("click", function () {
          b.disabled = true;
          DM.api.reopenComplaint(items[Number(b.dataset.i)].id)
            .then(function () { DM.toast("Complaint reopened. Your owner has been told."); load(); })
            .catch(function (e) { b.disabled = false; DM.toast(e.message); });
        });
      });
      $$(".photo-btn").forEach(function (b) {
        b.addEventListener("click", function () {
          DM.api.complaintPhotoUrl(items[Number(b.dataset.i)].photo_path)
            .then(function (url) { DM.modal("Photo", '<img src="' + esc(url) + '" alt="Complaint photo" style="width:100%;border-radius:8px">'); })
            .catch(function (e) { DM.toast(e.message); });
        });
      });
    }

    function load() {
      return DM.api.myComplaints().then(function (rows) { items = rows; render(); })
        .catch(function (e) { $("#list").innerHTML = '<div class="card"><p>' + esc(e.message) + "</p></div>"; });
    }

    $("#complaintForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var title = $("#cTitle").value.trim(), btn = this.querySelector('button[type="submit"]');
      if (title.length < 3) { $("#cError").textContent = "Please add a short title."; $("#cError").classList.remove("hidden"); return; }
      $("#cError").classList.add("hidden");
      btn.disabled = true; btn.textContent = "Sending…";
      DM.api.raiseComplaint({ category: category, title: title, details: $("#cDesc").value.trim() }, $("#cPhoto").files[0])
        .then(function () {
          $("#complaintForm").reset(); $("#photoLabel").textContent = "Add a photo (optional)";
          DM.toast("Complaint sent to your owner");
          return load();
        })
        .catch(function (err) { $("#cError").textContent = err.message; $("#cError").classList.remove("hidden"); })
        .finally(function () { btn.disabled = false; btn.textContent = "Send to owner"; });
    });

    $("#list").innerHTML = '<p class="loading">Loading…</p>';
    DM.ready.then(function () { return DM.api.myTenancy(); }).then(function (t) {
      home = t;
      if (!home) {
        $$("#complaintForm input, #complaintForm textarea, #complaintForm button").forEach(function (x) { x.disabled = true; });
        $(".page-sub").textContent = "Complaints are for students who live in a DormMate listing. Book a place first.";
      } else {
        $(".page-sub").textContent = "Tell your owner about a problem in " + ((home.listing && home.listing.title) || "your place") + " and follow it until it’s fixed.";
      }
      return load();
    }).catch(function (e) { $("#list").innerHTML = '<div class="card"><p>' + esc(e.message) + "</p></div>"; });
  });
})();
