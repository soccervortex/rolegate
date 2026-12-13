import express from "express";
import type Stripe from "stripe";
import { Store } from "./store";

export interface RoleActions {
  grant(discordId: string, roleId: string, guildId?: string): Promise<void>;
  revoke(discordId: string, roleId: string, guildId?: string): Promise<void>;
}

/** Verwerkt een Stripe-event. Geeft true terug als het event iets deed. */
export async function handleEvent(event: Stripe.Event, store: Store, roles: RoleActions): Promise<boolean> {
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object as Stripe.Checkout.Session;
      const discordId = s.metadata?.discordId;
      const planId = s.metadata?.planId;
      const customerId = typeof s.customer === "string" ? s.customer : s.customer?.id;
      const plan = planId ? store.getPlan(planId) : undefined;
      if (!discordId || !customerId || !plan) {
        // Metadata missing, or a planId that is not one of ours: this event
        // did not come from one of our own Checkout sessions. A webhook
        // endpoint or key shared with another Stripe account would look
        // exactly like this -- silently nothing, forever -- so it is worth
        // shouting about instead of just returning false.
        console.warn(
          "RoleGate webhook: checkout.session.completed genegeerd (sessie %s, metadata planId=%s discordId=%s) " +
            "-- geen van onze eigen plannen. Check of deze webhook of sleutel ook voor een ander account draait.",
          s.id, planId ?? "(geen)", discordId ?? "(geen)",
        );
        return false;
      }
      const sub = typeof s.subscription === "string" ? s.subscription : s.subscription?.id;
      store.upsertMember({ discordId, customerId, planId: plan.id, subscriptionId: sub });
      await roles.grant(discordId, plan.discordRoleId, plan.guildId);
      return true;
    }
    case "invoice.payment_failed":
    case "customer.subscription.deleted": {
      const o = event.data.object as Stripe.Invoice | Stripe.Subscription;
      const customerId = typeof o.customer === "string" ? o.customer : o.customer?.id;
      if (!customerId) return false;
      let members = store.byCustomer(customerId);
      if (event.type === "customer.subscription.deleted") {
        members = members.filter((m) => !m.subscriptionId || m.subscriptionId === o.id);
      }
      for (const m of members) {
        const plan = store.getPlan(m.planId);
        if (plan) await roles.revoke(m.discordId, plan.discordRoleId, plan.guildId);
        store.removeMember(m);
      }
      return members.length > 0;
    }
    default:
      return false;
  }
}

export function createApp(stripe: Stripe, secret: string, store: Store, roles: RoleActions) {
  const app = express();
  app.get("/health", (_req, res) => res.send("ok"));
  // Let op: raw body is nodig voor de signatuurcontrole.
  app.post("/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"] as string, secret);
    } catch {
      res.status(400).send("Invalid signature");
      return;
    }
    try {
      await handleEvent(event, store, roles);
      res.json({ received: true });
    } catch (e) {
      console.error("Webhook-fout", e);
      res.status(500).send("Fout");
    }
  });
  return app;
}
