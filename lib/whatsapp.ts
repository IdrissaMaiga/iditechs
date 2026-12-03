const GRAPH = "https://graph.facebook.com/v21.0";

function env() {
  const token = process.env.WA_ACCESS_TOKEN;
  const phoneId = process.env.WA_PHONE_NUMBER_ID;
  if (!token || !phoneId) return null;
  return { token, phoneId };
}

export function isConfigured() {
  return !!env();
}

export async function sendText(to: string, text: string) {
  const cfg = env();
  if (!cfg) throw new Error("WhatsApp not configured");
  const res = await fetch(`${GRAPH}/${cfg.phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text },
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`WhatsApp API ${res.status}: ${err}`);
  }
  return res.json() as Promise<{ messages: { id: string }[] }>;
}

export async function markRead(messageId: string) {
  const cfg = env();
  if (!cfg) return;
  await fetch(`${GRAPH}/${cfg.phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      status: "read",
      message_id: messageId,
    }),
  }).catch(() => {});
}

export function verifyToken() {
  return process.env.WA_VERIFY_TOKEN || "";
}
