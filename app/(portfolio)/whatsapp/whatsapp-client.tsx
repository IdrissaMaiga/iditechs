"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FiMessageSquare, FiSend, FiArrowLeft, FiRefreshCw, FiSettings, FiCopy, FiCheck, FiSearch, FiPhone, FiPlus } from "react-icons/fi";

type Conversation = {
  phoneNumber: string;
  contactName: string | null;
  lastBody: string | null;
  lastTime: string;
  msgCount: number;
  unread: number;
};

type Message = {
  id: string;
  waMessageId: string | null;
  phoneNumber: string;
  contactName: string | null;
  direction: string;
  type: string;
  body: string | null;
  mediaUrl: string | null;
  status: string;
  timestamp: string;
};

const REFRESH_MS = 10_000;

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const today = now.toDateString() === d.toDateString();
  const yesterday = new Date(now.getTime() - 86400000).toDateString() === d.toDateString();
  if (today) return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (yesterday) return "Hier " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function displayName(c: Conversation | null) {
  if (!c) return "";
  return c.contactName || formatPhone(c.phoneNumber);
}

function formatPhone(p: string) {
  if (p.length === 11 && p.startsWith("223")) return `+${p.slice(0, 3)} ${p.slice(3, 5)} ${p.slice(5, 7)} ${p.slice(7, 9)} ${p.slice(9)}`;
  return `+${p}`;
}

function statusIcon(s: string) {
  if (s === "delivered") return "✓✓";
  if (s === "read") return <span style={{ color: "#3b82f6" }}>✓✓</span>;
  if (s === "sent") return "✓";
  if (s === "failed") return <span style={{ color: "#ef4444" }}>✗</span>;
  return "";
}

