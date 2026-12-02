// node test/run.mjs: checks Plate's burn projection and recipe builder.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { pick } from "./pick.mjs";
const page = fileURLToPath(new URL("../index.html", import.meta.url));
let failed = 0;
const t = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n     ", e.message); } };

const settings = { weightKg: 78, heightCm: 175, age: 25, activity: 1.55 };
const b = pick(page, ["r1", "fmt", "bmrFallback", "burnFor"], { settings, health: null, today: () => "2026-11-28" });
const full = (date, basal, active) => ({ date, basal, active, total: basal + active, today: false, partial: false });

t("no watch data: estimate from height, weight and age", () => {
  b.health = null;
  assert.equal(Math.round(b.burnFor("2026-11-28").burn), Math.round((10 * 78 + 6.25 * 175 - 5 * 25 + 5) * 1.55));
});
t("today is projected like Garmin: a day's resting + active so far", () => {
  b.health = { energy: [full("2026-11-26", 1840, 100), full("2026-11-27", 1860, 900), { date: "2026-11-28", basal: 900, active: 400, total: 1300, today: true }] };
  const r = b.burnFor("2026-11-28");
  assert.equal(Math.round(r.burn), 1850 + 400);
  assert.ok(r.live);
});
t("past days use what the watch recorded", () => {
  assert.equal(b.burnFor("2026-11-27").burn, 2760);
});

const k = pick(page, ["r1", "KEYS", "uid", "buildTotals", "builtFood"]);
t("a built recipe is per 100 g with a one-portion serving", () => {
  const f = k.builtFood({ id: null, name: "Bowls", servings: 2, items: [
    { name: "Chicken", g: 400, per100: { kcal: 150, p: 25, c: 0, f: 5, fib: 0 } },
    { name: "Rice", g: 200, per100: { kcal: 130, p: 2.5, c: 28, f: 0.3, fib: 0.4 } }] });
  assert.equal(f.serving.g, 300);
  assert.equal(Math.round(f.per100.kcal * 3), (600 + 260) / 2);   // one portion = 300 g = half of 860 kcal
  assert.equal(k.builtFood({ name: "", servings: 1, items: [] }), null);
});

const ph = pick(page, ["searchUSDA", "MICROS", "photoItem"], { USDA: [
  { id: "usda-1", name: "Rice, white, long-grain, cooked", lc: "rice, white, long-grain, cooked", per100: { kcal: 130, p: 2.7, c: 28, f: 0.3, fib: 0.4 } },
  { id: "usda-2", name: "Chicken, breast, meat only, roasted", lc: "chicken, breast, meat only, roasted", per100: { kcal: 165, p: 31, c: 0, f: 3.6, fib: 0 } }] });
t("photo items take USDA nutrition when the match agrees with Claude's guess", () => {
  const r = ph.photoItem({ name: "Rice", grams: 200, usda: "rice white cooked", kcal: 280 });
  assert.equal(Math.round(r.kcal), 260); assert.equal(r.src, "Rice, white, long-grain, cooked");
});
t("search words are dropped from the end until something matches", () => {
  const r = ph.photoItem({ name: "Chicken", grams: 150, usda: "chicken breast grilled peri", kcal: 260 });
  assert.equal(r.src, "Chicken, breast, meat only, roasted");
});
t("a match far from Claude's guess keeps the guess", () => {
  const r = ph.photoItem({ name: "Rice pudding", grams: 200, usda: "rice", kcal: 700 });
  assert.equal(r.src, null); assert.equal(r.kcal, 700);
});

t("a barcode named in the Cookbook pantry is known here, shop-packed meat by its product digits", () => {
  const pantry = { items: [], codes: { "2123456": { name: "Chicken thighs", nut: { kcal: 177, p: 18, f: 11.5, serving_g: 150 } }, "5000000000001": { name: "Mystery jar" } } };
  const c = pick(page, ["barcodeKey", "pantryCodeFood"], { pantry });
  const f = c.pantryCodeFood("2123456012347");
  assert.equal(f.name, "Chicken thighs"); assert.equal(f.per100.kcal, 177); assert.equal(f.portions[0][1], 150);
  assert.equal(c.pantryCodeFood("5000000000001").noNut, true);
  assert.equal(c.pantryCodeFood("5099999999999"), null);
});

const dk = pick(page, ["r1", "KEYS", "uid", "DRINKS", "OZ", "drinkType", "isDrink", "ozOf", "vol", "drinkEntry", "fluids"]);
t("water is volume only: no calories", () => {
  const e = dk.drinkEntry("water", 710, "Owala bottle");
  assert.equal(e.kind, "drink"); assert.equal(e.meal, "drink"); assert.equal(e.ml, 710); assert.equal(e.amount, "Owala bottle");
  assert.equal(e.kcal, 0); assert.equal(e.c, 0); assert.equal(e.m, undefined);
});
t("a can of pop counts its calories and sugar", () => {
  const e = dk.drinkEntry("pop", 330);
  assert.equal(e.kcal, Math.round(42 * 3.3)); assert.equal(e.c, 35); assert.equal(e.m.sug, 35);
});
t("an unknown drink type is Other, with no calories", () => {
  const e = dk.drinkEntry("kombucha", 200);
  assert.equal(e.drink, "other"); assert.equal(e.kcal, 0);
});
t("fluids add up by type and ignore food", () => {
  const list = [dk.drinkEntry("water", 710), dk.drinkEntry("water", 250), dk.drinkEntry("pop", 330), { kind: "usda", grams: 200, kcal: 300 }];
  const f = dk.fluids(list);
  assert.equal(f.ml, 1290); assert.equal(f.by.water, 960); assert.equal(f.by.pop, 330);
});
t("24 oz is about 710 ml, and volumes read in ml or L", () => {
  assert.equal(Math.round(24 * dk.OZ), 710); assert.equal(dk.ozOf(710), 24);
  assert.equal(dk.vol(330), "330 ml"); assert.equal(dk.vol(1290), "1.29 L");
});

const um = pick(page, ["iso", "addDays", "KEYS", "r1", "isDrink", "usualMeal"], { logsByDay: {}, fridge: () => [] });
t("the usual meal: 3 like days makes a guess; nothing once it's logged", () => {
  um.days = {}; um.dayEntries = d => um.days[d] || [];
  const oats = n => ({ id: "e" + n, meal: "breakfast", name: "Oats", ref: "oats", kcal: 300 });
  ["2026-11-30", "2026-12-01"].forEach((d, i) => um.days[d] = [oats(i)]);
  assert.equal(um.usualMeal("breakfast", "2026-12-02"), null);
  um.days["2026-11-27"] = [oats(9), oats(10)];
  assert.equal(um.usualMeal("breakfast", "2026-12-02").entries[0].name, "Oats");
  um.days["2026-12-02"] = [oats(5)];
  assert.equal(um.usualMeal("breakfast", "2026-12-02"), null);
});
const rr = pick(page, ["esc", "fmt", "batchKcal", "placeOf", "resRow"], { leftIn: () => 2, dayLabel: x => x });
t("cooked food with no nutrition shows instead of crashing the list", () => {
  assert.match(rr.resRow({ id: "b", name: "Gyoza", cooked: "2026-12-01", portions: 2, per: null }, "batch"), /needs nutrition/);
});

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
