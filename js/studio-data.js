// Pure studio catalog, pricing rules, and validation for IndieForge Studio.
// Contains no DOM access so both the live page and bridge/bridge-actions.js can import it.

export const STUDIO_SERVICES = Object.freeze([
  Object.freeze({
    id: "video-editing-pack",
    name: "Video Editing Pack",
    category: "Video",
    basePriceUsd: 4,
    turnaroundDays: 3,
    revisionsIncluded: 2,
    deliverables: [
      "Up to 15-minute edited video cut",
      "Color grading and audio loudness mastering",
      "Burned-in or SRT captions",
      "16:9 master plus 2 vertical 9:16 teaser clips",
    ],
    summary: "End-to-end editing, color, pacing, and captions for indie launch trailers, devlogs, and YouTube episodes.",
  }),
  Object.freeze({
    id: "roblox-solo-prod",
    name: "Roblox Solo Production",
    category: "Game Dev",
    basePriceUsd: 8,
    turnaroundDays: 7,
    revisionsIncluded: 2,
    deliverables: [
      "Core Luau gameplay loop and modular scripts",
      "Environment lighting and map polish pass",
      "HUD and inventory UI integration",
      "Playtest checklist and deployment handoff",
    ],
    summary: "Complete solo-scale Roblox experience slice built cleanly in Luau with polished HUD and QA documentation.",
  }),
  Object.freeze({
    id: "ai-workflow-setup",
    name: "AI Workflow Setup",
    category: "Automation",
    basePriceUsd: 6,
    turnaroundDays: 4,
    revisionsIncluded: 2,
    deliverables: [
      "Agentic workflow design and tool schema spec",
      "Prompt templates and grounding validation suite",
      "Local or BYOK browser deployment starter",
      "Runbook and operator handoff guide",
    ],
    summary: "Structured AI automation and open agentic web tooling configured for indie creators and small product teams.",
  }),
  Object.freeze({
    id: "web-prototype-sprint",
    name: "Web Prototype Sprint",
    category: "Web",
    basePriceUsd: 10,
    turnaroundDays: 5,
    revisionsIncluded: 2,
    deliverables: [
      "Responsive interactive web prototype (HTML/CSS/ES modules)",
      "Interactive pricing, cart, or workflow state engine",
      "Automated unit test suite",
      "Static hosting package ready for GitHub Pages or Netlify",
    ],
    summary: "Rapid 5-day build of an interactive static web MVP with production polish and zero backend lock-in.",
  }),
  Object.freeze({
    id: "motion-graphics-pack",
    name: "Motion Graphics Pack",
    category: "Motion",
    basePriceUsd: 4,
    turnaroundDays: 4,
    revisionsIncluded: 2,
    deliverables: [
      "Custom animated logo sting (intro and outro)",
      "4 lower-third title templates",
      "Scene transition stingers",
      "4K ProRes 4444 / WebM transparent exports",
    ],
    summary: "Crisp kinetic typography, logo stings, and transparent overlay kits tailored for streams and product demos.",
  }),
]);

export const STUDIO_POLICIES = Object.freeze({
  currency: "USD",
  rushSurchargePercent: 25,
  rushDayMultiplier: 0.6,
  extraRevisionPriceUsd: 1,
  maxExtraRevisions: 5,
  maxQuantityPerService: 10,
  studioHours: "Mon-Fri 09:00-18:00 UTC",
  contactEmail: "hello@indieforge.example",
  demoNotice: "Demo studio portal: briefs submitted here generate a local demo confirmation receipt with no real payment or billing.",
  partnerRenderDeskUrl: "https://khoangye536.github.io/renderdesk-agentic-partner/",
  partnerRenderDeskName: "RenderDesk Partner",
  unsupported: [
    "Real payment processing or credit card billing",
    "Live invoices, subscriptions, or refunds",
    "Direct raw footage or binary file uploads",
    "Custom legal NDA or contract negotiation",
    "Reserving RenderDesk render slots directly on this page",
  ],
});

/**
 * Format an integer USD amount for display.
 *
 * :param amountUsd: Dollar amount.
 * :return: Formatted string such as "$1,200".
 */
