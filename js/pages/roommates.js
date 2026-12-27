/* Roommate matches (Sprint 3: real).
   - Your preferences are saved in Supabase (roommate_profiles).
   - "Match by": same area, same university, or either (the default).
     Gender and budget must fit too.
   - Roommate requests (07_roommates.sql): send a request from a match card;
     the other student accepts or declines; accepted pairs are listed under
     "My roommates" and can always message each other.
   - Sleep time, tidiness, smoking and study habits set the match %.
   - Only students who chose "Show me to other students" appear. */
(function () {
  "use strict";
  function verdict(v) { return v >= 85 ? "Strong match" : v >= 65 ? "Good" : v >= 45 ? "Some difference" : "Mismatch"; }

  document.addEventListener("DOMContentLoaded", function () {
    var $ = DM.$, $$ = DM.$$, esc = DM.esc;
    var me = null, others = [], reqs = [], P = DM.api.PREF;
    var by = "either";
    try { by = localStorage.getItem("dm_rm_by") || "either"; } catch (e) { /* private mode */ }
    $("#matchBy").value = by;
    function nameOf(o) { return (o.first_name || "Student") + (o.last_initial ? " " + o.last_initial + "." : ""); }
    // The request (if any) between me and another student
    function relation(id) {
      return reqs.filter(function (r) { return r.other_id === id && r.status !== "declined"; })[0] ||
             reqs.filter(function (r) { return r.other_id === id; })[0] || null;
    }

    // "Roommate requests", "My roommates" and "Requests you sent"
    function renderBox() {
      var inc = reqs.filter(function (r) { return r.status === "pending" && r.direction === "in"; });
      var mine = reqs.filter(function (r) { return r.status === "accepted"; });
      var out = reqs.filter(function (r) { return r.direction === "out" && (r.status === "pending" || r.status === "declined"); });
      var box = $("#rmBox");
      box.hidden = !(inc.length || mine.length || out.length);
      if (box.hidden) { box.innerHTML = ""; return; }
      function who(r) {
        return '<div style="flex:1;min-width:160px"><p style="font-weight:600">' + esc(r.other_name) + '</p><p class="small muted">' +
          [r.other_university, r.other_area].filter(Boolean).map(esc).join(" · ") + "</p>" +
          (r.note ? '<p class="small" style="margin-top:4px">“' + esc(r.note) + "”</p>" : "") + "</div>";
      }
      function row(r, buttons) { return '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)">' + who(r) + '<div style="display:flex;gap:8px;flex-wrap:wrap">' + buttons + "</div></div>"; }
      function msg(r) { return '<a class="btn btn-soft btn-sm" href="messages.html?to=' + encodeURIComponent(r.other_id) + '">Message</a>'; }
      var html = "";
      if (inc.length) html += '<div id="requests"><h2 class="card-title">Roommate requests <span class="badge badge-purple">' + inc.length + "</span></h2>" +
        inc.map(function (r) { return row(r, '<button class="btn btn-primary btn-sm" data-accept="' + r.id + '">Accept</button><button class="btn btn-soft btn-sm" data-decline="' + r.id + '">Decline</button>' + msg(r)); }).join("") + "</div>";
      if (mine.length) html += '<div id="mine" style="margin-top:' + (inc.length ? 18 : 0) + 'px"><h2 class="card-title">My roommates</h2>' +
        mine.map(function (r) { return row(r, msg(r) + '<button class="btn btn-ghost-dark btn-sm" data-end="' + r.id + '" data-name="' + esc(r.other_name) + '">Remove</button>'); }).join("") + "</div>";
      if (out.length) html += '<div style="margin-top:' + (inc.length || mine.length ? 18 : 0) + 'px"><h2 class="card-title">Requests you sent</h2>' +
        out.map(function (r) {
          return r.status === "pending" ? row(r, '<span class="small muted" style="align-self:center">Waiting for an answer</span><button class="btn btn-soft btn-sm" data-cancel="' + r.id + '" aria-label="Cancel request to ' + esc(r.other_name) + '">Cancel</button>')
            : row(r, '<span class="small muted" style="align-self:center">Not accepted</span>');
        }).join("") + "</div>";
      box.innerHTML = html;
      $$("[data-accept]", box).forEach(function (b) { b.addEventListener("click", function () { answer(Number(b.dataset.accept), true); }); });
      $$("[data-decline]", box).forEach(function (b) { b.addEventListener("click", function () { answer(Number(b.dataset.decline), false); }); });
      $$("[data-cancel]", box).forEach(function (b) {
        b.addEventListener("click", function () {
          DM.api.cancelRoommateRequest(Number(b.dataset.cancel)).then(function () { DM.toast("Request cancelled"); loadReqs(); }).catch(function (e) { DM.toast(e.message); });
        });
      });
      $$("[data-end]", box).forEach(function (b) {
        b.addEventListener("click", function () {
          DM.modal("Remove " + b.dataset.name + "?", "<p>You’ll no longer be listed as roommates. You can send a new request later.</p>",
            [{ label: "Keep" }, { label: "Remove", cls: "btn-primary", onClick: function () {
              DM.api.endRoommate(Number(b.dataset.end)).then(function () { DM.toast("Removed"); loadReqs(); }).catch(function (e) { DM.toast(e.message); });
            } }]);
        });
      });
    }
    function answer(id, accept) {
      DM.api.respondRoommateRequest(id, accept)
        .then(function () { DM.toast(accept ? "You’re now roommates! Send them a message to plan." : "Request declined"); loadReqs(); })
        .catch(function (e) { DM.toast(e.message); });
    }
    function sendRequest(o) {
      DM.modal("Send a roommate request to " + nameOf(o),
        '<p class="muted small">They’ll get a notification and can accept or decline. Once accepted, you’re listed as roommates and can plan where to live together.</p>' +
        '<div class="field"><label for="rqNote">Add a short note (optional)</label><textarea class="input" id="rqNote" maxlength="200" rows="3" style="height:auto;padding:12px" placeholder="e.g. Hi! I’m CSE 2nd year, looking for a seat in Bashundhara from January."></textarea></div>' +
        '<p class="error-text hidden" id="rqError"></p>',
        [{ label: "Cancel" }, { label: "Send request", cls: "btn-primary", onClick: function (close, el) {
          DM.api.sendRoommateRequest(o.student_id, $("#rqNote", el).value.trim())
            .then(function () { close(); DM.toast("Request sent to " + nameOf(o)); loadReqs(); })
            .catch(function (e) { $("#rqError", el).textContent = e.message; $("#rqError", el).classList.remove("hidden"); });
          return false;
        } }]);
    }
    function loadReqs() {
      return DM.api.myRoommateRequests().then(function (r) {
        reqs = r || []; renderBox(); render();
        var h = location.hash.slice(1);
        if ((h === "requests" || h === "mine") && $("#" + h)) $("#" + h).scrollIntoView({ block: "start" });
      }).catch(function () { reqs = []; renderBox(); render(); });
    }

    function chips() {
      if (!me) { $("#prefs").innerHTML = '<span style="font-size:14px">No preferences yet</span>'; return; }
      var list = [me.area === "Any area" ? "Any area" : "Area: " + me.area, P.roommate_gender[me.roommate_gender],
        "Budget " + DM.money(me.budget_min) + "–" + DM.money(me.budget_max), P.sleep[me.sleep], P.tidy[me.tidy], P.smoke[String(me.smoke)], P.study[me.study]];
      if (!me.visible) list.push("Hidden from other students");
      $("#prefs").innerHTML = list.map(function (p) { return '<span style="font-size:14px">' + esc(p) + "</span>"; }).join("");
    }

    function render() {
      var min = Number($("#minScore").value);
      $("#minLabel").textContent = min + "%";
      if (!me) {
        $("#matchCount").textContent = "";
        $("#cards").innerHTML = '<div class="card" style="flex:1"><p style="font-weight:600;font-size:18px">Tell us how you live to see your matches</p>' +
          '<p class="muted" style="margin-top:6px">Takes 30 seconds: area, budget, sleep time, tidiness, smoking and study habits.</p>' +
          '<button class="btn btn-primary" style="margin-top:16px" id="startPrefs">Fill in my preferences</button></div>';
        $("#startPrefs").addEventListener("click", openPrefs);
        return;
      }
      var scored = others.map(function (o) { return { o: o, c: DM.api.compatibility(me, o, by) }; });
      var fits = scored.filter(function (x) { return x.c.ok; });
      var list = fits.filter(function (x) { return x.c.score >= min; }).sort(function (a, b) { return b.c.score - a.c.score; });
      var hidden = scored.length - fits.length;
      $("#matchCount").innerHTML = "<b>" + list.length + "</b> " + (list.length === 1 ? "student matches" : "students match") + " at " + min + "% or more" +
        (hidden ? ' <span style="opacity:.75">· ' + hidden + " more don’t fit your " + { either: "area or university", area: "area", university: "university" }[by] + ", gender or budget</span>" : "") +
        (by === "university" && !me.university ? ' <span style="opacity:.75">· add your university on your dashboard to match by university</span>' : "");
      $("#cards").innerHTML = list.map(function (x, i) {
        var o = x.o, c = x.c;
        var name = nameOf(o), rel = relation(o.student_id);
        var tags = (c.sameUni ? '<span class="badge badge-purple">Same university</span> ' : "") + (c.sameArea ? '<span class="badge badge-ok">Same area</span>' : "");
        var main = !rel || rel.status === "declined" || rel.status === "cancelled" ? '<button class="btn btn-primary ask" style="flex:1" data-i="' + scored.indexOf(x) + '">Send roommate request</button>'
          : rel.status === "accepted" ? '<span class="btn btn-soft" style="flex:1;cursor:default">✓ Your roommate</span>'
          : rel.direction === "in" ? '<button class="btn btn-primary" style="flex:1" data-accept-card="' + rel.id + '">Accept their request</button>'
          : '<span class="btn btn-soft" style="flex:1;cursor:default">Request sent</span>';
        var factors = c.factors.map(function (f) {
          var low = f[1] < 65;
          return '<div><div style="display:flex;justify-content:space-between;font-size:13px"><span>' + esc(f[0]) + '</span><b class="' + (low ? "text-warn" : "") + '">' + verdict(f[1]) + "</b></div>" +
            '<div class="bar"><div class="' + (low ? "low" : "") + '" style="width:' + f[1] + '%"></div></div></div>';
        }).join("");
        return '<article class="card" style="flex:1 1 280px;min-width:0;display:flex;flex-direction:column;gap:16px">' +
          '<div style="display:flex;gap:14px;align-items:center"><div class="avatar lg ' + ["", "dark", "soft"][i % 3] + '">' + esc(DM.api.initials(name)) + "</div>" +
          '<div style="flex:1;min-width:0"><p style="font-size:17px;font-weight:600">' + esc(name) + '</p><p class="small muted">' + [o.university, o.area].filter(Boolean).map(esc).join(" · ") + "</p>" + (tags ? '<p style="margin-top:6px">' + tags + "</p>" : "") + "</div>" +
          '<div style="text-align:right"><p style="font-size:28px;font-weight:700;color:var(--primary-dark)">' + c.score + '%</p><p style="font-size:12px" class="muted">match</p></div></div>' +
          '<div class="stack-sm">' + factors + "</div>" +
          (o.about ? '<p class="small muted">“' + esc(o.about) + "”</p>" : "") +
          '<div style="display:flex;flex-direction:column;gap:10px;margin-top:auto"><div style="display:flex">' + main + "</div>" +
          '<div style="display:flex;gap:10px"><a class="btn btn-soft" style="flex:1" href="messages.html?to=' + encodeURIComponent(o.student_id) + '">Message</a>' +
          '<button class="btn btn-soft view" style="flex:1" data-i="' + scored.indexOf(x) + '">View profile</button></div></div></article>';
      }).join("") || '<div class="card" style="flex:1"><p style="font-weight:600">No matches at this level yet.</p><p class="small muted">' +
        (others.length ? "Lower the minimum match, or widen your area or budget." : "No other students have shared their preferences yet. Check back soon.") + "</p></div>";

      $$(".ask").forEach(function (b) { b.addEventListener("click", function () { sendRequest(scored[Number(b.dataset.i)].o); }); });
      $$("[data-accept-card]").forEach(function (b) { b.addEventListener("click", function () { answer(Number(b.dataset.acceptCard), true); }); });
      $$(".view").forEach(function (b) {
        b.addEventListener("click", function () {
          var x = scored[Number(b.dataset.i)], o = x.o;
          DM.modal((o.first_name || "Student") + (o.last_initial ? " " + o.last_initial + "." : ""),
            '<p class="muted">' + (o.university ? esc(o.university) + " · " : "") + "looking in " + esc(o.area) + "</p>" +
            "<p>" + [P.sleep[o.sleep], P.tidy[o.tidy], P.smoke[String(o.smoke)], P.study[o.study]].map(esc).join(" · ") + "</p>" +
            "<p>Budget " + DM.money(o.budget_min) + "–" + DM.money(o.budget_max) + "</p>" +
            (o.about ? "<p>“" + esc(o.about) + "”</p>" : "") +
            x.c.factors.map(function (f) { return "<p><b>" + esc(f[0]) + ":</b> " + verdict(f[1]) + " (" + f[1] + "%)</p>"; }).join(""));
        });
      });
    }

    // Preferences questionnaire, saved to the database
    function openPrefs() {
      var p = me || { area: "Bashundhara R/A", roommate_gender: "same", budget_min: 4000, budget_max: 6000, sleep: "early", tidy: "fairly", smoke: false, study: "campus", about: "", visible: true };
      function sel(id, label, map) {
        return '<div class="field"><label for="' + id + '">' + label + '</label><select class="select" id="' + id + '">' +
          Object.keys(map).map(function (k) { return '<option value="' + esc(k) + '">' + esc(map[k]) + "</option>"; }).join("") + "</select></div>";
      }
      var areaList = (DM.data.areas || []).length ? DM.data.areas : Object.keys(DM.data.areaAverage).map(function (a) { return { name: a, city: "Dhaka" }; });
      var cities = [];
      areaList.forEach(function (a) { if (cities.indexOf(a.city) === -1) cities.push(a.city); });
      var areaSelect = '<div class="field"><label for="pArea">Area I want to live in</label><select class="select" id="pArea"><option value="Any area">Any area</option>' +
        cities.map(function (c) {
          return '<optgroup label="' + esc(c) + '">' + areaList.filter(function (a) { return a.city === c; }).map(function (a) { return '<option value="' + esc(a.name) + '">' + esc(a.name) + "</option>"; }).join("") + "</optgroup>";
        }).join("") + "</select></div>";
      var m = DM.modal("My roommate preferences",
        '<div class="form-grid two">' +
        areaSelect + sel("pGender", "Roommates", P.roommate_gender) +
        '<div class="field"><label for="pMin">Budget from (৳)</label><input class="input" id="pMin" type="number" min="0" step="500"></div>' +
        '<div class="field"><label for="pMax">Budget up to (৳)</label><input class="input" id="pMax" type="number" min="0" step="500"></div>' +
        sel("pSleep", "When do you sleep?", P.sleep) + sel("pClean", "How tidy are you?", P.tidy) +
        sel("pStudy", "Where do you study?", P.study) + sel("pSmoke", "Smoking", P.smoke) + "</div>" +
        '<div class="field"><label for="pAbout">A line about you (optional)</label><input class="input" id="pAbout" maxlength="200" placeholder="e.g. CSE 3rd year, I cook on weekends"></div>' +
        '<label style="display:flex;gap:10px;align-items:center;font-size:14px"><input type="checkbox" id="pVisible"> Show me to other students looking for roommates</label>' +
        '<p class="error-text hidden" id="pError"></p>',
        [{ label: "Cancel" }, { label: "Save", cls: "btn-primary", onClick: function (close, el) {
          var min = Number($("#pMin", el).value), max = Number($("#pMax", el).value);
          if (!min || !max || max < min) { $("#pError", el).textContent = "Please give a budget range, with “up to” bigger than “from”."; $("#pError", el).classList.remove("hidden"); return false; }
          DM.api.saveRoommateProfile({
            area: $("#pArea", el).value, roommate_gender: $("#pGender", el).value, budget_min: min, budget_max: max,
            sleep: $("#pSleep", el).value, tidy: $("#pClean", el).value, study: $("#pStudy", el).value,
            smoke: $("#pSmoke", el).value === "true", about: $("#pAbout", el).value.trim(), visible: $("#pVisible", el).checked
          }).then(function (saved) {
            close(); me = saved; chips(); render(); DM.toast("Preferences saved. Matches updated.");
          }).catch(function (e) { $("#pError", el).textContent = e.message; $("#pError", el).classList.remove("hidden"); });
          return false;
        } }]);
      var el = m.el;
      $("#pArea", el).value = p.area; $("#pGender", el).value = p.roommate_gender;
      $("#pMin", el).value = p.budget_min; $("#pMax", el).value = p.budget_max;
      $("#pSleep", el).value = p.sleep; $("#pClean", el).value = p.tidy; $("#pStudy", el).value = p.study;
      $("#pSmoke", el).value = String(!!p.smoke); $("#pAbout", el).value = p.about || ""; $("#pVisible", el).checked = p.visible !== false;
    }

    $("#editPrefs").addEventListener("click", openPrefs);
    $("#minScore").addEventListener("input", render);
    $("#matchBy").addEventListener("change", function () {
      by = $("#matchBy").value;
      try { localStorage.setItem("dm_rm_by", by); } catch (e) { /* private mode */ }
      render();
    });
    $("#cards").innerHTML = '<p class="loading">Loading matches…</p>';
    DM.ready
      .then(function () { return Promise.all([DM.api.myRoommateProfile(), DM.api.roommateCandidates()]); })
      .then(function (r) { me = r[0]; others = r[1]; chips(); render(); return loadReqs(); })
      .catch(function (e) { $("#cards").innerHTML = '<div class="card"><p>' + esc(e.message) + "</p></div>"; });
  });
})();
