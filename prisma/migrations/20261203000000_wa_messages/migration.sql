CREATE TABLE "wa_messages" (
    "id" TEXT NOT NULL,
    "wa_message_id" TEXT,
    "phone_number" TEXT NOT NULL,
    "contact_name" TEXT,
    "direction" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'text',
    "body" TEXT,
    "media_url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'sent',
    "timestamp" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "wa_messages_wa_message_id_key" ON "wa_messages"("wa_message_id");
CREATE INDEX "wa_messages_phone_number_timestamp_idx" ON "wa_messages"("phone_number", "timestamp");
CREATE INDEX "wa_messages_timestamp_idx" ON "wa_messages"("timestamp");
