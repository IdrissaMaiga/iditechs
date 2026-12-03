import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwner } from "@/lib/mail/owner";
import { sendText, isConfigured } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET: list conversations or messages for a contact
export async function GET(req: NextRequest) {
  if (!(await getOwner())) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  const phone = req.nextUrl.searchParams.get("phone");

  if (phone) {
    const messages = await db.waMessage.findMany({
      where: { phoneNumber: phone },
      orderBy: { timestamp: "asc" },
      take: 200,
    });
    return NextResponse.json({ ok: true, messages });
  }

  // List conversations: latest message per phone number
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
  return NextResponse.json({ ok: true, conversations });
}

// POST: send a message or perform actions
export async function POST(req: NextRequest) {
  if (!(await getOwner())) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (!isConfigured()) return NextResponse.json({ ok: false, error: "WhatsApp not configured" }, { status: 503 });

  const body = await req.json();
  const { action } = body;

  if (action === "send") {
    const { to, text } = body;
    if (!to || !text) return NextResponse.json({ ok: false, error: "to and text required" }, { status: 400 });

    const result = await sendText(to, text);
    const waId = result.messages?.[0]?.id;

    await db.waMessage.create({
      data: {
        waMessageId: waId ?? null,
        phoneNumber: to.replace(/\D/g, ""),
        direction: "outbound",
        type: "text",
        body: text,
        status: "sent",
        timestamp: new Date(),
      },
    });

    return NextResponse.json({ ok: true, messageId: waId });
  }

  if (action === "delete") {
    const { id } = body;
    if (id) {
      await db.waMessage.delete({ where: { id } }).catch(() => {});
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "unknown action" }, { status: 400 });
}
