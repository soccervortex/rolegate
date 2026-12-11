import {
  Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, PermissionFlagsBits, MessageFlags,
} from "discord.js";
import { Store } from "./store";
import { makeRole, listRoles, choosePlan, roleStatus } from "./commands";
import type Stripe from "stripe";
import { ensurePlanPrice, createCheckoutUrl, createOnboardingUrl } from "./stripe";
import { checkoutEmbed, onboardingEmbed, successEmbed, errorEmbed, infoEmbed } from "./embeds";
import type { RoleActions } from "./webhook";

export function createBot(opts: {
  token: string; clientId: string; store: Store; stripe?: Stripe;
}) {
  const { token, clientId, store, stripe } = opts;
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  const commands = [
    new SlashCommandBuilder().setName("rol-maken").setDescription("Maak een betaalde rol aan (beheerders)")
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false)
      .addStringOption((o) => o.setName("naam").setDescription("Rolnaam").setRequired(true))
      .addNumberOption((o) => o.setName("prijs").setDescription("Prijs per maand in euro").setMinValue(0.5).setRequired(true))
      .addRoleOption((o) => o.setName("rol").setDescription("Discord-rol bij betaling").setRequired(true)),
    new SlashCommandBuilder().setName("rol-lijst").setDescription("Toon de beschikbare betaalde rollen").setDMPermission(false),
    new SlashCommandBuilder().setName("rol-kiezen").setDescription("Kies een betaalde rol").setDMPermission(false)
      .addStringOption((o) => o.setName("naam").setDescription("Naam van de rol").setRequired(true).setAutocomplete(true)),
    new SlashCommandBuilder().setName("rol-verkopen").setDescription("Koppel je Stripe-account om zelf uitbetaald te krijgen").setDMPermission(false),
    new SlashCommandBuilder().setName("rol-status").setDescription("Toon welke betaalde rol jij hebt").setDMPermission(false),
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
      await m.send({ embeds: [successEmbed(roleId)] }).catch(() => {});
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
        if (i.isAutocomplete() && i.guildId) {
          const q = i.options.getFocused().toLowerCase();
          await i.respond(store.plansForGuild(i.guildId).filter((p) => p.name.toLowerCase().includes(q))
            .slice(0, 25).map((p) => ({ name: p.name, value: p.name })));
          return;
        }
        if (!i.isChatInputCommand()) return;
        const eph = { flags: MessageFlags.Ephemeral } as const;
        if (!i.guildId) {
          await i.reply({ embeds: [errorEmbed("Gebruik dit op een server.")], ...eph });
          return;
        }
        if (i.commandName === "rol-maken") {
          if (!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await i.reply({ embeds: [errorEmbed("Alleen beheerders.")], ...eph });
            return;
          }
          await i.reply({ embeds: [infoEmbed("Rol aangemaakt", makeRole(store, i.guildId, i.options.getString("naam", true),
            i.options.getNumber("prijs", true), i.options.getRole("rol", true).id, i.user.id))], ...eph });
        } else if (i.commandName === "rol-lijst") {
          await i.reply({ embeds: [infoEmbed("Beschikbare rollen", listRoles(store, i.guildId))], ...eph });
        } else if (i.commandName === "rol-kiezen") {
          if (!stripe) { await i.reply({ embeds: [errorEmbed("Betalen is nog niet ingesteld.")], ...eph }); return; }
          const plan = choosePlan(store, i.guildId, i.user.id, i.options.getString("naam", true));
          if (!plan) { await i.reply({ embeds: [errorEmbed("Die rol bestaat niet. Gebruik /rol-lijst om de rollen te zien.")], ...eph }); return; }
          await i.deferReply(eph);
          await ensurePlanPrice(stripe, store, plan);
          const owner = plan.ownerDiscordId ? store.getAccount(plan.ownerDiscordId) : undefined;
          const url = await createCheckoutUrl(stripe, plan, i.user.id, owner);
          await i.editReply({ embeds: [checkoutEmbed(plan.name, url)] });
        } else if (i.commandName === "rol-verkopen") {
          if (!stripe) { await i.reply({ embeds: [errorEmbed("Betalen is nog niet ingesteld.")], ...eph }); return; }
          await i.deferReply(eph);
          await i.editReply({ embeds: [onboardingEmbed(await createOnboardingUrl(stripe, store, i.user.id))] });
        } else if (i.commandName === "rol-status") {
          await i.reply({ embeds: [infoEmbed("Jouw rol", roleStatus(store, i.guildId, i.user.id))], ...eph });
        }
      } catch (e) {
        console.error(e);
        if (i.isRepliable()) {
          const msg = { embeds: [errorEmbed()] };
          if (i.deferred || i.replied) await i.editReply(msg).catch(() => {});
          else await i.reply({ ...msg, flags: MessageFlags.Ephemeral }).catch(() => {});
        }
      }
    });
    await client.login(token);
  }
  return { client, roles, start };
}
