// Mounts the IndieForge Studio assistant and attaches Local Chat History persistence.
import { StudioApp } from "./js/studio-app.js";
import { ChatHistoryUI } from "./js/chat-history.js";

/**
 * Boots the official Open Agentic Web browser runtime in #agent-app.
 */
export class AssistantMount {
  static GREETING = "Hi! I can inspect IndieForge Studio's fixed-price packs, calculate turnaround and rush quotes, update your project brief, submit a confirmed demo brief, or ask RenderDesk Partner about demo GPU render slots and voiceover packs.";

  static DIALOGS = {
    submit_brief: {
      title: "Submit this demo project brief?",
      sentence: "We will confirm this demo project brief for the services below and clear your brief cart. No real payment is charged.",
      confirm: "Submit demo brief",
      decline: "Keep editing brief",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      booted.engine.trace?.addEventListener("event",({detail:e})=>{
        if (!["start","end"].includes(e.phase) || !["tool","remote_fetch","agent"].includes(e.kind)) return;
        const label = e.kind==="remote_fetch" ? "Partner network" : e.kind==="agent" ? "Agent" : "Tool";
        const name = String(e.tool || e.agent || "").replace(/^website_/,"").replaceAll("_"," ").slice(0,58);
        const status = e.phase==="start" ? "running" : e.status==="error" ? "error" : "ended";
        document.dispatchEvent(new CustomEvent("studio:activity",{detail:{label:label+" · "+name,status,ms:e.durationMs}}));
      });
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;

      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant connected to this page.";
      if (!needsKey) {
        AssistantMount.greet();
      }

      // Mount Local Chat History UI after the runtime creates #ns-msgs.
      AssistantMount.historyUI = new ChatHistoryUI({
        storageKey: "indieforge_chat_history_v1",
        siteTitle: "IndieForge Studio",
      });
      AssistantMount.historyUI.mount();

      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the page directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      return {refusal:"Unable to verify the details. Please review the form and try again."};
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action === "submit_brief") {
      const check = StudioApp.page.checkBriefSubmission(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      const out = {
        "Services": check.itemsLabel,
        "Turnaround": check.quote.rush
          ? `Rush (+25% · ${check.quote.rushFeeFormatted}, ~${check.quote.estimatedTurnaroundDays} business days)`
          : `Standard (~${check.quote.estimatedTurnaroundDays} business days)`,
        "Extra Revisions": check.quote.extraRevisions
          ? `${check.quote.extraRevisions} (${check.quote.extraRevisionsFormatted})`
          : "None (2 included)",
        "Estimated Total": check.quote.totalFormatted,
        "Client Name": check.clientName,
        "Contact Email": check.clientEmail,
      };
      if (check.projectNotes) {
        out["Project Notes"] = check.projectNotes;
      }
      out["Billing"] = "Demo submission only ($0 charged now)";
      return out;
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);

    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);

    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }

    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  void AssistantMount.start();
}
