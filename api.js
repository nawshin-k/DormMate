/* =========================================================
   DormMate – data layer (Sprint 2)
   Every call to Supabase lives here, so page scripts just call
   DM.api.something() and don't need to know about the database.

   Also does the page guard: student / owner / admin pages send you
   to the login page if you're not logged in, or to your own
   dashboard if you open another role's page.

   Needs (in this order): supabase-js from the CDN, config.js,
   data.js, layout.js, then this file.
   ========================================================= */
(function () {
  "use strict";

  var cfg = window.DM_CONFIG || {};
  var hasKeys = !!(cfg.supabaseUrl && cfg.supabaseKey && !/^YOUR-/.test(cfg.supabaseUrl) && !/^YOUR-/.test(cfg.supabaseKey));
  var sb = hasKeys && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;

  var api = DM.api = { configured: !!sb, sb: sb };
  var HOME = { student: "student-dashboard.html", owner: "owner-dashboard.html", admin: "admin-dashboard.html" };
  api.home = function (role) { return HOME[role] || "index.html"; };

  // Folder the site runs from, e.g. http://127.0.0.1:5500/ or https://dormmate.netlify.app/
  api.baseUrl = function () { return location.href.split("#")[0].split("?")[0].replace(/[^/]*$/, ""); };

  // ---------- Friendly error messages ----------
  function friendly(e) {
    var msg = (e && (e.message || e.error_description || e.msg)) || String(e || "Something went wrong.");
    var map = [
      [/invalid login credentials/i, "That email or password is wrong."],
      [/email not confirmed/i, "Please confirm your email first. Check your Gmail inbox for the link."],
      [/already registered|already been registered/i, "An account with this email already exists. Try logging in."],
      [/row-level security|permission denied/i, "You don't have permission to do that."],
      [/password should be at least/i, "Your password needs at least 8 characters."],
      [/rate limit|too many requests/i, "Too many tries. Please wait a minute and try again."],
      [/failed to fetch|network/i, "Can't reach the server. Check your internet connection."]
    ];
    for (var i = 0; i < map.length; i++) if (map[i][0].test(msg)) return map[i][1];
    return msg;
  }
  api.friendly = friendly;
  function need() { if (!sb) throw new Error("Supabase isn't connected yet. Add your Project URL and key in js/config.js."); }
  function check(res) { if (res.error) throw new Error(friendly(res.error)); return res.data; }

  // ---------- Auth ----------
  api.getSession = async function () {
    if (!sb) return null;
    return check(await sb.auth.getSession()).session;
  };
  api.getProfile = async function (uid) {
    need();
    return check(await sb.from("profiles").select("*").eq("id", uid).maybeSingle());
  };
  // form: { role, first_name, last_name, dob, gender, phone, email, password }
  api.signUp = async function (form) {
    need();
    var data = check(await sb.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        emailRedirectTo: api.baseUrl() + "index.html",
        data: { role: form.role, first_name: form.first_name, last_name: form.last_name, dob: form.dob, gender: form.gender, phone: form.phone || "", university: form.university || "" }
      }
    }));
    // With "Confirm email" on, Supabase returns no session until the link is clicked.
    // If the email was already used, Supabase returns a user with no identities.
    if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error(friendly("already registered"));
    return { session: data.session, user: data.user };
  };
  // A student's university (null = not listed / not chosen yet)
  api.setUniversity = async function (name) {
    need();
    var rows = check(await sb.from("profiles").update({ university: name || null }).eq("id", DM.profile.id).select());
    DM.profile.university = name || null;
    return rows;
  };
  api.signIn = async function (email, password) {
    need();
    var data = check(await sb.auth.signInWithPassword({ email: email, password: password }));
    var profile = await api.getProfile(data.user.id);
    if (!profile) throw new Error("Your account has no profile yet. Ask the team to check the database setup.");
    return { session: data.session, profile: profile };
  };
  api.signInWithGoogle = async function (role) {
    need();
    try { localStorage.setItem("dm_intended_role", role === "owner" ? "owner" : "student"); } catch (e) { /* private mode */ }
    check(await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: api.baseUrl() + "index.html", queryParams: { prompt: "select_account" } }
    }));
  };
  // First Google login: use the tab the person picked before going to Google.
  api.finishGoogleSignup = async function (profile) {
    if (!profile || profile.role_chosen) return profile;
    var wanted = "student";
    try { wanted = localStorage.getItem("dm_intended_role") || "student"; localStorage.removeItem("dm_intended_role"); } catch (e) { /* ignore */ }
    var role = check(await sb.rpc("choose_role", { new_role: wanted }));
    profile.role = role; profile.role_chosen = true;
    return profile;
  };
  api.resetPassword = async function (email) {
    need();
    check(await sb.auth.resetPasswordForEmail(email, { redirectTo: api.baseUrl() + "reset-password.html" }));
  };
  api.updatePassword = async function (password) {
    need();
    check(await sb.auth.updateUser({ password: password }));
  };
  api.signOut = async function () { if (sb) await sb.auth.signOut(); };

  // ---------- Distances (Sprint 4: real map) ----------
  // Straight-line distance in km between two {lat, lng} points
  api.km = function (a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return null;
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  // Old demo-map pins (% across a 6 km box centred on NSU) to latitude / longitude
  var NSU = { lat: 23.8151, lng: 90.4255 };
  api.pinToLatLng = function (x, y) {
    var dx = (x - 50) / 50 * 3, dy = (y - 50) / 50 * 3;
    return { lat: Math.round((NSU.lat - dy / 110.574) * 1e6) / 1e6, lng: Math.round((NSU.lng + dx / (111.32 * Math.cos(NSU.lat * Math.PI / 180))) * 1e6) / 1e6 };
  };

  // ---------- Formatting helpers for listings ----------
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  api.commute = commute;
  function commute(km) {
    if (km == null) return "Distance not set";
    return km <= 1.2 ? Math.max(3, Math.round(km * 12)) + " min walk" : Math.round(km * 4 + 4) + " min by rickshaw";
  }
  function dateLabel(iso) {
    if (!iso) return "Now";
    var d = new Date(iso + "T00:00:00");
    var today = new Date(); today.setHours(0, 0, 0, 0);
    return d <= today ? "Now" : d.getDate() + " " + MONTHS[d.getMonth()];
  }
  function gateLabel(t) {
    if (!t) return "No curfew";
    var p = t.split(":"), h = Number(p[0]), m = p[1];
    return (h % 12 || 12) + ":" + m + (h < 12 ? " AM" : " PM");
  }
  function ago(ts) {
    if (!ts) return "";
    var days = Math.floor((Date.now() - new Date(ts).getTime()) / 86400000);
    return days <= 0 ? "today" : days === 1 ? "yesterday" : days + " days ago";
  }
  api.daysSince = function (ts) { return Math.floor((Date.now() - new Date(ts).getTime()) / 86400000); };
  api.photoUrl = function (path) {
    if (!path) return "";
    if (/^(https?:|data:)/.test(path)) return path;
    return sb ? sb.storage.from("listing-photos").getPublicUrl(path).data.publicUrl : "";
  };
  function initials(name) {
    return (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0].toUpperCase(); }).join("") || "?";
  }
  api.initials = initials;

  // Database row → the shape the pages already use (same names as data.js)
  api.toListing = function (r) {
    var km = r.distance_km == null ? null : Number(r.distance_km);
    var pos = r.lat != null ? { lat: Number(r.lat), lng: Number(r.lng) } : r.pin_x != null ? api.pinToLatLng(Number(r.pin_x), Number(r.pin_y)) : null;
    return {
      id: r.id, ownerId: r.owner_id, status: r.status, rejectReason: r.reject_reason,
      title: r.title, type: r.type, gender: r.gender, description: r.description || "",
      address: r.address || "", area: r.area, distanceKm: km == null ? 0 : km, commute: commute(km),
      rent: r.rent, totalSeats: r.total_seats, seatsLeft: r.seats_left, advanceMonths: r.advance_months,
      availableFrom: dateLabel(r.available_from), availableFromRaw: r.available_from,
      gate: gateLabel(r.gate_time), gateRaw: r.gate_time ? r.gate_time.slice(0, 5) : "",
      amenities: r.amenities || [], photoPaths: r.photos || [], photos: (r.photos || []).map(api.photoUrl),
      proofPath: r.proof_path, verified: r.status === "approved",
      owner: r.owner_name || "Owner", ownerInitials: initials(r.owner_name),
      lastConfirmed: ago(r.last_confirmed), lastConfirmedAt: r.last_confirmed, createdAt: r.created_at,
      visitedBy: 0, postedBy: "owner",
      mapX: r.pin_x == null ? 50 : Number(r.pin_x), mapY: r.pin_y == null ? 50 : Number(r.pin_y),
      ownerInfo: r.owner || null,
      lat: pos ? pos.lat : null, lng: pos ? pos.lng : null
    };
  };

  // ---------- Listings ----------
  api.listApproved = async function () {
    need();
    var rows = check(await sb.from("listings").select("*").eq("status", "approved").order("distance_km", { ascending: true }));
    return rows.map(api.toListing);
  };
  api.getListing = async function (id) {
    need();
    var row = check(await sb.from("listings").select("*").eq("id", id).maybeSingle());
    return row ? api.toListing(row) : null;
  };
  api.myListings = async function () {
    need();
    var uid = DM.profile && DM.profile.id;
    var rows = check(await sb.from("listings").select("*").eq("owner_id", uid).neq("status", "removed").order("created_at", { ascending: false }));
    return rows.map(api.toListing);
  };
  // fields: database column names. id: update that listing instead of adding a new one.
  api.saveListing = async function (fields, id) {
    need();
    var q = id ? sb.from("listings").update(fields).eq("id", id) : sb.from("listings").insert(fields);
    return api.toListing(check(await q.select().single()));
  };
  api.confirmAvailable = async function (id) {
    need();
    check(await sb.from("listings").update({ last_confirmed: new Date().toISOString() }).eq("id", id));
  };
  api.deleteListing = async function (id) {
    need();
    check(await sb.from("listings").delete().eq("id", id));
  };
  function fileName(file) {
    var ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    return DM.profile.id + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ext;
  }
  api.uploadPhoto = async function (file) {
    need();
    var path = fileName(file);
    check(await sb.storage.from("listing-photos").upload(path, file, { contentType: file.type, upsert: false }));
    return path;
  };
  api.uploadProof = async function (file) {
    need();
    var path = fileName(file);
    check(await sb.storage.from("ownership-proofs").upload(path, file, { contentType: file.type, upsert: false }));
    return path;
  };
  api.proofUrl = async function (path) {
    need();
    return check(await sb.storage.from("ownership-proofs").createSignedUrl(path, 600)).signedUrl;
  };
  api.reportListing = async function (listingId, reason, details) {
    need();
    check(await sb.from("reports").insert({ listing_id: listingId, reason: reason, details: details || "" }));
  };

  // ---------- Admin ----------
  api.adminCounts = async function () {
    need();
    function count(table, col, val) {
      var q = sb.from(table).select("id", { count: "exact", head: true });
      if (col) q = q.eq(col, val);
      return q.then(function (res) { if (res.error) throw new Error(friendly(res.error)); return res.count || 0; });
    }
    var r = await Promise.all([count("listings", "status", "pending"), count("reports", "status", "open"), count("listings", "status", "approved"), count("profiles")]);
    return { toVerify: r[0], openReports: r[1], active: r[2], users: r[3] };
  };
  api.adminQueue = async function () {
    need();
    var rows = check(await sb.from("listings")
      .select("*, owner:profiles!listings_owner_id_fkey(first_name,last_name,phone,email)")
      .eq("status", "pending").order("created_at", { ascending: true }));
    return rows.map(api.toListing);
  };
  api.setListingStatus = async function (id, status, reason) {
    need();
    var fields = { status: status };
    if (status === "rejected") fields.reject_reason = reason || "Please check your listing details and try again.";
    check(await sb.from("listings").update(fields).eq("id", id));
  };
  api.openReports = async function () {
    need();
    return check(await sb.from("reports")
      .select("*, listing:listings(id,title,status), reporter:profiles(first_name,last_name)")
      .eq("status", "open").order("created_at", { ascending: true }));
  };
  api.handleReport = async function (report, status) {
    need();
    if (status === "listing_removed") await api.setListingStatus(report.listing_id, "removed");
    check(await sb.from("reports").update({ status: status, handled_at: new Date().toISOString() }).eq("id", report.id));
  };

  // ---------- Sprint 3: saved listings ----------
  api.mySaved = async function () {
    need();
    var rows = check(await sb.from("saved_listings").select("listing_id").eq("student_id", DM.profile.id));
    return rows.map(function (r) { return r.listing_id; });
  };
  api.setSaved = async function (listingId, on) {
    need();
    if (on) check(await sb.from("saved_listings").insert({ listing_id: listingId }));
    else check(await sb.from("saved_listings").delete().eq("listing_id", listingId).eq("student_id", DM.profile.id));
  };

  // ---------- Sprint 3: visits and bookings ----------
  function rpc(name, args) { return sb.rpc(name, args).then(check); }
  api.requestVisit = async function (listingId, date, time, note) {
    need();
    return check(await sb.from("visits").insert({ listing_id: listingId, visit_date: date, visit_time: time, note: note || "" }).select().single());
  };
  api.requestBooking = async function (listingId, moveIn, note) {
    need();
    return check(await sb.from("bookings").insert({ listing_id: listingId, move_in: moveIn || null, note: note || "" }).select().single());
  };
  // A student's visits and bookings (newest first)
  api.myVisits = async function () {
    need();
    return check(await sb.from("visits").select("*").eq("student_id", DM.profile.id).order("visit_date", { ascending: true }));
  };
  api.myBookings = async function () {
    need();
    return check(await sb.from("bookings").select("*").eq("student_id", DM.profile.id).order("created_at", { ascending: false }));
  };
  api.cancelRequest = function (kind, id) { need(); return rpc("cancel_request", { kind: kind, request_id: id }); };
  // Owner: requests waiting for an answer, oldest first
  api.ownerRequests = async function () {
    need();
    var r = await Promise.all([
      sb.from("visits").select("*").eq("owner_id", DM.profile.id).eq("status", "requested").order("created_at", { ascending: true }),
      sb.from("bookings").select("*").eq("owner_id", DM.profile.id).eq("status", "requested").order("created_at", { ascending: true })
    ]);
    var visits = check(r[0]).map(function (v) { v.kind = "Visit"; return v; });
    var bookings = check(r[1]).map(function (b) { b.kind = "Booking"; return b; });
    return bookings.concat(visits).sort(function (a, b) { return a.created_at < b.created_at ? -1 : 1; });
  };
  api.respondVisit = function (id, accept) { need(); return rpc("respond_visit", { visit_id: id, accept: accept }); };
  api.respondBooking = function (id, accept) { need(); return rpc("respond_booking", { booking_id: id, accept: accept }); };

  // ---------- Sprint 3: tenancy ("My home") ----------
  api.myTenancy = async function () {
    need();
    var rows = check(await sb.from("tenancies").select("*, listing:listings(id,title,area,address,rent)")
      .eq("student_id", DM.profile.id).eq("status", "active").order("created_at", { ascending: false }));
    return rows[0] || null;
  };
  api.ownerTenancies = async function () {
    need();
    return check(await sb.from("tenancies").select("*").eq("owner_id", DM.profile.id).eq("status", "active"));
  };

  // ---------- Sprint 3: roommate matching ----------
  api.myRoommateProfile = async function () {
    need();
    return check(await sb.from("roommate_profiles").select("*").eq("student_id", DM.profile.id).maybeSingle());
  };
  api.saveRoommateProfile = async function (fields) {
    need();
    fields.student_id = DM.profile.id;
    return check(await sb.from("roommate_profiles").upsert(fields, { onConflict: "student_id" }).select().single());
  };
  api.roommateCandidates = async function () {
    need();
    return check(await sb.from("roommate_profiles").select("*").eq("visible", true).neq("student_id", DM.profile.id));
  };
  api.flatmates = function (listingId) { need(); return rpc("listing_flatmates", { lid: listingId }); };

  // Labels for the roommate answers
  api.PREF = {
    sleep: { early: "Early sleeper (before 12)", late: "Late sleeper (after 12)" },
    tidy: { very: "Very tidy", fairly: "Fairly tidy", relaxed: "Relaxed about tidiness" },
    study: { home: "Studies at home", campus: "Studies on campus" },
    smoke: { "false": "Non-smoker", "true": "Smoker" },
    roommate_gender: { same: "Same gender as me", female: "Female roommates only", male: "Male roommates only" }
  };
  // Compatibility between two roommate profiles.
  // Area, gender and budget decide if they can match at all; lifestyle sets the %.
  // by: "either" (same area or same university, the default), "area" or "university"
  api.compatibility = function (me, other, by) {
    by = by || "either";
    var why = [];
    var sameArea = me.area === "Any area" || other.area === "Any area" || me.area === other.area;
    var sameUni = !!(me.university && other.university && me.university === other.university);
    var areaOk = by === "area" ? sameArea : by === "university" ? sameUni : (sameArea || sameUni);
    if (!areaOk) why.push(by === "university" ? (other.university ? "at " + other.university : "no university given") : "looking in " + other.area);
    function wants(p) { return p.roommate_gender === "same" ? p.gender : p.roommate_gender; }
    var genderOk = other.gender != null && me.gender != null && wants(me) === other.gender && wants(other) === me.gender;
    if (!genderOk) why.push("gender preference");
    var overlap = Math.min(me.budget_max, other.budget_max) - Math.max(me.budget_min, other.budget_min);
    var budgetOk = overlap >= -500; // small gap is fine
    if (!budgetOk) why.push("budget " + DM.money(other.budget_min) + "–" + DM.money(other.budget_max));
    var narrow = Math.max(1, Math.min(me.budget_max - me.budget_min, other.budget_max - other.budget_min));
    var budgetPct = overlap >= 0 ? Math.min(100, Math.round(60 + 40 * overlap / narrow)) : Math.max(0, Math.round(50 + overlap / 10));
    var tidyRank = { very: 0, fairly: 1, relaxed: 2 };
    var sleep = me.sleep === other.sleep ? 100 : 30;
    var tidy = [100, 60, 20][Math.abs(tidyRank[me.tidy] - tidyRank[other.tidy])];
    var smoke = me.smoke === other.smoke ? 100 : 0;
    var study = me.study === other.study ? 100 : 60;
    return {
      ok: areaOk && genderOk && budgetOk, why: why,
      sameUni: sameUni, sameArea: me.area !== "Any area" && me.area === other.area,
      score: Math.round(0.3 * sleep + 0.3 * tidy + 0.25 * smoke + 0.15 * study),
      factors: [["Budget", budgetPct], ["Sleep time", sleep], ["Tidiness", tidy], ["Smoking", smoke], ["Study habits", study]]
    };
  };

  // ---------- Roommate requests: send → accept / decline → "My roommates" ----------
  api.myRoommateRequests = function () { need(); return rpc("my_roommate_requests", {}); };
  api.sendRoommateRequest = function (other, note) { need(); return rpc("send_roommate_request", { other: other, note: note || "" }); };
  api.respondRoommateRequest = function (id, accept) { need(); return rpc("respond_roommate_request", { request_id: id, accept: accept }); };
  api.cancelRoommateRequest = function (id) { need(); return rpc("cancel_roommate_request", { request_id: id }); };
  api.endRoommate = function (id) { need(); return rpc("end_roommate", { request_id: id }); };

  // ---------- Sprint 4: notifications ----------
  api.notifications = async function () {
    need();
    return check(await sb.from("notifications").select("*").eq("user_id", DM.profile.id).order("created_at", { ascending: false }).limit(30));
  };
  api.unreadCount = async function () {
    need();
    var res = await sb.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", DM.profile.id).is("read_at", null);
    if (res.error) throw new Error(friendly(res.error));
    return res.count || 0;
  };
  api.markAllRead = function () { need(); return rpc("mark_notifications_read", {}); };
  // Live updates: calls fn(row) for each new row. Returns a stop() function (or null without Realtime).
  api.listen = function (table, filter, fn) {
    if (!sb || !sb.channel) return null;
    try {
      var ch = sb.channel(table + "-" + Math.random().toString(36).slice(2))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: table, filter: filter }, function (p) { fn(p.new); })
        .subscribe();
      return function () { sb.removeChannel(ch); };
    } catch (e) { return null; }
  };

  // ---------- Sprint 4: complaints ----------
  api.myComplaints = async function () {
    need();
    return check(await sb.from("complaints").select("*").eq("student_id", DM.profile.id).order("created_at", { ascending: false }));
  };
  api.ownerComplaints = async function () {
    need();
    return check(await sb.from("complaints").select("*").eq("owner_id", DM.profile.id).order("created_at", { ascending: false }));
  };
  api.raiseComplaint = async function (c, photo) {
    need();
    var path = null;
    if (photo) {
      path = fileName(photo);
      check(await sb.storage.from("complaint-photos").upload(path, photo, { contentType: photo.type, upsert: false }));
    }
    return check(await sb.from("complaints").insert({ category: c.category, title: c.title, details: c.details || "", photo_path: path }).select().single());
  };
  api.complaintPhotoUrl = async function (path) {
    need();
    return check(await sb.storage.from("complaint-photos").createSignedUrl(path, 600)).signedUrl;
  };
  api.updateComplaint = function (id, status, note) { need(); return rpc("update_complaint", { complaint_id: id, new_status: status, note: note || "" }); };
  api.reopenComplaint = function (id) { need(); return rpc("reopen_complaint", { complaint_id: id }); };

  // ---------- Sprint 4: rent invoices and payments ----------
  api.ensureInvoices = function () { need(); return rpc("ensure_invoices", {}); };
  api.myInvoices = async function () {
    need();
    return check(await sb.from("invoices").select("*").eq("student_id", DM.profile.id).order("due_date", { ascending: false }));
  };
  api.ownerInvoices = async function () {
    need();
    return check(await sb.from("invoices").select("*").eq("owner_id", DM.profile.id).order("due_date", { ascending: false }));
  };
  // Test payment (no real money): used when SSLCommerz isn't switched on in config.js
  api.payInvoice = function (id, method) { need(); return rpc("pay_invoice", { invoice_id: id, pay_method: method }); };
  // Real payments through SSLCommerz (sandbox): the "sslcommerz" server function
  // checks the invoice and returns the SSLCommerz checkout page to open.
  api.gatewayOn = function () { return !!(sb && cfg.sslcommerz && sb.functions); };
  api.startCheckout = async function (invoiceId) {
    need();
    var res = await sb.functions.invoke("sslcommerz", {
      body: { action: "start", invoice_id: invoiceId, return_url: location.href.split(/[?#]/)[0] }
    });
    if (res.error) {
      var msg = "", b = null;
      try { b = await res.error.context.json(); } catch (e) { /* no body */ }
      if (b && b.error) msg = b.error;   // our function's own explanation
      else msg = "Couldn't reach the payment server. Is the sslcommerz function deployed, with Verify JWT turned off?";
      throw new Error(msg || "Couldn't start the payment.");
    }
    if (!res.data || !res.data.url) throw new Error((res.data && res.data.error) || "Couldn't start the payment.");
    return res.data.url;
  };
  api.houseRent = function () { need(); return rpc("house_rent_status", {}); };

  // ---------- Sprint 4: shared mess expenses ----------
  api.flatmatesList = function () { need(); return rpc("my_flatmates", {}); };
  api.expenses = async function (listingId) {
    need();
    return check(await sb.from("expenses").select("*").eq("listing_id", listingId).is("settled_at", null).order("created_at", { ascending: true }));
  };
  api.addExpense = async function (listingId, paidBy, what, amount) {
    need();
    return check(await sb.from("expenses").insert({ listing_id: listingId, paid_by: paidBy, what: what, amount: amount }).select().single());
  };
  api.settleExpenses = function (listingId) { need(); return rpc("settle_expenses", { lid: listingId }); };

  // ---------- Sprint 4: messages ----------
  api.startConversation = function (otherId, listingId) { need(); return rpc("start_conversation", { other: otherId, lid: listingId || null }); };
  api.conversations = async function () {
    need();
    return check(await sb.from("conversations").select("*").order("last_message_at", { ascending: false, nullsFirst: false }));
  };
  api.messages = async function (cid) {
    need();
    return check(await sb.from("messages").select("*").eq("conversation_id", cid).order("created_at", { ascending: true }));
  };
  api.sendMessage = async function (cid, body) {
    need();
    return check(await sb.from("messages").insert({ conversation_id: cid, body: body }).select().single());
  };
  api.markRead = function (cid) { need(); return rpc("mark_read", { cid: cid }); };

  // ---------- Sprint 4: AI ChatBot (only if the server function is deployed) ----------
  api.askAI = async function (message, role) {
    if (!sb || !cfg.aiChat || !sb.functions) return null;
    var res = await sb.functions.invoke("dormmate-chat", { body: { message: message, role: role } });
    if (res.error || !res.data || !res.data.reply) return null;
    return String(res.data.reply);
  };

  // ---------- Page guard ----------
  var body = document.body;
  var pageRole = body.dataset.role;
  var protectedPage = pageRole && pageRole !== "guest";
  if (protectedPage) body.classList.add("dm-guard");

  DM.ready = (async function () {
    var session = null, profile = null;
    try {
      session = await api.getSession();
      if (session) profile = await api.getProfile(session.user.id);
    } catch (e) {
      console.error(e);
    }
    DM.session = session; DM.profile = profile;

    if (protectedPage) {
      var allowed = (body.dataset.allow || pageRole).split(/\s+/);
      if (!session || !profile) {
        location.replace(pageRole === "admin" ? "index.html?as=admin" : "index.html");
        return new Promise(function () {}); // stop here while the browser leaves
      }
      if (allowed.indexOf(profile.role) === -1) {
        location.replace(api.home(profile.role));
        return new Promise(function () {});
      }
      body.classList.remove("dm-guard");
    }
    return { session: session, profile: profile };
  })();
})();
