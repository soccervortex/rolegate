import Stripe from "stripe";
import { Plan } from "./store";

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

export async function createCheckoutUrl(stripe: Stripe, plan: Plan, discordId: string) {
  if (!plan.stripePriceId) throw new Error("Rol heeft nog geen Stripe-prijs");
  const metadata = { discordId, planId: plan.id };
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["ideal"],
    line_items: [{ price: plan.stripePriceId, quantity: 1 }],
    metadata,
    subscription_data: { metadata },
    success_url: "https://checkout.stripe.com/success",
    cancel_url: "https://checkout.stripe.com/cancel",
  });
  return session.url as string;
}
