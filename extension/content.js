(() => {
  if (window.__PRIVACY_WA_LOADED__) return;
  window.__PRIVACY_WA_LOADED__ = true;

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

  const EXTS = [".apk", ".pdf", ".zip", ".rar", ".7z", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".mp3", ".mp4", ".mkv", ".exe", ".vcf"];
  const DOC_P = ["apk ", "pdf ", "doc ", "docx ", "xls ", "xlsx ", "zip ", "rar "];

  let cfg = Object.assign({}, DEFAULTS);
  let lastAct = Date.now();
  let curChat = "";

  function getStableChatKey(chatName) {
    const active = document.querySelector('#main header [data-testid="conversation-info-header-chat-title"], #main header span[title], #main header h1, #main header h2');
    const row = document.querySelector('#pane-side [aria-selected="true"], #pane-side [data-testid="cell-frame-container"][aria-selected="true"]');
    const attrId = row?.getAttribute("data-id") || row?.closest("[data-id]")?.getAttribute("data-id") || active?.getAttribute("title") || active?.textContent || chatName || "default-chat";
    return String(attrId).trim();
  }

  function safeSet(o, cb) {
    try {
      if (chrome.runtime && chrome.runtime.id) {
        chrome.storage.local.set(o, () => {
          const err = chrome.runtime.lastError;
          if (cb) cb(!err);
        });
      }
    } catch (e) {
      if (cb) cb(false);
    }
  }

  async function hashPin(s) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
  }

  function showToast(msg) {
    let t = document.getElementById("pwa-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "pwa-toast";
      if (document.body) document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(window._pwaT);
    window._pwaT = setTimeout(() => t.classList.remove("show"), 1600);
  }

  function togglePanicMode(forceState) {
    if (!document.body) return;
    const next = typeof forceState === "boolean" ? forceState : !document.body.classList.contains("pwa-panic");
    document.body.classList.toggle("pwa-panic", next);
    showToast(next ? "Panic Mode ON (Hover Reveal Blocked)" : "Panic Mode OFF");
  }

  function applySettings() {
    if (!document.body) return;
    document.documentElement.style.setProperty("--pwa-blur", (cfg.blurStrength || 8) + "px");
    document.body.classList.toggle("pwa-on", !!cfg.masterBlur);
    document.body.classList.toggle("pwa-chats", !!cfg.blurChats);
    document.body.classList.toggle("pwa-pics", !!cfg.blurPics);
    document.body.classList.toggle("pwa-names", !!cfg.blurNames);
    document.body.classList.toggle("pwa-messages", !!cfg.blurMessages);
    document.body.classList.toggle("pwa-media", !!cfg.blurMedia);
    document.body.classList.toggle("pwa-input", !!cfg.blurInput);
    document.body.classList.toggle("pwa-nodelay", !!cfg.noDelay);
    renderLock();
  }

  function renderLock() {
    if (!document.body) return;
    let ov = document.getElementById("pwa-lock");
    if (cfg.isLocked && cfg.lockPass) {
      if (!ov) {
        ov = document.createElement("div");
        ov.id = "pwa-lock";
        ov.innerHTML = '<div id="pwa-lock-box"><h3>Privacy WA Locked</h3><p>Enter password or Recovery Code to unlock</p><input type="password" id="pwa-unlock-in" placeholder="Password"><button id="pwa-unlock-btn">Unlock</button></div>';
        document.body.appendChild(ov);
        const inp = ov.querySelector("#pwa-unlock-in");
        const tryUn = async () => {
          const h = await hashPin(inp.value);
          if (h === cfg.lockPass || (cfg.recoveryHash && h === cfg.recoveryHash)) {
            if (cfg.recoveryHash && h === cfg.recoveryHash) {
              cfg.lockPass = "";
              cfg.recoveryHash = "";
              safeSet({ lockPass: "", recoveryHash: "" });
              showToast("Unlocked with Recovery Code!");
            }
            cfg.isLocked = false;
            lastAct = Date.now();
            safeSet({ isLocked: false, recoveryHash: "" });
            ov.remove();
          } else {
            inp.value = "";
            inp.placeholder = "Wrong Password!";
          }
        };
        ov.querySelector("#pwa-unlock-btn").onclick = tryUn;
        inp.onkeydown = (e) => {
          if (e.key === "Enter") tryUn();
        };
        setTimeout(() => inp.focus(), 50);
      }
    } else if (ov) {
      ov.remove();
    }
  }

  function isPhone(t) {
    if (t.length < 8 || t.length > 20) return false;
    if (t[0] !== "+" && (t[0] < "0" || t[0] > "9")) return false;
    let d = 0;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c >= "0" && c <= "9") d++;
      else if (c !== "+" && c !== " " && c !== "-" && c !== "(" && c !== ")") return false;
    }
    return d >= 8;
  }

  function getActiveChat() {
    const h = document.querySelector("#main header");
    if (!h) return "";
    const sp = h.querySelector("span[dir=auto],span[title]");
    return sp ? (sp.getAttribute("title") || sp.textContent || "").trim() : "";
  }

  function ensureSellerBar() {
    let bar = document.getElementById("pwa-seller-bar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "pwa-seller-bar";
    bar.innerHTML = '<button class="pwa-pill" data-lbl="Order">Order</button><button class="pwa-pill" data-lbl="Paid">Paid</button><button class="pwa-pill" data-lbl="Sent">Sent</button><button class="pwa-pill" id="pwa-note-btn">Note</button>';
    document.body.appendChild(bar);

    const pop = document.createElement("div");
    pop.id = "pwa-note-pop";
    pop.innerHTML = '<div style="font-size:11px;font-weight:700;color:#075e54">Private Customer Note</div><textarea id="pwa-note-ta" placeholder="Order details, advance, city..."></textarea><div style="display:flex;gap:6px"><button id="pwa-note-save" style="flex:1;background:#00a884;color:#fff;border:none;border-radius:6px;padding:5px;font-size:11px;font-weight:700;cursor:pointer">Save</button><button id="pwa-note-close" style="background:#f0f2f5;color:#54656f;border:none;border-radius:6px;padding:5px 8px;font-size:11px;cursor:pointer">Close</button></div>';
    document.body.appendChild(pop);

    bar.querySelectorAll("[data-lbl]").forEach((b) => {
      b.onclick = () => {
        if (!curChat) return;
        const L = b.getAttribute("data-lbl");
        const meta = Object.assign({}, cfg.chatMeta || {});
        const cur = Object.assign({}, meta[curChat] || {});
        cur.label = cur.label === L ? "" : L;
        if (!cur.label && !cur.note) delete meta[curChat];
        else meta[curChat] = cur;
        cfg.chatMeta = meta;
        safeSet({ chatMeta: meta });
        updateSellerUI();
        tagAll();
      };
    });

    bar.querySelector("#pwa-note-btn").onclick = () => {
      if (!curChat) return;
      const m = (cfg.chatMeta || {})[curChat] || {};
      pop.querySelector("#pwa-note-ta").value = m.note || "";
      pop.style.display = pop.style.display === "block" ? "none" : "block";
    };

    pop.querySelector("#pwa-note-close").onclick = () => {
      pop.style.display = "none";
    };

    pop.querySelector("#pwa-note-save").onclick = () => {
      if (!curChat) return;
      const txt = pop.querySelector("#pwa-note-ta").value.trim();
      const meta = Object.assign({}, cfg.chatMeta || {});
      const cur = Object.assign({}, meta[curChat] || {});
      cur.note = txt;
      if (!cur.label && !cur.note) delete meta[curChat];
      else meta[curChat] = cur;
      cfg.chatMeta = meta;
      safeSet({ chatMeta: meta }, (ok) => {
        if (ok) {
          pop.style.display = "none";
          updateSellerUI();
          showToast("Customer note saved!");
        } else {
          showToast("Save failed! Storage full?");
        }
      });
    };

    return bar;
  }

  function updateSellerUI() {
    if (!document.body) return;
    const bar = ensureSellerBar();
    const name = getActiveChat();
    if (name !== curChat) {
      const p = document.getElementById("pwa-note-pop");
      if (p) p.style.display = "none";
    }
    curChat = name;
    if (!name) {
      bar.style.display = "none";
      return;
    }
    bar.style.display = "flex";
    const m = (cfg.chatMeta || {})[name] || {};
    bar.querySelectorAll("[data-lbl]").forEach((b) => {
      const L = b.getAttribute("data-lbl");
      b.className = "pwa-pill" + (m.label === L ? (L === "Order" ? " act-order" : L === "Paid" ? " act-paid" : " act-sent") : "");
    });
    const nb = bar.querySelector("#pwa-note-btn");
    nb.className = "pwa-pill" + (m.note ? " has-note" : "");
    nb.textContent = m.note ? "Note *" : "Note";
  }

  function tagAll() {
    if (!chrome.runtime || !chrome.runtime.id || !document.body) return;
    const side = document.getElementById("pane-side");
    const sideW = side ? side.getBoundingClientRect().right : 350;

    if (cfg.masterBlur) {
      document.querySelectorAll("img").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (r.left < 72 && r.width >= 20 && r.width <= 58) {
          el.setAttribute("data-pwa-pic", "1");
          return;
        }
        if (!el.closest("#pane-side") && r.left >= sideW - 10 && r.top >= 0 && r.top < 70 && r.width >= 18 && r.width <= 75) {
          el.setAttribute("data-pwa-pic", "1");
          if (el.parentElement && el.parentElement.getBoundingClientRect().width <= 75) el.parentElement.setAttribute("data-pwa-pic", "1");
          return;
        }
        if (!el.closest("#pane-side") && !el.closest("footer") && r.left >= sideW - 5 && r.top >= 70) {
          if (r.width <= 54 && r.height <= 54) el.setAttribute("data-pwa-pic", "1");
          else if (r.width < 1600) el.setAttribute("data-pwa-file", "1");
        }
      });

      document.querySelectorAll("svg,canvas,div[style*=background-image]").forEach((el) => {
        if (el.closest("#pane-side")) return;
        const r = el.getBoundingClientRect();
        if (r.left >= sideW - 5 && r.left <= sideW + 85 && r.top >= 2 && r.top < 68 && r.width >= 28 && r.width <= 68 && r.height >= 28 && r.height <= 68) {
          el.setAttribute("data-pwa-pic", "1");
        }
      });

      document.querySelectorAll("span[dir=auto],span[title]").forEach((el) => {
        if (el.closest("button") || el.classList.contains("pwa-tag-badge")) return;
        if (el.closest("#pane-side")) {
          if (el.hasAttribute("title")) el.setAttribute("data-pwa-name", "1");
          return;
        }
        const r = el.getBoundingClientRect();
        if (r.left >= sideW + 50 && r.right < window.innerWidth - 140 && r.top >= 2 && r.top < 68 && r.width > 12) {
          el.setAttribute("data-pwa-name", "1");
        }
      });

      document.querySelectorAll(".message-in span[dir=auto],.message-in span[aria-label]").forEach((el) => {
        if (el.closest(".copyable-text") || el.closest("div[data-testid=quoted-message]")) return;
        const t = (el.textContent || "").trim();
        if (t && t.length < 45 && !/^\d{1,2}:\d{2}/.test(t)) el.setAttribute("data-pwa-name", "1");
      });

      document.querySelectorAll("span,div").forEach((el) => {
        if (el.children.length > 0 || el.closest("#pane-side") || el.closest("footer")) return;
        const r = el.getBoundingClientRect();
        if (r.left < sideW - 5 || r.top < 70 || r.width === 0) return;
        const txt = (el.textContent || "").trim();
        if (!txt) return;
        if (isPhone(txt) || (txt.startsWith("~") && txt.length < 40)) {
          el.setAttribute("data-pwa-name", "1");
          return;
        }
        const low = txt.toLowerCase();
        if (EXTS.some((x) => low.endsWith(x)) || (low.length < 28 && DOC_P.some((p) => low.startsWith(p)))) {
          let card = el;
          for (let i = 0; i < 6; i++) {
            if (!card.parentElement) break;
            const pr = card.parentElement.getBoundingClientRect();
            if (pr.width > 480 || pr.height > 170) break;
            card = card.parentElement;
          }
          card.setAttribute("data-pwa-file", "1");
        }
      });

      document.querySelectorAll("span[data-icon*=document],span[data-icon*=audio],span[data-icon*=ptt],audio").forEach((ic) => {
        if (ic.closest("#pane-side") || ic.closest("footer")) return;
        const r = ic.getBoundingClientRect();
        if (r.top < 70) return;
        let card = ic;
        for (let i = 0; i < 4; i++) {
          if (!card.parentElement) break;
          const pr = card.parentElement.getBoundingClientRect();
          if (pr.width > 460 || pr.height > 150) break;
          card = card.parentElement;
        }
        card.setAttribute("data-pwa-file", "1");
      });

      document.querySelectorAll("div[role=dialog] img,div[role=dialog] video,div[role=dialog] canvas").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width >= 80 && r.height >= 80) el.setAttribute("data-pwa-file", "1");
      });
    }

    if (side) {
      const meta = cfg.chatMeta || {};
      side.querySelectorAll("[role=listitem],[role=row]").forEach((row) => {
        const sp = row.querySelector("span[title]");
        if (!sp) return;
        const nm = (sp.getAttribute("title") || "").trim();
        const m = meta[nm];
        let bd = row.querySelector(".pwa-tag-badge");
        if (m && m.label) {
          if (!bd) {
            bd = document.createElement("span");
            bd.className = "pwa-tag-badge";
            sp.parentElement.appendChild(bd);
          }
          bd.textContent = m.label;
          bd.style.background = m.label === "Order" ? "#fef08a" : m.label === "Paid" ? "#bbf7d0" : "#bfdbfe";
          bd.style.color = m.label === "Order" ? "#854d0e" : m.label === "Paid" ? "#166534" : "#1e40af";
        } else if (bd) {
          bd.remove();
        }
      });
    }

    updateSellerUI();
  }

  function dataUrlToFile(dataUrl) {
    const arr = dataUrl.split(",");
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8 = new Uint8Array(n);
    while (n--) u8[n] = bstr.charCodeAt(n);
    return new File([u8], "product.jpg", { type: mime });
  }

  function pasteTxt(el, txt) {
    el.focus();
    const sel = window.getSelection();
    const rng = document.createRange();
    rng.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(rng);
    const dt = new DataTransfer();
    dt.setData("text/plain", txt);
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
    if (el.innerText.replace(/\s+/g, " ").trim() !== txt.replace(/\s+/g, " ").trim()) {
      document.execCommand("insertText", false, txt);
    }
  }

  function insertReplyToChat(rep, shouldSend) {
    const startChatKey = getStableChatKey();
    const box = document.querySelector("footer div[contenteditable=true]");
    if (!box) {
      showToast("Pehlay koi chat open karein!");
      return;
    }
    const existingDraft = (box.innerText || "").trim();
    if (existingDraft && !confirm("Composer mein pehle se draft likha hai. Kya aap isay replace karna chahte hain?")) {
      return;
    }

    box.focus();
    if (rep.image) {
      try {
        const f = dataUrlToFile(rep.image);
        const dt = new DataTransfer();
        dt.items.add(f);
        box.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
        setTimeout(() => {
          if (getStableChatKey() !== startChatKey) return;
          const caps = document.querySelectorAll("div[contenteditable=true]");
          const target = caps.length > 1 ? caps[caps.length - 1] : box;
          if (rep.text) pasteTxt(target, rep.text);
          if (shouldSend) {
            setTimeout(() => {
              if (getStableChatKey() !== startChatKey) return;
              const s = document.querySelector("span[data-icon=send]");
              const btn = s ? s.closest("button") : null;
              if (btn) btn.click();
            }, 220);
          }
        }, 480);
        return;
      } catch (err) {}
    }

    if (rep.text) pasteTxt(box, rep.text);
    if (shouldSend) {
      setTimeout(() => {
        if (getStableChatKey() !== startChatKey) return;
        const s = document.querySelector("footer span[data-icon=send]");
        const btn = s ? s.closest("button") : null;
        if (btn) btn.click();
      }, 150);
    }
  }

  let scanT = null;
  new MutationObserver(() => {
    clearTimeout(scanT);
    scanT = setTimeout(tagAll, 160);
  }).observe(document.documentElement, { childList: true, subtree: true });

  const _iv = setInterval(() => {
    if (!chrome.runtime || !chrome.runtime.id) {
      clearInterval(_iv);
      return;
    }
    tagAll();
    renderLock();
    if (cfg.lockPass && cfg.autoLockMins > 0 && !cfg.isLocked && (Date.now() - lastAct) > cfg.autoLockMins * 60000) {
      cfg.isLocked = true;
      safeSet({ isLocked: true });
      renderLock();
    }
  }, 1500);

  ["mousemove", "keydown", "click"].forEach((ev) => {
    document.addEventListener(ev, () => {
      lastAct = Date.now();
    }, { passive: true });
  });

  chrome.storage.local.get(DEFAULTS, async (res) => {
    cfg = Object.assign({}, DEFAULTS, res || {});
    if (cfg.lockPass && !/^[a-f0-9]{64}$/i.test(cfg.lockPass)) {
      const h = await hashPin(cfg.lockPass);
      cfg.lockPass = h;
      safeSet({ lockPass: h });
    }
    applySettings();
    tagAll();
  });

  chrome.storage.onChanged.addListener((c) => {
    for (const k in c) cfg[k] = c[k].newValue;
    applySettings();
    tagAll();
  });

  document.addEventListener("keydown", (e) => {
    if (e.altKey && (e.code === "KeyX" || e.key.toLowerCase() === "x")) {
      e.preventDefault();
      cfg.masterBlur = !cfg.masterBlur;
      safeSet({ masterBlur: cfg.masterBlur });
      applySettings();
      showToast(cfg.masterBlur ? "Privacy Blur: ON (Alt+X)" : "Privacy Blur: OFF (Alt+X)");
    }
    if (e.altKey && (e.code === "KeyL" || e.key.toLowerCase() === "l") && cfg.lockPass) {
      e.preventDefault();
      cfg.isLocked = true;
      safeSet({ isLocked: true });
      renderLock();
    }
    if (e.altKey && (e.code === "KeyP" || e.key.toLowerCase() === "p")) {
      e.preventDefault();
      togglePanicMode();
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && String(e.key || "").toLowerCase() === "l") {
        e.preventDefault();
        if (cfg.lockPass || cfg.recoveryHash) {
          cfg.isLocked = true;
          safeSet({ isLocked: true });
          renderLock();
        } else if (typeof showToast === "function") {
          showToast("Set a Screen Lock password first");
        }
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && cfg.autoBlurTab && !cfg.masterBlur) {
      cfg.masterBlur = true;
      safeSet({ masterBlur: true });
      applySettings();
    }
  });

  window.addEventListener("blur", () => {
    if (cfg.autoBlurTab && !cfg.masterBlur) {
      cfg.masterBlur = true;
      safeSet({ masterBlur: true });
      applySettings();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.shiftKey || (e.key !== " " && e.key !== "Enter")) return;
    const box = e.target.closest("footer div[contenteditable=true]");
    if (!box) return;
    const val = box.innerText.trim();
    const match = (cfg.replies || []).find((r) => r.trigger && val.toLowerCase() === r.trigger.toLowerCase());
    if (match) {
      e.preventDefault();
      e.stopPropagation();
      insertReplyToChat(match, false);
    }
  }, true);

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "SEND_REPLY") insertReplyToChat(msg.reply || { text: msg.text }, cfg.autoSend);
    if (msg.type === "LOCK_NOW") {
      cfg.isLocked = true;
      safeSet({ isLocked: true });
      renderLock();
    }
    if (msg.type === "TOGGLE_PANIC") {
      togglePanicMode(typeof msg.state === "boolean" ? msg.state : undefined);
    }
  });
})();