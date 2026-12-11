import test from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { Store } from "../src/store";
import { handleEvent, createApp } from "../src/webhook";

const plan = { id: "p1", name: "VIP", priceCents: 500, discordRoleId: "role1", stripePriceId: "price_1" };

function setup() {
  const store = new Store();
  store.addPlan(plan);
  const calls: string[] = [];
  const roles = {
    grant: async (u: string, r: string) => { calls.push(`grant:${u}:${r}`); },
    revoke: async (u: string, r: string) => { calls.push(`revoke:${u}:${r}`); },
  };
  return { store, calls, roles };
}
const ev = (type: string, object: unknown) => ({ type, data: { object } }) as unknown as Stripe.Event;

test("checkout.session.completed geeft rol, betaling mislukt trekt in", async () => {
  const { store, calls, roles } = setup();
  await handleEvent(ev("checkout.session.completed", {
    customer: "cus_1", subscription: "sub_1", metadata: { discordId: "u1", planId: "p1" },
  }), store, roles);
  assert.deepEqual(calls, ["grant:u1:role1"]);
  await handleEvent(ev("invoice.payment_failed", { customer: "cus_1" }), store, roles);
  assert.deepEqual(calls, ["grant:u1:role1", "revoke:u1:role1"]);
  assert.equal(store.byCustomer("cus_1").length, 0);
});

test("customer.subscription.deleted trekt rol in", async () => {
  const { store, calls, roles } = setup();
  await handleEvent(ev("checkout.session.completed", {
    customer: "cus_2", subscription: "sub_2", metadata: { discordId: "u2", planId: "p1" },
  }), store, roles);
  await handleEvent(ev("customer.subscription.deleted", { id: "sub_2", customer: "cus_2" }), store, roles);
  assert.equal(calls[1], "revoke:u2:role1");
});

test("webhook weigert ongeldige signatuur", async () => {
  const { store, roles } = setup();
  const app = createApp(new Stripe("sk_test_x"), "whsec_test", store, roles);
  const server = app.listen(0);
  const port = (server.address() as { port: number }).port;
  const r = await fetch(`http://127.0.0.1:${port}/stripe/webhook`, {
    method: "POST", headers: { "content-type": "application/json", "stripe-signature": "bad" }, body: "{}",
  });
  server.close();
  assert.equal(r.status, 400);
});

test("rol wordt uitgedeeld in de server van het plan", async () => {
  const store = new Store();
  store.addPlan({ ...plan, id: "p2", guildId: "g42" });
  const calls: string[] = [];
  const roles = {
    grant: async (u: string, r: string, g?: string) => { calls.push(`grant:${u}:${r}:${g}`); },
    revoke: async () => {},
  };
  await handleEvent(ev("checkout.session.completed", {
    customer: "cus_3", subscription: "sub_3", metadata: { discordId: "u3", planId: "p2" },
  }), store, roles);
  assert.deepEqual(calls, ["grant:u3:role1:g42"]);
});

test("bot heeft geen vaste guild-ID nodig", async () => {
  const { createBot } = await import("../src/bot");
  const bot = createBot({ token: "x", clientId: "c", stripe: new Stripe("sk_test_x"), store: new Store() });
  assert.ok(bot.roles);
  bot.client.destroy();
});
