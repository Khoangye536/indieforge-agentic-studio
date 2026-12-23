// Page controller for IndieForge Studio.
// Both manual UI buttons/forms and site-actions.js call the exact same StudioPage methods.
import {
  STUDIO_POLICIES,
  STUDIO_SERVICES,
  estimateQuoteData,
  findService,
  formatUsd,
  getServiceDetailsData,
  listServicesData,
  serviceIds,
  validateBriefSubmission,
} from "./studio-data.js";

/**
 * Interactive state & DOM controller for IndieForge Studio.
 */
class StudioPage {
  constructor() {
    this.brief = new Map(); // serviceId -> quantity
    this.version = 0;
    this.submissionCounter = 1001;
    this.latestSubmission = null;
    this.quoteSelection = new Set(["video-editing-pack"]);
    this.quoteRush = false;
    this.quoteExtraRevisions = 0;
    this.bindUi();
    this.renderAll();
  }

  /**
   * Return all valid service IDs for schemas.
   */
  catalogIds() {
    return serviceIds();
  }

  /**
   * Read public facts from the page DOM (with pure-data fallbacks for headless tests).
   *
   * :param root: Document to read from.
   * :return: Plain JSON facts including resolved partner href.
   */
  static factsIn(root = document) {
    const partnerEl = root.getElementById("partner-renderdesk-link");
    const partnerUrl = partnerEl?.href || partnerEl?.getAttribute?.("href") || STUDIO_POLICIES.partnerRenderDeskUrl;
    const hoursEl = root.getElementById("studio-hours");
    const noticeEl = root.getElementById("studio-demo-notice");
    return {
      studioName: "IndieForge Studio",
      studioHours: hoursEl?.textContent?.trim() || STUDIO_POLICIES.studioHours,
      contactEmail: STUDIO_POLICIES.contactEmail,
      demoNotice: noticeEl?.textContent?.trim() || STUDIO_POLICIES.demoNotice,
      pricingRules: {
        currency: STUDIO_POLICIES.currency,
        rushSurchargePercent: STUDIO_POLICIES.rushSurchargePercent,
        extraRevisionPriceUsd: STUDIO_POLICIES.extraRevisionPriceUsd,
        maxExtraRevisions: STUDIO_POLICIES.maxExtraRevisions,
      },
      partnerRenderDesk: {
        name: STUDIO_POLICIES.partnerRenderDeskName,
        url: partnerUrl,
        capabilities: "4K GPU edge rendering slots, Blender Cycles farm slots, and multi-language studio voiceover packs.",
      },
      unsupported: [...STUDIO_POLICIES.unsupported],
    };
  }

  /**
   * Read the service catalog (optionally filtered by category) plus page facts.
   */
  listServices({ category = "" } = {}) {
    const services = listServicesData(category);
    return {
      ok: true,
      category: String(category || "").trim() || "All",
      count: services.length,
      services,
      pageFacts: StudioPage.factsIn(document),
    };
  }

  /**
   * Return detailed deliverables and turnaround rules for one service.
   */
  getServiceDetails({ serviceId } = {}) {
    return getServiceDetailsData(serviceId);
  }

  /**
   * Compute a read-only quote estimate without changing the page or cart.
   */
  estimateQuote({ serviceIds: ids, rush = false, extraRevisions = 0 } = {}) {
    return estimateQuoteData({ serviceIds: ids, rush, extraRevisions });
  }

  /**
   * Return a plain JSON snapshot of the current Project Brief cart and latest submission.
   */
  viewBrief() {
    const items = [];
    let subtotalUsd = 0;
    let totalUnits = 0;
    for (const [id, quantity] of this.brief.entries()) {
      const svc = findService(id);
      if (!svc) continue;
      const lineTotalUsd = svc.basePriceUsd * quantity;
      subtotalUsd += lineTotalUsd;
      totalUnits += quantity;
      items.push({
        id: svc.id,
        name: svc.name,
        category: svc.category,
        quantity,
        unitPriceUsd: svc.basePriceUsd,
        unitPriceFormatted: formatUsd(svc.basePriceUsd),
        lineTotalUsd,
        lineTotalFormatted: formatUsd(lineTotalUsd),
        turnaroundDays: svc.turnaroundDays,
      });
    }
    return {
      ok: true,
      version: this.version,
      totalUnits,
      subtotalUsd,
      subtotalFormatted: formatUsd(subtotalUsd),
      items,
      latestSubmission: this.latestSubmission ? { ...this.latestSubmission } : null,
      pageFacts: StudioPage.factsIn(document),
    };
  }

