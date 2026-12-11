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

/** Haalt de Stripe-prijs van een rol op, of maakt hem aan als hij nog niet bestaat. */
export async function ensurePlanPrice(stripe: Stripe, store: Store, plan: Plan) {
  if (plan.stripePriceId) return plan.stripePriceId;
  const id = await createPlanPrice(stripe, plan.name, plan.priceCents);
  store.setPlanPrice(plan.id, id);
  plan.stripePriceId = id;
  return id;
}

export function feePercent(): number {
  const n = Number(process.env.PLATFORM_FEE_PERCENT ?? 10);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : 10;
}

/** Maakt een abonnements-Checkout. Met een Connect-account (destination) gaat de application fee naar het platform. */
export async function createCheckoutUrl(stripe: Stripe, plan: Plan, discordId: string, connectedAccountId?: string) {
  if (!plan.stripePriceId) throw new Error("Rol heeft nog geen Stripe-prijs");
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
