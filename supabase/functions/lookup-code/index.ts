// lookup-code: a barcode → a product name from UPCitemdb's free lookup
// (about 100 a day, no key), for barcodes Open Food Facts doesn't have.
// UPCitemdb doesn't answer pages on other sites, so this passes the lookup
// on. No AI and no tokens: it only fetches and trims. Called by the Cookbook
// with the user's Supabase sign-in (the function gateway checks it).
const cors = {
  "Access-Control-Allow-Origin": "https://noremac07h.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let code = "";
  try { code = String((await req.json()).code || "").replace(/\D/g, ""); } catch { /* bad body */ }
  if (code.length < 8 || code.length > 14) return json({ found: false, error: "bad code" }, 400);
  try {
    const r = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`, { headers: { Accept: "application/json" } });
    if (r.status === 429) return json({ found: false, limited: true });
    const d = await r.json();
    const it = (d.items || [])[0];
    if (!it || !it.title) return json({ found: false });
    return json({ found: true, source: "UPCitemdb", title: String(it.title).slice(0, 200), brand: String(it.brand || "").slice(0, 80),
                  size: String(it.size || "").slice(0, 40), category: String(it.category || "").slice(0, 120) });
  } catch {
    return json({ found: false, offline: true });
  }
});