  /**
   * Add a service quantity to the Project Brief cart (reversible write, moves no focus).
   */
  addToBrief({ serviceId, quantity = 1 } = {}) {
    const svc = findService(serviceId);
    if (!svc) {
      return {
        ok: false,
        field: "serviceId",
        reason: `Unknown service "${serviceId}". Choose one of: ${serviceIds().join(", ")}.`,
      };
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > STUDIO_POLICIES.maxQuantityPerService) {
      return {
        ok: false,
        field: "quantity",
        reason: `Quantity must be a whole number from 1 to ${STUDIO_POLICIES.maxQuantityPerService}.`,
      };
    }
    const nextQty = (this.brief.get(svc.id) || 0) + qty;
    if (nextQty > STUDIO_POLICIES.maxQuantityPerService) {
      return {
        ok: false,
        field: "quantity",
        reason: `Each service is capped at ${STUDIO_POLICIES.maxQuantityPerService} units per brief (currently ${this.brief.get(svc.id) || 0}).`,
      };
    }
    this.brief.set(svc.id, nextQty);
    this.version += 1;
    this.clearBriefError();
    this.renderBrief();
    return {
      ok: true,
      added: { id: svc.id, name: svc.name, quantity: qty, newQuantity: nextQty },
      ...this.viewBrief(),
    };
  }

  /**
   * Remove or decrement a service from the Project Brief cart (reversible write, moves no focus).
   */
  removeFromBrief({ serviceId, quantity = null } = {}) {
    const svc = findService(serviceId);
    if (!svc) {
      return {
        ok: false,
        field: "serviceId",
        reason: `Unknown service "${serviceId}". Choose one of: ${serviceIds().join(", ")}.`,
      };
    }
    const current = this.brief.get(svc.id) || 0;
    if (current === 0) {
      return {
        ok: false,
        field: "serviceId",
        reason: `${svc.name} is not currently in your project brief.`,
      };
    }
    let removeQty = current;
    if (quantity !== null && quantity !== undefined) {
      const parsed = Number(quantity);
      if (!Number.isInteger(parsed) || parsed < 1) {
        return {
          ok: false,
          field: "quantity",
          reason: "Removal quantity must be a whole number of at least 1.",
        };
      }
      removeQty = Math.min(current, parsed);
    }
    const remaining = current - removeQty;
    if (remaining <= 0) {
      this.brief.delete(svc.id);
    } else {
      this.brief.set(svc.id, remaining);
    }
    this.version += 1;
    this.clearBriefError();
    this.renderBrief();
    return {
      ok: true,
      removed: { id: svc.id, name: svc.name, removedQuantity: removeQty, remainingQuantity: remaining },
      ...this.viewBrief(),
    };
  }

  /**
   * Read-only validation check for submitBrief and AssistantMount.reviewDetails.
   */
  checkBriefSubmission(args = {}) {
    const briefItems = [];
    for (const [id, quantity] of this.brief.entries()) {
      briefItems.push({ id, quantity });
    }
    return validateBriefSubmission({
      briefItems,
      clientName: args.clientName,
      clientEmail: args.clientEmail,
      projectNotes: args.projectNotes || "",
      rush: Boolean(args.rush),
      extraRevisions: Number(args.extraRevisions ?? 0),
      expectedVersion: args.expectedVersion,
      currentVersion: this.version,
    });
  }

  /**
   * Submit the confirmed Demo Project Brief (irreversible, moves no focus).
   */
  submitBrief(args = {}) {
    const check = this.checkBriefSubmission(args);
    if (!check.ok) {
      return {
        ok: false,
        field: check.field,
        reason: check.reason,
      };
    }
    const receiptId = `IF-${this.submissionCounter}`;
    this.submissionCounter += 1;
    const receipt = {
      ok: true,
      receiptId,
      status: "confirmed_demo",
      submittedAt: new Date().toISOString(),
      clientName: check.clientName,
      clientEmail: check.clientEmail,
      projectNotes: check.projectNotes,
      rush: check.quote.rush,
      extraRevisions: check.quote.extraRevisions,
      items: check.quote.items,
      totalUsd: check.quote.totalUsd,
      totalFormatted: check.quote.totalFormatted,
      estimatedTurnaroundDays: check.quote.estimatedTurnaroundDays,
      note: "Demo brief confirmed locally. No payment was charged.",
    };
    this.latestSubmission = receipt;
    this.brief.clear();
    this.version += 1;
    this.clearBriefError();
    this.renderBrief();
    this.renderReceipt();
    return { ...receipt, version: this.version };
  }

