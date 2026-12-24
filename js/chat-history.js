// Local Chat History persistence & drawer UI for Open Agentic Web assistants.
// Stores ONLY sanitized user/assistant transcript text in localStorage.
// The runtime separately manages BYOK profiles. Redaction is best effort.

const SECRET_PATTERNS = [
  /\b(?:api[_ -]?key|access[_ -]?token|password|secret)\s*[:=]\s*["']?[^\s,"']+/gi,
  /\b(?:github_pat_|sntryh_|sk_live_|sk_test_)[\w.-]+/gi,
  /\botk_[A-Za-z0-9_-]{8,}\b/g,
  /\bsk-(?:or-|proj-|svcacct-|ant-)?[A-Za-z0-9_-]{12,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bAQ\.[A-Za-z0-9._-]{16,}\b/g,
  /\bgsk_[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9_]{16,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi,
];

/**
 * Pure localStorage-backed chat history store.
 * Accepts any Web Storage-compatible object so Node tests run deterministically.
 */
export class ChatHistoryStore {
  constructor(storageKey = "indieforge_chat_history_v1", storage = null) {
    this.storageKey = storageKey;
    try { this.storage = storage || globalThis.localStorage || null; }
    catch { this.storage = null; }
    this.maxSessions = 50;
    this.maxTurnsPerSession = 100;
  }

  /**
   * Redact any accidental API key or bearer token patterns before writing to storage.
   *
   * :param text: Raw message text.
   * :return: Sanitized plain text.
   */
  static sanitizeText(text) {
    let clean = String(text || "").trim();
    for (const pattern of SECRET_PATTERNS) {
      clean = clean.replace(pattern, "[REDACTED_KEY]");
    }
    return clean;
  }

  /**
   * Load all saved sessions, newest updated first.
   */
  loadSessions() {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((s) => s && typeof s.id === "string" && Array.isArray(s.turns))
        .map(s => ({
          id:ChatHistoryStore.sanitizeText(s.id), createdAt:ChatHistoryStore.sanitizeText(s.createdAt), updatedAt:ChatHistoryStore.sanitizeText(s.updatedAt),
          title:ChatHistoryStore.sanitizeText(s.title),
          turns:s.turns.filter(t=>t && typeof t.text==="string").map(t=>({
            role:t.role==="user"?"user":"assistant",timestamp:ChatHistoryStore.sanitizeText(t.timestamp),text:ChatHistoryStore.sanitizeText(t.text)
          }))
        }))
        .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    } catch {
      return [];
    }
  }

  /**
   * Persist sessions list safely.
   */
  saveSessions(sessions) {
    if (!this.storage) return false;
    try {
      const trimmed = sessions.slice(0, this.maxSessions);
      this.storage.setItem(this.storageKey, JSON.stringify(trimmed));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Create a new empty session record.
   */
  createSession(title = "New conversation") {
    const now = new Date().toISOString();
    const session = {
      id: `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      title: ChatHistoryStore.sanitizeText(title).slice(0, 72) || "New conversation",
      createdAt: now,
      updatedAt: now,
      turns: [],
    };
    const sessions = this.loadSessions();
    sessions.unshift(session);
    this.saveSessions(sessions);
    return session;
  }

  /**
   * Append a sanitized user or assistant turn to a session.
   */
  appendTurn(sessionId, role, rawText) {
    const normalizedRole = role === "user" ? "user" : "assistant";
    const text = ChatHistoryStore.sanitizeText(rawText);
    if (!text) return null;

    const sessions = this.loadSessions();
    let session = sessions.find((s) => s.id === sessionId);
    if (!session) {
      session = {
        id: sessionId || `sess-${Date.now().toString(36)}`,
        title: "New conversation",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        turns: [],
      };
      sessions.unshift(session);
    }

    const last = session.turns[session.turns.length - 1];
    if (last && last.role === normalizedRole && last.text === text) {
      return session;
    }

    const now = new Date().toISOString();
    session.turns.push({
      role: normalizedRole,
      text,
      timestamp: now,
    });
    if (session.turns.length > this.maxTurnsPerSession) {
      session.turns = session.turns.slice(-this.maxTurnsPerSession);
    }

    if (normalizedRole === "user" && (session.title === "New conversation" || !session.title)) {
      session.title = text.replace(/\s+/g, " ").slice(0, 64);
    }
    session.updatedAt = now;

    // Move updated session to top.
    const next = [session, ...sessions.filter((s) => s.id !== session.id)];
    return this.saveSessions(next) ? session : null;
  }

  /**
   * Get one session by ID.
   */
  getSession(sessionId) {
    return this.loadSessions().find((s) => s.id === sessionId) || null;
  }

  /**
   * Delete one session by ID.
   */
  deleteSession(sessionId) {
    const sessions = this.loadSessions();
    const filtered = sessions.filter((s) => s.id !== sessionId);
    this.saveSessions(filtered);
    return filtered.length !== sessions.length;
  }

  /**
   * Clear all saved chat history.
   */
  clearAll() {
    if (!this.storage) return;
    try {
      this.storage.removeItem(this.storageKey);
    } catch {
      this.saveSessions([]);
    }
  }

  /**
   * Export one session or all sessions as Markdown.
   */
  exportMarkdown(sessionId = null, siteTitle = "Agentic Web Chat") {
    const sessions = sessionId ? [this.getSession(sessionId)].filter(Boolean) : this.loadSessions();
    const lines = [
      `# ${siteTitle} — Local Chat History`,
      "",
      `Exported: ${new Date().toISOString()}`,
      `Sessions: ${sessions.length}`,
      "",
      "> Privacy note: Transcript only. Known key patterns are masked. Check for personal details before sharing.",
      "",
    ];
    for (const s of sessions) {
      lines.push(`## ${s.title}`);
      lines.push(`- Session ID: \`${s.id}\``);
      lines.push(`- Created: ${s.createdAt}`);
      lines.push(`- Turns: ${s.turns.length}`);
      lines.push("");
      for (const t of s.turns) {
        const who = t.role === "user" ? "**Visitor**" : "**Assistant**";
        lines.push(`${who} _(${t.timestamp})_:`);
        lines.push("");
        lines.push(t.text);
        lines.push("");
      }
      lines.push("---");
      lines.push("");
    }
    return lines.join("\n");
  }

  /**
   * Export one session or all sessions as formatted JSON.
   */
  exportJson(sessionId = null, siteTitle = "Agentic Web Chat") {
    const sessions = sessionId ? [this.getSession(sessionId)].filter(Boolean) : this.loadSessions();
    return JSON.stringify(
      {
        schema: "open-agentic-web.chat-history/v1",
        site: siteTitle,
        exportedAt: new Date().toISOString(),
        redaction: "best-effort",
        sessions,
      },
      null,
      2
    );
  }
}

/**
 * Browser controller that attaches to the assistant chat DOM (#ns-msgs) without
 * modifying any runtime files or breaking conformance selectors.
 */
export class ChatHistoryUI {
  constructor({ storageKey, siteTitle }) {
    this.store = new ChatHistoryStore(storageKey);
    this.siteTitle = siteTitle;
    this.activeSessionId = null;
    this.selectedSessionId = null;
    this.observedNodes = new WeakMap();
    this.observer = null;
    this.paused = !this.store.storage;
  }

  /**
   * Attach toolbar buttons, drawer panel, and MutationObserver on #ns-msgs.
   */
  mount() {
    this.toggleBtn = document.getElementById("chat-history-toggle");
    this.drawer = document.getElementById("chat-history-drawer");
    this.closeBtn = document.getElementById("chat-history-close");
    this.newSessionBtn = document.getElementById("chat-history-new");
    this.exportMdBtn = document.getElementById("chat-history-export-md");
    this.exportJsonBtn = document.getElementById("chat-history-export-json");
    this.clearAllBtn = document.getElementById("chat-history-clear");
    this.countBadge = document.getElementById("chat-history-count");
    this.listEl = document.getElementById("chat-history-list");
    this.viewerEl = document.getElementById("chat-history-viewer");

    if (!this.drawer || !this.listEl) return;

    this.toggleBtn?.addEventListener("click", () => {
      const opening = this.drawer.hidden;
      this.drawer.hidden = !opening;
      this.toggleBtn.setAttribute("aria-expanded", String(opening));
      if (opening) this.render();
    });
    this.closeBtn?.addEventListener("click", () => {
      this.drawer.hidden = true;
      this.toggleBtn?.setAttribute("aria-expanded", "false");
    });
    const reset = document.getElementById("ns-newchat");
    const pause = document.getElementById("pause-history");
    const sync = () => {
      this.newSessionBtn.disabled = !reset || reset.disabled;
      pause.disabled = !reset || reset.disabled || !this.store.storage;
      pause.checked = this.paused;
    };
    sync();
    if (reset) new MutationObserver(sync).observe(reset,{attributes:true,attributeFilter:["disabled"]});
    const newChat = () => {
      if (!reset || reset.disabled) return;
      reset.click();
      this.closeBtn.click();
      document.getElementById("ns-input")?.focus();
    };
    reset?.addEventListener("click",()=>this.startFreshSession());
    this.newSessionBtn?.addEventListener("click",newChat);
    pause.addEventListener("change",()=>{
      if (!reset || reset.disabled || !confirm("Start a fresh chat and "+(pause.checked?"pause":"resume")+" local transcript saving? Existing sessions and AI settings stay unchanged.")) return sync();
      this.paused = pause.checked;
      newChat();
    });
    this.exportMdBtn?.addEventListener("click", () => {
      const md = this.store.exportMarkdown(this.selectedSessionId, this.siteTitle);
      this.triggerDownload(`${this.slug()}-chat-history.md`, md, "text/markdown;charset=utf-8");
    });
    this.exportJsonBtn?.addEventListener("click", () => {
      const json = this.store.exportJson(this.selectedSessionId, this.siteTitle);
      this.triggerDownload(`${this.slug()}-chat-history.json`, json, "application/json;charset=utf-8");
    });
    this.clearAllBtn?.addEventListener("click", () => {
      if (!confirm("Delete every saved transcript for this site? The current chat and provider settings will remain.")) return;
      this.store.clearAll();
      this.activeSessionId = null;
      this.selectedSessionId = null;
      this.render();
    });

    this.observeMessages();
    this.render();
  }

  slug() {
    return this.siteTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent-chat";
  }

  startFreshSession() {
    this.activeSessionId = null;
    this.selectedSessionId = null;
    this.observedNodes = new WeakMap();
  }

  observeMessages() {
    const msgs = document.querySelector("#ns-msgs");
    if (!msgs || typeof MutationObserver === "undefined") return;

    // Also listen for runtime's "New chat" reset (when #ns-msgs loses all user bubbles).
    const scan = () => {
      if (this.paused) return;
      const bubbles = msgs.querySelectorAll(".ns-msg.user, .ns-msg.bot");
      let userCount = 0;
      for (const el of bubbles) {
        if (el.classList.contains("ns-turn-status") || el.classList.contains("ns-consent") || el.classList.contains("ns-linker")) {
          continue;
        }
        const isUser = el.classList.contains("user");
        if (isUser) userCount += 1;
        const text = (el.textContent || "").trim();
        if (!text) continue;

        // Skip the initial greeting bubble before any user prompt has been sent.
        if (!isUser && userCount === 0) continue;

        const prevText = this.observedNodes.get(el);
        if (prevText === text) continue;
        this.observedNodes.set(el, text);

        if (!this.activeSessionId) {
          const created = this.store.createSession(isUser ? text : "Conversation");
          this.activeSessionId = created.id;
          this.selectedSessionId = created.id;
        }
        if (!this.store.appendTurn(this.activeSessionId, isUser ? "user" : "assistant", text)) {
          document.getElementById("save-warning").textContent = "History could not be saved. Check browser storage.";
        }
        this.render();
      }
      // If user clicked New Chat in runtime UI, all user bubbles disappeared.
      if (userCount === 0 && this.activeSessionId) {
        this.activeSessionId = null;
      }
    };

    this.observer = new MutationObserver(() => scan());
    this.observer.observe(msgs, { childList: true, subtree: true, characterData: true });
  }

  render() {
    const sessions = this.store.loadSessions();
    for(const btn of [this.exportJsonBtn,this.exportMdBtn,this.clearAllBtn]) if(btn) btn.disabled = !sessions.length;
    if (this.countBadge) {
      this.countBadge.textContent = String(sessions.length);
    }
    if (!this.listEl) return;

    this.listEl.replaceChildren();
    if (sessions.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted history-empty";
      empty.textContent = "No saved chats yet. Connect a provider to chat, or try the workspace tools without a key.";
      this.listEl.append(empty);
      if (this.viewerEl) {
        this.viewerEl.replaceChildren();
        const hint = document.createElement("p");
        hint.className = "muted";
        hint.textContent = "Select a session to inspect, restore a prompt, or export as Markdown / JSON.";
        this.viewerEl.append(hint);
      }
      return;
    }

    if (!this.selectedSessionId || !sessions.some((s) => s.id === this.selectedSessionId)) {
      this.selectedSessionId = sessions[0].id;
    }

    for (const session of sessions) {
      const row = document.createElement("div");
      row.className = "history-session-row" + (session.id === this.selectedSessionId ? " selected" : "");

      const selectBtn = document.createElement("button");
      selectBtn.type = "button";
      selectBtn.className = "history-session-btn";
      const title = document.createElement("span");
      title.className = "history-session-title";
      title.textContent = session.title;
      const meta = document.createElement("span");
      meta.className = "history-session-meta";
      const dateStr = session.updatedAt ? session.updatedAt.slice(0, 16).replace("T", " ") + " UTC" : "";
      meta.textContent = `${session.turns.length} turn${session.turns.length === 1 ? "" : "s"} · ${dateStr}`;
      selectBtn.append(title, meta);
      selectBtn.addEventListener("click", () => {
        this.selectedSessionId = session.id;
        this.render();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "history-delete-btn";
      delBtn.title = "Delete session";
      delBtn.setAttribute("aria-label", `Delete session ${session.title}`);
      delBtn.textContent = "×";
      delBtn.addEventListener("click", () => {
        if (!confirm("Delete this saved transcript?")) return;
        this.store.deleteSession(session.id);
        if (this.selectedSessionId === session.id) this.selectedSessionId = null;
        if (this.activeSessionId === session.id) this.activeSessionId = null;
        this.render();
      });

      row.append(selectBtn, delBtn);
      this.listEl.append(row);
    }

    this.renderViewer(sessions.find((s) => s.id === this.selectedSessionId) || null);
  }

  renderViewer(session) {
    if (!this.viewerEl) return;
    this.viewerEl.replaceChildren();
    if (!session) return;

    const head = document.createElement("div");
    head.className = "history-viewer-head";
    const h4 = document.createElement("h4");
    h4.textContent = session.title;
    const restoreBtn = document.createElement("button");
    restoreBtn.type = "button";
    restoreBtn.className = "btn-ghost btn-sm";
    restoreBtn.textContent = "Restore First Prompt";
    restoreBtn.addEventListener("click", () => {
      const firstUser = session.turns.find((t) => t.role === "user");
      const input = document.querySelector("#ns-input");
      if (firstUser && input) {
        this.closeBtn.click();
        input.value = firstUser.text;
        input.dispatchEvent(new Event("input",{bubbles:true}));
        input.focus();
      }
    });
    head.append(h4, restoreBtn);
    this.viewerEl.append(head);

    const list = document.createElement("div");
    list.className = "history-turns";
    for (const turn of session.turns) {
      const bubble = document.createElement("div");
      bubble.className = `history-turn history-turn-${turn.role}`;
      const label = document.createElement("div");
      label.className = "history-turn-role";
      label.textContent = turn.role === "user" ? "Visitor" : "Assistant";
      const body = document.createElement("p");
      body.textContent = turn.text;
      bubble.append(label, body);
      list.append(bubble);
    }
    this.viewerEl.append(list);
  }

  triggerDownload(filename, content, mimeType) {
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Chat history export failed", error);
    }
  }
}
