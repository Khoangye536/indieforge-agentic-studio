# IndieForge Studio — Open Agentic Website

**IndieForge Studio** is a live Open Agentic Web digital production studio built with the official [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web) browser runtime and peer-linked to **RenderDesk Partner**.

- **Live Site:** https://khoangye536.github.io/indieforge-agentic-studio/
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
  - Strictly **never stores API keys, cookies, or OAuth tokens** (and redacts accidental key-like strings before saving).

## Linked Site (`RenderDesk Partner`)

- **Partner Network URL:** `https://khoangye536.github.io/renderdesk-agentic-partner/renderdesk_partner`
- Before contacting a third-party origin, the runtime displays a consent card naming the partner, its host, and the first 140 characters of the request. **Always allow** skips the card for that host until the page is reloaded.
- Requests never include visitor names, emails, phone numbers, or booking codes; visitors can review every request before allowing it.
- The partner network runs inside the visitor's browser using the visitor's BYOK key and accesses only the public read actions shared by RenderDesk Partner's `bridge/bridge-actions.js`. A partner call costs more than the consent card's initial token estimate.

## Privacy & BYOK Model Notice

The assistant sends your chat messages and the page data it reads to the LLM provider you configure in **⚙ AI model settings**. If you test with your own API key locally, use a low spending limit, then select **Delete setup** under **Advanced settings (optional)** and close the tab when finished.

## Running & Testing Locally

```bash
node ../_ref-agentic-web/skills/agentify-website/scripts/build_network.mjs indieforge_studio.hocon --manifest agent-manifest.json --check
node --test "tests/*.test.mjs"
node ../_ref-agentic-web/skills/agentify-website/scripts/serve_site.mjs . --port 8080 --open-as 127.0.0.1
```
