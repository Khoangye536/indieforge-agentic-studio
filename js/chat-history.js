// Local Chat History persistence & drawer UI for Open Agentic Web assistants.
// Stores ONLY sanitized user/assistant transcript text in localStorage.
// Strictly NEVER reads, touches, or persists API keys, OAuth tokens, or cookies.

const SECRET_PATTERNS = [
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
    this.storage = storage || (typeof globalThis !== "undefined" && globalThis.localStorage ? globalThis.localStorage : null);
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
    this.saveSessions(next);
    return session;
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
      "> Privacy note: Stored locally in browser localStorage only. Zero API keys or credentials are stored.",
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
        storesApiKeys: false,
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
    this.initialGreetingCaptured = false;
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
    this.newSessionBtn?.addEventListener("click", () => {
      this.startFreshSession();
      const newChatBtn = document.querySelector("#agent-app button[title*='New'], #ns-new");
      if (newChatBtn && !newChatBtn.disabled) {
        newChatBtn.click();
      }
      this.render();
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
    this.initialGreetingCaptured = true;
  }

  observeMessages() {
    const msgs = document.querySelector("#ns-msgs");
    if (!msgs || typeof MutationObserver === "undefined") return;

    // Also listen for runtime's "New chat" reset (when #ns-msgs loses all user bubbles).
    const scan = () => {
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
        this.store.appendTurn(this.activeSessionId, isUser ? "user" : "assistant", text);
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
    if (this.countBadge) {
      this.countBadge.textContent = String(sessions.length);
    }
    if (!this.listEl) return;

    this.listEl.replaceChildren();
    if (sessions.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted history-empty";
      empty.textContent = "No saved chat sessions yet. Messages you send in the assistant are saved locally in your browser (never API keys).";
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
        input.value = firstUser.text;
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
