import "dotenv/config";
import Stripe from "stripe";
import { Store } from "./store";
import { createBot } from "./bot";
import { createApp } from "./webhook";

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Omgevingsvariabele ${name} ontbreekt (zie .env.example)`);
  return v;
}

async function main() {
  const stripe = new Stripe(env("STRIPE_SECRET_KEY"));
  const store = new Store(process.env.DATA_FILE || "data/store.json");
  const bot = createBot({
    token: env("DISCORD_TOKEN"), clientId: env("DISCORD_CLIENT_ID"), stripe, store,
  });
  await bot.start();
  const port = Number(process.env.PORT) || 3000;
  createApp(stripe, env("STRIPE_WEBHOOK_SECRET"), store, bot.roles).listen(port, () =>
    console.log(`Webhook luistert op poort ${port}`));
}

main().catch((e) => { console.error(e); process.exit(1); });
