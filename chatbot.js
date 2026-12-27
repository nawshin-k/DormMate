/* =========================================================
   DormMate – AI assistant (chatbot) on every page
   - Floating "ChatBot" button, bottom right
   - Different suggestions and answers for each role:
     guest (login / sign-up), student, owner, admin
   - For now it answers from the sample data in data.js with simple
     keyword rules. In Sprint 4 replace getReply() with a call to the
     backend, which asks Gemini (Sprint 4: done, see DM.api.askAI and supabase/functions).
   Needs: data.js and layout.js loaded first.
   ========================================================= */

(function () {
  "use strict";

  var D = window.DM_DATA;
  var esc = function (s) { return DM.esc(s); };
  var money = function (n) { return DM.money(Math.round(n)); };

  function role() {
    var r = document.body.dataset.role || "guest";
    if (r === "guest" && DM.param("as") === "admin") return "adminGuest";
    return r;
  }

  // ---------- Greeting and suggestion chips per role ----------
  var INTRO = {
    guest: "Hi! I can help you get started with DormMate. Ask me how to sign up, log in or what DormMate does.",
    adminGuest: "This is the admin login. Ask me how admin accounts work.",
    student: "Hi {name}! I can find rooms, check if rent is fair, work out your monthly cost, or help with rent and complaints.",
    owner: "Hi {name}! I can help with listings, rent collection, requests from students and getting your listing approved.",
    admin: "Hi! I can summarise the verification queue, point out risky listings and go through reports."
  };
  var CHIPS = {
    guest: ["How do I sign up?", "I'm a property owner", "Why Gmail only?", "I forgot my password"],
    adminGuest: ["How do I get an admin account?", "Back to normal login"],
    student: ["Female seat under ৳6,000 near NSU", "Is ৳5,500 fair in Bashundhara?", "My monthly cost for Block C", "How much do I owe flatmates?", "Is my rent due?", "Safety tips before a visit"],
    owner: ["Rent I still need to collect", "Requests waiting for me", "Write a listing description", "What rent should I ask?", "How does approval work?"],
    admin: ["Summarise the verification queue", "Which listings look risky?", "Show open reports", "What should I check before approving?"]
  };

  // ---------- Small helpers for answers ----------
  function link(href, text) { return '<a href="' + href + '">' + esc(text) + "</a>"; }
  function list(items) { return "<ul>" + items.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ul>"; }
  function has(text, words) { return words.some(function (w) { return text.indexOf(w) !== -1; }); }
  function findArea(text) {
    var areas = Object.keys(D.areaAverage);
    for (var i = 0; i < areas.length; i++) {
      if (text.indexOf(areas[i].toLowerCase().split(" ")[0]) !== -1) return areas[i];
    }
    return null;
  }
  function findAmount(text) {
    var m = text.replace(/,/g, "").match(/(\d{4,6})|(\d+(\.\d+)?)\s*k\b/);
    if (!m) return null;
    return m[1] ? Number(m[1]) : Number(m[2]) * 1000;
  }
  function findType(text) {
    if (has(text, ["hostel"])) return "hostel";
    if (has(text, ["mess"])) return "mess";
    if (has(text, ["full flat", "whole flat", "flat for"])) return "flat";
    if (has(text, ["seat", "room share", "shared"])) return "seat";
    return null;
  }

  // ---------- Answers: student ----------
  var STUDENT = [
    { when: ["owe", "split", "expense", "bazar", "settle"], reply: function () {
      var total = D.expenses.reduce(function (s, e) { return s + e.amount; }, 0);
      var each = total / 3;
      var lines = ["You", "Rafia Ahmed", "Tasnim Rahman"].map(function (name) {
        var paid = D.expenses.filter(function (e) { return e.paidBy === name; }).reduce(function (s, e) { return s + e.amount; }, 0);
        var diff = paid - each;
        var you = name === "You";
        return "<b>" + esc(name) + "</b> paid " + money(paid) + (diff >= 0 ? (you ? " · get back " : " · gets back ") + money(diff) : (you ? " · owe " : " · owes ") + money(-diff));
      });
      return "This month's shared expenses are " + money(total) + ", so each person's share is " + money(each) + "." +
        list(lines) + "Settle up on the " + link("payments.html", "Rent and payments") + " page.";
    } },
    { when: ["due", "pay rent", "bkash", "nagad", "invoice", "receipt", "payment"], reply: function () {
      var due = D.invoices.filter(function (i) { return i.status === "due"; })[0];
      if (!due) return "You have no rent due right now.";
      return "Your " + esc(due.month) + " rent of <b>" + money(due.amount) + "</b> is due on " + esc(due.due) +
        ". You can pay with bKash, Nagad or card and get a receipt right away. " + link("payments.html", "Pay now");
    } },
    { when: ["monthly", "true cost", "total cost", "move in", "move-in", "how much will", "cost"], reply: function () {
      var l = D.listings[0];
      var upfront = l.rent * (l.advanceMonths + 1);
      var meals = 3200, bills = 1150, transport = 500;
      return "For <b>" + esc(l.title) + "</b>:" + list([
        "To move in: " + money(upfront) + " (first month + " + l.advanceMonths + " months advance)",
        "Every month: about " + money(l.rent + meals + bills + transport) + " (rent " + money(l.rent) + ", meals " + money(meals) + ", bills " + money(bills) + ", transport " + money(transport) + ")"
      ]) + "Change the amounts on the " + link("listing.html?id=" + l.id, "listing page") + " to fit how you live.";
    } },
    { when: ["fair", "average", "overpriced", "expensive", "too much"], reply: function (t) {
      var area = findArea(t) || "Bashundhara R/A";
      var avg = D.areaAverage[area];
      var amount = findAmount(t);
      var type = findType(t) || "seat";
      var out = "Average rent in <b>" + esc(area) + "</b>:" + list(Object.keys(avg).map(function (k) { return esc(DM.typeLabel[k]) + ": " + money(avg[k]); }));
      if (amount) {
        var diff = (amount - avg[type]) / avg[type];
        var verdict = diff > 0.1 ? "above the average, so it's worth asking the owner for a lower price"
          : diff < -0.1 ? "well below the average. Good deal, but check the listing is verified and visit before paying anything"
          : "around the average, so it's a fair price";
        out += money(amount) + " for a " + esc(DM.typeLabel[type].toLowerCase()) + " is " + verdict + ".";
      }
      return out;
    } },
    { when: ["roommate", "match", "flatmate"], reply: function () {
      var top = D.roommates.slice().sort(function (a, b) { return b.score - a.score; }).slice(0, 3);
      return "Your best roommate matches:" + list(top.map(function (r) {
        return "<b>" + esc(r.name) + "</b> · " + r.score + "% · " + esc(r.uni);
      })) + "Compare your habits before you decide. " + link("roommates.html", "See all matches");
    } },
    { when: ["complain", "leak", "broken", "repair", "not working", "fix"], reply: function () {
      var open = D.complaints.filter(function (c) { return c.step < 3; });
      var out = open.length ? "You have " + open.length + " open complaint" + (open.length > 1 ? "s" : "") + ":" +
        list(open.map(function (c) { return "<b>" + esc(c.title) + "</b> · " + esc(c.update || "Submitted"); })) : "You have no open complaints. ";
      return out + "To report something new, add a photo and a short title so your owner can fix it faster. " + link("complaints.html", "Raise a complaint");
    } },
    { when: ["safe", "scam", "visit", "checklist", "fake"], reply: function () {
      return "Before you visit or pay:" + list([
        "Only book listings with the <b>Verified</b> badge",
        "Never pay an advance before you've seen the room",
        "Visit in daylight and take a friend if you can",
        "Check water, gas, Wi-Fi, the lock on your door and the gate time",
        "Pay through DormMate so you get a receipt",
        "If something feels wrong, use <b>Report this listing</b>"
      ]);
    } },
    { when: ["room", "seat", "hostel", "mess", "flat", "find", "under", "cheap", "near", "place", "female", "male", "girls", "boys"], reply: function (t) {
      var max = findAmount(t);
      var type = findType(t);
      var gender = has(t, ["female", "girl", "women"]) ? "female" : has(t, ["male", "boy", " men"]) ? "male" : null;
      var area = findArea(t);
      var hits = D.listings.filter(function (l) {
        return l.verified && (!max || l.rent <= max) && (!type || l.type === type) &&
          (!gender || l.gender === gender || l.gender === "any") && (!area || l.area === area);
      }).sort(function (a, b) { return a.distanceKm - b.distanceKm; }).slice(0, 3);
      if (!hits.length) return "I couldn't find a verified listing for that. Try a higher budget or another type of place. " + link("find-room.html", "Open search");
      var asked = [gender ? gender + "-only" : "", type ? DM.typeLabel[type].toLowerCase() + "s" : "places", max ? "under " + money(max) : ""].filter(Boolean).join(" ");
      return "Here are verified " + esc(asked) + ", closest to campus first:" + list(hits.map(function (l) {
        var f = DM.fairness(l);
        return link("listing.html?id=" + l.id, l.title) + "<br><span class=\"cb-sub\">" + money(l.rent) + " · " + l.distanceKm + " km · " + esc(f.text || l.area) + "</span>";
      }));
    } }
  ];

  // ---------- Answers: owner ----------
  var OWNER = [
    { when: ["collect", "pending rent", "earn", "income", "collected", "unpaid"], reply: function () {
      var last = D.ownerEarnings[D.ownerEarnings.length - 1];
      return "You collected <b>" + money(last[1]) + "</b> in November. <b>" + money(5500) + "</b> is still pending from 1 tenant." +
        " I can send them a polite reminder in Sprint 4. For now, message them from " + link("messages.html?as=owner", "Messages") + ".";
    } },
    { when: ["request", "booking", "waiting", "visit"], reply: function () {
      return "You have " + D.ownerRequests.length + " requests waiting:" + list(D.ownerRequests.map(function (r) {
        return "<b>" + esc(r.kind) + "</b> · " + esc(r.name) + " · " + esc(r.detail);
      })) + "Answer them on your " + link("owner-dashboard.html", "dashboard") + ". Students see faster replies as a good sign.";
    } },
    { when: ["description", "write", "describe", "text for"], reply: function () {
      return "Here's a draft you can paste into the description box and change:" +
        '<div class="cb-quote">One seat in a 3-person room in a quiet building on Road 5, Block C, a 12-minute walk from NSU. ' +
        "Two NSU students already live here. Wi-Fi, gas line, attached bath and a security guard at the gate. " +
        "Gate closes at 11 PM. Advance: 2 months. Female students only.</div>" +
        "Mention the distance to campus, who lives there, what's included and the house rules. Students search for these.";
    } },
    { when: ["what rent", "how much should", "price", "should i ask", "average", "fair"], reply: function (t) {
      var area = findArea(t) || "Bashundhara R/A";
      var avg = D.areaAverage[area];
      return "Average rent in <b>" + esc(area) + "</b>:" + list(Object.keys(avg).map(function (k) { return esc(DM.typeLabel[k]) + ": " + money(avg[k]); })) +
        "Listings within 10% of the average show a <b>Fair rent</b> tag, which gets more visits. Rent far below average is flagged for a check.";
    } },
    { when: ["approv", "verify", "review", "rejected", "not showing", "pending"], reply: function () {
      return "An admin checks every listing before students see it, usually within 24 hours. To get approved quickly:" + list([
        "Verify your phone number",
        "Upload your own photos (no photos from the internet or other listings)",
        "Upload ownership proof, like a utility bill",
        "Set a rent close to the area average",
        "Place the map pin on the right building"
      ]);
    } },
    { when: ["add", "new listing", "post", "upload"], reply: function () {
      return "Adding a listing takes 5 steps: basics, location, rooms and rent, photos, then review. " + link("add-listing.html", "Add a listing");
    } },
    { when: ["complain", "repair", "tenant"], reply: function () {
      var c = D.ownerRequests.filter(function (r) { return r.kind === "Complaint"; });
      return "Open complaints from tenants:" + list(c.map(function (r) { return esc(r.name) + " · " + esc(r.detail); })) +
        "Post an update when you book a repair. Tenants can see the status change.";
    } }
  ];

  // ---------- Answers: admin ----------
  var ADMIN = [
    { when: ["risk", "flag", "scam", "suspicious", "fake"], reply: function () {
      var risky = D.verifyQueue.filter(function (q) { return q.risky; });
      return risky.length + " listing" + (risky.length === 1 ? " looks" : "s look") + " risky:" + list(risky.map(function (q) {
        return "<b>" + esc(q.title) + "</b> by " + esc(q.owner) + " · " + money(q.rent) + "<br><span class=\"cb-sub\">" + esc(q.checks) + (q.phoneOk ? "" : " · phone not verified") + "</span>";
      })) + "I'd ask the owner for ownership proof before approving.";
    } },
    { when: ["queue", "summar", "verify", "waiting", "pending"], reply: function () {
      var risky = D.verifyQueue.filter(function (q) { return q.risky; }).length;
      return D.verifyQueue.length + " listings are waiting for review. " + (D.verifyQueue.length - risky) + " pass the automatic checks and " + risky + " needs a closer look:" +
        list(D.verifyQueue.map(function (q) { return (q.risky ? "⚠️ " : "✓ ") + "<b>" + esc(q.title) + "</b> · " + esc(q.checks); })) +
        link("admin-dashboard.html", "Open the queue");
    } },
    { when: ["report"], reply: function () {
      return D.reports.length + " open reports:" + list(D.reports.map(function (r) {
        return "“" + esc(r.quote) + "” · <b>" + esc(r.listing) + "</b> · " + esc(r.by) + "<br><span class=\"cb-sub\">Suggested: " + esc(r.action) + "</span>";
      }));
    } },
    { when: ["check", "before approv", "rule", "policy", "how do i approve"], reply: function () {
      return "Before approving a listing, check:" + list([
        "The owner's phone is verified",
        "Photos aren't used in another listing",
        "Rent isn't far below the area average (a common scam sign)",
        "Ownership proof is uploaded and matches the address",
        "The map pin matches the address"
      ]);
    } }
  ];

  // ---------- Answers: login / sign-up pages ----------
  var GUEST = [
    { when: ["admin"], reply: function () {
      return "Admin accounts are created by the DormMate team. There is no public sign-up for admins. Admins log in at " + link("index.html?as=admin", "admin login") + ".";
    } },
    { when: ["back to normal"], reply: function () { return link("index.html", "Go to the normal login"); } },
    { when: ["owner", "landlord", "property"], reply: function () {
      return "Choose <b>I'm a property owner</b> when you sign up. You'll verify your phone number, then you can add listings. An admin checks each listing before students see it. " + link("signup.html", "Sign up as an owner");
    } },
    { when: ["gmail", "email", "university"], reply: function () {
      return "DormMate accounts use a Gmail address, so you can also sign in with Google later. Use the Gmail you check most often, because visit and payment updates go there.";
    } },
    { when: ["forgot", "password", "reset"], reply: function () {
      return "Click <b>Forgot Password?</b> under the password box on the " + link("index.html", "login page") + " and we'll email you a reset link.";
    } },
    { when: ["google"], reply: function () { return "Google sign-in is coming in Sprint 2. For now, use your email and password."; } },
    { when: ["sign up", "signup", "register", "account", "start", "join"], reply: function () {
      return "Signing up takes a minute:" + list([
        "Pick <b>I'm a student</b> or <b>I'm a property owner</b>",
        "Enter your name, date of birth, gender, Gmail and a password (8+ characters)",
        "Agree to the terms and click <b>Create account</b>"
      ]) + link("signup.html", "Create an account");
    } },
    { when: ["what is", "what does", "dormmate", "about"], reply: function () {
      return "DormMate helps students near their university find verified rooms, seats, hostels and messes, see the real monthly cost, find compatible roommates, pay rent and report problems. Owners list their places and manage tenants in one spot.";
    } }
  ];

  var RULES = { guest: GUEST, adminGuest: GUEST, student: STUDENT, owner: OWNER, admin: ADMIN };

  function getReply(text) {
    var t = " " + text.toLowerCase() + " ";
    var rules = RULES[role()] || GUEST;
    for (var i = 0; i < rules.length; i++) {
      if (has(t, rules[i].when)) return rules[i].reply(t);
    }
    return "I'm not sure about that one yet. In the full version I'll use AI (Gemini) to answer any question about DormMate. For now, try one of these:";
  }

  // ---------- The widget ----------
  function build() {
    var r = role();

    var btn = document.createElement("button");
    btn.className = "cb-fab";
    btn.setAttribute("aria-label", "Open the DormMate ChatBot");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "cbPanel");
    btn.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/><path d="M12 8.5l.9 1.9 1.9.9-1.9.9-.9 1.9-.9-1.9-1.9-.9 1.9-.9z" fill="currentColor"/></svg>' +
      '<span class="cb-fab-text">ChatBot</span>';

    var panel = document.createElement("section");
    panel.className = "cb-panel";
    panel.id = "cbPanel";
    panel.hidden = true;
    panel.setAttribute("aria-label", "DormMate ChatBot");
    panel.innerHTML =
      '<header class="cb-head"><div><p class="cb-title">DormMate ChatBot</p></div>' +
      '<button class="cb-close" aria-label="Close assistant">' + DM.icon("plus", 22, "#fff").replace("<svg", '<svg style="transform:rotate(45deg)"') + "</button></header>" +
      '<div class="cb-body" id="cbBody" aria-live="polite"></div>' +
      '<form class="cb-form" id="cbForm"><label class="sr-only" for="cbInput">Ask a question</label>' +
      '<input id="cbInput" autocomplete="off" placeholder="Ask anything…"><button class="btn btn-primary" type="submit">Send</button></form>';

    document.body.appendChild(panel);
    document.body.appendChild(btn);

    var body = panel.querySelector("#cbBody");
    var input = panel.querySelector("#cbInput");

    function scroll() { body.scrollTop = body.scrollHeight; }
    function add(who, html) {
      var m = document.createElement("div");
      m.className = "cb-msg " + (who === "me" ? "cb-me" : "cb-bot");
      m.innerHTML = html;
      body.appendChild(m);
      scroll();
      return m;
    }
    function chips() {
      var wrap = document.createElement("div");
      wrap.className = "cb-chips";
      (CHIPS[r] || CHIPS.guest).forEach(function (c) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "cb-chip"; b.textContent = c;
        b.addEventListener("click", function () { ask(c); });
        wrap.appendChild(b);
      });
      body.appendChild(wrap);
      scroll();
    }
    function ask(text) {
      text = text.trim();
      if (!text) return;
      add("me", esc(text));
      input.value = "";
      var typing = add("bot", '<span class="cb-typing"><i></i><i></i><i></i></span>');
      function local() {
        var reply = getReply(text);
        typing.innerHTML = reply;
        if (reply.indexOf("try one of these") !== -1) chips();
        scroll();
      }
      // Real AI answer when the Gemini server function is switched on (Sprint 4), else built-in answers
      var ai = DM.api && DM.api.configured && window.DM_CONFIG && window.DM_CONFIG.aiChat;
      if (!ai) { setTimeout(local, 550); return; }
      var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 12000); });
      Promise.race([DM.api.askAI(text, r === "adminGuest" ? "guest" : r), timeout])
        .then(function (reply) {
          if (!reply) return local();
          typing.innerHTML = esc(reply).replace(/\n/g, "<br>");
          scroll();
        })
        .catch(local);
    }

    var started = false;
    function open() {
      panel.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      btn.classList.add("cb-hidden");
      if (!started) {
        var first = DM.profile ? DM.user().first : "";
        add("bot", esc((INTRO[r] || INTRO.guest).replace("Hi {name}!", first ? "Hi " + first + "!" : "Hi!")));
        chips(); started = true;
      }
      input.focus();
    }
    function close() {
      panel.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      btn.classList.remove("cb-hidden");
      btn.focus();
    }

    btn.addEventListener("click", open);
    panel.querySelector(".cb-close").addEventListener("click", close);
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    panel.querySelector("#cbForm").addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); });
  }

  document.addEventListener("DOMContentLoaded", build);

  /* Sprint 4: real AI answers come from the "dormmate-chat" server function
     (supabase/functions/dormmate-chat). The Gemini key stays on the server,
     never in this file. Switch it on with aiChat: true in js/config.js. */
})();
