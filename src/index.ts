import "dotenv/config";
import Stripe from "stripe";
import { Store } from "./store";
import { createBot } from "./bot";
import { createApp } from "./webhook";
import { keyMode, warnIfCheckoutEventMissing } from "./stripe";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Environment variable ${name} is missing (see .env.example)`);
  return v;
}

async function main() {
  const store = new Store(process.env.DATA_FILE || "data/store.json");
  const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : undefined;
  const token = process.env.DISCORD_BOT_TOKEN || env("DISCORD_TOKEN");
  const bot = createBot({ token, clientId: env("DISCORD_CLIENT_ID"), store, stripe });
  await bot.start();
  if (stripe && process.env.STRIPE_WEBHOOK_SECRET) {
    // Never the key itself -- just which mode it runs in, so a key that
    // belongs to the wrong Stripe account is visible in the logs at a
    // glance instead of only showing up as "nothing happens".
    console.log(`Stripe-sleutel staat in ${keyMode(process.env.STRIPE_SECRET_KEY!)}-modus.`);
    void warnIfCheckoutEventMissing(stripe);
    const port = Number(process.env.PORT) || 3000;
    createApp(stripe, process.env.STRIPE_WEBHOOK_SECRET, store, bot.roles).listen(port, () =>
      console.log(`Webhook listening on port ${port}`));
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
