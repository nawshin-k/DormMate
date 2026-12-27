/* =========================================================
   DormMate – shared layout and helpers
   - Builds the sidebar on every app page (so it's written once)
   - Adds the phone top bar with the menu button
   - Small helpers used by all pages: DM.esc, DM.money, DM.modal, DM.toast
   Each page sets on <body>:  data-role="student|owner|admin"  data-active="menu id"
   ========================================================= */

(function () {
  "use strict";

  // ---------- Icons (simple stroke SVG paths) ----------
  var ICONS = {
    home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
    doc: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
    users: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3.5 3.5 0 0 1 0 6.8",
    wallet: "M3 7h18v13H3zM3 7l3-3h12l3 3M16 14h2",
    tool: "M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z",
    chat: "M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z",
    building: "M4 21V5l8-2v18M12 9h8v12M3 21h18M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2",
    plus: "M12 5v14M5 12h14",
    shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
    flag: "M5 21V4M5 4h11l-2 4 2 4H5",
    bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01",
    gear: "M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1",
    search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-5-5",
    menu: "M3 6h18M3 10h18M3 14h18M3 18h18",
    logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
    login: "M9 4H5v16h4M14 8l4 4-4 4M18 12H8",
    user: "M20 21v-1a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"
  };
  function icon(name, size, color) {
    return '<svg width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" stroke="' +
      (color || "currentColor") + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
      ICONS[name] + '"/></svg>';
  }

  // ---------- Menus per role ----------
  var MENUS = {
    student: [
      ["dashboard", "Dashboard", "home", "student-dashboard.html"],
      ["find", "Find a room", "doc", "find-room.html"],
      ["roommates", "Roommate Search", "users", "roommates.html"],
      ["payments", "Rent & Payments", "wallet", "payments.html"],
      ["complaints", "Complaints", "tool", "complaints.html"],
      ["messages", "Messages", "chat", "messages.html"]
    ],
    owner: [
      ["dashboard", "Dashboard", "home", "owner-dashboard.html"],
      ["add", "Add a listing", "plus", "add-listing.html"],
      ["messages", "Messages", "chat", "messages.html?as=owner"]
    ],
    admin: [
      ["dashboard", "Dashboard", "home", "admin-dashboard.html"]
    ],
    // Login and sign-up pages (not signed in yet). "#" = needs login first.
    // The menu follows the Student / Property owner tab, and the admin login.
    guest: {
      student: [
        ["login", "Login", "login", "index.html"],
        ["signup", "Sign up", "plus", "signup.html"],
        ["dashboard", "Dashboard", "home", "#"],
        ["find", "Find a room", "doc", "#"],
        ["roommates", "Roommate Search", "users", "#"]
      ],
      owner: [
        ["login", "Login", "login", "index.html"],
        ["signup", "Sign up", "plus", "signup.html"],
        ["dashboard", "Dashboard", "home", "#"]
      ],
      admin: [ // no sign-up: admin accounts are created by the team
        ["login", "Admin login", "shield", "index.html?as=admin"],
        ["dashboard", "Dashboard", "home", "#"]
      ]
    }
  };
  var GUEST_LABEL = { student: "Student", owner: "Property owner", admin: "Admin" };
  var USERS = {
    student: { name: "Nawshin Kabir", email: "nawshin.kabir@northsouth.edu", initials: "NK", label: "Student" },
    owner: { name: "Abdul Karim", email: "karim.properties@gmail.com", initials: "AK", label: "Property owner" },
    admin: { name: "DormMate Admin", email: "admin@dormmate.app", initials: "DA", label: "Administrator" },
    guest: { name: "Not signed in", email: "Log in to see your dashboard", initials: "", label: "Welcome" }
  };

  // ---------- Helpers ----------
  var DM = window.DM = {};
  DM.icon = icon;
  DM.data = window.DM_DATA;
  DM.esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  DM.money = function (n) { return "৳" + Number(n).toLocaleString("en-US"); };
  DM.param = function (name) { return new URLSearchParams(location.search).get(name); };
  // Dates as YYYY-MM-DD in the phone's or computer's own time (Bangladesh), not UTC.
  // (toISOString() gives the UTC date, which is still "yesterday" until 6 AM in Dhaka.)
  DM.localDate = function (d) {
    d = d ? new Date(d) : new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };
  DM.today = function () { return DM.localDate(); };

  // <option>s for every university in js/data.js, grouped by city, plus "not listed"
  DM.universityOptions = function (selectedName) {
    var list = (window.DM_DATA && DM_DATA.universities) || [], cities = [];
    list.forEach(function (u) { if (cities.indexOf(u.city) === -1) cities.push(u.city); });
    return '<option value="">Choose…</option>' + cities.map(function (c) {
      return '<optgroup label="' + DM.esc(c) + '">' + list.filter(function (u) { return u.city === c; }).map(function (u) {
        return '<option' + (u.name === selectedName ? " selected" : "") + ">" + DM.esc(u.name) + "</option>";
      }).join("") + "</optgroup>";
    }).join("") + '<option value="__other">My university isn’t listed</option>';
  };
  // True inside the DormMate phone app (Capacitor) or desktop app (Electron), false in a normal browser
  DM.isApp = function () {
    return !!((window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ||
              (window.DormMateDesktop && window.DormMateDesktop.isDesktop));
  };
  DM.$ = function (sel, root) { return (root || document).querySelector(sel); };
  DM.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  DM.house = function (size) { return icon("home", size || 40, "#6355D8"); };
  DM.typeLabel = { seat: "Seat in flat", hostel: "Hostel", mess: "Mess", flat: "Full flat" };
  DM.genderLabel = { female: "Female only", male: "Male only", any: "Anyone" };
  DM.fairness = function (listing) {
    var avg = (DM.data.areaAverage[listing.area] || {})[listing.type];
    if (!avg) return { text: "", cls: "" };
    var diff = (listing.rent - avg) / avg;
    if (diff < -0.1) return { text: "Below area average", cls: "text-ok", avg: avg };
    if (diff > 0.1) return { text: "Above area average", cls: "text-warn", avg: avg };
    return { text: "Around area average", cls: "text-ok", avg: avg };
  };
  // The logged-in person (filled in by api.js once Supabase answers)
  DM.user = function () {
    var p = DM.profile;
    if (!p) return USERS[document.body.dataset.role] || USERS.student;
    var name = ((p.first_name || "") + " " + (p.last_name || "")).trim() || p.email;
    return { name: name, first: p.first_name || name, email: p.email, initials: DM.api ? DM.api.initials(name) : name.slice(0, 2).toUpperCase(),
      label: { student: "Student", owner: "Property owner", admin: "Administrator" }[p.role] };
  };

  // Toast message at the bottom of the screen
  DM.toast = function (msg) {
    var t = document.createElement("div");
    t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  };

  // Simple modal. buttons: [{ label, cls, onClick(close) }]
  DM.modal = function (title, bodyHtml, buttons) {
    var back = document.createElement("div");
    back.className = "modal-back";
    back.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
      '<h2 id="modal-title">' + DM.esc(title) + "</h2><div class=\"modal-body stack-sm\">" + bodyHtml + "</div>" +
      '<div class="modal-actions"></div></div>';
    var actions = back.querySelector(".modal-actions");
    function close() { back.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    (buttons || [{ label: "Close", cls: "btn-primary" }]).forEach(function (b) {
      var btn = document.createElement("button");
      btn.className = "btn " + (b.cls || "btn-outline");
      btn.textContent = b.label;
      btn.addEventListener("click", function () { if (b.onClick) { if (b.onClick(close, back) !== false) close(); } else close(); });
      actions.appendChild(btn);
    });
    back.addEventListener("click", function (e) { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(back);
    var first = back.querySelector("input, select, textarea, button");
    if (first) first.focus();
    return { close: close, el: back };
  };

  // ---------- Build the sidebar ----------
  function buildSidebar() {
    var role = document.body.dataset.role;
    if (!role) return; // a page without data-role has no sidebar
    var guest = role === "guest";
    var active = document.body.dataset.active;
    var u = USERS[role];
    // Guests start as student, or as admin on index.html?as=admin
    var guestRole = DM.param("as") === "admin" ? "admin" : "student";
    var menu = guest ? MENUS.guest[guestRole] : MENUS[role];
    function linksHtml(list) {
      return list.map(function (m) {
        var on = m[0] === active;
        var locked = guest && m[3] === "#"; // guests must log in before using these
        return '<a class="nav-link' + (on ? " active" : "") + '" href="' + m[3] + '"' + (on ? ' aria-current="page"' : "") +
          (locked ? ' data-login-first="' + m[1] + '"' : "") + ' title="' + m[1] + '">' +
          icon(m[2], 22, on ? "#fff" : "#E6E6E6") + '<span class="nav-text">' + m[1] + "</span></a>";
      }).join("");
    }
    var links = '<div class="nav-group" id="navLinks">' + linksHtml(menu) + "</div>";

    var aside = document.createElement("nav");
    aside.className = "sidebar";
    aside.id = "sidebar";
    aside.setAttribute("aria-label", "Main menu");
    aside.innerHTML =
      '<div class="sidebar-head"><a class="logo" href="' + menu[0][3] + '">DormMate</a>' +
      '<button class="icon-btn" id="closeMenu" aria-label="Collapse menu">' + icon("menu", 24) + "</button></div>" +
      '<form class="side-search" role="search" action="find-room.html">' + icon("search", 22, "#E6E6E6") +
      '<label class="sr-only" for="sideSearch">Search</label><input id="sideSearch" name="q" placeholder="Search"></form>' +
      '<p class="role-label" id="roleLabel">' + (guest ? GUEST_LABEL[guestRole] : u.label) + "</p>" + links +
      '<div class="side-spacer"></div>' +
      (guest ? "" : '<a class="nav-link" href="#" id="notifLink" title="Notifications">' + icon("bell", 22, "#E6E6E6") + '<span class="nav-text">Notifications</span><span class="nav-badge hidden" id="notifBadge">0</span></a>') +
      '<a class="nav-link" href="#" data-soon="Support" title="Support">' + icon("help", 22, "#E6E6E6") + '<span class="nav-text">Support</span></a>' +
      (guest ? '<a class="nav-link" href="#" data-soon="Settings" title="Settings">' + icon("gear", 22, "#E6E6E6") + '<span class="nav-text">Settings</span></a>'
             : '<a class="nav-link" href="index.html' + (role === "admin" ? "?as=admin" : "") + '" id="logoutLink" title="Log out">' + icon("logout", 22, "#E6E6E6") + '<span class="nav-text">Log out</span></a>') +
      '<div class="user-card"><div class="avatar' + (guest ? " soft" : "") + '">' +
      (guest ? icon("user", 22, "#2D2D2D") : u.initials + '<span class="online"></span>') + "</div>" +
      '<div class="user-text" style="min-width:0;flex:1"><p class="user-name">' + (guest ? u.name : "") + '</p><p class="user-mail">' + (guest ? u.email : "") + "</p></div></div>";

    var app = document.querySelector(".app");
    app.insertBefore(aside, app.firstChild);

    // Phone top bar
    var top = document.createElement("div");
    top.className = "topbar";
    top.innerHTML = '<a class="logo" href="' + menu[0][3] + '" style="font-size:20px">DormMate</a>' +
      '<button class="icon-btn" id="openMenu" aria-label="Open menu" aria-controls="sidebar" aria-expanded="false">' + icon("menu", 26) + "</button>";
    app.insertBefore(top, aside.nextSibling);

    var backdrop;
    function openMenu() {
      aside.classList.add("open");
      DM.$("#openMenu").setAttribute("aria-expanded", "true");
      backdrop = document.createElement("div");
      backdrop.className = "sidebar-backdrop";
      backdrop.addEventListener("click", closeMenu);
      document.body.appendChild(backdrop);
    }
    function closeMenu() {
      aside.classList.remove("open");
      DM.$("#openMenu").setAttribute("aria-expanded", "false");
      if (backdrop) { backdrop.remove(); backdrop = null; }
    }
    DM.$("#openMenu").addEventListener("click", openMenu);
    // The ☰ in the sidebar: on phones it closes the drawer; on computers it folds the sidebar to icons
    var wide = window.matchMedia("(min-width: 901px)");
    function setCollapsed(on) {
      document.body.classList.toggle("side-collapsed", on);
      var b = DM.$("#closeMenu");
      b.setAttribute("aria-label", on ? "Expand menu" : "Collapse menu");
      b.setAttribute("aria-expanded", on ? "false" : "true");
      try { localStorage.setItem("dm_side", on ? "slim" : "full"); } catch (e) { /* private mode */ }
    }
    var saved = null;
    try { saved = localStorage.getItem("dm_side"); } catch (e) { /* private mode */ }
    if (saved === "slim") setCollapsed(true);
    DM.$("#closeMenu").addEventListener("click", function () {
      if (aside.classList.contains("open")) closeMenu();          // phone drawer
      else if (wide.matches) setCollapsed(!document.body.classList.contains("side-collapsed"));
    });
    // In the slim sidebar, the search icon opens the sidebar and puts the cursor in the box
    DM.$(".side-search", aside).addEventListener("click", function () {
      if (wide.matches && document.body.classList.contains("side-collapsed")) { setCollapsed(false); DM.$("#sideSearch").focus(); }
    });
    // Notifications (Sprint 4): live count, list on click, "mark all read"
    if (!guest && DM.ready) {
      var badge = DM.$("#notifBadge", aside), unread = 0;
      function setBadge(n) { unread = n; badge.textContent = n > 99 ? "99+" : n; badge.classList.toggle("hidden", !n); }
      function ago(ts) {
        var m = Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
        return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.floor(m / 60) + " h ago" : Math.floor(m / 1440) + " d ago";
      }
      DM.ready.then(function (st) {
        if (!st.profile || !DM.api.configured) return;
        DM.api.unreadCount().then(setBadge).catch(function () {});
        DM.api.listen("notifications", "user_id=eq." + st.profile.id, function (n) {
          setBadge(unread + 1);
          DM.toast(n.title);
        });
      });
      DM.$("#notifLink", aside).addEventListener("click", function (e) {
        e.preventDefault();
        var m = DM.modal("Notifications", '<p class="muted small">Loading…</p>',
          [{ label: "Close" }, { label: "Mark all as read", cls: "btn-primary", onClick: function () {
            DM.api.markAllRead().then(function () { setBadge(0); DM.toast("All caught up"); });
          } }]);
        DM.api.notifications().then(function (list) {
          var body = DM.$(".modal-body", m.el);
          if (!body) return;
          body.innerHTML = list.length ? list.map(function (n) {
            return '<a href="' + DM.esc(n.link || "#") + '" style="display:block;text-decoration:none;color:inherit;padding:10px 12px;border-radius:8px;background:' +
              (n.read_at ? "transparent" : "var(--primary-soft)") + '"><p style="font-weight:600;font-size:14px">' + DM.esc(n.title) + "</p>" +
              (n.body ? '<p class="small muted">' + DM.esc(n.body) + "</p>" : "") + '<p class="small muted">' + ago(n.created_at) + "</p></a>";
          }).join("") : '<p class="muted">Nothing yet. You’ll see requests, answers, invoices and messages here.</p>';
        }).catch(function (err) { DM.$(".modal-body", m.el).innerHTML = '<p class="error-text">' + DM.esc(err.message) + "</p>"; });
      });
    }

    // Real name, email and Log out once we know who is logged in
    if (!guest && DM.ready) {
      DM.ready.then(function () {
        var me = DM.user();
        DM.$(".user-name", aside).textContent = me.name;
        DM.$(".user-mail", aside).textContent = me.email;
        DM.$(".user-card .avatar", aside).innerHTML = DM.esc(me.initials) + '<span class="online"></span>';
      });
      var out = DM.$("#logoutLink", aside);
      if (out) out.addEventListener("click", function (e) {
        e.preventDefault();
        var href = out.getAttribute("href");
        DM.api.signOut().finally(function () { location.replace(href); });
      });
    }

    // Locked guest links (one listener, so it still works after the menu is swapped)
    aside.addEventListener("click", function (e) {
      var a = e.target.closest("[data-login-first]");
      if (!a) return;
      e.preventDefault();
      DM.toast("Please log in first to open " + a.dataset.loginFirst + ".");
    });

    // Login / sign-up pages call this when the Student / Property owner tab changes
    DM.setGuestMenu = function (r) {
      if (!guest || !MENUS.guest[r]) return;
      DM.$("#navLinks").innerHTML = linksHtml(MENUS.guest[r]);
      DM.$("#roleLabel").textContent = GUEST_LABEL[r];
    };
    DM.$$("[data-soon]", aside).forEach(function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); DM.toast(a.dataset.soon + " will be connected in a later sprint."); });
    });
  }

  // Pages open to more than one role (data-allow) wait to learn who is logged in,
  // so an owner or admin gets their own menu there.
  document.addEventListener("DOMContentLoaded", function () {
    var b = document.body;
    if (b.dataset.allow && DM.ready) {
      DM.ready.then(function (s) {
        if (s.profile && b.dataset.allow.split(/\s+/).indexOf(s.profile.role) !== -1 && !(b.dataset.role === "owner" && s.profile.role === "owner")) b.dataset.role = s.profile.role;
        buildSidebar();
      });
    } else buildSidebar();
    labelTables();
  });

  // Phone screens show each table row as a small card: every cell gets the
  // column name from the table header (used by the CSS as a label).
  function labelTables() {
    DM.$$("table.table").forEach(function (t) {
      function label() {
        var heads = DM.$$("thead th", t).map(function (th) { return th.textContent.trim(); });
        DM.$$("tbody tr", t).forEach(function (tr) {
          Array.prototype.forEach.call(tr.children, function (td, i) {
            if (!td.hasAttribute("colspan") && td.getAttribute("data-label") !== (heads[i] || "")) td.setAttribute("data-label", heads[i] || "");
          });
        });
      }
      label();
      if (window.MutationObserver) new MutationObserver(label).observe(t, { childList: true, subtree: true });
    });
  }
})();
