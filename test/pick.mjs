// Pulls named top-level declarations out of index.html's script so the
// page's real logic can be tested in Node without a browser. A declaration
// runs until the next line that starts a new top-level one.
import { readFileSync } from "node:fs";
import vm from "node:vm";
export function pick(file, names, globals = {}) {
  const src = readFileSync(file, "utf8").split("<script>").pop().split("</script>")[0].split("\n");
  const starts = /^(async function|function|const|let|class|\/\*|\/\/|[a-zA-Z_$][\w$]*\s*\()/;
  const parts = names.map(name => {
    const i = src.findIndex(l => new RegExp(`^(async function|function|const|let)\\s+${name.replace("$", "\\$")}\\b`).test(l));
    if (i < 0) throw new Error("not found: " + name);
    let j = i + 1;
    while (j < src.length && !starts.test(src[j])) j++;
    return src.slice(i, j).join("\n").replace(/^(const|let)\s/, "var ");
  });
  const ctx = vm.createContext(Object.assign({ console }, globals));
  vm.runInContext(parts.join("\n"), ctx);
  return ctx;
}
