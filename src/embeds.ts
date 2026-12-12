import { EmbedBuilder } from "discord.js";

const FOOTER = { text: "RoleGate" };
const GREEN = 0x57f287, BLUE = 0x5865f2, RED = 0xed4245;

export function checkoutEmbed(planName: string, url: string) {
  return new EmbedBuilder().setColor(BLUE).setTitle(`Choose role: ${planName}`)
    .setDescription(`Complete your payment securely via Stripe.\n\n[Pay now](${url})`).setFooter(FOOTER);
}
export function onboardingEmbed(url: string) {
  return new EmbedBuilder().setColor(BLUE).setTitle("Link Stripe account")
    .setDescription(`Link your Stripe account to get paid out yourself.\n\n[Link Stripe](${url})`).setFooter(FOOTER);
}
export function successEmbed(roleId: string) {
  return new EmbedBuilder().setColor(GREEN).setTitle("Payment successful")
    .setDescription(`Thank you! You now have the role <@&${roleId}>.`).setFooter(FOOTER);
}
export function errorEmbed(message = "Something went wrong.") {
  return new EmbedBuilder().setColor(RED).setTitle("Something went wrong").setDescription(message)
    .setFooter({ text: "RoleGate | Please try again later" });
}
export function infoEmbed(title: string, text: string) {
  return new EmbedBuilder().setColor(BLUE).setTitle(title).setDescription(text).setFooter(FOOTER);
}
