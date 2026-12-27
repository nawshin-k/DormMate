/* Reset password: the link in the "Forgot password" email opens this page.
   Supabase reads the link and logs the person in for this one step. */
(function () {
  "use strict";
  var $ = DM.$;
  function showError(msg) { $("#resetError").textContent = msg; $("#resetError").classList.toggle("hidden", !msg); }

  document.addEventListener("DOMContentLoaded", function () {
    DM.ready.then(function (state) {
      if (!state.session) {
        $("#resetIntro").innerHTML = "This reset link has expired or was already used. Go back to the login page and click <b>Forgot Password?</b> again.";
        return;
      }
      $("#resetIntro").textContent = "Logged in as " + state.session.user.email + ". Pick a new password.";
      $("#resetForm").classList.remove("hidden");
    });

    $("#resetForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      var pw = $("#newPw").value, pw2 = $("#newPw2").value;
      if (pw.length < 8) return showError("Your password needs at least 8 characters.");
      if (pw !== pw2) return showError("The two passwords don’t match.");
      showError("");
      try {
        await DM.api.updatePassword(pw);
        DM.toast("Password saved");
        setTimeout(function () { location.replace(DM.api.home(DM.profile ? DM.profile.role : "")); }, 800);
      } catch (err) { showError(err.message); }
    });
  });
})();
