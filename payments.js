/* Rent and payments (Sprint 4: real data).
   - Invoices come from the database: a move-in invoice when your booking is
     accepted, then one each month (due on the 5th).
   - "Pay" goes through SSLCommerz (sandbox) when `sslcommerz: true` is set in
     js/config.js and the "sslcommerz" server function is deployed: the student
     pays on SSLCommerz's own page and comes back here with ?pay=paid|failed|cancelled.
     Otherwise it is a TEST payment (no real money).
   - Mess expenses are shared with the people who live in the same place. */
(function () {
  "use strict";
  var METHODS = [["bkash", "bKash"], ["nagad", "Nagad"], ["rocket", "Rocket"], ["card", "Card"]];
  var METHOD_NAME = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket", upay: "Upay", card: "Card" };

  document.addEventListener("DOMContentLoaded", function () {
    var $ = DM.$, $$ = DM.$$, esc = DM.esc;
    var home = null, invoices = [], mates = [], expenses = [];
    function day(iso) { return new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }
    function monthName(iso) { return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" }); }
    function label(i) { return i.kind === "move_in" ? "Move-in (first month + advance)" : monthName(i.period) + " rent"; }
    function invNo(i) { return "INV-" + i.period.slice(0, 7).replace("-", "") + "-" + String(i.id).padStart(4, "0"); }

    function renderDue() {
      if (!home) {
        $("#dueCard").innerHTML = '<div><span class="badge badge-grey">No tenancy yet</span><p style="margin-top:12px;font-size:22px;font-weight:600">Payments start after you move in</p>' +
          '<p class="small muted" style="margin-top:4px">When an owner accepts your booking, your move-in invoice appears here.</p></div>' +
          '<a class="btn btn-primary" href="find-room.html">Find a room</a>';
        return;
      }
      var due = invoices.filter(function (i) { return i.status === "due"; }).sort(function (a, b) { return a.due_date < b.due_date ? -1 : 1; })[0];
      if (!due) {
        $("#dueCard").innerHTML = '<div><span class="badge badge-ok">All paid</span><p style="margin-top:12px;font-size:22px;font-weight:600">You’re up to date</p>' +
          '<p class="small muted" style="margin-top:4px">Your next invoice arrives at the start of next month.</p></div>';
        return;
      }
      var late = due.due_date < DM.today();
      $("#dueCard").innerHTML =
        '<div><span class="badge ' + (late ? "badge-warn" : "badge-purple") + '">' + (late ? "Overdue since " : "Due ") + day(due.due_date) + "</span>" +
        '<p class="muted" style="margin-top:12px">' + esc(label(due)) + " · " + esc(due.listing_title) + "</p>" +
        '<p style="font-size:40px;font-weight:600">' + DM.money(due.amount) + "</p>" +
        '<p class="small muted">Invoice ' + esc(invNo(due)) + "</p></div>" +
        '<div class="stack-sm" style="flex:0 1 260px"><button class="btn btn-primary" style="height:54px;font-size:16px" id="payBtn">Pay ' + DM.money(due.amount) + " now</button>" +
        '<p class="small muted" style="text-align:center">bKash, Nagad, Rocket or card · ' + (DM.api.gatewayOn() ? "secured by SSLCommerz" : "test mode") + "</p></div>";
      $("#payBtn").addEventListener("click", function () { pay(due); });
    }

    function renderSplit(rows) {
      if (!home || !rows || !rows.length) { $("#splitCard").innerHTML = '<h2 style="font-size:17px;font-weight:600">Rent split this month</h2><p class="small" style="color:#CFCFCF">Shows who has paid once you live in a place.</p>'; return; }
      var total = rows.reduce(function (s, r) { return s + r.amount; }, 0);
      $("#splitCard").innerHTML = '<h2 style="font-size:17px;font-weight:600">Rent split this month</h2>' +
        rows.map(function (r) {
          return '<div style="display:flex;justify-content:space-between;font-size:14px"><span>' + esc(r.is_me ? "You" : r.first_name || "Flatmate") + '</span><span style="color:' +
            (r.paid ? "#9EE6B9" : "#F2B8A0") + '">' + DM.money(r.amount) + " · " + (r.paid ? "Paid" : "Unpaid") + "</span></div>";
        }).join("") +
        '<div style="height:1px;background:#4A4A4A"></div><div style="display:flex;justify-content:space-between;font-weight:600"><span>Place total</span><span>' + DM.money(total) + "</span></div>";
    }

    function renderHistory() {
      var paid = invoices.filter(function (i) { return i.status === "paid"; });
      $("#history").innerHTML = paid.length ? paid.map(function (i) {
        return "<tr><td>" + esc(label(i)) + "</td><td>" + esc(invNo(i)) + "</td><td>" + DM.money(i.amount) + '</td><td><span class="badge badge-ok">Paid ' + day(i.paid_at) +
          '</span></td><td><a href="#" class="receipt" data-id="' + i.id + '">View receipt</a></td></tr>';
      }).join("") : '<tr><td colspan="5" class="muted">No payments yet.</td></tr>';
      $("#paidTotal").textContent = DM.money(paid.reduce(function (s, i) { return s + i.amount; }, 0));
      var moveIn = invoices.filter(function (i) { return i.kind === "move_in"; })[0];
      $("#advance").textContent = moveIn && moveIn.status === "paid" && home ? DM.money(moveIn.amount - home.rent) : DM.money(0);
      $("#late").textContent = paid.filter(function (i) { return DM.localDate(i.paid_at) > i.due_date; }).length;
      $$(".receipt").forEach(function (a) {
        a.addEventListener("click", function (e) {
          e.preventDefault();
          var i = invoices.filter(function (x) { return String(x.id) === a.dataset.id; })[0];
          var M = METHOD_NAME, viaGateway = i.gateway === "sslcommerz";
          DM.modal("Receipt " + invNo(i),
            "<p><b>DormMate</b> · " + esc(i.listing_title) + '</p><p class="muted small">Paid by ' + esc(i.student_name || DM.user().name) + "</p>" +
            '<div style="background:#F7F6FC;border-radius:8px;padding:14px" class="stack-sm">' +
            '<div style="display:flex;justify-content:space-between"><span>For</span><b>' + esc(label(i)) + "</b></div>" +
            '<div style="display:flex;justify-content:space-between"><span>Amount</span><b>' + DM.money(i.amount) + "</b></div>" +
            '<div style="display:flex;justify-content:space-between"><span>Paid on</span><b>' + day(i.paid_at) + "</b></div>" +
            '<div style="display:flex;justify-content:space-between"><span>Method</span><b>' + esc(M[i.method] || i.method) + (viaGateway ? " · SSLCommerz" : "") + "</b></div>" +
            '<div style="display:flex;justify-content:space-between"><span>Transaction ID</span><b>' + esc(i.txn_id) + "</b></div></div>" +
            '<p class="small muted">' + (viaGateway ? "Paid through SSLCommerz. Keep this transaction ID if you need to contact your owner." : "Test payment: no real money was taken.") + "</p>",
            [{ label: "Close" }, { label: "Print / save as PDF", cls: "btn-primary", onClick: function () { window.print(); } }]);
        });
      });
    }

    // Real payment: hand over to SSLCommerz's secure checkout page
    function payWithGateway(due) {
      DM.modal("Pay " + DM.money(due.amount),
        "<p>You’ll go to <b>SSLCommerz</b>’s secure payment page to pay with bKash, Nagad, Rocket or a card, then come back here.</p>" +
        '<div style="background:#F7F6FC;border-radius:8px;padding:14px" class="stack-sm">' +
        '<div style="display:flex;justify-content:space-between"><span>For</span><b>' + esc(label(due)) + "</b></div>" +
        '<div style="display:flex;justify-content:space-between"><span>Place</span><b>' + esc(due.listing_title) + "</b></div>" +
        '<div style="display:flex;justify-content:space-between"><span>Amount</span><b>' + DM.money(due.amount) + "</b></div></div>" +
        '<p class="small muted">DormMate never sees your card or wallet PIN.</p>' +
        '<p class="error-text hidden" id="payError"></p>',
        [{ label: "Cancel" }, { label: "Continue to SSLCommerz", cls: "btn-primary", onClick: function (close, el) {
          var btn = el.querySelector(".btn-primary");
          if (btn) { btn.disabled = true; btn.textContent = "Opening SSLCommerz…"; }
          DM.api.startCheckout(due.id).then(function (url) { window.location.href = url; })
            .catch(function (e) {
              if (btn) { btn.disabled = false; btn.textContent = "Continue to SSLCommerz"; }
              $("#payError", el).textContent = e.message; $("#payError", el).classList.remove("hidden");
            });
          return false;
        } }]);
    }

    // Coming back from SSLCommerz: payments.html?pay=paid|failed|cancelled|already_paid
    function showReturn() {
      var q = new URLSearchParams(location.search), r = q.get("pay");
      if (!r) return;
      history.replaceState(null, "", location.pathname);
      var msg = {
        paid: ["ok", "Payment successful", "SSLCommerz confirmed your payment. Your receipt is below."],
        already_paid: ["ok", "Already paid", "This invoice was already paid, so nothing more was charged for it. If money left your account twice, contact your owner with the SSLCommerz transaction ID."],
        cancelled: ["warn", "Payment cancelled", "You cancelled on the SSLCommerz page. Nothing was charged. You can try again any time."],
        failed: ["warn", "Payment didn’t go through", "SSLCommerz couldn’t confirm the payment, so your invoice is still due. If money was taken, it will be refunded by your bank or wallet; otherwise try again."]
      }[r] || ["warn", "Payment status unknown", "Check your invoice below."];
      var box = document.createElement("div");
      box.className = "card status-banner";
      box.id = "payResult";
      box.style.cssText = "display:flex;gap:12px;align-items:flex-start;border-left:4px solid " + (msg[0] === "ok" ? "#2E9E5B" : "#D9822B");
      box.innerHTML = '<div style="flex:1"><p style="font-weight:600">' + esc(msg[1]) + '</p><p class="small muted" style="margin-top:4px">' + esc(msg[2]) + "</p></div>" +
        '<button type="button" aria-label="Close" style="background:none;border:0;font-size:18px;cursor:pointer;color:inherit">✕</button>';
      box.querySelector("button").addEventListener("click", function () { box.remove(); });
      var row = $("#dueCard").parentNode;
      row.parentNode.insertBefore(box, row);
      if (r === "paid") DM.toast("Payment successful. Your receipt is ready.");
    }

    function pay(due) {
      if (DM.api.gatewayOn()) return payWithGateway(due);
      var method = "bkash";
      var m = DM.modal("Pay " + DM.money(due.amount),
        '<p class="muted small">Test payment: no real money is taken. Real bKash / card payments come through SSLCommerz.</p>' +
        '<div class="toggles" id="methods">' + METHODS.map(function (x, i) {
          return '<button class="toggle' + (i === 0 ? " on" : "") + '" type="button" data-v="' + x[0] + '">' + x[1] + "</button>";
        }).join("") + "</div>" +
        '<div class="field"><label for="payPhone" id="payLabel">Account number</label><input class="input" id="payPhone" placeholder="01XXXXXXXXX" inputmode="numeric"></div>' +
        '<p class="error-text hidden" id="payError"></p>',
        [{ label: "Cancel" }, { label: "Confirm payment", cls: "btn-primary", onClick: function (close, el) {
          var v = $("#payPhone", el).value.replace(/\s|-/g, "");
          var ok = method === "card" ? /^\d{12,19}$/.test(v) : /^01\d{9}$/.test(v);
          if (!ok) { $("#payError", el).textContent = method === "card" ? "Enter the card number (test: any 16 digits)." : "Enter an 11-digit number starting with 01."; $("#payError", el).classList.remove("hidden"); return false; }
          DM.api.payInvoice(due.id, method).then(function () {
            close(); DM.toast("Payment successful. Your receipt is ready."); load();
          }).catch(function (e) { $("#payError", el).textContent = e.message; $("#payError", el).classList.remove("hidden"); });
          return false;
        } }]);
      $$("#methods .toggle", m.el).forEach(function (b) {
        b.addEventListener("click", function () {
          method = b.dataset.v;
          $$("#methods .toggle", m.el).forEach(function (x) { x.classList.toggle("on", x === b); });
          $("#payLabel", m.el).textContent = method === "card" ? "Card number" : "Account number";
          $("#payPhone", m.el).placeholder = method === "card" ? "4111 1111 1111 1111" : "01XXXXXXXXX";
        });
      });
    }

    // Mess expenses, split equally between the people who live there
    function renderExpenses() {
      if (!home) {
        $("#expenses").innerHTML = '<p class="small muted">Shared bazar and bills show up here once you live in a place.</p>';
        $("#balances").innerHTML = ""; $("#addExpense").disabled = true; $("#settle").disabled = true;
        return;
      }
      $("#expNote").textContent = "Bazar and bills, split equally between " + mates.length + (mates.length === 1 ? " person" : " flatmates");
      var me = DM.profile.id;
      function name(id) { var x = mates.filter(function (m) { return m.student_id === id; })[0]; return id === me ? "You" : x ? x.first_name : "Flatmate"; }
      $("#expenses").innerHTML = expenses.length ? expenses.map(function (e) {
        return '<div style="display:flex;justify-content:space-between;font-size:14px"><span>' + esc(e.what) + " · " + esc(name(e.paid_by)) + " paid</span><span>" + DM.money(e.amount) + "</span></div>";
      }).join("") : '<p class="small muted">Nothing added since the last settle-up.</p>';
      var total = expenses.reduce(function (s, e) { return s + e.amount; }, 0), share = mates.length ? total / mates.length : 0;
      var bal = {};
      mates.forEach(function (m) { bal[m.student_id] = -share; });
      expenses.forEach(function (e) { if (bal[e.paid_by] != null) bal[e.paid_by] += e.amount; });
      var mine = Math.round(bal[me] || 0), line;
      if (mine < 0) {
        var creditor = Object.keys(bal).filter(function (k) { return k !== me; }).sort(function (a, b) { return bal[b] - bal[a]; })[0];
        line = '<p style="font-weight:600" class="text-warn">You owe ' + esc(name(creditor)) + " " + DM.money(-mine) + "</p>";
      } else if (mine > 0) line = '<p style="font-weight:600" class="text-ok">Your flatmates owe you ' + DM.money(mine) + "</p>";
      else line = '<p style="font-weight:600" class="text-ok">You’re all settled up</p>';
      $("#balances").innerHTML = line + '<p class="small" style="color:#6B2A0C">Total: ' + DM.money(total) + " · " + DM.money(Math.round(share)) + " each</p>";
    }

    $("#addExpense").addEventListener("click", function () {
      DM.modal("Add a shared expense",
        '<div class="field"><label for="exWhat">What was it?</label><input class="input" id="exWhat" maxlength="60" placeholder="e.g. Bazar, electricity"></div>' +
        '<div class="form-grid two"><div class="field"><label for="exAmt">Amount (৳)</label><input class="input" id="exAmt" type="number" min="1"></div>' +
        '<div class="field"><label for="exWho">Paid by</label><select class="select" id="exWho">' +
        mates.map(function (m) { return '<option value="' + m.student_id + '"' + (m.student_id === DM.profile.id ? " selected" : "") + ">" + esc(m.student_id === DM.profile.id ? "You" : m.first_name) + "</option>"; }).join("") +
        "</select></div></div>",
        [{ label: "Cancel" }, { label: "Add", cls: "btn-primary", onClick: function (close, el) {
          var what = $("#exWhat", el).value.trim(), amt = Math.round(Number($("#exAmt", el).value));
          if (!what || !(amt > 0)) { DM.toast("Please add a name and an amount."); return false; }
          DM.api.addExpense(home.listing_id, $("#exWho", el).value, what, amt)
            .then(function () { close(); DM.toast("Expense added"); loadExpenses(); })
            .catch(function (e) { DM.toast(e.message); });
          return false;
        } }]);
    });
    $("#settle").addEventListener("click", function () {
      if (!expenses.length) return DM.toast("Nothing to settle");
      DM.api.settleExpenses(home.listing_id).then(function () { DM.toast("Settled. Starting a fresh list."); loadExpenses(); })
        .catch(function (e) { DM.toast(e.message); });
    });

    function loadExpenses() {
      return Promise.all([DM.api.flatmatesList(), DM.api.expenses(home.listing_id)])
        .then(function (r) { mates = r[0] || []; expenses = r[1]; renderExpenses(); });
    }
    function load() {
      return DM.api.ensureInvoices()
        .then(function () { return Promise.all([DM.api.myInvoices(), DM.api.houseRent()]); })
        .then(function (r) { invoices = r[0]; renderDue(); renderHistory(); renderSplit(r[1]); });
    }

    $("#history").innerHTML = '<tr><td colspan="5" class="loading">Loading…</td></tr>';
    showReturn();
    DM.ready.then(function () { return DM.api.myTenancy(); }).then(function (t) {
      home = t;
      $(".page-sub").textContent = home ? (home.listing && home.listing.title) + " · " + DM.money(home.rent) + " a month" : "No tenancy yet";
      var jobs = [load()];
      if (home) jobs.push(loadExpenses()); else renderExpenses();
      return Promise.all(jobs);
    }).catch(function (e) { $("#dueCard").innerHTML = '<p class="error-text">' + esc(e.message) + "</p>"; });
  });
})();