  /**
   * Clear any visible brief form error message without moving focus.
   */
  clearBriefError() {
    const errorEl = document.getElementById("brief-form-error");
    if (errorEl) {
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  }

  /**
   * Bind manual page controls (catalog buttons, quote estimator, brief submit form).
   */
  bindUi() {
    const rushToggle = document.getElementById("quote-rush");
    if (rushToggle) {
      rushToggle.addEventListener("change", () => {
        this.quoteRush = Boolean(rushToggle.checked);
        this.renderQuote();
      });
    }
    const revInput = document.getElementById("quote-extra-revisions");
    if (revInput) {
      revInput.addEventListener("input", () => {
        const parsed = parseInt(revInput.value, 10);
        this.quoteExtraRevisions = Number.isInteger(parsed)
          ? Math.max(0, Math.min(STUDIO_POLICIES.maxExtraRevisions, parsed))
          : 0;
        this.renderQuote();
      });
    }
    const addQuoteBtn = document.getElementById("quote-add-all-btn");
    if (addQuoteBtn) {
      addQuoteBtn.addEventListener("click", () => {
        for (const id of this.quoteSelection) {
          this.addToBrief({ serviceId: id, quantity: 1 });
        }
      });
    }
    const form = document.getElementById("brief-form");
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const nameEl = document.getElementById("brief-client-name");
        const emailEl = document.getElementById("brief-client-email");
        const notesEl = document.getElementById("brief-project-notes");
        const rushEl = document.getElementById("brief-rush");
        const revEl = document.getElementById("brief-extra-revisions");
        const result = this.submitBrief({
          clientName: nameEl?.value || "",
          clientEmail: emailEl?.value || "",
          projectNotes: notesEl?.value || "",
          rush: Boolean(rushEl?.checked),
          extraRevisions: parseInt(revEl?.value || "0", 10) || 0,
          expectedVersion: this.version,
        });
        const errorEl = document.getElementById("brief-form-error");
        if (!result.ok) {
          if (errorEl) {
            errorEl.textContent = result.reason;
            errorEl.hidden = false;
          }
          return;
        }
        if (form.reset) {
          try { form.reset(); } catch {}
        }
      });
    }
  }

  renderAll() {
    this.renderCatalog();
    this.renderQuoteControls();
    this.renderQuote();
    this.renderBrief();
    this.renderReceipt();
  }

  renderCatalog() {
    const grid = document.getElementById("service-catalog");
    if (!grid) return;
    grid.replaceChildren();
    for (const svc of STUDIO_SERVICES) {
      const card = document.createElement("article");
      card.className = "service-card";

      const meta = document.createElement("div");
      meta.className = "service-card-top";
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = svc.category;
      const price = document.createElement("span");
      price.className = "service-price";
      price.textContent = formatUsd(svc.basePriceUsd);
      meta.append(badge, price);

      const title = document.createElement("h3");
      title.textContent = svc.name;

      const summary = document.createElement("p");
      summary.className = "service-summary";
      summary.textContent = svc.summary;

      const specs = document.createElement("p");
      specs.className = "service-specs";
      specs.textContent = `${svc.turnaroundDays} business days · ${svc.revisionsIncluded} revisions included`;

      const list = document.createElement("ul");
      list.className = "service-deliverables";
      for (const item of svc.deliverables) {
        const li = document.createElement("li");
        li.textContent = item;
        list.append(li);
      }

      const actions = document.createElement("div");
      actions.className = "service-actions";
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "btn-primary";
      addBtn.textContent = "Add to Project Brief";
      addBtn.addEventListener("click", () => {
        this.addToBrief({ serviceId: svc.id, quantity: 1 });
      });
      actions.append(addBtn);

      card.append(meta, title, summary, specs, list, actions);
      grid.append(card);
    }
  }

  renderQuoteControls() {
    const container = document.getElementById("quote-service-list");
    if (!container) return;
    container.replaceChildren();
    for (const svc of STUDIO_SERVICES) {
      const label = document.createElement("label");
      label.className = "quote-option";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = svc.id;
      checkbox.checked = this.quoteSelection.has(svc.id);
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          this.quoteSelection.add(svc.id);
        } else {
          this.quoteSelection.delete(svc.id);
        }
        this.renderQuote();
      });
      const text = document.createElement("span");
      text.textContent = `${svc.name} (${formatUsd(svc.basePriceUsd)})`;
      label.append(checkbox, text);
      container.append(label);
    }
  }

  renderQuote() {
    const output = document.getElementById("quote-summary");
    if (!output) return;
    const ids = [...this.quoteSelection];
    if (!ids.length) {
      output.textContent = "Select one or more services to calculate an instant estimate.";
      return;
    }
    const estimate = estimateQuoteData({
      serviceIds: ids,
      rush: this.quoteRush,
      extraRevisions: this.quoteExtraRevisions,
    });
    if (!estimate.ok) {
      output.textContent = estimate.reason;
      return;
    }
    const parts = [
      `Base: ${estimate.baseSubtotalFormatted}`,
      estimate.rush ? `Rush (+25%): ${estimate.rushFeeFormatted}` : "Standard turnaround",
      estimate.extraRevisions ? `Extra revisions (${estimate.extraRevisions}): ${estimate.extraRevisionsFormatted}` : null,
      `Estimated total: ${estimate.totalFormatted}`,
      `Delivery: ~${estimate.estimatedTurnaroundDays} business days`,
    ].filter(Boolean);
    output.textContent = parts.join(" · ");
  }

  renderBrief() {
    const listEl = document.getElementById("brief-items-list");
    const countEl = document.getElementById("brief-count");
    const subtotalEl = document.getElementById("brief-subtotal");
    const versionEl = document.getElementById("brief-version");
    const snapshot = this.viewBrief();

    if (countEl) countEl.textContent = String(snapshot.totalUnits);
    if (subtotalEl) subtotalEl.textContent = snapshot.subtotalFormatted;
    if (versionEl) versionEl.textContent = `v${snapshot.version}`;
    if (!listEl) return;

    listEl.replaceChildren();
    if (snapshot.items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Your project brief is empty. Add a service pack from the catalog or ask the studio assistant.";
      listEl.append(empty);
      return;
    }

    for (const item of snapshot.items) {
      const row = document.createElement("div");
      row.className = "brief-item-row";

      const info = document.createElement("div");
      info.className = "brief-item-info";
      const strong = document.createElement("strong");
      strong.textContent = item.name;
      const meta = document.createElement("span");
      meta.className = "muted";
      meta.textContent = `${item.quantity} × ${item.unitPriceFormatted} = ${item.lineTotalFormatted}`;
      info.append(strong, meta);

      const controls = document.createElement("div");
      controls.className = "brief-item-controls";
      const minus = document.createElement("button");
      minus.type = "button";
      minus.className = "btn-ghost btn-sm";
      minus.textContent = "−1";
      minus.addEventListener("click", () => this.removeFromBrief({ serviceId: item.id, quantity: 1 }));
      const plus = document.createElement("button");
      plus.type = "button";
      plus.className = "btn-ghost btn-sm";
      plus.textContent = "+1";
      plus.addEventListener("click", () => this.addToBrief({ serviceId: item.id, quantity: 1 }));
      controls.append(minus, plus);

      row.append(info, controls);
      listEl.append(row);
    }
  }

  renderReceipt() {
    const box = document.getElementById("brief-receipt");
    if (!box) return;
    if (!this.latestSubmission) {
      box.hidden = true;
      box.textContent = "";
      return;
    }
    const r = this.latestSubmission;
    box.hidden = false;
    box.replaceChildren();
    const heading = document.createElement("h4");
    heading.textContent = `Confirmed Demo Brief ${r.receiptId}`;
    const details = document.createElement("p");
    details.textContent = `${r.clientName} (${r.clientEmail}) · Total ${r.totalFormatted} · Est. ${r.estimatedTurnaroundDays} business days.`;
    const itemsP = document.createElement("p");
    itemsP.className = "muted";
    itemsP.textContent = `Services: ${r.items.map((i) => `${i.quantity}x ${i.name}`).join(", ")}${r.projectNotes ? ` · Notes: ${r.projectNotes}` : ""}`;
    box.append(heading, details, itemsP);
  }
}

export class StudioApp {
  static page = new StudioPage();
  static factsIn = StudioPage.factsIn;
}
