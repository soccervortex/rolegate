# RoleGate – Discord betaalde rollen (Stripe + iDEAL)

Een Discord-bot met een kleine webhook-service. Leden betalen per maand in euro's via Stripe Checkout (iDEAL) en krijgen daarna automatisch een Discord-rol. Bij een mislukte betaling of opgezegd abonnement gaat de rol weer weg.

## Installatie

1. Zorg voor Node.js 20 of nieuwer.
2. `npm install`
3. Kopieer `.env.example` naar `.env` en vul de sleutels in (zie hieronder).
4. `npm run build` en daarna `npm start` (of `npm run dev` tijdens ontwikkelen).
5. Test: `npm test`

## Sleutels (omgevingsvariabelen)

| Variabele | Waar vind je die |
|---|---|
| DISCORD_TOKEN | Discord Developer Portal, jouw applicatie, Bot, Token |
| DISCORD_CLIENT_ID | Developer Portal, General Information, Application ID |
| STRIPE_SECRET_KEY | Stripe Dashboard, Developers, API keys (begin met `sk_test_` om te testen) |
| STRIPE_WEBHOOK_SECRET | Zie hieronder (begint met `whsec_`) |
| PORT | Poort van de webhook (standaard 3000) |

Optioneel: `DATA_FILE` (standaard `data/store.json`). Zet nooit echte sleutels in git; `.env` staat in `.gitignore`.

## Bot uitnodigen

De bot werkt op alle servers waarvoor hij is uitgenodigd. De slash-commando's worden globaal geregistreerd (nieuwe commando's kunnen tot een uur duren voor ze overal zichtbaar zijn). Een server-ID is niet nodig. Elke betaalde rol hoort bij de server waar hij is aangemaakt en de rol wordt op die server uitgedeeld.

Nodig de bot uit met de scopes `bot` en `applications.commands` en de permissie "Manage Roles". Zet de botrol in de serverinstellingen boven de rollen die hij moet uitdelen.

## Webhook instellen in Stripe

1. Zet iDEAL aan: Stripe Dashboard, Settings, Payment methods.
2. Stripe Dashboard, Developers, Webhooks, "Add endpoint".
3. URL: `https://jouw-domein/stripe/webhook` (de service moet bereikbaar zijn via https).
4. Kies de events: `checkout.session.completed`, `invoice.payment_failed`, `customer.subscription.deleted`.
5. Kopieer de "Signing secret" naar `STRIPE_WEBHOOK_SECRET`.

Lokaal testen: `stripe listen --forward-to localhost:3000/stripe/webhook` (Stripe CLI) toont een tijdelijk `whsec_`-geheim.

## Gebruik

- `/role-create name price role` (alleen beheerders): maakt een Stripe-product en maandprijs in EUR en slaat de koppeling op.
- `/role-choose`: toont knoppen per betaalde rol. Een klik geeft een privelink naar Stripe Checkout (iDEAL) met het Discord-ID als metadata.

## Opmerkingen

- Opslag is een JSON-bestand (`data/store.json`) met rollen en leden; een database komt later.
- Een Checkout-sessie wordt per lid aangemaakt (die bevat het Discord-ID), niet bij het aanmaken van de rol. Bij het aanmaken wordt het Stripe-product en de prijs gemaakt.
- iDEAL kan niet zelf terugkerend afschrijven: Stripe zet bij een abonnement via iDEAL automatisch een SEPA-incasso op voor de volgende maanden.
- De `success_url` en `cancel_url` vallen standaard terug op https://rolegate-stripe-webhook.stratahost.xyz/ ; overschrijf ze met `CHECKOUT_SUCCESS_URL` en `CHECKOUT_CANCEL_URL` (of pas ze aan in `src/stripe.ts`).
- Stripe-pakket is vastgezet op versie 18 omdat nieuwere typeringen `payment_method_types` niet meer kennen.

## Betalen en Stripe Connect

- `/role-choose` maakt een Stripe Checkout (abonnement per maand, iDEAL en card) en stuurt de link. De Stripe-prijs van een rol wordt bij het eerste gebruik aangemaakt.
- `/role-sell` geeft een onboarding-link voor een eigen Express-account. Rollen die iemand met zo'n account aanmaakt, betalen uit aan die verkoper; het platform houdt `PLATFORM_FEE_PERCENT` (standaard 10) als application fee.
- Env vars: `STRIPE_SECRET_KEY` (test mode), `STRIPE_WEBHOOK_SECRET`, `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_ID`, optioneel `PLATFORM_FEE_PERCENT`, `CHECKOUT_SUCCESS_URL`, `CHECKOUT_CANCEL_URL`.
