import Stripe from "stripe";
import { Plan, Store } from "./store";

export async function createPlanPrice(stripe: Stripe, name: string, priceCents: number) {
  const product = await stripe.products.create({ name });
  const price = await stripe.prices.create({
    product: product.id,
    currency: "eur",
    unit_amount: priceCents,
    recurring: { interval: "month" },
  });
  return price.id;
}

/** Gets the Stripe price of a role, or creates it if it does not exist yet. */
export async function ensurePlanPrice(stripe: Stripe, store: Store, plan: Plan) {
  if (plan.stripePriceId) return plan.stripePriceId;
  const id = await createPlanPrice(stripe, plan.name, plan.priceCents);
  store.setPlanPrice(plan.id, id);
  plan.stripePriceId = id;
  return id;
}

/** "live", "test", or "onbekend" -- never the key itself, just what mode it runs in. */
export function keyMode(secretKey: string): "live" | "test" | "onbekend" {
  if (secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_")) return "live";
  if (secretKey.startsWith("sk_test_") || secretKey.startsWith("rk_test_")) return "test";
  return "onbekend";
}

/** Logs a warning if none of this key's webhook endpoints for `webhookPath`
 * listen for `checkout.session.completed` -- the one thing a paid role
 * depends on. Never throws: a webhook that cannot list its own endpoints
 * (a restricted key, a network hiccup) should not stop the bot starting. */
export async function warnIfCheckoutEventMissing(stripe: Stripe, webhookPath = "/stripe/webhook") {
  try {
    const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
    const relevant = endpoints.data.filter((e) => e.url.endsWith(webhookPath));
    if (relevant.length === 0) {
      console.warn(
        "RoleGate: geen Stripe-webhookendpoint gevonden dat op %s eindigt. " +
          "checkout.session.completed komt dan nooit aan en rollen worden nooit toegekend.",
        webhookPath,
      );
      return;
    }
    const covered = relevant.some((e) => e.enabled_events.includes("checkout.session.completed") || (e.enabled_events as unknown as string[]).includes("*"));
    if (!covered) {
      console.warn(
        "RoleGate: het Stripe-webhookendpoint voor %s luistert niet naar checkout.session.completed " +
          "(events: %s). Rollen worden daardoor nooit toegekend na een betaling.",
        webhookPath, relevant.flatMap((e) => e.enabled_events).join(", ") || "(geen)",
      );
    }
  } catch (e) {
    console.warn("RoleGate: kon webhookconfiguratie niet checken (%s). Dit is alleen een diagnose, geen fout.", (e as Error).message);
  }
}

export function feePercent(): number {
  const n = Number(process.env.PLATFORM_FEE_PERCENT ?? 10);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 10;
}

/** Maakt een abonnements-Checkout. Met een Connect-account (destination) gaat de application fee naar het platform. */
export async function createCheckoutUrl(stripe: Stripe, plan: Plan, discordId: string, connectedAccountId?: string) {
  if (!plan.stripePriceId) throw new Error("Role has no Stripe price yet");
  const metadata = { discordId, planId: plan.id };
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["ideal", "card"],
    line_items: [{ price: plan.stripePriceId, quantity: 1 }],
    metadata,
    subscription_data: {
      metadata,
      ...(connectedAccountId
        ? { application_fee_percent: feePercent(), transfer_data: { destination: connectedAccountId } }
        : {}),
    },
    success_url: process.env.CHECKOUT_SUCCESS_URL || "https://rolegate-stripe-webhook.stratahost.xyz/",
    cancel_url: process.env.CHECKOUT_CANCEL_URL || "https://rolegate-stripe-webhook.stratahost.xyz/",
  });
  return session.url as string;
}

/** Maakt (of hergebruikt) een Express-account voor een verkoper en geeft een onboarding-link terug. */
export async function createOnboardingUrl(stripe: Stripe, store: Store, discordId: string) {
  let accountId = store.getAccount(discordId);
  if (!accountId) {
    const acc = await stripe.accounts.create({
      type: "express",
      country: "NL",
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      metadata: { discordId },
    });
    accountId = acc.id;
    store.setAccount(discordId, accountId);
  }
  const base = process.env.CHECKOUT_SUCCESS_URL || "https://rolegate-stripe-webhook.stratahost.xyz/";
  const link = await stripe.accountLinks.create({
    account: accountId, type: "account_onboarding", refresh_url: base, return_url: base,
  });
  return link.url;
}
