const DEFAULTS = {
  masterBlur: true,
  blurChats: true,
  blurPics: true,
  blurNames: true,
  blurMessages: true,
  blurMedia: true,
  blurInput: false,
  autoBlurTab: false,
  noDelay: false,
  blurStrength: 8,
  autoSend: false,
  lockPass: "",
  autoLockMins: 0,
  isLocked: false,
  recoveryHash: "",
  chatMeta: {},
  replies: [
    { id: "1", trigger: "/hi", title: "Greeting", text: "Assalam o Alaikum! Ji batayein, main aapki kya madad kar sakta hoon?", image: "" },
    { id: "2", trigger: "/cod", title: "COD Order", text: "Apna Name, Complete Address aur Phone Number bhej dein, COD par parcel dispatch ho jayega.", image: "" }
  ]
};

const KEYS = [
  "masterBlur",
  "blurChats",
  "blurPics",
  "blurNames",
  "blurMessages",
  "blurMedia",
  "blurInput",
  "autoBlurTab",
  "noDelay",
  "autoSend"
];

let pendingImg = "";
let allMeta = {};
let curFilter = "ALL";
let curLockPass = "";
let curRecHash = "";
let isLockedState = false;

function genRec() {
  const s = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let r = "PWA-";
  for (let i = 0; i < 6; i++) r += s[Math.floor(Math.random() * s.length)];
  return r;
}

async function hashPin(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

function el(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt !== undefined) n.textContent = txt;
  return n;
}

function lockedMsg(msg) {
  const d = el("div", "", msg);
  d.style.cssText = "text-align:center;color:#8696a0;font-size:11px;padding:18px";
  return d;
}

function sendToActiveTab(message) {
  if (!chrome.tabs || !chrome.tabs.query) return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (chrome.runtime.lastError || !tabs || !tabs[0] || !tabs[0].id) return;
    chrome.tabs.sendMessage(tabs[0].id, message, () => {
      void chrome.runtime.lastError;
    });
  });
}

document.querySelectorAll(".tab").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab,.pane").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    const targetPane = document.getElementById(b.dataset.t);
    if (targetPane) targetPane.classList.add("active");
  });
});

document.querySelectorAll(".flt").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".flt").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    curFilter = b.dataset.f;
    renderOrders(allMeta);
  });
});

function renderReplies(list) {
  const box = document.getElementById("rList");
  if (!box) return;
  box.textContent = "";
  if (isLockedState) {
    box.appendChild(lockedMsg("Locked: Unlock WhatsApp Web first."));
    return;
  }
  (list || []).forEach((r) => {
    const d = el("div", "r-item");
    if (r.image && typeof r.image === "string" && r.image.startsWith("data:image/")) {
      const im = el("img", "r-thumb");
      im.src = r.image;
      d.appendChild(im);
    }
    const info = el("div", "r-info");
    const top = el("div", "r-top", r.title || "");
    if (r.trigger) top.appendChild(el("span", "r-trig", r.trigger));
    info.appendChild(top);
    info.appendChild(el("div", "r-txt", r.text || ""));
    d.appendChild(info);

    const acts = el("div", "r-acts");
    const bs = el("button", "b-send", "Paste");
    bs.addEventListener("click", () => {
      sendToActiveTab({ type: "SEND_REPLY", reply: r, text: r.text });
    });

    const bd = el("button", "b-del", "x");
    bd.addEventListener("click", () => {
      const upd = (list || []).filter((x) => x.id !== r.id);
      chrome.storage.local.set({ replies: upd }, () => renderReplies(upd));
    });

    acts.appendChild(bs);
    acts.appendChild(bd);
    d.appendChild(acts);
    box.appendChild(d);
  });
}

function renderOrders(meta) {
  allMeta = meta || {};
  const keys = Object.keys(allMeta);
  let o = 0, p = 0, s = 0;
  keys.forEach((k) => {
    const m = allMeta[k] || {};
    if (m.label === "Order") o++;
    if (m.label === "Paid") p++;
    if (m.label === "Sent") s++;
  });

  const cOrd = document.getElementById("cOrd");
  const cPaid = document.getElementById("cPaid");
  const cSent = document.getElementById("cSent");
  if (cOrd) cOrd.textContent = o;
  if (cPaid) cPaid.textContent = p;
  if (cSent) cSent.textContent = s;

  const box = document.getElementById("oList");
  if (!box) return;
  box.textContent = "";

  if (isLockedState) {
    box.appendChild(lockedMsg("Locked: Unlock WhatsApp Web to view Orders & Notes."));
    return;
  }

  keys.forEach((k) => {
    const m = allMeta[k] || {};
    if (curFilter !== "ALL" && m.label !== curFilter) return;
    const d = el("div", "r-item");
    const info = el("div", "r-info");
    const top = el("div", "r-top", k);
    if (m.label) top.appendChild(el("span", "r-trig", m.label));
    info.appendChild(top);
    info.appendChild(el("div", "r-txt", m.note || "No note"));
    d.appendChild(info);

    const bd = el("button", "b-del", "x");
    bd.addEventListener("click", () => {
      const cp = Object.assign({}, allMeta);
      delete cp[k];
      chrome.storage.local.set({ chatMeta: cp }, () => renderOrders(cp));
    });

    d.appendChild(bd);
    box.appendChild(d);
  });

  if (!box.children.length) {
    box.appendChild(lockedMsg("Open any WhatsApp chat & click Order / Paid / Sent / Note pill"));
  }
}

