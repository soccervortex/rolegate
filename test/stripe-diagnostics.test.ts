import test from "node:test";
import assert from "node:assert/strict";
import { keyMode, warnIfCheckoutEventMissing } from "../src/stripe";

test("keyMode reads the prefix, never the key", () => {
  assert.equal(keyMode("sk_live_abcdef"), "live");
  assert.equal(keyMode("rk_live_abcdef"), "live");
  assert.equal(keyMode("sk_test_abcdef"), "test");
  assert.equal(keyMode("rk_test_abcdef"), "test");
  assert.equal(keyMode("whatever"), "onbekend");
});

function fakeStripe(endpoints: { url: string; enabled_events: string[] }[]) {
  return { webhookEndpoints: { list: async () => ({ data: endpoints }) } } as any;
}

test("warns when no endpoint matches the webhook path", async () => {
  const warnings: unknown[][] = [];
  const spy = (...args: unknown[]) => warnings.push(args);
  const original = console.warn;
  console.warn = spy;
  try {
    await warnIfCheckoutEventMissing(fakeStripe([]), "/stripe/webhook");
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /geen Stripe-webhookendpoint/);
});

test("warns when the matching endpoint does not cover checkout.session.completed", async () => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args);
  try {
    await warnIfCheckoutEventMissing(
      fakeStripe([{ url: "https://x/stripe/webhook", enabled_events: ["invoice.payment_failed"] }]),
      "/stripe/webhook",
    );
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 1);
  assert.match(String(warnings[0][0]), /luistert niet naar checkout\.session\.completed/);
});

test("stays quiet when the endpoint already covers checkout.session.completed", async () => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args);
  try {
    await warnIfCheckoutEventMissing(
      fakeStripe([{ url: "https://x/stripe/webhook", enabled_events: ["checkout.session.completed"] }]),
      "/stripe/webhook",
    );
  } finally {
    console.warn = original;
  }
  assert.deepEqual(warnings, []);
});

test("a Stripe error while checking is a warning, not a crash", async () => {
  const warnings: unknown[][] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args);
  const broken = { webhookEndpoints: { list: async () => { throw new Error("nope"); } } } as any;
  try {
    await assert.doesNotReject(() => warnIfCheckoutEventMissing(broken));
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 1);
});
