import {StudioApp} from "./studio-app.js";
import {ActionBridgeClient} from "../runtime/action-transport.js";

const page = StudioApp.page;
const tour = [
  ["Choose your edit","Select Video Editing and Motion Graphics. Compare standard delivery and rush against a $12 budget.", "estimator"],
  ["Review the numbers","Apply the estimate to replace the brief. Undo restores the previous packs. Print a copy without your contact details."],
  ["Check the partner","Use Partner check to fetch sample 4K availability and voiceover costs directly from RenderDesk. These are separate from the studio price. No AI key needed."]
];
const $ = id => document.getElementById(id);
const say = (id, text) => { $(id).textContent = text; };
function record({label, status, ms}) {
  const list = $("events");
  if (!list.dataset.started) { list.replaceChildren(); list.dataset.started = "1"; }
  const li = document.createElement("li");
  const stamp = document.createElement("time");
  stamp.textContent = new Date().toLocaleTimeString();
  li.append(stamp, label, " · ", status || "done", Number.isFinite(ms) ? " · "+Math.round(ms)+" ms" : "");
  list.prepend(li);
  if (list.children.length > 20) list.lastElementChild.remove();
}
document.addEventListener("studio:activity", e => record(e.detail));
function watch(id, fn) {
  new MutationObserver(fn).observe($(id), {childList:true,subtree:true,characterData:true});
  fn();
}
function highlight() {
  for (const a of document.querySelectorAll(".rail nav a")) {
    if (a.hash === (location.hash || "#overview")) a.setAttribute("aria-current","location");
    else a.removeAttribute("aria-current");
  }
}
highlight();
window.addEventListener("hashchange", highlight);
let step = 0;
function showStep() {
  const [title,hint] = tour[step];
  say("tour-step", "WORKSPACE TOUR   /   0"+(step+1)+" OF 0"+tour.length);
  say("tour-title",title);
  say("tour-hint",hint);
  say("tour-next",step === tour.length-1 ? "Try it now →" : "Next →");
}
$("tour").onclick = () => { step=0; showStep(); $("tour-box").showModal(); };
$("tour-close").onclick = () => $("tour-box").close();
$("tour-next").onclick = () => {
  if (++step < tour.length) return showStep();
  $("tour-box").close();
  location.hash = tour[0][2];
  $(tour[0][2]).scrollIntoView();
};

function compare() {
  const ids = [...page.quoteSelection];
  const quote = (rush, extraRevisions) => page.estimateQuote({serviceIds:ids, rush, extraRevisions});
  const extra = page.quoteExtraRevisions;
  const selected = quote(page.quoteRush, extra);
  say("estimate-value",selected.ok ? selected.totalFormatted : "—");
  say("estimate-line",selected.ok ? selected.estimatedTurnaroundDays+" business days" : "Choose your packs");
  $("compare").replaceChildren();
  if (!selected.ok) return say("advice","Select a valid bundle to compare.");
  const budget = $("budget").valueAsNumber;
  const plans = [["Standard",quote(false,extra)],["Rush",quote(true,extra)]];
  if (extra > 0) plans.unshift(["No extras",quote(false,0)]);
  const fits = plans.filter(([,q]) => q.totalUsd <= budget);
  const recommended = fits.sort((a,b)=>a[1].estimatedTurnaroundDays-b[1].estimatedTurnaroundDays || b[1].extraRevisions-a[1].extraRevisions || a[1].totalUsd-b[1].totalUsd)[0];
  for (const [title,q] of plans) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", String(q.rush === page.quoteRush && q.extraRevisions === extra));
    const amount = document.createElement("strong");
    amount.textContent = q.totalFormatted;
    button.append(title,amount,q.estimatedTurnaroundDays+" days");
    button.onclick = () => {
      $("quote-rush").checked = q.rush;
      $("quote-extra-revisions").value = String(q.extraRevisions);
      $("quote-rush").dispatchEvent(new Event("change"));
      $("quote-extra-revisions").dispatchEvent(new Event("input"));
      record({label:"Estimator · "+title,status:q.totalFormatted});
    };
    $("compare").append(button);
  }
  say("advice", !(budget>=0) ? "Enter a budget to compare." : recommended ?
    recommended[0]+" is the fastest fit · $"+(budget-recommended[1].totalUsd).toFixed(2)+" left. Select a plan to update the estimate." :
    "Over budget by at least $"+(plans[0][1].totalUsd-budget).toFixed(2)+". Try removing a pack.");
}
watch("quote-summary",compare);
$("budget").oninput = compare;
watch("brief-total",()=>{
  $("save").disabled = !page.currentQuote().ok;
  if (page.version) record({label:"Project brief v"+page.version,status:$("summary-value").textContent});
});
watch("brief-receipt",()=>{
  if (!$("brief-receipt").hidden && page.latestSubmission) record({label:"Demo receipt · "+page.latestSubmission.receiptId,status:page.latestSubmission.totalFormatted});
});
const key = "indieforge.packs.v2";
const note = msg => say("saved-info", msg);
function syncDraft() {
  let stored = false;
  try { stored = !!localStorage.getItem(key); } catch { note("Local storage is unavailable."); }
  $("restore").disabled = $("forget").disabled = !stored;
}
syncDraft();
window.addEventListener("storage",syncDraft);
$("save").onclick = () => {
  if (!page.currentQuote().ok) return;
  try {
    localStorage.setItem(key, JSON.stringify({items:[...page.brief],...page.options()}));
    note("Saved packs and options in this browser. Contact details and notes excluded.");
    syncDraft();
  } catch { note("Couldn't save. Check storage permissions or quota."); }
};
$("forget").onclick = () => {
  try { localStorage.removeItem(key); syncDraft(); note("Saved copy removed. Your open brief is unchanged."); }
  catch { note("Couldn't remove the saved copy."); }
};
$("restore").onclick = () => {
  try {
    const d = JSON.parse(localStorage.getItem(key));
    const ids = page.catalogIds();
    if (!Array.isArray(d.items) || !d.items.length || d.items.length>ids.length ||
        !d.items.every(pair => Array.isArray(pair) && pair.length===2 && ids.includes(pair[0]) && Number.isInteger(pair[1]) && pair[1]>=1 && pair[1]<=10) ||
        new Map(d.items).size!==d.items.length || typeof d.rush!=="boolean" ||
        !Number.isInteger(d.extraRevisions) || d.extraRevisions<0 || d.extraRevisions>5) throw Error();
    page.remember();
    page.loadDraft(d);
    note("Packs restored. Check the contact fields before confirming.");
  } catch { note("No valid saved brief. Your current brief is unchanged."); }
};
$("proposal").onclick = () => {
  const q = page.currentQuote();
  if (!q.ok) return;
  say("print-sheet", ["IndieForge Studio   /   Project estimate",new Date().toLocaleDateString(),"",
    ...q.items.map(i=>i.quantity+" × "+i.name+"    "+i.lineTotalFormatted),"",
    "Base   "+q.baseSubtotalFormatted, "Rush   "+q.rushFeeFormatted, "Extra revisions ("+q.extraRevisions+")   "+q.extraRevisionsFormatted,
    "Total   "+q.totalFormatted+" USD   ·   "+q.estimatedTurnaroundDays+" business days","",
    "Sample quote only. Partner services excluded. No payment due."].join("\n"));
  window.print();
};