function applyLockUI() {
  ["masterBlur", "exportBtn", "importBtn", "addBtn"].forEach((id) => {
    const n = document.getElementById(id);
    if (n) n.disabled = isLockedState;
  });
}

chrome.storage.local.get(DEFAULTS, (res) => {
  const data = Object.assign({}, DEFAULTS, res || {});
  curLockPass = data.lockPass || "";
  curRecHash = data.recoveryHash || "";
  isLockedState = !!(data.isLocked && curLockPass);

  KEYS.forEach((k) => {
    const n = document.getElementById(k);
    if (n) {
      n.checked = !!data[k];
      n.addEventListener("change", () => {
        if (k === "masterBlur" && isLockedState) {
          n.checked = true;
          return;
        }
        chrome.storage.local.set({ [k]: n.checked });
      });
    }
  });

  const rng = document.getElementById("blurStrength");
  const bv = document.getElementById("bVal");
  if (rng && bv) {
    const val = Number(data.blurStrength) || 8;
    rng.value = val;
    bv.textContent = val + "px";
    rng.addEventListener("input", () => {
      const num = Number(rng.value) || 8;
      bv.textContent = num + "px";
      chrome.storage.local.set({ blurStrength: num });
    });
  }

  const lp = document.getElementById("lockPass");
  const al = document.getElementById("autoLockMins");
  if (lp) {
    lp.value = "";
    lp.placeholder = curLockPass ? "PIN Set" : "Set PIN / Pass";
    lp.addEventListener("change", async () => {
      const v = lp.value.trim();
      if (!v) return;
      if (curLockPass) {
        const old = prompt("Enter current PIN to change:");
        const oh = old ? await hashPin(old) : "";
        if (!oh || (oh !== curLockPass && oh !== curRecHash)) {
          alert("Wrong current PIN!");
          lp.value = "";
          return;
        }
      }
      const cf = prompt("Confirm your new PIN:");
      if (cf !== null && cf !== "" && cf !== v) {
        alert("PINs do not match! Try again.");
        lp.value = "";
        return;
      }
      const h = await hashPin(v);
      const rc = genRec();
      const rh = await hashPin(rc);
      curLockPass = h;
      curRecHash = rh;
      chrome.storage.local.set({ lockPass: h, recoveryHash: rh }, () => {
        lp.value = "";
        lp.placeholder = "PIN Set";
        prompt("SAVE THIS RECOVERY CODE (if you forget PIN):", rc);
      });
    });
  }

  if (al) {
    al.value = data.autoLockMins || 0;
    al.addEventListener("change", () => {
      chrome.storage.local.set({ autoLockMins: Number(al.value) || 0 });
    });
  }

  const lockNowBtn = document.getElementById("lockNowBtn");
  if (lockNowBtn) {
    lockNowBtn.addEventListener("click", async () => {
      const v = lp ? lp.value.trim() : "";
      let h = curLockPass;
      if (v) {
        if (curLockPass) {
          const old = prompt("Enter current PIN to update & lock:");
          if (!old || (await hashPin(old)) !== curLockPass) {
            alert("Wrong current PIN!");
            if (lp) lp.value = "";
            return;
          }
        }
        h = await hashPin(v);
        curLockPass = h;
      }
      if (!h) {
        if (lp) {
          lp.focus();
          lp.placeholder = "Enter PIN first!";
        }
        return;
      }
      isLockedState = true;
      chrome.storage.local.set({ lockPass: h, isLocked: true }, () => {
        if (lp) {
          lp.value = "";
          lp.placeholder = "PIN Set";
        }
        applyLockUI();
        renderReplies([]);
        renderOrders(allMeta);
        sendToActiveTab({ type: "LOCK_NOW" });
      });
    });
  }

  const clrPinBtn = document.getElementById("clrPinBtn");
  if (clrPinBtn) {
    clrPinBtn.addEventListener("click", async () => {
      if (curLockPass) {
        const old = prompt("Enter current PIN to clear:");
        const oh = old ? await hashPin(old) : "";
        if (!oh || (oh !== curLockPass && oh !== curRecHash)) {
          alert("Wrong PIN or Recovery Code!");
          return;
        }
      }
      curLockPass = "";
      curRecHash = "";
      isLockedState = false;
      if (lp) {
        lp.value = "";
        lp.placeholder = "Set PIN / Pass";
      }
      chrome.storage.local.set({ lockPass: "", recoveryHash: "", isLocked: false }, () => {
        applyLockUI();
        chrome.storage.local.get(DEFAULTS, (r2) => {
          renderReplies(r2.replies || []);
          renderOrders(r2.chatMeta || {});
        });
      });
    });
  }

  applyLockUI();
  renderReplies(data.replies || []);
  renderOrders(data.chatMeta || {});
});

