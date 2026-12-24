// Unit tests for Local Chat History persistence, export, and zero-secret redaction.
import assert from "node:assert/strict";
import test from "node:test";
import { ChatHistoryStore } from "../js/chat-history.js";

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

test("ChatHistoryStore persists sessions, titles from first prompt, and supports delete/clear", () => {
  const storage = new MemoryStorage();
  const store = new ChatHistoryStore("indieforge_chat_history_v1", storage);

  const s1 = store.createSession();
  store.appendTurn(s1.id, "user", "What production packs do you offer?");
  store.appendTurn(s1.id, "assistant", "We offer 5 fixed-price production packs.");

  const s2 = store.createSession();
  store.appendTurn(s2.id, "user", "Check RenderDesk slots for tomorrow.");

  const all = store.loadSessions();
  assert.equal(all.length, 2);
  assert.equal(all.find((s) => s.id === s1.id).title, "What production packs do you offer?");
  assert.equal(all.find((s) => s.id === s1.id).turns.length, 2);

  assert.equal(store.deleteSession(s1.id), true);
  assert.equal(store.loadSessions().length, 1);

  store.clearAll();
  assert.equal(store.loadSessions().length, 0);
});

test("ChatHistoryStore redacts API keys and bearer tokens before persisting or exporting", () => {
  const storage = new MemoryStorage();
  const store = new ChatHistoryStore("indieforge_chat_history_v1", storage);
  const s = store.createSession();

  store.appendTurn(
    s.id,
    "user",
    "My keys otk_test_1234567890 sk-proj-abcdef1234567890 AIzaSyD1234567890123456789012345 Bearer eyJhbGciOiJIUzI1NiJ9.abcdef"
  );

  const rawSaved = storage.getItem("indieforge_chat_history_v1");
  assert.ok(!rawSaved.includes("otk_test_1234567890"));
  assert.ok(!rawSaved.includes("sk-proj-abcdef1234567890"));
  assert.ok(!rawSaved.includes("AIzaSyD1234567890123456789012345"));
  assert.ok(!rawSaved.includes("eyJhbGciOiJIUzI1NiJ9"));
  assert.ok(rawSaved.includes("[REDACTED_KEY]"));

  const md = store.exportMarkdown(s.id, "IndieForge Studio");
  assert.ok(md.includes("# IndieForge Studio — Local Chat History"));
  assert.ok(md.includes("Known key patterns"));

  const json = JSON.parse(store.exportJson(s.id, "IndieForge Studio"));
  assert.equal(json.redaction, "best-effort");
  assert.equal(json.sessions.length, 1);
});

test("Export rechecks legacy titles and transcript text and omits unrelated metadata",()=>{
  const storage = new MemoryStorage();
  storage.setItem("old", JSON.stringify([{id:"sess-1",title:"api_key=fakeprivate",extra:"unwanted", turns:[{text:"sntryh_testexample12345",role:"user"}]}]));
  const store = new ChatHistoryStore("old",storage);
  for (const result of [store.exportMarkdown(),store.exportJson()]) {
    assert.doesNotMatch(result,/fakeprivate|unwanted|testexample12345/);
    assert.match(result,/REDACTED_KEY/);
  }
});
