import {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, PermissionFlagsBits,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags,
} from "discord.js";
import type Stripe from "stripe";
import { randomUUID } from "crypto";
import { Store } from "./store";
import { createCheckoutUrl, createPlanPrice } from "./stripe";
import type { RoleActions } from "./webhook";

export function createBot(opts: {
  token: string; clientId: string; stripe: Stripe; store: Store;
}) {
  const { token, clientId, stripe, store } = opts;
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  const commands = [
    new SlashCommandBuilder().setName("rol-maken").setDescription("Maak een betaalde rol aan")
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .addStringOption((o) => o.setName("naam").setDescription("Rolnaam").setRequired(true))
      .addNumberOption((o) => o.setName("prijs").setDescription("Prijs per maand in euro").setMinValue(0.5).setRequired(true))
      .addRoleOption((o) => o.setName("rol").setDescription("Discord-rol bij betaling").setRequired(true)),
    new SlashCommandBuilder().setName("rol-kiezen").setDescription("Toon de betaalde rollen"),
  ].map((c) => c.toJSON());

  async function findGuild(roleId: string, guildId?: string) {
    if (guildId) return client.guilds.fetch(guildId);
    // Oudere abonnementen zonder guildId: zoek de server waar de rol bestaat.
    for (const g of client.guilds.cache.values()) {
      if (g.roles.cache.has(roleId) || (await g.roles.fetch(roleId).catch(() => null))) return g;
    }
    throw new Error(`Geen server gevonden voor rol ${roleId}`);
  }

  const roles: RoleActions = {
    async grant(discordId, roleId, guildId) {
      const m = await (await findGuild(roleId, guildId)).members.fetch(discordId);
      await m.roles.add(roleId);
    },
    async revoke(discordId, roleId, guildId) {
      const m = await (await findGuild(roleId, guildId)).members.fetch(discordId);
      await m.roles.remove(roleId);
    },
  };

  async function start() {
    await new REST().setToken(token).put(Routes.applicationCommands(clientId), { body: commands });
    client.on("interactionCreate", async (i) => {
      try {
        if (i.isChatInputCommand() && i.commandName === "rol-maken") {
          if (!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await i.reply({ content: "Alleen beheerders.", flags: MessageFlags.Ephemeral });
            return;
          }
          await i.deferReply({ flags: MessageFlags.Ephemeral });
          const name = i.options.getString("naam", true);
          const cents = Math.round(i.options.getNumber("prijs", true) * 100);
          const role = i.options.getRole("rol", true);
          const stripePriceId = await createPlanPrice(stripe, name, cents);
          store.addPlan({ id: randomUUID(), guildId: i.guildId ?? undefined, name, priceCents: cents, discordRoleId: role.id, stripePriceId });
          await i.editReply(`Betaalde rol "${name}" aangemaakt: EUR ${(cents / 100).toFixed(2)} per maand.`);
        } else if (i.isChatInputCommand() && i.commandName === "rol-kiezen") {
          const plans = store.plans().filter((p) => !p.guildId || p.guildId === i.guildId).slice(0, 25);
          if (!plans.length) {
            await i.reply({ content: "Er zijn nog geen betaalde rollen.", flags: MessageFlags.Ephemeral });
            return;
          }
          const rows: ActionRowBuilder<ButtonBuilder>[] = [];
          for (let k = 0; k < plans.length; k += 5) {
            rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
              plans.slice(k, k + 5).map((p) => new ButtonBuilder().setCustomId(`kies:${p.id}`)
                .setLabel(`${p.name} (EUR ${(p.priceCents / 100).toFixed(2)}/mnd)`).setStyle(ButtonStyle.Primary)),
            ));
          }
          await i.reply({ content: "Kies een rol:", components: rows, flags: MessageFlags.Ephemeral });
        } else if (i.isButton() && i.customId.startsWith("kies:")) {
          const plan = store.getPlan(i.customId.slice(5));
          if (!plan) {
            await i.reply({ content: "Rol niet gevonden.", flags: MessageFlags.Ephemeral });
            return;
          }
          await i.deferReply({ flags: MessageFlags.Ephemeral });
          const url = await createCheckoutUrl(stripe, plan, i.user.id);
          await i.editReply(`Betaal met iDEAL: ${url}`);
        }
      } catch (e) {
        console.error(e);
        if (i.isRepliable()) {
          const msg = "Er ging iets mis.";
          if (i.deferred || i.replied) await i.editReply(msg).catch(() => {});
          else await i.reply({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => {});
        }
      }
    });
    await client.login(token);
  }
  return { client, roles, start };
}
