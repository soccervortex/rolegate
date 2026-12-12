import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../src/store";
import { makeRole, listRoles, choosePlan, roleStatus } from "../src/commands";

test("role create, list, choose, status per server", () => {
  const s = new Store();
  assert.match(listRoles(s, "g1"), /no paid roles/);
  assert.match(makeRole(s, "g1", "VIP", 5, "r1"), /created/);
  assert.match(makeRole(s, "g1", "vip", 5, "r1"), /already exists/);
  assert.match(makeRole(s, "g1", "X", 0.1, "r2"), /Invalid/);
  assert.match(listRoles(s, "g1"), /VIP.*EUR 5\.00/);
  assert.match(listRoles(s, "g2"), /no paid roles/);
  assert.equal(choosePlan(s, "g1", "u1", "nope"), undefined);
  assert.match(roleStatus(s, "g1", "u1"), /no paid role/);
  assert.equal(choosePlan(s, "g1", "u1", "vip")?.name, "VIP");
  assert.match(roleStatus(s, "g1", "u1"), /VIP.*not paid yet/);
  const id = s.plans()[0].id;
  s.upsertMember({ discordId: "u1", customerId: "c", planId: id });
  assert.match(roleStatus(s, "g1", "u1"), /active.*VIP/);
});

import { ensurePlanPrice, createCheckoutUrl, createOnboardingUrl } from "../src/stripe";

test("checkout met Connect en onboarding (fake Stripe)", async () => {
  const s = new Store();
  makeRole(s, "g1", "VIP", 5, "r1", "owner");
  const plan = s.plans()[0];
  let sess: any;
  const fake: any = {
    products: { create: async () => ({ id: "prod_1" }) },
    prices: { create: async () => ({ id: "price_1" }) },
    checkout: { sessions: { create: async (a: any) => ((sess = a), { url: "https://x" }) } },
    accounts: { create: async () => ({ id: "acct_1" }) },
    accountLinks: { create: async () => ({ url: "https://onb" }) },
  };
  await ensurePlanPrice(fake, s, plan);
  assert.equal(s.getPlan(plan.id)?.stripePriceId, "price_1");
  await createCheckoutUrl(fake, plan, "u1", "acct_1");
  assert.deepEqual(sess.payment_method_types, ["ideal", "card"]);
  assert.equal(sess.subscription_data.transfer_data.destination, "acct_1");
  assert.equal(sess.subscription_data.application_fee_percent, 10);
  assert.equal(await createOnboardingUrl(fake, s, "owner"), "https://onb");
  assert.equal(s.getAccount("owner"), "acct_1");
});
