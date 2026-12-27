// DormMate · SSLCommerz payments (Supabase Edge Function named "sslcommerz")
//
// One function, four jobs:
//   POST {action:"start", invoice_id, return_url}   from the website (logged-in student)
//        → checks the invoice, opens an SSLCommerz checkout, returns its URL
//   POST ?step=success | fail | cancel              SSLCommerz sends the student's browser here
//        → confirms with SSLCommerz, then sends the student back to payments.html
//   POST ?step=ipn                                  SSLCommerz's server calls this directly
//        → confirms with SSLCommerz, marks the invoice paid (works even if the student closes the tab)
//
// An invoice is ONLY marked paid after SSLCommerz's validation API says the
// payment is VALID, for this exact transaction and amount. Nothing the browser
// sends is trusted on its own.
//
// Secrets (Edge Functions → Secrets):
//   SSLCZ_STORE_ID, SSLCZ_STORE_PASSWORD   from your SSLCommerz sandbox registration email
//   SSLCZ_IS_LIVE                          optional; "true" only with a real (live) store
//   SITE_URL                               optional; your website address(es), comma-separated,
//                                          e.g. http://127.0.0.1:5500,https://dormmate.netlify.app
// Supabase provides SUPABASE_URL and the server key by itself.
// IMPORTANT: turn OFF "Verify JWT" for this function (SSLCommerz can't send a login token).
// Deploy: see supabase/functions/README.md

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const env = (k: string) => (Deno.env.get(k) ?? "").trim();

const SUPABASE_URL = () => env("SUPABASE_URL").replace(/\/$/, "");
const GATEWAY = () => (env("SSLCZ_IS_LIVE") === "true" ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com");
const callback = (step: string) => `${SUPABASE_URL()}/functions/v1/sslcommerz?step=${step}`;

// The server key: new projects have SUPABASE_SECRET_KEYS, older ones SUPABASE_SERVICE_ROLE_KEY
function serverKey(): string {
  const raw = env("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const keys = JSON.parse(raw);
      const k = keys.default ?? Object.values(keys)[0];
      if (k) return String(k);
    } catch (_) { /* fall through */ }
  }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}
function serverHeaders(): Record<string, string> {
  const key = serverKey();
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) h.Authorization = `Bearer ${key}`; // old JWT-style key
  return h;
}

// Run a database function as the server
async function rpc(name: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL()}/rest/v1/rpc/${name}`, { method: "POST", headers: serverHeaders(), body: JSON.stringify(args) });
  const text = await r.text();
  let data: any = text;
  try { data = JSON.parse(text); } catch (_) { /* keep text */ }
  if (!r.ok) throw new Error(data?.message ?? text ?? `Database error ${r.status}`);
  return data;
}

// Who is calling? (from the student's login token)
async function currentUser(req: Request): Promise<{ id: string; email?: string } | null> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || token.startsWith("sb_") || token.split(".").length !== 3) return null; // not a login token
  const r = await fetch(`${SUPABASE_URL()}/auth/v1/user`, { headers: { apikey: serverKey(), Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const u = await r.json();
  return u?.id ? u : null;
}

function allowedReturn(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  const sites = env("SITE_URL").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  return !sites.length || sites.some((s) => url === s || url.startsWith(s + "/"));
}

// ---------- 1. Start a checkout ----------
async function start(req: Request) {
  const storeId = env("SSLCZ_STORE_ID"), storePass = env("SSLCZ_STORE_PASSWORD");
  if (!storeId || !storePass) return json({ error: "SSLCommerz is not set up yet (add SSLCZ_STORE_ID and SSLCZ_STORE_PASSWORD in Edge Functions → Secrets)." }, 500);
  const user = await currentUser(req);
  if (!user) return json({ error: "Please log in again." }, 401);

  const body = await req.json().catch(() => ({}));
  const invoiceId = Number(body.invoice_id);
  if (!Number.isInteger(invoiceId) || invoiceId <= 0) return json({ error: "Missing invoice." }, 400);
  const returnUrl = String(body.return_url ?? "").split("?")[0].split("#")[0];
  if (!allowedReturn(returnUrl)) return json({ error: "This website address isn't allowed to take payments (check SITE_URL)." }, 400);

  const tran = `DM${invoiceId}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
  let info: any;
  try {
    info = await rpc("gateway_start", { p_invoice: invoiceId, p_student: user.id, p_tran: tran, p_return: returnUrl });
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }

  const what = info.kind === "move_in" ? "Move-in payment" : "Monthly rent";
  const form = new URLSearchParams({
    store_id: storeId, store_passwd: storePass,
    total_amount: Number(info.amount).toFixed(2), currency: "BDT", tran_id: tran,
    success_url: callback("success"), fail_url: callback("fail"), cancel_url: callback("cancel"), ipn_url: callback("ipn"),
    cus_name: info.name || "DormMate student", cus_email: info.email || user.email || "student@gmail.com",
    cus_add1: "Dhaka", cus_city: "Dhaka", cus_postcode: "1000", cus_country: "Bangladesh",
    cus_phone: info.phone || "01700000000",
    shipping_method: "NO", num_of_item: "1",
    product_name: `${what} · ${info.listing_title ?? "DormMate"}`.slice(0, 250),
    product_category: "House rent", product_profile: "non-physical-goods",
    value_a: String(invoiceId),
  });

  let d: any = null;
  try {
    const r = await fetch(`${GATEWAY()}/gwprocess/v4/api.php`, { method: "POST", body: form });
    d = await r.json();
  } catch (_) { /* handled below */ }
  if (d?.status !== "SUCCESS" || !d?.GatewayPageURL) {
    await rpc("gateway_finish", { p_tran: tran, p_result: "failed" }).catch(() => {});
    return json({ error: "SSLCommerz couldn't start the payment" + (d?.failedreason ? `: ${d.failedreason}` : ".") }, 502);
  }
  return json({ url: d.GatewayPageURL, tran_id: tran });
}

