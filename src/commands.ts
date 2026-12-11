import { randomUUID } from "crypto";
import { Store } from "./store";

export const euro = (cents: number) => `EUR ${(cents / 100).toFixed(2)}`;

export function makeRole(store: Store, guildId: string, name: string, price: number, roleId: string, ownerDiscordId?: string): string {
  const cents = Math.round(price * 100);
  if (!name.trim() || !(cents >= 50)) return "Ongeldige naam of prijs (minimaal EUR 0,50).";
  if (store.plansForGuild(guildId).some((p) => p.name.toLowerCase() === name.trim().toLowerCase()))
    return `Er bestaat al een betaalde rol met de naam "${name}".`;
  store.addPlan({ id: randomUUID(), guildId, name: name.trim(), priceCents: cents, discordRoleId: roleId, ownerDiscordId });
  return `Betaalde rol "${name.trim()}" aangemaakt: ${euro(cents)} per maand.`;
}

export function listRoles(store: Store, guildId: string): string {
  const plans = store.plansForGuild(guildId);
  if (!plans.length) return "Er zijn nog geen betaalde rollen.";
  return plans.map((p) => `- **${p.name}**: ${euro(p.priceCents)} per maand (<@&${p.discordRoleId}>)`).join("\n");
}

export function choosePlan(store: Store, guildId: string, userId: string, planName: string) {
  const plan = store.plansForGuild(guildId).find((p) => p.name.toLowerCase() === planName.trim().toLowerCase());
  if (plan) store.setChoice({ discordId: userId, guildId, planId: plan.id, at: Date.now() });
  return plan;
}

export function roleStatus(store: Store, guildId: string, userId: string): string {
  const active = store.membersOf(userId).map((m) => store.getPlan(m.planId))
    .filter((p) => p && (!p.guildId || p.guildId === guildId));
  if (active.length) return `Je actieve betaalde rol(len): ${active.map((p) => p!.name).join(", ")}.`;
  const c = store.getChoice(userId, guildId);
  const plan = c && store.getPlan(c.planId);
  if (plan) return `Je hebt "${plan.name}" gekozen, maar nog niet betaald.`;
  return "Je hebt geen betaalde rol en nog geen keuze gemaakt.";
}
