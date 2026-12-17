import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isInternalMarketingHistoryPath,
  marketingBackTarget,
  marketingHistoryAfterBack,
  rememberMarketingHistory
} from "../lib/marketing/marketing-history";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const header = readFileSync(resolve(root, "components/marketing/marketing-header.tsx"), "utf8");
const css = readFileSync(resolve(root, "components/marketing/marketing-home.module.css"), "utf8");
const homepage = readFileSync(resolve(root, "components/marketing/conversion-home.tsx"), "utf8");

assert.equal(isInternalMarketingHistoryPath("/"), true);
assert.equal(isInternalMarketingHistoryPath("/marketing/meet"), true);
assert.equal(isInternalMarketingHistoryPath("/parents"), true);
assert.equal(isInternalMarketingHistoryPath("/story"), true);
assert.equal(isInternalMarketingHistoryPath("/babysitter"), true);
assert.equal(isInternalMarketingHistoryPath("/parent/search"), false);
assert.equal(isInternalMarketingHistoryPath("/register"), false);
assert.equal(isInternalMarketingHistoryPath("/login"), false);

assert.deepEqual(rememberMarketingHistory([], "/marketing/life"), ["/marketing/life"]);
assert.deepEqual(rememberMarketingHistory(["/marketing/life"], "/marketing/life"), ["/marketing/life"]);
assert.deepEqual(rememberMarketingHistory(["/"], "/marketing/trust"), ["/", "/marketing/trust"]);
assert.deepEqual(rememberMarketingHistory(["/marketing/meet"], "/parent/home"), ["/marketing/meet"]);

assert.equal(marketingBackTarget(["/marketing/meet", "/marketing/life"], "/marketing/life"), "history");
assert.equal(marketingBackTarget(["/", "/parents"], "/parents"), "history");
assert.equal(marketingBackTarget(["/marketing/preview"], "/marketing/preview"), "home");
assert.equal(marketingBackTarget([], "/marketing/sitters"), "home");
assert.deepEqual(marketingHistoryAfterBack(["/", "/marketing/meet"], "/marketing/meet"), ["/"]);

assert.match(header, /לדף הקודם/);
assert.match(header, /aria-label="חזרה לדף הבית"/);
assert.match(header, /title="חזרה לדף הבית"/);
assert.match(header, /href=\{homeHref\}/);
assert.match(header, /window\.history\.back\(\)/);
assert.match(header, /router\.push\(homeHref\)/);
assert.match(header, /ArrowLeft/);
assert.match(header, /contentLayout/);
assert.match(css, /\.contentHeaderNav/);
assert.match(css, /direction:\s*ltr/);
assert.doesNotMatch(homepage, /לדף הקודם/);
assert.doesNotMatch(homepage, /contentHeaderNav/);

console.log("marketing header nav: ok");
