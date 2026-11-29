# Plate

Food tracker, hosted on GitHub Pages. The log, saved foods and targets live
in the same private Supabase store as the Habit Tracker and Cookbook
(`food/log/YYYY-MM`, `food/foods`, `food/settings`, `food/drinks`), behind the same login.
Basic foods are the USDA's SR Legacy data (`foods.json`, per 100 g);
branded foods and barcodes come from Open Food Facts. No AI calls.

Drinks are log entries too (`kind: "drink"`, `meal: "drink"`, `ml`, `drink` type), so
pop, milk and juice count their calories; water counts only toward the fluid
goal (`fluidGoal` in `food/settings`). One-tap presets live in `food/drinks`.
Atticus logs drinks and edits presets (`drink_log`, `drink_presets`); its copy
of the drink table is in `ToolExecutor+Plate.swift`.
