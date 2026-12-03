import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken, markRead } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Meta webhook verification (GET)
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");

  const vt = verifyToken();
  if (!vt) return new NextResponse("not configured", { status: 503 });
  if (mode === "subscribe" && token === vt) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }
  return new NextResponse("forbidden", { status: 403 });
}

// Incoming messages and status updates (POST)
export async function POST(req: NextRequest) {
  const body = await req.json();

  const entries = body?.entry;
  if (!Array.isArray(entries)) return NextResponse.json({ ok: true });

  for (const entry of entries) {
    const changes = entry?.changes;
    if (!Array.isArray(changes)) continue;

    for (const change of changes) {
      if (change?.field !== "messages") continue;
      const value = change.value;
      if (!value) continue;

      // Status updates
      const statuses = value.statuses;
      if (Array.isArray(statuses)) {
        for (const s of statuses) {
          if (s.id && s.status) {
            await db.waMessage.updateMany({
              where: { waMessageId: s.id },
              data: { status: s.status },
            });
          }
        }
      }

      // Incoming messages
      const messages = value.messages;
      const contacts = value.contacts;
      if (!Array.isArray(messages)) continue;

      for (const msg of messages) {
        const from = msg.from;
        const contactName = contacts?.find((c: { wa_id: string }) => c.wa_id === from)?.profile?.name ?? null;
        const type = msg.type ?? "text";
        let body: string | null = null;
        let mediaUrl: string | null = null;

        if (type === "text") {
          body = msg.text?.body ?? null;
        } else if (type === "image" || type === "video" || type === "audio" || type === "document" || type === "sticker") {
          body = msg[type]?.caption ?? null;
          mediaUrl = msg[type]?.id ?? null;
        } else if (type === "location") {
          body = `📍 ${msg.location?.latitude},${msg.location?.longitude}`;
        } else if (type === "reaction") {
          body = msg.reaction?.emoji ?? null;
        } else {
          body = `[${type}]`;
        }

        const ts = msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : new Date();

        await db.waMessage.upsert({
          where: { waMessageId: msg.id },
          update: {},
          create: {
            waMessageId: msg.id,
            phoneNumber: from,
            contactName,
            direction: "inbound",
            type,
            body,
            mediaUrl,
            status: "received",
            timestamp: ts,
          },
        });

        markRead(msg.id);
      }
    }
  }

  return NextResponse.json({ ok: true });
}
