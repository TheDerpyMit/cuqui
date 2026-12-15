// The catalogue is loaded once, on the first bang in any window.
let aliases;
function catalogue() {
  if (aliases) return aliases;
  const { entries } = ChromeUtils.importESModule("moz-src:///browser/components/cuqui/CuquiBangData.sys.mjs");
  aliases = new Map();
  for (const [name, tags, template] of entries) {
    for (const tag of tags) aliases.set(tag.toLowerCase(), { name, template });
  }
  return aliases;
}

export function matchBang(input) {
  const match = /^\s*!([^\s]*)(?:\s+([\s\S]*))?$/.exec(input);
  if (!match) return null;
  const typed = match[1].toLowerCase();
  const terms = match[2]?.trim() || "";
  const all = catalogue();
  let tag = typed;
  if (!typed) tag = "g";
  else if (!all.has(tag)) {
    tag = "";
    for (const candidate of all.keys()) {
      if (candidate.startsWith(typed) && (!tag || candidate.length < tag.length)) {
        tag = candidate;
        if (tag.length === typed.length + 1) break;
      }
    }
  }
  if (!tag) return null;
  const { name, template } = all.get(tag);
  try {
    const url = new URL(template.replaceAll("{searchTerms}", encodeURIComponent(terms)));
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return {
      tag, name, host: url.hostname, completion: "!" + tag + " " + terms,
      target: tag === typed ? (terms ? url.href : url.origin + "/") : null,
    };
  } catch {
    return null;
  }
}

export function attachBangs(win) {
  const bar = win.gURLBar;
  const field = bar?.inputField;
  if (!field) return;
  const hint = win.document.createXULElement("label");
  hint.id = "cuqui-bang-hint";
  hint.hidden = true;
  hint.setAttribute("role", "status");
  const container = field.closest(".urlbar-input-container") || field.parentNode;
  container.appendChild(hint);
  function refresh() {
    const bang = matchBang(field.value);
    hint.hidden = !bang;
    if (!bang) return;
    hint.setAttribute("value", bang.target ? bang.name : `Tab → !${bang.tag} · ${bang.name}`);
    hint.setAttribute("tooltiptext", bang.host);
  }
  function hide() { hint.hidden = true; }
  function handle(event) {
    const click = event.type === "click";
    if (click ? !event.target.closest?.("#urlbar-go-button") :
        (!event.composedPath().includes(field) || !["Enter", "Tab"].includes(event.key))) return;
    if (!event.isTrusted || event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey) return;
    const bang = matchBang(field.value);
    if (!bang) return;
    const complete = event.key === "Tab";
    if (complete ? bang.target && field.value.includes(" ") : !bang.target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (complete) {
      bar.value = bang.completion;
      field.setSelectionRange(field.value.length, field.value.length);
      field.dispatchEvent(new win.Event("input", { bubbles: true }));
      refresh();
      return;
    }
    bar.view.close();
    hide();
    bar.handleRevert();
    win.openLinkIn(bang.target, event.altKey ? "tab" : "current", {
      triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({}),
    });
  }
  field.addEventListener("input", refresh);
  field.addEventListener("focus", refresh);
  field.addEventListener("blur", hide);
  win.addEventListener("keydown", handle, true);
  win.addEventListener("click", handle, true);
  return () => {
    field.removeEventListener("input", refresh);
    field.removeEventListener("focus", refresh);
    field.removeEventListener("blur", hide);
    win.removeEventListener("keydown", handle, true);
    win.removeEventListener("click", handle, true);
    hint.remove();
  };
}
