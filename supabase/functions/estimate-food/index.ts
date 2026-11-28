// estimate-food: a photo of a plate → what's on it, with a weight per item,
// USDA search words, and a calorie guess. Plate takes the nutrition from its
// USDA table (the guess is only a check and a fallback). Called by Plate with the user's Supabase sign-in
// (the function gateway checks it), so only that account can use it and the
// Anthropic API key never reaches the page. The photo isn't stored.
import Anthropic from "npm:@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
const cors = {
  "Access-Control-Allow-Origin": "https://noremac07h.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const item = {
  type: "object",
  properties: {
    name: { type: "string" },
    grams: { type: "number" },
    usda: { type: "string" },
    kcal: { type: "number" },
  },
  required: ["name", "grams", "usda", "kcal"],
  additionalProperties: false,
};
const schema = {
  type: "object",
  properties: {
    items: { type: "array", items: item },
    note: { type: "string" },
  },
  required: ["items", "note"],
  additionalProperties: false,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let body: { image?: string; note?: string; place?: string };
  try { body = await req.json(); } catch { return json({ error: "Send a photo." }, 400); }
  const image = body.image ?? "";
  if (!image || image.length > 3_000_000) return json({ error: "Send one photo under about 2 MB." }, 400);
  const note = (body.note ?? "").slice(0, 300);
  const places: Record<string, string> = {
    restaurant: "It's from a restaurant: assume restaurant portions and the oil, butter and sauce restaurants use.",
    takeaway: "It's a takeaway: assume takeaway portions and frying oil.",
    homemade: "It's homemade by the person: assume plain home cooking with modest oil and normal portions.",
    someone: "Someone else cooked it at home: assume generous home cooking.",
  };
  const place = places[body.place ?? ""] ?? "";

  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
        { type: "text", text:
          "Estimate the food in this photo for a calorie tracker. List each separate food or drink as an item: a short " +
          "name, its likely weight in grams as served, usda: 2 to 4 plain words that would find it in the USDA food " +
          "list (e.g. \"chicken breast roasted\", \"rice white cooked\", \"french fries\", \"beer\"), and your calorie " +
          "estimate for that weight. List cooking oil, butter, dressings and sauces you can see or that a restaurant " +
          "would use as their own items (e.g. \"oil olive\", 10 g). Only what's on the plate or in the glass. If " +
          "there's no food, return no items. In note, one short sentence on what's least certain." +
          (place ? "\n" + place : "") +
          (note ? `\nThe person's own details, which win over what you see (cut, skin, sauce on the side, ` +
            `what they didn't eat, the dish's name): ${note}` : "") },
      ],
    }],
  });

  if (response.stop_reason === "refusal") return json({ error: "Couldn't estimate that photo." }, 422);
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") return json({ error: "No estimate came back." }, 502);
  try {
    return json(JSON.parse(text.text));
  } catch {
    return json({ error: "The estimate came back garbled; try again." }, 502);
  }
});