const fields = ["dub","length","stems"];
for (const id of fields) $(id).addEventListener("input",()=>{
  say("partner-output",""); say("peer-value","Check slots ↗"); say("peer-line","4K + voiceover estimate");
});
$("connect").onclick = async () => {
  if (!$("length").value || !$("length").reportValidity()) return say("partner-output","Choose 1–60 whole minutes.");
  const url = new URL("bridge/action-bridge.html", $("partner-renderdesk-link").href);
  const client = new ActionBridgeClient(url.href, "RenderDesk Partner");
  const opts = {language:$("dub").value,durationMinutes:$("length").valueAsNumber,includeSyncedStems:$("stems").checked};
  const execute = (name,args) => client.request("execute",{name,args,requestId:crypto.randomUUID(),slyData:{}});
  const started = performance.now();
  const timeout = setTimeout(()=>client.dispose(),20000);
  for (const id of [...fields,"connect"]) $(id).disabled = true;
  say("partner-output","Reading the RenderDesk demo schedule…");
  try {
    await client.connect();
    const result = await execute("check_render_slots",{packageId:"edge-4k-render"});
    const vo = await execute("estimate_voiceover_pack",opts);
    if (!result.ok || !vo.ok) throw Error();
    const slots = result.slots.filter(s => s.status==="available" && Date.parse(s.startsAt || s.date+"T"+s.window.slice(0,5)+":00Z")>Date.now());
    const first = slots[0];
    say("peer-value", slots.length+" slots");
    say("peer-line",opts.language+" voiceover · "+vo.totalFormatted);
    say("partner-output",(first ? "Next 4K · "+first.date+" · "+first.window+" · "+first.priceFormatted : "No future 4K slots available.")+
      "\n"+vo.languageName+" · "+opts.durationMinutes+" min · "+vo.totalFormatted+" · ~"+vo.estimatedTurnaroundHours+" h\nPartner prices are separate. Nothing reserved.");
    record({label:"Manual · RenderDesk schedule + voiceover",status:"read",ms:performance.now()-started});
  } catch {
    say("peer-value","Retry ↗"); say("peer-line","Partner unavailable");
    say("partner-output","Could not read RenderDesk. Open the partner site or retry. No reservation was made.");
    record({label:"Manual · Partner check",status:"failed"});
  } finally {
    clearTimeout(timeout);
    client.dispose();
    for (const id of [...fields,"connect"]) $(id).disabled = false;
  }
};

let timer;
watch("feedback",()=>{
  clearTimeout(timer);
  if ($("feedback").textContent) timer=setTimeout(()=>say("feedback",""),3200);
});