// ---------- 2. Results from SSLCommerz ----------
async function confirmWithSslcommerz(valId: string, tran: string) {
  const q = new URLSearchParams({ val_id: valId, store_id: env("SSLCZ_STORE_ID"), store_passwd: env("SSLCZ_STORE_PASSWORD"), format: "json" });
  const r = await fetch(`${GATEWAY()}/validator/api/validationserverAPI.php?${q}`);
  const v = await r.json();
  const ok = (v?.status === "VALID" || v?.status === "VALIDATED") && v?.tran_id === tran && (v?.currency ?? "BDT") === "BDT";
  return ok ? v : null;
}

async function result(req: Request, step: string) {
  const form = await req.formData().catch(() => new FormData());
  const get = (k: string) => String(form.get(k) ?? "");
  const tran = get("tran_id"), valId = get("val_id"), status = get("status").toUpperCase();

  let out: { outcome: string; invoice_id?: number; return_url?: string } = { outcome: "failed" };
  if (tran) {
    try {
      if ((step === "success" || step === "ipn") && valId && (status === "VALID" || status === "VALIDATED")) {
        const v = await confirmWithSslcommerz(valId, tran);
        if (v) {
          out = await rpc("gateway_finish", { p_tran: tran, p_result: "paid", p_val_id: valId, p_amount: Number(v.amount),
                                              p_card_type: v.card_type ?? "", p_bank_tran: v.bank_tran_id ?? "" });
        } else {
          out = await rpc("gateway_finish", { p_tran: tran, p_result: "failed" });
        }
      } else {
        const r = step === "cancel" || status === "CANCELLED" ? "cancelled" : "failed";
        out = await rpc("gateway_finish", { p_tran: tran, p_result: r });
      }
    } catch (e) {
      console.error("sslcommerz", step, tran, (e as Error).message);
      // e.g. wrong amount: record the attempt as failed and still send the student back
      out = await rpc("gateway_finish", { p_tran: tran, p_result: "failed" }).catch(() => ({ outcome: "failed" }));
    }
  }

  if (step === "ipn") return new Response("OK", { status: 200 });
  if (out.return_url) {
    const to = `${out.return_url}?pay=${encodeURIComponent(out.outcome)}&inv=${out.invoice_id ?? ""}`;
    return new Response(null, { status: 303, headers: { Location: to } });
  }
  return page("We got the payment result. You can close this tab and go back to DormMate.");
}

function page(msg: string) {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>DormMate</title>
<body style="font-family:system-ui;padding:40px;text-align:center"><h2>DormMate</h2><p>${msg}</p></body>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const step = new URL(req.url).searchParams.get("step");
  try {
    if (step && ["success", "fail", "cancel", "ipn"].includes(step)) {
      if (req.method !== "POST") return page("Open DormMate's Rent & Payments page to see your payment.");
      return await result(req, step);
    }
    if (req.method === "POST") return await start(req);
    return json({ error: "Not found" }, 404);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
