/* Messages (Sprint 4: real-time).
   - Conversations between a student and an owner (about a listing), or between
     two students who are roommate matches or flatmates.
   - New messages arrive live through Supabase Realtime; the page also checks
     every few seconds, so it still works if Realtime is switched off.
   - Open a chat with ?c=<conversation id>, or start one with ?to=<user id>&l=<listing id>. */
(function () {
  "use strict";
  // Opened from the owner menu? Show the owner's sidebar.
  if (new URLSearchParams(location.search).get("as") === "owner") document.body.dataset.role = "owner";

  document.addEventListener("DOMContentLoaded", function () {
    var $ = DM.$, $$ = DM.$$, esc = DM.esc;
    var convos = [], current = null, msgs = [], stopLive = null, poll = null;
    var me = null;

    function other(c) {
      var a = c.user_a === me;
      return { id: a ? c.user_b : c.user_a, name: (a ? c.b_name : c.a_name) || "DormMate user", role: a ? c.b_role : c.a_role };
    }
    function when(ts) {
      if (!ts) return "";
      var d = new Date(ts), now = new Date();
      return d.toDateString() === now.toDateString() ? d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    }
    function roleLine(c) {
      var o = other(c);
      if (c.listing_title) return (o.role === "owner" ? "Owner · " : "Student · ") + c.listing_title;
      return o.role === "student" ? "Student · roommate chat" : o.role;
    }

    function renderList() {
      var q = $("#chatSearch").value.trim().toLowerCase();
      var list = convos.filter(function (c) { return !q || (other(c).name + " " + (c.listing_title || "")).toLowerCase().indexOf(q) !== -1; });
      $("#convos").innerHTML = list.map(function (c, i) {
        var o = other(c), on = current && c.id === current.id;
        return '<button class="chat-item' + (on ? " on" : "") + '" data-id="' + c.id + '"' + (on ? ' aria-current="true"' : "") + ">" +
          '<div class="avatar ' + ["", "dark", "soft"][i % 3] + '">' + esc(DM.api.initials(o.name)) + "</div>" +
          '<div class="meta"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:14px">' + esc(o.name) + "</b>" +
          '<span class="small muted">' + esc(when(c.last_message_at || c.created_at)) + "</span></div>" +
          '<p style="font-size:12px" class="text-purple">' + esc(roleLine(c)) + "</p>" +
          '<p class="preview">' + esc(c.last_message || "No messages yet") + "</p></div></button>";
      }).join("") || '<p class="small muted" style="padding:0 18px">' + (convos.length ? "No conversations found." : "No conversations yet. Message an owner from a listing, or a roommate match.") + "</p>";
      $$(".chat-item").forEach(function (b) {
        b.addEventListener("click", function () { open(Number(b.dataset.id)); });
      });
    }

    function renderChat() {
      if (!current) {
        $("#chatName").textContent = "No chat open";
        $("#chatAbout").textContent = "";
        $("#chatListing").classList.add("hidden");
        $("#chatBody").innerHTML = '<p class="chat-note">Pick a conversation from the list</p>';
        $("#msg").disabled = true;
        return;
      }
      $("#msg").disabled = false;
      $("#chatName").textContent = other(current).name;
      $("#chatAbout").textContent = roleLine(current);
      $("#chatListing").classList.toggle("hidden", !current.listing_id);
      if (current.listing_id) $("#chatListing").href = "listing.html?id=" + current.listing_id;
      $("#chatBody").innerHTML = '<p class="chat-note">Phone numbers stay private until a booking is accepted</p>' +
        msgs.map(function (m) {
          return '<div class="bubble ' + (m.sender_id === me ? "me" : "them") + '" title="' + esc(new Date(m.created_at).toLocaleString("en-GB")) + '">' + esc(m.body) + "</div>";
        }).join("");
      $("#chatBody").scrollTop = $("#chatBody").scrollHeight;
    }

    function refreshMessages() {
      if (!current) return Promise.resolve();
      var cid = current.id;
      return DM.api.messages(cid).then(function (rows) {
        if (!current || current.id !== cid) return;
        var changed = rows.length !== msgs.length;
        msgs = rows;
        if (changed) { renderChat(); DM.api.markRead(cid).catch(function () {}); }
      });
    }
    function open(cid) {
      current = convos.filter(function (c) { return c.id === cid; })[0] || null;
      msgs = [];
      if (stopLive) { stopLive(); stopLive = null; }
      renderList(); renderChat();
      if (!current) return;
      history.replaceState(null, "", "messages.html?" + (document.body.dataset.role === "owner" ? "as=owner&" : "") + "c=" + cid);
      refreshMessages();
      stopLive = DM.api.listen("messages", "conversation_id=eq." + cid, function (m) {
        if (!msgs.some(function (x) { return x.id === m.id; })) { msgs.push(m); renderChat(); DM.api.markRead(cid).catch(function () {}); }
      });
      $("#msg").focus();
    }
    function loadConvos() {
      return DM.api.conversations().then(function (rows) {
        convos = rows; renderList();
      });
    }

    $("#chatForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var text = $("#msg").value.trim();
      if (!text || !current) return;
      $("#msg").value = "";
      DM.api.sendMessage(current.id, text).then(function (m) {
        if (!msgs.some(function (x) { return x.id === m.id; })) msgs.push(m);
        current.last_message = text; current.last_message_at = m.created_at;
        convos.sort(function (a, b) { return (b.last_message_at || "") > (a.last_message_at || "") ? 1 : -1; });
        renderChat(); renderList();
      }).catch(function (err) { $("#msg").value = text; DM.toast(err.message); });
    });
    $("#chatSearch").addEventListener("input", renderList);

    $("#convos").innerHTML = '<p class="small muted" style="padding:0 18px">Loading…</p>';
    renderChat();
    DM.ready.then(function () {
      me = DM.profile.id;
      var to = DM.param("to"), lid = Number(DM.param("l")) || null, cid = Number(DM.param("c")) || null;
      var start = to ? DM.api.startConversation(to, lid).then(function (id) { cid = id; }) : Promise.resolve();
      return start.catch(function (e) { DM.toast(e.message); })
        .then(loadConvos)
        .then(function () {
          if (cid) open(cid);
          else if (convos[0] && window.innerWidth > 900) open(convos[0].id);
          // Fallback if Realtime is off: check for new messages and chats every few seconds
          poll = setInterval(function () { refreshMessages(); loadConvos(); }, 6000);
        });
    }).catch(function (e) { $("#convos").innerHTML = '<p class="small muted" style="padding:0 18px">' + esc(e.message) + "</p>"; });
  });
})();
