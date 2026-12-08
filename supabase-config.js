/* ============================================================================
 * StudentID — Centralized Supabase Configuration & Shared Helpers
 * SECURITY: Frontend uses ONLY the publishable/anon key. Never place
 * service_role keys or database passwords here.
 * ============================================================================ */

window.STUDENTID_CONFIG = {
  SUPABASE_URL: "https://gpbueqbyqpubrcfuaaoi.supabase.co",
  // Paste your Supabase Project Publishable / Anon Key below:
  SUPABASE_ANON_KEY: "sb_publishable_V3IYVO0Zk1QqufVS_QNKDw_y6eE13IN",
  SITE_URL: "https://asubisidharth-coder.github.io/Student-ID-System/",
  ADMIN_PASSWORD_HELP_EMAIL: "siddu06061@gmail.com",
  MAX_PHOTO_BYTES: 5 * 1024 * 1024,       // 5 MB (JPG/PNG/WebP)
  MAX_DOCUMENT_BYTES: 10 * 1024 * 1024,   // 10 MB (PDF only)
  VERSION: "StudentID Approval Workflow v40"
};

(function initStudentIDHelpers() {
  const cfg = window.STUDENTID_CONFIG;

  window.isSupabaseConfigured = function () {
    return (
      cfg.SUPABASE_URL &&
      cfg.SUPABASE_ANON_KEY &&
      cfg.SUPABASE_ANON_KEY !== "YOUR_SUPABASE_ANON_KEY" &&
      cfg.SUPABASE_ANON_KEY.length > 20
    );
  };

  window.getSupabaseClient = function () {
    if (window._studentIdSupabase) return window._studentIdSupabase;
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error("Supabase JS SDK failed to load. Check internet connection.");
    }
    window._studentIdSupabase = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );
    return window._studentIdSupabase;
  };

  window.escapeHtml = function (value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  window.formatDate = function (val) {
    if (!val) return "—";
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  };

  window.formatDateTime = function (val) {
    if (!val) return "—";
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleString("en-IN", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  };

  window.validateHttpsUrl = function (url) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  window.buildVerifyUrl = function (token) {
    const origin = window.location.origin && window.location.origin !== "null"
      ? window.location.origin
      : cfg.SITE_URL;
    const basePath = window.location.pathname.substring(0, window.location.pathname.lastIndexOf("/") + 1);
    return `${origin}${basePath}verify.html?token=${encodeURIComponent(token)}`;
  };

  window.buildGmailComposeUrl = function (to, subject, body) {
    const params = new URLSearchParams({ view: "cm", fs: "1", to: to || "", su: subject || "", body: body || "" });
    return `https://mail.google.com/mail/?${params.toString()}`;
  };

  window.showToast = function (message, type = "info", duration = 4200) {
    let container = document.getElementById("sid-toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "sid-toast-container";
      container.className = "toast-container";
      document.body.appendChild(container);
    }
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    const icons = { success: "✓", error: "✕", warning: "⚠", info: "ℹ" };
    toast.innerHTML = `<span class="toast-icon">${icons[type] || "ℹ"}</span><span class="toast-msg">${window.escapeHtml(message)}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("show"));
    setTimeout(() => {
      toast.classList.remove("show");
      setTimeout(() => toast.remove(), 300);
    }, duration);
  };

  window.downloadCsv = function (filename, headers, rows) {
    const escapeCell = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [headers.map(escapeCell).join(",")];
    for (const r of rows) {
      lines.push(r.map(escapeCell).join(","));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  window.renderConfigWarningIfNeeded = function () {
    const existing = document.getElementById("sid-config-banner");
    if (window.isSupabaseConfigured()) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const banner = document.createElement("div");
    banner.id = "sid-config-banner";
    banner.className = "config-warning-banner";
    banner.innerHTML = `
      <span><strong>Supabase connection unavailable:</strong> The portal could not load its Supabase configuration. Refresh the page. If this message continues, check that <code>supabase-config.js</code> is deployed and that the Supabase JS library loaded successfully.</span>
    `;
    document.body.prepend(banner);
  };

  window.avatarFallback = function (name) {
    const initials = (name || "ST")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(s => s[0] ? s[0].toUpperCase() : "")
      .join("") || "ST";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="100%" stop-color="#06b6d4"/></linearGradient></defs>
      <rect width="160" height="160" rx="28" fill="url(#g)"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Inter,Arial,sans-serif" font-size="56" font-weight="700">${initials}</text>
    </svg>`;
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  };
})();
