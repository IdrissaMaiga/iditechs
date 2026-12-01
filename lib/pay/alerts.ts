/**
 * Alerts for the owner about the payment gateway. Written to the container log only: IDITECHS no longer sends
 * anything through WhatsApp (2026-11-12). Stuck deliveries stay visible on the /pay screen.
 */
export async function alertOwner(text: string) {
  console.log(`[pay alert] ${text}`);
}