export function formatUsd(amountUsd) {
  return `$${Number(amountUsd).toLocaleString("en-US", {minimumFractionDigits:Number.isInteger(amountUsd) ? 0 : 2})}`;
}

/**
 * Return all valid service IDs.
 *
 * :return: Array of service id strings.
 */
export function serviceIds() {
  return STUDIO_SERVICES.map((s) => s.id);
}

/**
 * Find a service by ID.
 *
 * :param id: Service id.
 * :return: Service object or null.
 */
export function findService(id) {
  return STUDIO_SERVICES.find((s) => s.id === id) || null;
}

/**
 * Filter services by optional category (case-insensitive).
 *
 * :param category: Optional category string.
 * :return: Plain JSON list of services.
 */
export function listServicesData(category = "") {
  const filter = String(category || "").trim().toLowerCase();
  const matches = filter
    ? STUDIO_SERVICES.filter((s) => s.category.toLowerCase() === filter)
    : STUDIO_SERVICES;
  return matches.map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    basePriceUsd: s.basePriceUsd,
    basePriceFormatted: formatUsd(s.basePriceUsd),
    turnaroundDays: s.turnaroundDays,
    revisionsIncluded: s.revisionsIncluded,
    summary: s.summary,
  }));
}

/**
 * Return full details for one service ID.
 *
 * :param serviceId: Service id.
 * :return: Plain JSON detail object or {ok: false, reason}.
 */
export function getServiceDetailsData(serviceId) {
  const service = findService(serviceId);
  if (!service) {
    return {
      ok: false,
      field: "serviceId",
      reason: `Unknown service "${serviceId}". Available services: ${serviceIds().join(", ")}.`,
    };
  }
  return {
    ok: true,
    service: {
      id: service.id,
      name: service.name,
      category: service.category,
      basePriceUsd: service.basePriceUsd,
      basePriceFormatted: formatUsd(service.basePriceUsd),
      turnaroundDays: service.turnaroundDays,
      revisionsIncluded: service.revisionsIncluded,
      deliverables: [...service.deliverables],
      summary: service.summary,
    },
    pricingRules: {
      rushSurchargePercent: STUDIO_POLICIES.rushSurchargePercent,
      extraRevisionPriceUsd: STUDIO_POLICIES.extraRevisionPriceUsd,
      maxExtraRevisions: STUDIO_POLICIES.maxExtraRevisions,
    },
  };
}

/**
 * Compute a deterministic project quote from one or more service IDs.
 *
 * :param options: { serviceIds, rush, extraRevisions }
 * :return: Plain JSON quote breakdown or {ok: false, reason, field}.
 */
