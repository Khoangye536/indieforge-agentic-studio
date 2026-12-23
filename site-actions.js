// Registers IndieForge Studio's page operations with the browser agent runtime.
// agent-manifest.json loads this module through "actions.module".
import { StudioApp } from "./js/studio-app.js";

/**
 * Wraps StudioApp.page operations as grounded website_* tools.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.listServicesAction());
    actions.register(SiteActions.getServiceDetailsAction());
    actions.register(SiteActions.estimateQuoteAction());
    actions.register(SiteActions.addToBriefAction());
    actions.register(SiteActions.removeFromBriefAction());
    actions.register(SiteActions.viewBriefAction());
    actions.register(SiteActions.submitBriefAction());
  }

  static listServicesAction() {
    return {
      name: "list_services",
      description: "Read IndieForge Studio's production service catalog (ids, categories, prices, turnaround days, included revisions) and page facts including studio hours, pricing rules, unsupported services, and the RenderDesk Partner link. Changes nothing. Call before answering about services, policies, or partner links.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          category: {
            type: "string",
            enum: ["Video", "Game Dev", "Automation", "Web", "Motion"],
            description: "Optional category filter. Omit to list all services.",
          },
        },
      },
      execute: (args) => StudioApp.page.listServices(args || {}),
    };
  }

  static getServiceDetailsAction() {
    return {
      name: "get_service_details",
      description: "Read full deliverables, turnaround days, included revisions, and pricing rules for one studio service ID. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId"],
        properties: {
          serviceId: {
            type: "string",
            enum: StudioApp.page.catalogIds(),
            description: "Service id from website_list_services.",
          },
        },
      },
      execute: (args) => StudioApp.page.getServiceDetails(args),
    };
  }

  static estimateQuoteAction() {
    return {
      name: "estimate_quote",
      description: "Calculate an itemized USD quote and estimated turnaround days for one or more service IDs, with optional rush turnaround (+25%) and extra revision rounds ($85 each, 0-5). Changes nothing on the page.",
      effect: "read",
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
              enum: StudioApp.page.catalogIds(),
            },
            description: "List of service IDs to include in the quote.",
          },
          rush: {
            type: "boolean",
            description: "Set true to apply the +25% rush turnaround option.",
          },
          extraRevisions: {
            type: "integer",
            minimum: 0,
            maximum: 5,
            description: "Number of extra revision rounds (0 to 5, $85 each).",
          },
        },
      },
      execute: (args) => StudioApp.page.estimateQuote(args),
    };
  }

  static addToBriefAction() {
    return {
      name: "add_to_brief",
      description: "Call it only when the visitor asks, with a serviceId from website_list_services. Adds a quantity of one service pack to the visible Project Brief cart and returns the updated brief and version. Does not submit the brief.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "quantity"],
        properties: {
          serviceId: {
            type: "string",
            enum: StudioApp.page.catalogIds(),
            description: "Service id from website_list_services.",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "How many units of this service pack to add (1-10).",
          },
        },
      },
      execute: (args) => StudioApp.page.addToBrief(args),
    };
  }

  static removeFromBriefAction() {
    return {
      name: "remove_from_brief",
      description: "Call it only when the visitor asks. Removes or decrements a service pack in the visible Project Brief cart and returns the updated brief and version. Omit quantity to remove all units of that service.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId"],
        properties: {
          serviceId: {
            type: "string",
            enum: StudioApp.page.catalogIds(),
            description: "Service id currently in the brief.",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "Optional units to remove; omit to remove the entire line.",
          },
        },
      },
      execute: (args) => StudioApp.page.removeFromBrief(args),
    };
  }

  static viewBriefAction() {
    return {
      name: "view_brief",
      description: "Read the current Project Brief cart items, base subtotal, version number, latest demo submission receipt, and studio page facts. Call it again in each turn that needs brief state.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
      execute: () => StudioApp.page.viewBrief(),
    };
  }

  static submitBriefAction() {
    return {
      name: "submit_brief",
      description: "Submit the confirmed Demo Project Brief for the current cart. First ask the visitor for clientName and clientEmail (plus optional projectNotes, rush, extraRevisions). In the same turn you call it, first call website_view_brief and wait for its result so you pass the latest expectedVersion. The browser asks the visitor to confirm before running.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["clientName", "clientEmail", "expectedVersion"],
        properties: {
          clientName: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Client name provided by the visitor.",
          },
          clientEmail: {
            type: "string",
            minLength: 3,
            maxLength: 120,
            description: "Contact email provided by the visitor.",
          },
          projectNotes: {
            type: "string",
            maxLength: 500,
            description: "Optional project notes or timeline preferences.",
          },
          rush: {
            type: "boolean",
            description: "True if the visitor requested +25% rush turnaround.",
          },
          extraRevisions: {
            type: "integer",
            minimum: 0,
            maximum: 5,
            description: "Optional extra revision rounds (0 to 5, $85 each).",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Latest brief version from website_view_brief or the latest brief edit in this turn.",
          },
        },
      },
      execute: (args) => StudioApp.page.submitBrief(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
