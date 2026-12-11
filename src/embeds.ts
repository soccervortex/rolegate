import { EmbedBuilder } from "discord.js";

const FOOTER = { text: "RoleGate" };
const GREEN = 0x57f287, BLUE = 0x5865f2, RED = 0xed4245;

export function checkoutEmbed(planName: string, url: string) {
  return new EmbedBuilder().setColor(BLUE).setTitle(`Rol kiezen: ${planName}`)
    .setDescription(`Rond je betaling veilig af via Stripe.\n\n[Betaal nu](${url})`).setFooter(FOOTER);
}
export function onboardingEmbed(url: string) {
  return new EmbedBuilder().setColor(BLUE).setTitle("Stripe-account koppelen")
    .setDescription(`Koppel je Stripe-account om zelf uitbetaald te krijgen.\n\n[Koppel Stripe](${url})`).setFooter(FOOTER);
}
export function successEmbed(roleId: string) {
  return new EmbedBuilder().setColor(GREEN).setTitle("Betaling gelukt")
    .setDescription(`Bedankt! Je hebt nu de rol <@&${roleId}>.`).setFooter(FOOTER);
}
export function errorEmbed(message = "Er ging iets mis.") {
  return new EmbedBuilder().setColor(RED).setTitle("Er ging iets mis").setDescription(message)
    .setFooter({ text: "RoleGate | Probeer het later opnieuw" });
}
export function infoEmbed(title: string, text: string) {
  return new EmbedBuilder().setColor(BLUE).setTitle(title).setDescription(text).setFooter(FOOTER);
}