const pickImgBtn = document.getElementById("pickImgBtn");
const rImgFile = document.getElementById("rImgFile");
if (pickImgBtn && rImgFile) {
  pickImgBtn.addEventListener("click", () => rImgFile.click());
  rImgFile.addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const rdr = new FileReader();
    rdr.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        const max = 480;
        let w = img.width, h = img.height;
        if (w > max) {
          h = Math.round(h * (max / w));
          w = max;
        }
        c.width = w;
        c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        pendingImg = c.toDataURL("image/jpeg", 0.78);
        pickImgBtn.textContent = "Photo Ready";
      };
      img.src = ev.target.result;
    };
    rdr.readAsDataURL(f);
  });
}

const addBtn = document.getElementById("addBtn");
if (addBtn) {
  addBtn.addEventListener("click", () => {
    if (isLockedState) return;
    const titleEl = document.getElementById("rTitle");
    const trigEl = document.getElementById("rTrig");
    const textEl = document.getElementById("rText");
    const title = titleEl ? titleEl.value.trim() : "";
    let trig = trigEl ? trigEl.value.trim() : "";
    const text = textEl ? textEl.value.trim() : "";
    if (!title || !text) return;
    if (trig && !trig.startsWith("/")) trig = "/" + trig;
    chrome.storage.local.get({ replies: [] }, (res) => {
      const upd = [...(res.replies || []), { id: String(Date.now()), title, trigger: trig, text, image: pendingImg }];
      chrome.storage.local.set({ replies: upd }, () => {
        if (titleEl) titleEl.value = "";
        if (trigEl) trigEl.value = "";
        if (textEl) textEl.value = "";
        pendingImg = "";
        if (pickImgBtn) pickImgBtn.textContent = "+ Product Photo";
        renderReplies(upd);
      });
    });
  });
}

const exportBtn = document.getElementById("exportBtn");
if (exportBtn) {
  exportBtn.addEventListener("click", () => {
    if (isLockedState) return;
    chrome.storage.local.get({ replies: [], chatMeta: {} }, (res) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(res, null, 2)], { type: "application/json" }));
      a.download = "privacy-wa-backup.json";
      a.click();
    });
  });
}

const importBtn = document.getElementById("importBtn");
const importFile = document.getElementById("importFile");
if (importBtn && importFile) {
  importBtn.addEventListener("click", () => {
    if (!isLockedState) importFile.click();
  });
  importFile.addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = (ev) => {
      try {
        const d = JSON.parse(ev.target.result);
        const raw = Array.isArray(d) ? d : (Array.isArray(d.replies) ? d.replies : null);
        if (!raw) {
          alert("Invalid backup format!");
          return;
        }
        const arr = raw
          .filter((x) => x && typeof x.title === "string" && typeof x.text === "string")
          .map((x, i) => ({
            id: String(x.id || Date.now() + i),
            title: x.title,
            trigger: typeof x.trigger === "string" ? x.trigger : "",
            text: x.text,
            image: (typeof x.image === "string" && x.image.startsWith("data:image/")) ? x.image : ""
          }));
        const hasMeta = d && !Array.isArray(d) && d.chatMeta && typeof d.chatMeta === "object";
        if (!confirm("Import " + arr.length + " replies" + (hasMeta ? " & Orders/Notes" : " (existing Orders/Notes will be kept)") + "?")) return;
        const upd = hasMeta ? { replies: arr, chatMeta: d.chatMeta } : { replies: arr };
        chrome.storage.local.set(upd, () => {
          renderReplies(arr);
          if (hasMeta) renderOrders(d.chatMeta);
        });
      } catch (err) {
        alert("Invalid JSON file!");
      }
    };
    r.readAsText(f);
    e.target.value = "";
  });
}

const isEdge = navigator.userAgent.includes("Edg/");
const EDGE_URL = "https://microsoftedge.microsoft.com/addons/detail/fjcjnbaapimegnbejbgboionnedmakak";
const extId = (chrome.runtime && chrome.runtime.id) ? chrome.runtime.id : "";
const CHROME_URL = extId ? ("https://chromewebstore.google.com/detail/" + extId) : EDGE_URL;
const storeUrl = isEdge ? EDGE_URL : CHROME_URL;
const rateBtn = document.getElementById("rateBtn");
if (rateBtn) rateBtn.href = isEdge ? EDGE_URL : (extId ? (CHROME_URL + "/reviews") : EDGE_URL);

const shareBtn = document.getElementById("shareBtn");
if (shareBtn) {
  shareBtn.addEventListener("click", () => {
    navigator.clipboard.writeText(storeUrl);
    shareBtn.textContent = "Copied!";
    setTimeout(() => { shareBtn.textContent = "Share Link"; }, 1500);
  });
}