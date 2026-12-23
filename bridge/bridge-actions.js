// Public read actions IndieForge Studio shares with other agentic websites via its action bridge.
// Loaded inside bridge/action-bridge.html (hidden frame with no main page DOM).
import {
  STUDIO_POLICIES,
  estimateQuoteData,
  getServiceDetailsData,
  listServicesData,
  serviceIds,
} from "../js/studio-data.js";
import { trustedHtml } from "../runtime/trusted-types.js";

class BridgeActions {
  /**
   * Public studio catalog & quote reads expose only facts visible on the public homepage,
   * so any agentic site on the web may query them.
   */
  static EVERY_SITE = ["*"];

  static PAGE = new URL("../index.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.listServicesAction());
    actions.register(BridgeActions.getServiceDetailsAction());
    actions.register(BridgeActions.estimateQuoteAction());
  }

  static listServicesAction() {
    return {
      name: "list_services",
      description: "Read IndieForge Studio's public production service catalog (ids, categories, prices, turnaround days, included revisions) and studio page facts. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          category: {
            type: "string",
            enum: ["Video", "Game Dev", "Automation", "Web", "Motion"],
            description: "Optional category filter.",
          },
        },
      },
      execute: BridgeActions.listServices,
    };
  }

  static async listServices(args = {}) {
    const services = listServicesData(args.category || "");
    let partnerUrl = STUDIO_POLICIES.partnerRenderDeskUrl;
    let studioHours = STUDIO_POLICIES.studioHours;
    if (typeof DOMParser !== "undefined") {
      try {
        const page = await BridgeActions.readPage(BridgeActions.PAGE);
        partnerUrl = page.querySelector("#partner-renderdesk-link")?.href || partnerUrl;
        studioHours = page.querySelector("#studio-hours")?.textContent?.trim() || studioHours;
      } catch {
        // Fallback to pure data constants if fetch is unavailable.
      }
    }
    return {
      ok: true,
      category: String(args.category || "").trim() || "All",
      count: services.length,
      services,
      pageFacts: {
        studioName: "IndieForge Studio",
        studioHours,
        contactEmail: STUDIO_POLICIES.contactEmail,
        demoNotice: STUDIO_POLICIES.demoNotice,
        partnerRenderDesk: {
          name: STUDIO_POLICIES.partnerRenderDeskName,
          url: partnerUrl,
        },
        unsupported: [...STUDIO_POLICIES.unsupported],
      },
    };
  }

  static getServiceDetailsAction() {
    return {
      name: "get_service_details",
      description: "Read full deliverables, turnaround days, and pricing rules for one IndieForge Studio service ID. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId"],
        properties: {
          serviceId: {
            type: "string",
            enum: serviceIds(),
            description: "Service id from website_list_services.",
          },
        },
      },
      execute: (args) => getServiceDetailsData(args.serviceId),
    };
  }

  static estimateQuoteAction() {
    return {
      name: "estimate_quote",
      description: "Calculate an itemized USD quote and estimated turnaround days for one or more IndieForge Studio service IDs, with optional rush (+25%) and extra revisions ($85 each, 0-5). Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceIds"],
        properties: {
          serviceIds: {
            type: "array",
            minItems: 1,
            maxItems: 10,
            items: {
              type: "string",
              enum: serviceIds(),
            },
            description: "Service IDs to quote.",
          },
          rush: {
            type: "boolean",
            description: "True for +25% rush turnaround.",
          },
          extraRevisions: {
            type: "integer",
            minimum: 0,
            maximum: 5,
            description: "Extra revision rounds (0-5).",
          },
        },
      },
      execute: (args) => estimateQuoteData(args),
    };
  }

  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
