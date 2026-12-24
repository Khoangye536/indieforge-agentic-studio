# IndieForge Studio — Open Agentic Website

**IndieForge Studio** is an Open Agentic Web digital production studio built with the official [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web) browser runtime and peer-linked to **RenderDesk Partner**.

- **Deployment target:** https://khoangye536.github.io/indieforge-agentic-studio/
- **Network URL:** `https://khoangye536.github.io/indieforge-agentic-studio/indieforge_studio`
- **Linked Peer Partner:** https://khoangye536.github.io/renderdesk-agentic-partner/ (`renderdesk_partner`)

## Capabilities

- **Grounded Site Actions (`site-actions.js`):**
  - `list_services` (`read`, shared via action bridge with `callerOrigins: ["*"]`)
  - `get_service_details` (`read`, shared via action bridge with `callerOrigins: ["*"]`)
  - `estimate_quote` (`read`, shared via action bridge with `callerOrigins: ["*"]`)
  - `add_to_brief` (`write`, reversible Project Brief cart update)
  - `remove_from_brief` (`write`, reversible Project Brief cart update)
  - `view_brief` (`read`, reads cart items, subtotal, version counter, and latest receipt)
  - `submit_brief` (`irreversible`, triggers explicit visitor confirmation dialog with full itemized review)
- **Local Chat History (`js/chat-history.js`):**
  - Automatically saves user/assistant chat transcripts locally in browser `localStorage` (`indieforge_chat_history_v1`).
  - Supports session list, **New Session**, **View/Restore Prompt**, **Export (.md / .json)**, **Delete Session**, and **Clear All History**.
  - Recognized token patterns are masked on a best-effort basis. Review exported text for private information. Use **Pause chat history** to start a fresh chat without saving a transcript for the rest of the tab session.

## V2 walkthrough

Select Video Editing and Motion Graphics in **Quote estimator**, enable rush and add two extra revisions. The $8 subtotal becomes $12 for three business days. Applying the estimate replaces the cart and carries both options forward. Use **Undo cart** to reverse it. **Save packs** stores IDs, quantities and delivery options separately from transcripts. **Print / PDF** omits the contact form and partner prices.

**Partner check** is a manual, read-only action. It uses the action bridge for 4K availability and voiceover pricing, with no model call. In the paired preview this goes to the second loopback port. The assistant network still points to the configured HTTPS peer.

All prices and operations are illustrative. There is no billing, hosted GPU allocation or external order processing. **Activity** lists recent actions in memory and omits tool arguments.

## Privacy & BYOK Model Notice

Provider settings can persist credentials independently of chat history. The two GitHub Pages URLs share one browser origin. Distinct paths and storage keys do not isolate scripts. Use fictional contact data, avoid pasting secrets in chat, and use separately controlled origins for any production deployment.

The assistant sends your chat messages and the page data it reads to the LLM provider you configure in **⚙ AI model settings**. If you test with your own API key locally, use a low spending limit, then select **Delete setup** under **Advanced settings (optional)** and close the tab when finished.

## Running and testing

Use Node.js 22 or later. From this repository run `node --test "tests/*.test.mjs"`. In the paired distribution, run `node preview.mjs` from the directory containing both sites. For a standalone checkout, serve the site root with a static web server, keeping the bridge, runtime, manifests and network files together.

The browser runtime is vendored from [Agentic Web](https://github.com/cognizant-ai-labs/agentic-web). A scripted model test checks local behavior. Run the upstream conformance checker on the deployed HTTPS URL and validate an actual provider independently before making submission claims.
