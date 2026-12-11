import test from "node:test";
import assert from "node:assert";
import { checkoutEmbed, successEmbed, errorEmbed } from "../src/embeds";

test("embeds", () => {
  const c = checkoutEmbed("Gold", "https://x.test/pay").toJSON();
  assert.ok(c.description!.includes("[Betaal nu](https://x.test/pay)"));
  assert.ok(c.title && c.footer && c.color);
  for (const e of [successEmbed("1"), errorEmbed()]) {
    const j = e.toJSON(); assert.ok(j.title && j.footer?.text);
    assert.ok(!JSON.stringify(j).includes("—"));
  }
});
