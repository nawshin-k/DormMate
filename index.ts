// DormMate ChatBot: Supabase Edge Function that asks Google Gemini.
// The Gemini key stays here on the server (as a secret), never in the website.
// Deploy: see supabase/functions/README.md
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const ROLE_HELP: Record<string, string> = {
  student: "The user is a STUDENT. They can search rooms near their university or in an area, save listings, request visits, book seats, see their move-in and monthly rent invoices, pay rent (test mode), split mess expenses with flatmates, raise complaints to their owner, find roommates by area/gender/budget/lifestyle, and message owners or roommate matches.",
  owner: "The user is a PROPERTY OWNER. They add listings (5 steps: basics, location pin on the map, rooms and rent, photos, review), wait for an admin to approve, accept or decline visit and booking requests, confirm listings are still available, see rent collected and pending, update tenants' complaints, and message students.",
  admin: "The user is an ADMIN. They check new listings (photos, ownership proof, rent compared with the area average, owner's phone) and approve or reject them with a reason, and handle reports by removing a listing, asking the owner, or dismissing.",
  guest: "The user is NOT LOGGED IN. Help them understand DormMate, sign up (Gmail address; students or property owners; admins are created by the team) and log in.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { message, role } = await req.json();
    const text = String(message ?? "").trim().slice(0, 500);
    if (!text) return json({ error: "Empty message" }, 400);
    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) return json({ error: "GEMINI_API_KEY is not set" }, 500);
    const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash";

    const system = [
      "You are the DormMate ChatBot, a friendly helper inside DormMate, a student housing and roommate website in Bangladesh.",
      "Answer in short, plain sentences (under 120 words). Reply in Bangla if the user writes in Bangla, otherwise English. Money is in taka (৳).",
      ROLE_HELP[role as string] ?? ROLE_HELP.guest,
      "You cannot see the user's account, listings or payments: for those, tell them which DormMate page to open.",
      "Safety: tell students never to pay an advance before visiting, to prefer listings with the Verified badge, and to use 'Report this listing' if something looks wrong.",
      "If asked about something unrelated to housing or DormMate, answer briefly and steer back.",
    ].join("\n");

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: { maxOutputTokens: 400, temperature: 0.4 },
      }),
    });
    const data = await r.json();
    if (!r.ok) return json({ error: data?.error?.message ?? "Gemini request failed" }, 502);
    const reply = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
    return json({ reply: reply || "Sorry, I couldn't answer that. Try asking another way." });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