export function WhatsAppClient({ initialConversations, configured, webhookUrl, phoneNumber }: {
  initialConversations: Conversation[];
  configured: boolean;
  webhookUrl: string;
  phoneNumber: string;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [selected, setSelected] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [q, setQ] = useState("");
  const [showSetup, setShowSetup] = useState(!configured);
  const [showNew, setShowNew] = useState(false);
  const [newNumber, setNewNumber] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const messagesEnd = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const adminKey = typeof window !== "undefined" ? localStorage.getItem("iditechs_admin_key") || "" : "";

  const headers = useCallback(() => ({
    "Content-Type": "application/json",
    "x-admin-key": adminKey,
  }), [adminKey]);

  const loadConversations = useCallback(async () => {
    if (inFlight.current || !adminKey) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/whatsapp", { headers: headers() });
      const data = await res.json();
      if (data.ok) {
        setConversations(data.conversations.map((c: Record<string, unknown>) => ({
          phoneNumber: c.phone_number,
          contactName: c.contact_name,
          lastBody: c.last_body,
          lastTime: c.last_time,
          msgCount: Number(c.msg_count),
          unread: Number(c.unread),
        })));
        setLive(true);
      }
    } catch { setLive(false); }
    finally { inFlight.current = false; }
  }, [adminKey, headers]);

  const loadMessages = useCallback(async (phone: string) => {
    if (!adminKey) return;
    try {
      const res = await fetch(`/api/whatsapp?phone=${phone}`, { headers: headers() });
      const data = await res.json();
      if (data.ok) setMessages(data.messages);
    } catch { /* ignore */ }
  }, [adminKey, headers]);

  useEffect(() => {
    if (!selected) return;
    loadMessages(selected);
    const timer = setInterval(() => loadMessages(selected), REFRESH_MS);
    return () => clearInterval(timer);
  }, [selected, loadMessages]);

  useEffect(() => {
    if (selected) return;
    const timer = setInterval(loadConversations, REFRESH_MS);
    return () => clearInterval(timer);
  }, [selected, loadConversations]);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    if (!draft.trim() || !selected || sending) return;
    setSending(true);
    try {
      await fetch("/api/whatsapp", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify({ action: "send", to: selected, text: draft.trim() }),
      });
      setDraft("");
      await loadMessages(selected);
    } catch { /* ignore */ }
    finally { setSending(false); }
  };

  const startNew = () => {
    const num = newNumber.replace(/\D/g, "");
    if (num.length < 8) return;
    setSelected(num);
    setShowNew(false);
    setNewNumber("");
  };

  const copy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  };

  const selectedConvo = conversations.find((c) => c.phoneNumber === selected);
  const filtered = q.trim()
    ? conversations.filter((c) =>
        c.phoneNumber.includes(q) ||
        c.contactName?.toLowerCase().includes(q.toLowerCase()) ||
        c.lastBody?.toLowerCase().includes(q.toLowerCase())
      )
    : conversations;

  // Admin key prompt
  if (!adminKey) {
    return (
      <div style={{ minHeight: "100vh", background: "#0a0a0f", color: "#e5e5e5", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ ...card, maxWidth: 400, textAlign: "center" }}>
          <FiMessageSquare size={40} color="#25D366" style={{ marginBottom: 16 }} />
          <h2 style={{ margin: "0 0 12px", fontSize: 20 }}>WhatsApp Manager</h2>
          <p style={{ color: "#888", fontSize: 14, margin: "0 0 16px" }}>Enter admin key to continue</p>
          <input
            type="password"
            placeholder="Admin API key"
            style={{ ...input, width: "100%", marginBottom: 12 }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                localStorage.setItem("iditechs_admin_key", e.currentTarget.value);
                window.location.reload();
              }
            }}
          />
          <p style={{ color: "#666", fontSize: 12 }}>Press Enter to save</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0a0a0f", color: "#e5e5e5" }}>
      <div style={{ maxWidth: 1000, margin: "0 auto", padding: 24 }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {selected && (
              <button onClick={() => { setSelected(null); loadConversations(); }} style={btn("#333")}><FiArrowLeft size={15} /></button>
            )}
            <FiMessageSquare size={26} color="#25D366" />
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>
              {selected ? displayName(selectedConvo ?? null) : "WhatsApp"}
            </h1>
            {selected && <span style={{ fontSize: 13, color: "#888" }}>{formatPhone(selected)}</span>}
            {!live && <span style={chip("#ef4444")}>offline</span>}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {!selected && (
              <>
                <button onClick={() => setShowNew(!showNew)} style={btn(showNew ? "#25D366" : "#333")}><FiPlus size={15} /> New</button>
                <button onClick={loadConversations} style={btn("#333")} title="Refresh"><FiRefreshCw size={15} /></button>
              </>
            )}
            <button onClick={() => setShowSetup(!showSetup)} style={btn(showSetup ? "#25D366" : "#333")}><FiSettings size={15} /></button>
          </div>
        </div>

        {/* Setup panel */}
        {showSetup && (
          <div style={{ ...card, marginBottom: 20, fontSize: 14, lineHeight: 1.6 }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>WhatsApp Cloud API Setup</h3>
            {!configured && <p style={{ color: "#fca5a5" }}>WA_ACCESS_TOKEN or WA_PHONE_NUMBER_ID is not set on the server.</p>}
            <p style={{ color: "#bbb", margin: "0 0 12px" }}>
              Connected number: <strong style={{ color: "#e5e5e5" }}>{phoneNumber}</strong>
            </p>
            <Field label="Webhook URL" value={webhookUrl} k="wh" copied={copied} onCopy={copy} />
            <Field label="Phone Number ID" value="1558553040656087" k="pid" copied={copied} onCopy={copy} mono />
            <Field label="WABA ID" value="1468442348835924" k="wid" copied={copied} onCopy={copy} mono />
            <div style={{ marginTop: 12, color: "#888", fontSize: 13 }}>
              <p style={{ margin: "4px 0" }}>Required env vars on the server (.env):</p>
              <code style={{ display: "block", ...input, fontSize: 12, fontFamily: "monospace", whiteSpace: "pre-wrap" }}>
{`WA_ACCESS_TOKEN=<permanent token from System Users>
WA_PHONE_NUMBER_ID=1558553040656087
WA_VERIFY_TOKEN=<any secret string for webhook verification>`}
              </code>
            </div>
          </div>
        )}

        {/* New conversation */}
        {showNew && !selected && (
          <div style={{ ...card, marginBottom: 16, display: "flex", gap: 8, alignItems: "center" }}>
            <FiPhone size={16} color="#888" />
            <input
              value={newNumber}
              onChange={(e) => setNewNumber(e.target.value)}
              placeholder="Phone number (e.g. 22392389490)"
              style={{ ...input, flex: 1 }}
              onKeyDown={(e) => e.key === "Enter" && startNew()}
            />
            <button onClick={startNew} style={btn("#25D366")}>Start</button>
          </div>
        )}

        {/* Conversation list */}
        {!selected && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 8, ...input, marginBottom: 12 }}>
              <FiSearch size={14} color="#666" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversations" style={{ background: "none", border: "none", outline: "none", color: "#e5e5e5", flex: 1, fontSize: 14 }} />
            </div>

            {filtered.length === 0 ? (
              <div style={{ textAlign: "center", padding: 60, color: "#666" }}>
                <FiMessageSquare size={44} style={{ marginBottom: 12 }} />
                <p>No conversations yet. Send a message or wait for incoming ones.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {filtered.map((c) => (
                  <button
                    key={c.phoneNumber}
                    onClick={() => setSelected(c.phoneNumber)}
                    style={{
                      ...card,
                      padding: 14,
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      borderColor: c.unread > 0 ? "#25D36666" : "#2a2a35",
                      width: "100%",
                    }}
                  >
                    <div style={{ width: 42, height: 42, borderRadius: "50%", background: "#1a2e1a", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      <FiMessageSquare size={18} color="#25D366" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontWeight: 600, fontSize: 15 }}>{c.contactName || formatPhone(c.phoneNumber)}</span>
                        <span style={{ fontSize: 12, color: "#888" }}>{when(c.lastTime)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                        <span style={{ fontSize: 13, color: "#888", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "80%" }}>
                          {c.lastBody || "[media]"}
                        </span>
                        {c.unread > 0 && <span style={{ ...chip("#25D366"), minWidth: 20, textAlign: "center" }}>{c.unread}</span>}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {/* Chat view */}
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 140px)" }}>
            <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4, padding: "8px 0" }}>
              {messages.length === 0 && (
                <div style={{ textAlign: "center", padding: 40, color: "#666" }}>
                  <p>No messages. Type below to start the conversation.</p>
                </div>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  style={{
                    alignSelf: m.direction === "outbound" ? "flex-end" : "flex-start",
                    maxWidth: "75%",
                    padding: "10px 14px",
                    borderRadius: 12,
                    background: m.direction === "outbound" ? "#1a3a2a" : "#1a1a25",
                    border: `1px solid ${m.direction === "outbound" ? "#25D36633" : "#2a2a35"}`,
                  }}
                >
                  {m.contactName && m.direction === "inbound" && (
                    <div style={{ fontSize: 12, color: "#25D366", fontWeight: 600, marginBottom: 4 }}>{m.contactName}</div>
                  )}
                  <p style={{ margin: 0, fontSize: 14, whiteSpace: "pre-wrap", wordBreak: "break-word", color: "#e5e5e5" }}>
                    {m.body || `[${m.type}]`}
                  </p>
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, marginTop: 4, fontSize: 11, color: "#666" }}>
                    <span>{when(m.timestamp)}</span>
                    {m.direction === "outbound" && <span>{statusIcon(m.status)}</span>}
                  </div>
                </div>
              ))}
              <div ref={messagesEnd} />
            </div>

            {/* Compose */}
            <div style={{ display: "flex", gap: 8, padding: "12px 0 0" }}>
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), send())}
                placeholder="Type a message..."
                style={{ ...input, flex: 1, fontSize: 15 }}
                disabled={sending}
              />
              <button onClick={send} disabled={sending || !draft.trim()} style={{ ...btn("#25D366"), opacity: sending || !draft.trim() ? 0.5 : 1 }}>
                <FiSend size={18} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, value, k, copied, onCopy, mono }: { label: string; value: string; k: string; copied: string | null; onCopy: (k: string, v: string) => void; mono?: boolean }) {
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 12, color: "#888" }}>{label}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <code style={{ ...input, flex: 1, fontFamily: mono ? "monospace" : undefined, fontSize: 12, wordBreak: "break-all" }}>{value}</code>
        <button onClick={() => onCopy(k, value)} style={small} title="Copy">{copied === k ? <FiCheck size={14} color="#22c55e" /> : <FiCopy size={14} />}</button>
      </div>
    </div>
  );
}

const card: React.CSSProperties = { background: "#111118", border: "1px solid #2a2a35", borderRadius: 12, padding: 20 };
const input: React.CSSProperties = { background: "#1a1a25", border: "1px solid #2a2a35", borderRadius: 8, padding: "8px 12px", color: "#e5e5e5" };
const small: React.CSSProperties = { background: "none", border: "1px solid #2a2a35", borderRadius: 6, color: "#888", cursor: "pointer", padding: 6, display: "inline-flex" };
const btn = (bg: string): React.CSSProperties => ({ background: bg, border: "none", borderRadius: 8, color: "#fff", padding: "8px 14px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14 });
const chip = (color: string): React.CSSProperties => ({ background: `${color}22`, color, borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 600 });
