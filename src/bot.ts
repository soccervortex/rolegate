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
    new SlashCommandBuilder().setName("role-create").setDescription("Create a paid role (admins)")
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator).setDMPermission(false)
      .addStringOption((o) => o.setName("name").setDescription("Role name").setRequired(true))
      .addNumberOption((o) => o.setName("price").setDescription("Price per month in euros").setMinValue(0.5).setRequired(true))
      .addRoleOption((o) => o.setName("role").setDescription("Discord role granted on payment").setRequired(true)),
    new SlashCommandBuilder().setName("role-list").setDescription("Show the available paid roles").setDMPermission(false),
    new SlashCommandBuilder().setName("role-choose").setDescription("Choose a paid role").setDMPermission(false)
      .addStringOption((o) => o.setName("name").setDescription("Name of the role").setRequired(true).setAutocomplete(true)),
    new SlashCommandBuilder().setName("role-sell").setDescription("Link your Stripe account to get paid out yourself").setDMPermission(false),
    new SlashCommandBuilder().setName("role-status").setDescription("Show which paid role you have").setDMPermission(false),
  ].map((c) => c.toJSON());

  async function findGuild(roleId: string, guildId?: string) {
    if (guildId) return client.guilds.fetch(guildId);
    // Older subscriptions without a guildId: find the server where the role exists.
    for (const g of client.guilds.cache.values()) {
      if (g.roles.cache.has(roleId) || (await g.roles.fetch(roleId).catch(() => null))) return g;
    }
    throw new Error(`No server found for role ${roleId}`);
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
          await i.reply({ embeds: [errorEmbed("Use this in a server.")], ...eph });
          return;
        }
        if (i.commandName === "role-create") {
          if (!i.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
            await i.reply({ embeds: [errorEmbed("Admins only.")], ...eph });
            return;
          }
          await i.reply({ embeds: [infoEmbed("Role created", makeRole(store, i.guildId, i.options.getString("name", true),
            i.options.getNumber("price", true), i.options.getRole("role", true).id, i.user.id))], ...eph });
        } else if (i.commandName === "role-list") {
          await i.reply({ embeds: [infoEmbed("Available roles", listRoles(store, i.guildId))], ...eph });
        } else if (i.commandName === "role-choose") {
          if (!stripe) { await i.reply({ embeds: [errorEmbed("Payments are not set up yet.")], ...eph }); return; }
          const plan = choosePlan(store, i.guildId, i.user.id, i.options.getString("name", true));
          if (!plan) { await i.reply({ embeds: [errorEmbed("That role does not exist. Use /role-list to see the roles.")], ...eph }); return; }
          await i.deferReply(eph);
          await ensurePlanPrice(stripe, store, plan);
          const owner = plan.ownerDiscordId ? store.getAccount(plan.ownerDiscordId) : undefined;
          const url = await createCheckoutUrl(stripe, plan, i.user.id, owner);
          await i.editReply({ embeds: [checkoutEmbed(plan.name, url)] });
        } else if (i.commandName === "role-sell") {
          if (!stripe) { await i.reply({ embeds: [errorEmbed("Payments are not set up yet.")], ...eph }); return; }
          await i.deferReply(eph);
          await i.editReply({ embeds: [onboardingEmbed(await createOnboardingUrl(stripe, store, i.user.id))] });
        } else if (i.commandName === "role-status") {
          await i.reply({ embeds: [infoEmbed("Your role", roleStatus(store, i.guildId, i.user.id))], ...eph });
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