export function estimateQuoteData({ serviceIds: ids, rush = false, extraRevisions = 0 } = {}) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return {
      ok: false,
      field: "serviceIds",
      reason: "Choose at least one service to estimate a quote.",
    };
  }
  const extraRevNum = Number(extraRevisions ?? 0);
  if (!Number.isInteger(extraRevNum) || extraRevNum < 0 || extraRevNum > STUDIO_POLICIES.maxExtraRevisions) {
    return {
      ok: false,
      field: "extraRevisions",
      reason: `Extra revisions must be a whole number between 0 and ${STUDIO_POLICIES.maxExtraRevisions}.`,
    };
  }

  const lineMap = new Map();
  for (const id of ids) {
    const svc = findService(id);
    if (!svc) {
      return {
        ok: false,
        field: "serviceIds",
        reason: `Unknown service "${id}". Available services: ${serviceIds().join(", ")}.`,
      };
    }
    const existing = lineMap.get(id);
    if (existing) {
      existing.quantity += 1;
    } else {
      lineMap.set(id, { service: svc, quantity: 1 });
    }
  }

  const items = [];
  let baseSubtotalUsd = 0;
  let longestDays = 0;
  let totalServiceCount = 0;

  for (const { service, quantity } of lineMap.values()) {
    const lineTotalUsd = service.basePriceUsd * quantity;
    baseSubtotalUsd += lineTotalUsd;
    longestDays = Math.max(longestDays, service.turnaroundDays);
    totalServiceCount += quantity;
    items.push({
      id: service.id,
      name: service.name,
      quantity,
      unitPriceUsd: service.basePriceUsd,
      unitPriceFormatted: formatUsd(service.basePriceUsd),
      lineTotalUsd,
      lineTotalFormatted: formatUsd(lineTotalUsd),
      turnaroundDays: service.turnaroundDays,
    });
  }

  const rushEnabled = Boolean(rush);
  const rushFeeUsd = rushEnabled
    ? Math.round(baseSubtotalUsd * STUDIO_POLICIES.rushSurchargePercent) / 100
    : 0;
  const extraRevisionsUsd = extraRevNum * STUDIO_POLICIES.extraRevisionPriceUsd;
  const totalUsd = baseSubtotalUsd + rushFeeUsd + extraRevisionsUsd;
  const multiPackExtraDays = Math.max(0, totalServiceCount - 1);
  const rawDays = longestDays + multiPackExtraDays;
  const estimatedDays = rushEnabled
    ? Math.max(2, Math.ceil(rawDays * STUDIO_POLICIES.rushDayMultiplier))
    : rawDays;

  return {
    ok: true,
    currency: STUDIO_POLICIES.currency,
    items,
    rush: rushEnabled,
    extraRevisions: extraRevNum,
    baseSubtotalUsd,
    baseSubtotalFormatted: formatUsd(baseSubtotalUsd),
    rushFeeUsd,
    rushFeeFormatted: formatUsd(rushFeeUsd),
    extraRevisionsUsd,
    extraRevisionsFormatted: formatUsd(extraRevisionsUsd),
    totalUsd,
    totalFormatted: formatUsd(totalUsd),
    estimatedTurnaroundDays: estimatedDays,
  };
}

/**
 * Validate a demo project brief submission without mutating state.
 *
 * :param params: { briefItems, clientName, clientEmail, projectNotes, rush, extraRevisions, expectedVersion, currentVersion }
 * :return: { ok: true, summary, ... } or { ok: false, reason, field }.
 */
export function validateBriefSubmission({
  briefItems,
  clientName,
  clientEmail,
  projectNotes = "",
  rush = false,
  extraRevisions = 0,
  expectedVersion,
  currentVersion,
}) {
  if (!Array.isArray(briefItems) || briefItems.length === 0) {
    return {
      ok: false,
      field: "brief",
      reason: "Your project brief cart is empty. Add at least one service before submitting.",
    };
  }
  if (!Number.isInteger(expectedVersion) || expectedVersion !== currentVersion) {
    return {
      ok: false,
      field: "expectedVersion",
      reason: `Your project brief changed (expected version ${expectedVersion}, current version ${currentVersion}). Read the brief again and confirm the updated items.`,
    };
  }
  const name = String(clientName || "").trim();
  if (name.length < 2 || name.length > 80) {
    return {
      ok: false,
      field: "clientName",
      reason: "Enter a client name between 2 and 80 characters.",
    };
  }
  const email = String(clientEmail || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) {
    return {
      ok: false,
      field: "clientEmail",
      reason: "Enter a valid contact email address (for example alex@studio.example).",
    };
  }
  const notes = String(projectNotes || "").trim();
  if (notes.length > 500) {
    return {
      ok: false,
      field: "projectNotes",
      reason: "Keep project notes to 500 characters or fewer.",
    };
  }

  const expandedIds = [];
  for (const item of briefItems) {
    for (let i = 0; i < item.quantity; i += 1) {
      expandedIds.push(item.id);
    }
  }
  const quote = estimateQuoteData({
    serviceIds: expandedIds,
    rush: Boolean(rush),
    extraRevisions: Number(extraRevisions ?? 0),
  });
  if (!quote.ok) {
    return quote;
  }

  return {
    ok: true,
    clientName: name,
    clientEmail: email,
    projectNotes: notes,
    quote,
    itemsLabel: quote.items.map((item) => `${item.quantity}x ${item.name} (${item.lineTotalFormatted})`).join(", "),
  };
}
