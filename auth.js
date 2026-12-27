/* Login and sign-up pages (Sprint 2: real accounts with Supabase).
   - Sign up: creates the account with the role from the tab (student or owner).
   - Log in: checks the password, reads the role from the database and opens that dashboard.
   - Admin login (index.html?as=admin): only accounts the team made admin can get in.
   - Google: goes to Google's account chooser and comes back here. */
(function () {
  "use strict";
  var $ = DM.$, $$ = DM.$$;
  var role = "student";
  var adminMode = false;

  function showError(id, msg) { var el = $(id); el.textContent = msg; el.classList.toggle("hidden", !msg); }
  function busy(btn, text) {
    if (text) { btn.dataset.label = btn.textContent; btn.textContent = text; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }
  function goHome(profile) { location.replace(DM.api.home(profile.role)); }

  document.addEventListener("DOMContentLoaded", function () {
    var login = $("#loginForm"), signup = $("#signupForm");
    var card = $(".auth-card");

    // Not connected to Supabase yet: say so at the top of the card
    if (!DM.api.configured) {
      var note = document.createElement("p");
      note.className = "setup-note";
      note.innerHTML = "<b>Supabase isn't connected yet.</b> Paste your Project URL and anon key into <code>js/config.js</code>, then reload.";
      card.insertBefore(note, card.children[1]);
    }

    // Role tabs
    $$(".role-tabs button").forEach(function (b) {
      b.addEventListener("click", function () {
        $$(".role-tabs button").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
        role = b.dataset.role;
        if (DM.setGuestMenu) DM.setGuestMenu(role);
        if ($("#phoneField")) {
          var owner = role === "owner";
          $("#phoneField").classList.toggle("hidden", !owner);
          if ($("#uniField")) $("#uniField").classList.toggle("hidden", owner);
          $("#roleHint").textContent = owner
            ? "Owners add a phone number. An admin checks every listing before students can see it."
            : "Sign up with your Gmail address.";
        }
      });
    });

    // Admin login: index.html?as=admin. Same form, no Google, no tabs, no sign-up.
    if (login && DM.param("as") === "admin") {
      adminMode = true;
      role = "admin";
      document.title = "Admin login · DormMate";
      $(".auth-hello").textContent = "Admin login to";
      ["#googleBtn", ".or", ".role-tabs", "#registerLine"].forEach(function (sel) { $(sel).classList.add("hidden"); });
      $("#adminNote").classList.remove("hidden");
      $("#email").placeholder = "admin@gmail.com";
      $("#adminLink").textContent = "Not an admin? Back to normal login";
      $("#adminLink").href = "index.html";
    }

    // Inside the phone or desktop app Google blocks its sign-in page, so the apps use email and password.
    if (DM.isApp() && $("#googleBtn")) {
      $("#googleBtn").classList.add("hidden");
      if ($(".or")) $(".or").classList.add("hidden");
    }

    // Already logged in (or just came back from Google)? Go straight to the dashboard.
    DM.ready.then(async function (state) {
      if (!state.session || !state.profile) return;
      if (adminMode && state.profile.role !== "admin") return; // let them log in as admin instead
      try {
        var profile = await DM.api.finishGoogleSignup(state.profile);
        goHome(profile);
      } catch (e) { showError(login ? "#loginError" : "#signupError", e.message); }
    });

    // Google
    $("#googleBtn").addEventListener("click", async function () {
      var errId = login ? "#loginError" : "#signupError";
      if (location.protocol === "file:") {
        return showError(errId, "Google sign-in needs the site opened with Live Server (or the deployed link), not as a file.");
      }
      try { await DM.api.signInWithGoogle(role); }
      catch (e) { showError(errId, e.message); }
    });

    // ----- Login -----
    if (login) {
      $("#togglePw").addEventListener("click", function () {
        var pw = $("#password"), show = pw.type === "password";
        pw.type = show ? "text" : "password";
        this.setAttribute("aria-label", show ? "Hide password" : "Show password");
      });

      $("#forgot").addEventListener("click", function (e) {
        e.preventDefault();
        DM.modal("Reset your password",
          '<p class="muted">Enter your email and we’ll send you a link to choose a new password.</p><div class="field"><label for="resetEmail">Email</label><input class="input" id="resetEmail" type="email" value="' + DM.esc($("#email").value) + '"></div>' +
          '<p class="error-text hidden" id="resetError" role="alert"></p>',
          [{ label: "Cancel" }, { label: "Send link", cls: "btn-primary", onClick: function (close, el) {
            var email = $("#resetEmail", el).value.trim();
            if (!email || !$("#resetEmail", el).checkValidity()) { showError("#resetError", "Please enter a valid email."); return false; }
            DM.api.resetPassword(email)
              .then(function () { close(); DM.toast("Reset link sent. Check your inbox."); })
              .catch(function (err) { showError("#resetError", err.message); });
            return false; // keep the box open until Supabase answers
          } }]);
      });

      login.addEventListener("submit", async function (e) {
        e.preventDefault();
        var email = $("#email").value.trim(), pw = $("#password").value;
        if (!email || !pw) return showError("#loginError", "Please enter your email and password.");
        if (!$("#email").checkValidity()) return showError("#loginError", "That email address doesn’t look right.");
        showError("#loginError", "");
        var btn = login.querySelector('button[type="submit"]');
        busy(btn, "Logging in…");
        try {
          var res = await DM.api.signIn(email, pw);
          if (adminMode && res.profile.role !== "admin") {
            await DM.api.signOut();
            throw new Error("This account isn't an admin.");
          }
          goHome(res.profile);
        } catch (err) {
          busy(btn);
          showError("#loginError", err.message);
        }
      });
    }

    // ----- Sign-up -----
    if (signup && $("#university")) $("#university").innerHTML = DM.universityOptions();
    if (signup) {
      signup.addEventListener("submit", async function (e) {
        e.preventDefault();
        var required = ["#first", "#last", "#dob", "#gender", "#email", "#password"];
        if (role === "owner") required.push("#phone");
        if (role === "student" && $("#university")) required.push("#university");
        var missing = required.some(function (id) { return !$(id).value.trim(); });
        if (missing) return showError("#signupError", "Please fill in every field.");
        if (!$("#email").checkValidity()) return showError("#signupError", "That email address doesn’t look right.");
        if (!/@gmail\.com$/i.test($("#email").value.trim())) return showError("#signupError", "Please use a Gmail address.");
        if ($("#password").value.length < 8) return showError("#signupError", "Your password needs at least 8 characters.");
        if (role === "owner" && !/^01\d{9}$/.test($("#phone").value.replace(/\s|-/g, ""))) return showError("#signupError", "Please enter an 11-digit phone number starting with 01.");
        if (!$("#terms").checked) return showError("#signupError", "Please agree to the Terms and Privacy policy.");
        showError("#signupError", "");

        var btn = signup.querySelector('button[type="submit"]');
        busy(btn, "Creating account…");
        try {
          var res = await DM.api.signUp({
            role: role,
            first_name: $("#first").value.trim(), last_name: $("#last").value.trim(),
            dob: $("#dob").value, gender: $("#gender").value,
            phone: role === "owner" ? $("#phone").value.replace(/\s|-/g, "") : "",
            university: role === "student" && $("#university") && $("#university").value !== "__other" ? $("#university").value : "",
            email: $("#email").value.trim(), password: $("#password").value
          });
          if (res.session) {
            // Email confirmation is off: they're logged in already
            location.replace(DM.api.home(role));
            return;
          }
          // Email confirmation is on: ask them to click the link
          signup.innerHTML = '<p class="ok-note"><b>Almost done!</b> We sent a confirmation link to <b>' + DM.esc($("#email").value.trim()) +
            "</b>. Click it, then log in.</p>";
        } catch (err) {
          busy(btn);
          showError("#signupError", err.message);
        }
      });
    }
  });
})();
