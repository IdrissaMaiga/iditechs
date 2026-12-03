import type { Metadata } from "next";
import { getOwner } from "@/lib/mail/owner";
import { db } from "@/lib/db";
import { isConfigured } from "@/lib/whatsapp";
import { SignInPrompt } from "../mail/signin-prompt";
import { WhatsAppClient } from "./whatsapp-client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "WhatsApp", robots: { index: false, follow: false } };

export default async function WhatsAppPage() {
  const owner = await getOwner();
  if (!owner) return <SignInPrompt />;

  const conversations = await db.$queryRaw<
    { phone_number: string; contact_name: string | null; last_body: string | null; last_time: Date; msg_count: number; unread: number }[]
  >`
    SELECT
      phone_number,
      (array_agg(contact_name ORDER BY timestamp DESC))[1] AS contact_name,
      (array_agg(body ORDER BY timestamp DESC))[1] AS last_body,
      MAX(timestamp) AS last_time,
      COUNT(*)::int AS msg_count,
      COUNT(*) FILTER (WHERE direction = 'inbound' AND status = 'received')::int AS unread
    FROM wa_messages
    GROUP BY phone_number
    ORDER BY last_time DESC
  `;

  return (
    <WhatsAppClient
      initialConversations={conversations.map((c) => ({
        phoneNumber: c.phone_number,
        contactName: c.contact_name,
        lastBody: c.last_body,
        lastTime: c.last_time instanceof Date ? c.last_time.toISOString() : String(c.last_time),
        msgCount: c.msg_count,
        unread: c.unread,
      }))}
      configured={isConfigured()}
      webhookUrl="https://idrissamaiga.iditechs.com/api/whatsapp/webhook"
      phoneNumber="+223 92 38 94 90"
    />
  );
}
