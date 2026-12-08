/* ============================================================================
 * StudentID — Administrator Console JavaScript (admin-inline.js)
 * Security: All authorization enforced server-side via Supabase RLS & RPCs.
 * ============================================================================ */

(function () {
  window.renderConfigWarningIfNeeded();

  const state = {
    user: null,
    adminProfile: null,
    students: [],
    invitations: [],
    registrations: [],
    profileRequests: [],
    idStatusRequests: [],
    attendance: [],
    documents: [],
    announcements: [],
    tickets: [],
    regTab: "pending",
    profReqTab: "pending",
    bulkRoster: [],
    activeDeleteStudent: null,
    activeQrStudent: null,
    charts: { trend: null, college: null }
  };

  const SECTION_TITLES = {
    overview: "Dashboard Overview",
    timeline: "Operational Activity Timeline",
    students: "Student Directory & Management",
    invitations: "Student Invitations",
    registrations: "Registration Requests",
    "profile-reqs": "Profile Correction Requests",
    "id-status": "Digital ID Status Management",
    colleges: "College Directory",
    attendance: "Attendance Management",
    documents: "Certificates & Documents",
    announcements: "Announcement Management",
    support: "Student Support Management",
    reports: "Reports & CSV Exports",
    settings: "Administrator Profile & Settings"
  };

  // Helper: map student_id -> student object
  function getStudentMap() {
    const map = {};
    for (const s of state.students) map[s.id] = s;
    return map;
  }

  function showAdminAuthMsg(msg, type = "danger") {
    const el = document.getElementById("adminAuthMsg");
    el.className = `alert alert-${type}`;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function toggleSidebar(open) {
    document.getElementById("adminSidebar").classList.toggle("open", open);
    document.getElementById("adminSidebarBackdrop").classList.toggle("show", open);
  }

  window.switchAdminSection = function (sec) {
    document.querySelectorAll(".admin-section").forEach(el => el.classList.add("hidden"));
    document.getElementById("asec-" + sec)?.classList.remove("hidden");
    document.querySelectorAll("#adminSidebar .nav-item").forEach(b => {
      b.classList.toggle("active", b.dataset.adminSec === sec);
    });
    document.getElementById("adminPageTitle").textContent = SECTION_TITLES[sec] || "Admin Console";
    toggleSidebar(false);
  };

  // UI Event Bindings
  document.querySelectorAll("[data-toggle-pw]").forEach(btn => {
    btn.addEventListener("click", () => {
      const inp = document.getElementById(btn.dataset.togglePw);
      if (!inp) return;
      const isPw = inp.type === "password";
      inp.type = isPw ? "text" : "password";
      btn.textContent = isPw ? "Hide" : "Show";
    });
  });

  document.querySelectorAll("[data-close-modal]").forEach(btn => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.closeModal)?.classList.remove("open");
    });
  });

  document.getElementById("btnAdminMenu").addEventListener("click", () => toggleSidebar(true));
  document.getElementById("adminSidebarBackdrop").addEventListener("click", () => toggleSidebar(false));
  document.getElementById("btnAdminPasswordHelp").addEventListener("click", () => {
    document.getElementById("adminPwHelpModal").classList.add("open");
  });

  document.querySelectorAll("#adminSidebar .nav-item").forEach(btn => {
    btn.addEventListener("click", () => window.switchAdminSection(btn.dataset.adminSec));
  });

  // Set default dates to today
  const todayIso = new Date().toISOString().slice(0, 10);
  ["indAttDate", "bulkAttDate", "docIssueDate"].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.value) el.value = todayIso;
  });

  // ==================== A. ADMIN AUTHENTICATION ====================
  document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    document.getElementById("adminAuthMsg").classList.add("hidden");
    if (!window.isSupabaseConfigured()) {
      showAdminAuthMsg("Configure your Supabase publishable/anon key in supabase-config.js first.", "warning");
      return;
    }
    const btn = document.getElementById("btnAdminLogin");
    btn.disabled = true;
    btn.textContent = "Verifying Administrator...";
    try {
      const sb = window.getSupabaseClient();
      const email = document.getElementById("adminEmail").value.trim().toLowerCase();
      const password = document.getElementById("adminPassword").value;
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await verifyAdminAndBoot();
    } catch (err) {
      showAdminAuthMsg(err.message || "Authentication failed.", "danger");
    } finally {
      btn.disabled = false;
      btn.textContent = "Sign In to Admin Console";
    }
  });

  async function verifyAdminAndBoot() {
    const sb = window.getSupabaseClient();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) {
      document.getElementById("adminAuthView").classList.remove("hidden");
      document.getElementById("adminAppView").classList.add("hidden");
      return;
    }

    // Strict server-side admin verification via SECURITY DEFINER RPC
    const { data: isAdmin, error: roleErr } = await sb.rpc("is_admin");
    if (roleErr || !isAdmin) {
      await sb.auth.signOut();
      showAdminAuthMsg("Access Denied: Your account does not have administrator privileges. Students must sign in through the Student Portal.", "danger");
      document.getElementById("adminAuthView").classList.remove("hidden");
      document.getElementById("adminAppView").classList.add("hidden");
      return;
    }

    state.user = user;
    document.getElementById("adminAuthView").classList.add("hidden");
    document.getElementById("adminAppView").classList.remove("hidden");
    await syncAllAdminData();
  }

  async function handleAdminSignOut() {
    const sb = window.getSupabaseClient();
    await sb.auth.signOut();
    state.user = null;
    document.getElementById("adminAppView").classList.add("hidden");
    document.getElementById("adminAuthView").classList.remove("hidden");
    window.showToast("Signed out of Administrator Console.", "info");
  }

  document.getElementById("btnAdminSignOut").addEventListener("click", handleAdminSignOut);
  document.getElementById("btnSettingsSignOut").addEventListener("click", handleAdminSignOut);
  document.getElementById("btnAdminRefreshAll").addEventListener("click", async () => {
    await syncAllAdminData();
    window.showToast("Dashboard data synchronized.", "success");
  });

  // ==================== DATA SYNC ====================
  async function syncAllAdminData() {
    const sb = window.getSupabaseClient();
    const [
      adminRes,
      stuRes,
      invRes,
      regRes,
      profReqRes,
      idReqRes,
      attRes,
      docRes,
      annRes,
      tktRes
    ] = await Promise.all([
      sb.from("admin_users").select("*").eq("user_id", state.user.id).maybeSingle(),
      sb.from("student_profiles").select("*").order("created_at", { ascending: false }),
      sb.from("student_invitations").select("*").order("created_at", { ascending: false }),
      sb.from("registration_requests").select("*").order("created_at", { ascending: false }),
      sb.from("profile_update_requests").select("*").order("created_at", { ascending: false }),
      sb.from("id_status_requests").select("*").order("created_at", { ascending: false }),
      sb.from("attendance_records").select("*").order("attendance_date", { ascending: false }).limit(1500),
      sb.from("student_documents").select("*").order("created_at", { ascending: false }),
      sb.from("announcements").select("*").order("created_at", { ascending: false }),
      sb.from("support_tickets").select("*").order("created_at", { ascending: false })
    ]);

    state.adminProfile = adminRes.data || { full_name: "Administrator", email: state.user.email };
    state.students = stuRes.data || [];
    state.invitations = invRes.data || [];
    state.registrations = regRes.data || [];
    state.profileRequests = profReqRes.data || [];
    state.idStatusRequests = idReqRes.data || [];
    state.attendance = attRes.data || [];
    state.documents = docRes.data || [];
    state.announcements = annRes.data || [];
    state.tickets = tktRes.data || [];

    renderAdminIdentity();
    populateDynamicSelects();
    renderOverview();
    renderStudentsTable();
    renderInvitationsTable();
    renderRegistrationsTable();
    renderProfileRequests();
    renderIdStatusRequests();
    renderCollegeDirectory();
    renderAttendanceHistory();
    renderDocumentsList();
    renderAnnouncementsList();
    renderTicketsList();
    renderTimeline();
  }

  function renderAdminIdentity() {
    const p = state.adminProfile;
    const avatar = p.avatar_url || window.avatarFallback(p.full_name || "Admin");
    document.getElementById("adminSidebarAvatar").src = avatar;
    document.getElementById("adminSidebarName").textContent = p.full_name || "Administrator";
    document.getElementById("adminSidebarEmail").textContent = p.email || state.user.email;
    document.getElementById("adminProfName").value = p.full_name || "Administrator";
  }

  function populateDynamicSelects() {
    const colleges = [...new Set(state.students.map(s => (s.college_name || "").trim()).filter(Boolean))].sort();
    const depts = [...new Set(state.students.map(s => (s.department || "").trim()).filter(Boolean))].sort();

    const fillSelect = (id, items, defaultLabel) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const prev = sel.value;
      sel.innerHTML = `<option value="">${defaultLabel}</option>` +
        items.map(v => `<option value="${window.escapeHtml(v)}">${window.escapeHtml(v)}</option>`).join("");
      if (items.includes(prev)) sel.value = prev;
    };

    fillSelect("stuCollegeFilter", colleges, "All Colleges");
    fillSelect("bulkAttCollege", colleges, "All Colleges");
    fillSelect("attHistCollege", colleges, "All Colleges");
    fillSelect("bulkAttDept", depts, "All Departments");
    fillSelect("attHistDept", depts, "All Departments");

    const studentOptions = state.students.map(s =>
      `<option value="${window.escapeHtml(s.id)}">${window.escapeHtml(s.full_name || s.email)} (${window.escapeHtml(s.register_number)})</option>`
    ).join("");

    ["indAttStudent", "docStudentSelect", "annTargetStudent"].forEach(id => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML = state.students.length
        ? `<option value="">Select a student...</option>` + studentOptions
        : `<option value="">No students available</option>`;
    });
  }

  // ==================== B. DASHBOARD OVERVIEW ====================
  function renderOverview() {
    const total = state.students.length;
    const completed = state.students.filter(s => s.profile_completed).length;
    const activeIds = state.students.filter(s => s.id_status === "active").length;
    const deactivatedIds = state.students.filter(s => s.id_status === "deactivated").length;
    const pendInvites = state.invitations.filter(i => i.status === "pending").length;
    const pendRegs = state.registrations.filter(r => r.status === "pending").length;
    const pendProfReqs = state.profileRequests.filter(r => r.status === "pending").length;
    const pendIdReqs = state.idStatusRequests.filter(r => r.status === "pending").length;
    const openTickets = state.tickets.filter(t => t.status === "open" || t.status === "in_progress").length;

    document.getElementById("kpiTotalAccounts").textContent = total;
    document.getElementById("kpiCompletedProfiles").textContent = completed;
    document.getElementById("kpiActiveIds").textContent = activeIds;
    document.getElementById("kpiDeactivatedIds").textContent = deactivatedIds;
    document.getElementById("kpiPendingInvites").textContent = pendInvites;
    document.getElementById("kpiPendingProfileReqs").textContent = pendProfReqs;
    document.getElementById("kpiPendingIdReqs").textContent = pendIdReqs;
    document.getElementById("kpiOpenTickets").textContent = openTickets;

    const setPill = (id, count) => {
      const el = document.getElementById(id);
      el.textContent = String(count);
      el.classList.toggle("hidden", count === 0);
    };
    setPill("navPillInvites", pendInvites);
    setPill("navPillRegs", pendRegs);
    setPill("navPillProfReqs", pendProfReqs);
    setPill("navPillIdReqs", pendIdReqs);
    setPill("navPillTickets", openTickets);

    // Shortcuts
    const shortcuts = [
      { label: `Pending Registrations (${pendRegs})`, sec: "registrations", cls: pendRegs ? "btn-warning" : "btn-ghost" },
      { label: `Profile Corrections (${pendProfReqs})`, sec: "profile-reqs", cls: pendProfReqs ? "btn-warning" : "btn-ghost" },
      { label: `ID Status Requests (${pendIdReqs})`, sec: "id-status", cls: pendIdReqs ? "btn-warning" : "btn-ghost" },
      { label: `Open Support Tickets (${openTickets})`, sec: "support", cls: openTickets ? "btn-danger" : "btn-ghost" },
      { label: "Issue New Invitation", sec: "invitations", cls: "btn-secondary" }
    ];
    document.getElementById("pendingShortcutsBar").innerHTML = shortcuts.map(s =>
      `<button type="button" class="btn ${s.cls} btn-sm" onclick="window.switchAdminSection('${s.sec}')">${window.escapeHtml(s.label)}</button>`
    ).join("");

    // Recent Registrations
    const recent = state.registrations.slice(0, 6);
    const recBox = document.getElementById("recentRegistrationsBox");
    if (!recent.length) {
      recBox.innerHTML = `<div class="empty-state" style="padding:20px;"><p>No student registrations recorded yet.</p></div>`;
    } else {
      recBox.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Email</th><th>Register No</th><th>College</th><th>Status</th><th>Submitted</th></tr></thead>
            <tbody>
              ${recent.map(r => `
                <tr>
                  <td>${window.escapeHtml(r.email)}</td>
                  <td><code>${window.escapeHtml(r.register_number)}</code></td>
                  <td>${window.escapeHtml(r.college_name || "—")}</td>
                  <td><span class="badge ${r.status === "approved" ? "badge-success" : r.status === "rejected" ? "badge-danger" : "badge-warning"}">${window.escapeHtml(r.status)}</span></td>
                  <td>${window.escapeHtml(window.formatDateTime(r.created_at))}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    renderOverviewCharts();
  }

  function renderOverviewCharts() {
    if (!window.Chart) return;
    // Six-Month Registration Trend
    const now = new Date();
    const labels = [];
    const monthKeys = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      labels.push(d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }));
      monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
    const counts = monthKeys.map(k => state.registrations.filter(r => (r.created_at || "").startsWith(k)).length);

    if (state.charts.trend) state.charts.trend.destroy();
    state.charts.trend = new Chart(document.getElementById("chartRegTrend"), {
      type: "line",
      data: {
        labels,
        datasets: [{
          label: "Registrations",
          data: counts,
          borderColor: "#06b6d4",
          backgroundColor: "rgba(6, 182, 212, 0.16)",
          fill: true,
          tension: 0.35,
          pointBackgroundColor: "#6366f1",
          pointRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.08)" } },
          y: { beginAtZero: true, ticks: { stepSize: 1, color: "#94a3b8" }, grid: { color: "rgba(148,163,184,0.08)" } }
        }
      }
    });

    // College Distribution
    const colMap = {};
    for (const s of state.students) {
      const c = (s.college_name || "Unspecified").trim();
      colMap[c] = (colMap[c] || 0) + 1;
    }
    const colLabels = Object.keys(colMap);
    const colData = Object.values(colMap);

    if (state.charts.college) state.charts.college.destroy();
    state.charts.college = new Chart(document.getElementById("chartCollegeDist"), {
      type: "doughnut",
      data: {
        labels: colLabels.length ? colLabels : ["No Data"],
        datasets: [{
          data: colData.length ? colData : [1],
          backgroundColor: ["#6366f1", "#06b6d4", "#a855f7", "#10b981", "#f59e0b", "#f43f5e"],
          borderColor: "#0e1529",
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { color: "#cbd5e1", boxWidth: 12 } }
        }
      }
    });
  }

  // ==================== C. STUDENT MANAGEMENT ====================
  function getFilteredStudents() {
    const q = (document.getElementById("stuSearchInput").value || "").trim().toLowerCase();
    const col = document.getElementById("stuCollegeFilter").value;
    const status = document.getElementById("stuStatusFilter").value;
    return state.students.filter(s => {
      if (col && (s.college_name || "").trim() !== col) return false;
      if (status && s.id_status !== status) return false;
      if (q) {
        const hay = `${s.full_name || ""} ${s.email || ""} ${s.register_number || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderStudentsTable() {
    const rows = getFilteredStudents();
    const box = document.getElementById("adminStudentsTableBox");
    if (!rows.length) {
      box.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🎓</div><p>No student records match the current filters.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Student</th>
              <th>Register No</th>
              <th>College & Dept</th>
              <th>Account</th>
              <th>ID Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(s => `
              <tr>
                <td>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <img src="${window.escapeHtml(s.photo_url || window.avatarFallback(s.full_name))}" alt="" style="width:36px;height:36px;border-radius:9px;object-fit:cover;flex-shrink:0;" />
                    <div>
                      <strong>${window.escapeHtml(s.full_name || "Profile Incomplete")}</strong>
                      <div style="font-size:0.78rem;color:var(--text-secondary);">${window.escapeHtml(s.email)}</div>
                    </div>
                  </div>
                </td>
                <td><code>${window.escapeHtml(s.register_number)}</code></td>
                <td>
                  <div>${window.escapeHtml(s.college_name || "—")}</div>
                  <div style="font-size:0.78rem;color:var(--text-secondary);">${window.escapeHtml(s.department || "—")} ${s.academic_year ? "• " + window.escapeHtml(s.academic_year) : ""}</div>
                </td>
                <td><span class="badge ${s.account_status === "approved" ? "badge-success" : s.account_status === "rejected" ? "badge-danger" : "badge-warning"}">${window.escapeHtml(s.account_status)}</span></td>
                <td><span class="badge ${s.id_status === "active" ? "badge-success" : "badge-danger"}">${window.escapeHtml(s.id_status)}</span></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-ghost btn-sm" data-stu-edit="${s.id}">Edit</button>
                    <button type="button" class="btn btn-secondary btn-sm" data-stu-qr="${s.id}">QR Card</button>
                    <button type="button" class="btn ${s.id_status === "active" ? "btn-warning" : "btn-success"} btn-sm" data-stu-toggle="${s.id}" data-next-status="${s.id_status === "active" ? "deactivated" : "active"}">
                      ${s.id_status === "active" ? "Deactivate" : "Activate"}
                    </button>
                    <button type="button" class="btn btn-danger btn-sm" data-stu-del="${s.id}">Delete</button>
                  </div>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;

    box.querySelectorAll("[data-stu-edit]").forEach(b => b.addEventListener("click", () => openEditStudentModal(b.dataset.stuEdit)));
    box.querySelectorAll("[data-stu-qr]").forEach(b => b.addEventListener("click", () => openStudentQrModal(b.dataset.stuQr)));
    box.querySelectorAll("[data-stu-toggle]").forEach(b => b.addEventListener("click", () => toggleStudentIdStatus(b.dataset.stuToggle, b.dataset.nextStatus)));
    box.querySelectorAll("[data-stu-del]").forEach(b => b.addEventListener("click", () => openDeleteStudentModal(b.dataset.stuDel)));
  }

  ["stuSearchInput", "stuCollegeFilter", "stuStatusFilter"].forEach(id => {
    document.getElementById(id).addEventListener("input", renderStudentsTable);
    document.getElementById(id).addEventListener("change", renderStudentsTable);
  });

  function openEditStudentModal(id) {
    const s = state.students.find(x => x.id === id);
    if (!s) return;
    document.getElementById("editStuId").value = s.id;
    document.getElementById("editStuName").value = s.full_name || "";
    document.getElementById("editStuReg").value = s.register_number || "";
    document.getElementById("editStuCollege").value = s.college_name || "";
    document.getElementById("editStuCourse").value = s.course || "";
    document.getElementById("editStuDept").value = s.department || "";
    document.getElementById("editStuYear").value = s.academic_year || "";
    document.getElementById("editStuDob").value = s.date_of_birth || "";
    document.getElementById("editStuPhone").value = s.contact_number || "";
    document.getElementById("editStuPhoto").value = "";
    document.getElementById("editStudentModal").classList.add("open");
  }

  document.getElementById("adminEditStudentForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("editStuId").value;
    const sb = window.getSupabaseClient();
    try {
      const payload = {
        full_name: document.getElementById("editStuName").value.trim(),
        register_number: document.getElementById("editStuReg").value.trim().toUpperCase(),
        college_name: document.getElementById("editStuCollege").value.trim(),
        course: document.getElementById("editStuCourse").value.trim(),
        department: document.getElementById("editStuDept").value.trim(),
        academic_year: document.getElementById("editStuYear").value.trim(),
        date_of_birth: document.getElementById("editStuDob").value || null,
        contact_number: document.getElementById("editStuPhone").value.trim()
      };

      const photoFile = document.getElementById("editStuPhoto").files?.[0];
      if (photoFile) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(photoFile.type)) {
          throw new Error("Photo must be JPG, PNG, or WebP.");
        }
        if (photoFile.size > window.STUDENTID_CONFIG.MAX_PHOTO_BYTES) {
          throw new Error("Photo must be 5 MB or smaller.");
        }
        const ext = photoFile.name.split(".").pop().toLowerCase() || "jpg";
        const path = `${id}/avatar-${Date.now()}.${ext}`;
        const { error: upErr } = await sb.storage.from("student-photos").upload(path, photoFile, { upsert: true, contentType: photoFile.type });
        if (upErr) throw upErr;
        const { data: pub } = sb.storage.from("student-photos").getPublicUrl(path);
        payload.photo_url = pub.publicUrl;
        payload.photo_path = path;
      }

      const { error } = await sb.rpc("admin_update_student_profile", {
        p_student_id: id,
        p_full_name: payload.full_name,
        p_register_number: payload.register_number,
        p_college_name: payload.college_name,
        p_course: payload.course,
        p_department: payload.department,
        p_academic_year: payload.academic_year,
        p_date_of_birth: payload.date_of_birth,
        p_contact_number: payload.contact_number,
        p_photo_url: payload.photo_url || null,
        p_photo_path: payload.photo_path || null
      });
      if (error) throw error;
      document.getElementById("editStudentModal").classList.remove("open");
      window.showToast("Student profile updated!", "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  });

  function openStudentQrModal(id) {
    const s = state.students.find(x => x.id === id);
    if (!s) return;
    state.activeQrStudent = s;
    const isActive = s.id_status === "active";
    const verifyUrl = window.buildVerifyUrl(s.verification_token);
    document.getElementById("adminQrModalBody").innerHTML = `
      <div id="adminQrCapture" class="id-card-shell" style="max-width:100%;">
        <div class="id-card-inner">
          <div class="id-card-top">
            <img src="studentid-logo-dark.webp" onerror="this.src='studentid-logo.png'" alt="StudentID" style="height:24px;" />
            <span class="badge ${isActive ? "badge-success" : "badge-danger"}">${isActive ? "Active" : "Deactivated"}</span>
          </div>
          <div class="id-card-body">
            <img src="${window.escapeHtml(s.photo_url || window.avatarFallback(s.full_name))}" crossorigin="anonymous" alt="" class="id-photo" />
            <div>
              <div style="font-size:1.1rem;font-weight:800;">${window.escapeHtml(s.full_name || "Unnamed")}</div>
              <div style="font-family:'JetBrains Mono',monospace;font-size:0.84rem;color:var(--cyan);">REG: ${window.escapeHtml(s.register_number)}</div>
              <div style="font-size:0.82rem;color:var(--text-secondary);">${window.escapeHtml(s.college_name || "—")}</div>
            </div>
          </div>
          <div class="id-meta-grid">
            <div class="id-field"><label>Course</label><span>${window.escapeHtml(s.course || "—")}</span></div>
            <div class="id-field"><label>Department</label><span>${window.escapeHtml(s.department || "—")}</span></div>
            <div class="id-field"><label>Year</label><span>${window.escapeHtml(s.academic_year || "—")}</span></div>
            <div class="id-field"><label>Token</label><span style="font-family:'JetBrains Mono',monospace;font-size:0.74rem;">${window.escapeHtml(s.verification_token)}</span></div>
          </div>
          <div class="id-card-footer">
            <div style="font-size:0.78rem;color:var(--text-secondary);">Scan to verify live ID status</div>
            <div class="id-qr-box" id="adminModalQrCode"></div>
          </div>
        </div>
      </div>
    `;
    if (window.QRCode) {
      new QRCode(document.getElementById("adminModalQrCode"), {
        text: verifyUrl, width: 84, height: 84, colorDark: "#0b1124", colorLight: "#ffffff"
      });
    }
    document.getElementById("studentQrModal").classList.add("open");
  }

  document.getElementById("btnAdminDownloadStuPdf").addEventListener("click", async () => {
    const s = state.activeQrStudent;
    if (!s) return;
    try {
      const canvas = await html2canvas(document.getElementById("adminQrCapture"), { scale: 2.5, useCORS: true, backgroundColor: "#070b16" });
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      pdf.setFillColor(7, 11, 22);
      pdf.rect(0, 0, 210, 297, "F");
      const w = 130;
      const h = (canvas.height * w) / canvas.width;
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", (210 - w) / 2, 32, w, h);
      pdf.save(`StudentID-${s.register_number}.pdf`);
      window.showToast("Student QR card PDF exported.", "success");
    } catch (err) {
      window.showToast(err.message, "error");
    }
  });

  async function toggleStudentIdStatus(studentId, nextStatus) {
    try {
      const sb = window.getSupabaseClient();
      const { error } = await sb.rpc("admin_set_student_status", {
        p_student_id: studentId,
        p_status: nextStatus
      });
      if (error) throw error;
      window.showToast(`Student ID marked as ${nextStatus}.`, "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  }

  function openDeleteStudentModal(id) {
    const s = state.students.find(x => x.id === id);
    if (!s) return;
    state.activeDeleteStudent = s;
    document.getElementById("deleteStudentSummary").innerHTML = `Target account: <strong>${window.escapeHtml(s.full_name || s.email)}</strong> (<code>${window.escapeHtml(s.register_number)}</code>)`;
    document.getElementById("confirmDeleteInput").value = "";
    document.getElementById("deleteStudentModal").classList.add("open");
  }

  document.getElementById("btnConfirmPermanentDelete").addEventListener("click", async () => {
    const s = state.activeDeleteStudent;
    if (!s) return;
    if (document.getElementById("confirmDeleteInput").value.trim() !== "DELETE") {
      window.showToast("Please type DELETE exactly to confirm permanent deletion.", "warning");
      return;
    }
    try {
      const sb = window.getSupabaseClient();
      const { data, error } = await sb.rpc("admin_delete_student_account", { p_student_id: s.id });
      if (error) throw error;

      // Remove associated stored files cleanly
      if (data?.photo_path) {
        await sb.storage.from("student-photos").remove([data.photo_path]);
      }
      if (Array.isArray(data?.document_paths) && data.document_paths.length) {
        await sb.storage.from("student-documents").remove(data.document_paths);
      }

      document.getElementById("deleteStudentModal").classList.remove("open");
      state.activeDeleteStudent = null;
      window.showToast("Student account and associated files permanently deleted.", "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast("Deletion failed: " + err.message, "error");
    }
  });

  // ==================== D. STUDENT INVITATIONS ====================
  document.getElementById("createInviteForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const sb = window.getSupabaseClient();
      const { error } = await sb.from("student_invitations").insert({
        email: document.getElementById("invEmail").value.trim().toLowerCase(),
        register_number: document.getElementById("invRegNo").value.trim().toUpperCase(),
        college_name: document.getElementById("invCollege").value.trim(),
        invited_by: state.user.id
      });
      if (error) throw error;
      e.target.reset();
      window.showToast("Student invitation created!", "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  });

  function renderInvitationsTable() {
    const q = (document.getElementById("invSearchInput").value || "").trim().toLowerCase();
    const st = document.getElementById("invStatusFilter").value;
    const rows = state.invitations.filter(i => {
      if (st && i.status !== st) return false;
      if (q && !`${i.email} ${i.register_number} ${i.college_name}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const box = document.getElementById("adminInvitesTableBox");
    if (!rows.length) {
      box.innerHTML = `<div class="empty-state"><p>No invitations found.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Email</th><th>Register No</th><th>College</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${rows.map(i => `
              <tr>
                <td>${window.escapeHtml(i.email)}</td>
                <td><code>${window.escapeHtml(i.register_number)}</code></td>
                <td>${window.escapeHtml(i.college_name)}</td>
                <td><span class="badge ${i.status === "claimed" ? "badge-success" : i.status === "revoked" ? "badge-danger" : "badge-warning"}">${window.escapeHtml(i.status)}</span></td>
                <td>
                  ${i.status === "pending"
                    ? `<button type="button" class="btn btn-danger btn-sm" data-revoke-inv="${i.id}">Revoke</button>`
                    : `<span style="font-size:0.78rem;color:var(--text-muted);">${window.escapeHtml(window.formatDate(i.claimed_at || i.created_at))}</span>`
                  }
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
    box.querySelectorAll("[data-revoke-inv]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const sb = window.getSupabaseClient();
        const { error } = await sb.from("student_invitations").update({ status: "revoked" }).eq("id", btn.dataset.revokeInv);
        if (error) return window.showToast(error.message, "error");
        window.showToast("Invitation revoked.", "info");
        await syncAllAdminData();
      });
    });
  }
  ["invSearchInput", "invStatusFilter"].forEach(id => {
    document.getElementById(id).addEventListener("input", renderInvitationsTable);
    document.getElementById(id).addEventListener("change", renderInvitationsTable);
  });

  // ==================== E. REGISTRATION REQUESTS ====================
  document.querySelectorAll("[data-reg-tab]").forEach(tab => {
    tab.addEventListener("click", () => {
      state.regTab = tab.dataset.regTab;
      document.querySelectorAll("[data-reg-tab]").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      renderRegistrationsTable();
    });
  });
  document.getElementById("regSearchInput").addEventListener("input", renderRegistrationsTable);

  function renderRegistrationsTable() {
    const q = (document.getElementById("regSearchInput").value || "").trim().toLowerCase();
    const rows = state.registrations.filter(r => {
      if (state.regTab !== "all" && r.status !== state.regTab) return false;
      if (q && !`${r.email} ${r.register_number} ${r.college_name}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const box = document.getElementById("adminRegistrationsTableBox");
    if (!rows.length) {
      box.innerHTML = `<div class="empty-state"><p>No ${state.regTab} registration requests.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:36px;"><input type="checkbox" id="chkAllRegs" aria-label="Select All" /></th>
              <th>Email</th>
              <th>Register No</th>
              <th>College</th>
              <th>Status</th>
              <th>Submitted / Reviewed</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td><input type="checkbox" class="reg-row-chk" value="${r.id}" ${r.status !== "pending" ? "disabled" : ""} /></td>
                <td><strong>${window.escapeHtml(r.email)}</strong></td>
                <td><code>${window.escapeHtml(r.register_number)}</code></td>
                <td>${window.escapeHtml(r.college_name || "—")}</td>
                <td><span class="badge ${r.status === "approved" ? "badge-success" : r.status === "rejected" ? "badge-danger" : "badge-warning"}">${window.escapeHtml(r.status)}</span></td>
                <td>
                  <div>${window.escapeHtml(window.formatDateTime(r.created_at))}</div>
                  ${r.reviewed_at ? `<div style="font-size:0.76rem;color:var(--text-muted);">Reviewed: ${window.escapeHtml(window.formatDateTime(r.reviewed_at))}</div>` : ""}
                  ${r.admin_notes ? `<div style="font-size:0.76rem;color:var(--cyan);">Note: ${window.escapeHtml(r.admin_notes)}</div>` : ""}
                </td>
                <td>
                  ${r.status === "pending"
                    ? `<div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-success btn-sm" data-reg-review="${r.id}" data-dec="approved">Approve</button>
                        <button type="button" class="btn btn-danger btn-sm" data-reg-review="${r.id}" data-dec="rejected">Reject</button>
                       </div>`
                    : `<span style="font-size:0.8rem;color:var(--text-muted);">Decision Recorded</span>`
                  }
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;

    const chkAll = document.getElementById("chkAllRegs");
    if (chkAll) {
      chkAll.addEventListener("change", () => {
        box.querySelectorAll(".reg-row-chk:not(:disabled)").forEach(c => { c.checked = chkAll.checked; });
      });
    }
    box.querySelectorAll("[data-reg-review]").forEach(btn => {
      btn.addEventListener("click", () => reviewRegistrationSingle(btn.dataset.regReview, btn.dataset.dec));
    });
  }

  async function reviewRegistrationSingle(reqId, decision) {
    const notes = decision === "rejected" ? (prompt("Optional rejection reason/note:") || "") : "";
    try {
      const sb = window.getSupabaseClient();
      const { error } = await sb.rpc("admin_review_student_registration_request", {
        p_request_id: reqId,
        p_decision: decision,
        p_notes: notes
      });
      if (error) throw error;
      window.showToast(`Registration request ${decision}.`, "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  }

  async function reviewRegistrationBulk(decision) {
    const ids = [...document.querySelectorAll(".reg-row-chk:checked")].map(c => c.value);
    if (!ids.length) {
      window.showToast("Select at least one pending registration request first.", "warning");
      return;
    }
    const sb = window.getSupabaseClient();
    let ok = 0;
    for (const id of ids) {
      const { error } = await sb.rpc("admin_review_student_registration_request", {
        p_request_id: id,
        p_decision: decision,
        p_notes: `Bulk ${decision}`
      });
      if (!error) ok++;
    }
    window.showToast(`Processed ${ok} of ${ids.length} requests (${decision}).`, "success");
    await syncAllAdminData();
  }

  document.getElementById("btnBulkApproveReg").addEventListener("click", () => reviewRegistrationBulk("approved"));
  document.getElementById("btnBulkRejectReg").addEventListener("click", () => reviewRegistrationBulk("rejected"));

  // ==================== F. PROFILE CORRECTION REQUESTS ====================
  document.querySelectorAll("[data-pr-tab]").forEach(tab => {
    tab.addEventListener("click", () => {
      state.profReqTab = tab.dataset.prTab;
      document.querySelectorAll("[data-pr-tab]").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      renderProfileRequests();
    });
  });

  function renderProfileRequests() {
    const stuMap = getStudentMap();
    const rows = state.profileRequests.filter(r => state.profReqTab === "all" || r.status === state.profReqTab);
    const box = document.getElementById("adminProfileReqsBox");
    if (!rows.length) {
      box.innerHTML = `<div class="empty-state"><p>No ${state.profReqTab} profile correction requests.</p></div>`;
      return;
    }
    box.innerHTML = `<div class="timeline">${rows.map(r => {
      const s = stuMap[r.student_id] || {};
      const isInitialProfile = r.requested_changes?.__initial_profile === true;
      const changes = Object.entries(r.requested_changes || {})
        .filter(([k]) => !k.startsWith("__") && k !== "photo_path")
        .map(([k, v]) => {
          const label = ({
            full_name: "Full name",
            college_name: "College / institution",
            course: "Course",
            department: "Department",
            academic_year: "Academic year",
            date_of_birth: "Date of birth",
            contact_number: "Contact number",
            photo_url: "Student photograph"
          })[k] || k;
          const value = k === "photo_url"
            ? (v ? `<a href="${window.escapeHtml(v)}" target="_blank" rel="noopener">View uploaded photo</a>` : "Not supplied")
            : window.escapeHtml(v);
          return `<div><code>${window.escapeHtml(label)}</code>: <span style="color:var(--text-muted);">${window.escapeHtml(s[k] || "—")}</span> → <strong style="color:var(--emerald);">${value}</strong></div>`;
        }).join("");
      return `
        <div class="timeline-item" style="flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;width:100%;flex-wrap:wrap;gap:8px;">
            <div><strong>${window.escapeHtml(s.full_name || s.email || "Student")}</strong> <code>${window.escapeHtml(s.register_number || "")}</code>${isInitialProfile ? '<span class="badge badge-info" style="margin-left:8px;">Initial profile submission</span>' : ""}</div>
            <span class="badge ${r.status === "approved" ? "badge-success" : r.status === "rejected" ? "badge-danger" : "badge-warning"}">${window.escapeHtml(r.status)}</span>
          </div>
          <div style="font-size:0.86rem;">${changes}</div>
          <div style="font-size:0.84rem;color:var(--text-secondary);"><strong>Reason:</strong> ${window.escapeHtml(r.reason)}</div>
          ${r.admin_notes ? `<div style="font-size:0.82rem;color:var(--cyan);"><strong>Admin Note:</strong> ${window.escapeHtml(r.admin_notes)}</div>` : ""}
          ${r.status === "pending" ? `
            <div style="display:flex;gap:8px;flex-wrap:wrap;width:100%;align-items:center;margin-top:4px;">
              <input type="text" class="form-input" style="max-width:320px;padding:7px 10px;" placeholder="Optional admin note..." id="prNote-${r.id}" />
              <button type="button" class="btn btn-success btn-sm" data-pr-action="${r.id}" data-dec="approved">Approve & Apply</button>
              <button type="button" class="btn btn-danger btn-sm" data-pr-action="${r.id}" data-dec="rejected">Reject</button>
            </div>
          ` : `<div style="font-size:0.76rem;color:var(--text-muted);">Reviewed ${window.escapeHtml(window.formatDateTime(r.reviewed_at))}</div>`}
        </div>
      `;
    }).join("")}</div>`;

    box.querySelectorAll("[data-pr-action]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.prAction;
        const dec = btn.dataset.dec;
        const notes = document.getElementById("prNote-" + id)?.value.trim() || "";
        const sb = window.getSupabaseClient();
        const { error } = await sb.rpc("admin_review_profile_update_request", {
          p_request_id: id,
          p_decision: dec,
          p_notes: notes
        });
        if (error) return window.showToast(error.message, "error");
        window.showToast(`Profile request ${dec}.`, "success");
        await syncAllAdminData();
      });
    });
  }

  // ==================== G. DIGITAL ID STATUS MANAGEMENT ====================
  function renderIdStatusRequests() {
    const stuMap = getStudentMap();
    const box = document.getElementById("adminIdStatusReqsBox");
    if (!state.idStatusRequests.length) {
      box.innerHTML = `<div class="empty-state"><p>No student ID activation/status requests submitted yet. You can also toggle any student's ID status directly from the Students section.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>Current ID</th><th>Requested</th><th>Reason</th><th>Request Status</th><th>Actions</th></tr></thead>
          <tbody>
            ${state.idStatusRequests.map(r => {
              const s = stuMap[r.student_id] || {};
              return `
                <tr>
                  <td><strong>${window.escapeHtml(s.full_name || s.email || "—")}</strong><div style="font-size:0.76rem;color:var(--text-secondary);">${window.escapeHtml(s.register_number || "")}</div></td>
                  <td><span class="badge ${s.id_status === "active" ? "badge-success" : "badge-danger"}">${window.escapeHtml(s.id_status || "—")}</span></td>
                  <td><span class="badge badge-info">${window.escapeHtml(r.requested_status)}</span></td>
                  <td>${window.escapeHtml(r.reason)}</td>
                  <td><span class="badge ${r.status === "approved" ? "badge-success" : r.status === "rejected" ? "badge-danger" : "badge-warning"}">${window.escapeHtml(r.status)}</span></td>
                  <td>
                    ${r.status === "pending" ? `
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-success btn-sm" data-idreq-app="${r.id}" data-sid="${r.student_id}" data-target="${r.requested_status}">Approve</button>
                        <button type="button" class="btn btn-danger btn-sm" data-idreq-rej="${r.id}" data-sid="${r.student_id}">Reject</button>
                      </div>
                    ` : `<span style="font-size:0.78rem;color:var(--text-muted);">${window.escapeHtml(window.formatDateTime(r.reviewed_at))}</span>`}
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;

    box.querySelectorAll("[data-idreq-app]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const sb = window.getSupabaseClient();
        const { error } = await sb.rpc("admin_set_student_id_status", {
          p_student_id: btn.dataset.sid,
          p_new_status: btn.dataset.target,
          p_request_id: btn.dataset.idreqApp,
          p_request_decision: "approved",
          p_notes: "Approved by administrator"
        });
        if (error) return window.showToast(error.message, "error");
        window.showToast("Request approved and ID status updated.", "success");
        await syncAllAdminData();
      });
    });

    box.querySelectorAll("[data-idreq-rej]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const sb = window.getSupabaseClient();
        // Rejecting preserves current student ID status without modification!
        const { error } = await sb.rpc("admin_set_student_id_status", {
          p_student_id: btn.dataset.sid,
          p_new_status: null,
          p_request_id: btn.dataset.idreqRej,
          p_request_decision: "rejected",
          p_notes: "Rejected by administrator (current ID status preserved)"
        });
        if (error) return window.showToast(error.message, "error");
        window.showToast("Request rejected; student's current ID status was preserved.", "info");
        await syncAllAdminData();
      });
    });
  }

  // ==================== H. COLLEGE DIRECTORY ====================
  function computeCollegeSummaries() {
    const groups = {};
    for (const s of state.students) {
      const raw = (s.college_name || "Unspecified").trim();
      const key = raw.toLowerCase();
      if (!groups[key]) {
        groups[key] = { name: raw, total: 0, active: 0, completed: 0, depts: new Set() };
      }
      groups[key].total++;
      if (s.id_status === "active") groups[key].active++;
      if (s.profile_completed) groups[key].completed++;
      if (s.department) groups[key].depts.add(s.department.trim());
    }
    return Object.values(groups).sort((a, b) => b.total - a.total);
  }

  function renderCollegeDirectory() {
    const list = computeCollegeSummaries();
    const box = document.getElementById("adminCollegesBox");
    if (!list.length) {
      box.innerHTML = `<div class="empty-state"><p>No colleges populated yet. Colleges appear automatically from student profiles.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>College Name</th><th>Total Students</th><th>Completed Profiles</th><th>Active IDs</th><th>Departments</th></tr></thead>
          <tbody>
            ${list.map(c => `
              <tr>
                <td><strong>${window.escapeHtml(c.name)}</strong></td>
                <td>${c.total}</td>
                <td>${c.completed}</td>
                <td><span class="badge badge-success">${c.active} Active</span></td>
                <td>${window.escapeHtml([...c.depts].join(", ") || "—")}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  // ==================== I. ATTENDANCE MANAGEMENT ====================
  document.getElementById("individualAttendanceForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const sb = window.getSupabaseClient();
      const { error } = await sb.from("attendance_records").upsert({
        student_id: document.getElementById("indAttStudent").value,
        attendance_date: document.getElementById("indAttDate").value,
        subject: document.getElementById("indAttSubject").value.trim() || "General",
        status: document.getElementById("indAttStatus").value,
        remarks: document.getElementById("indAttRemarks").value.trim(),
        marked_by: state.user.id
      }, { onConflict: "student_id,attendance_date,subject" });
      if (error) throw error;
      window.showToast("Attendance saved!", "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  });

  document.getElementById("btnLoadBulkRoster").addEventListener("click", () => {
    const col = document.getElementById("bulkAttCollege").value;
    const dept = document.getElementById("bulkAttDept").value;
    state.bulkRoster = state.students.filter(s => {
      if (s.account_status !== "approved") return false;
      if (col && (s.college_name || "").trim() !== col) return false;
      if (dept && (s.department || "").trim() !== dept) return false;
      return true;
    });
    const box = document.getElementById("bulkAttendanceRosterBox");
    const saveBtn = document.getElementById("btnSaveBulkAttendance");
    if (!state.bulkRoster.length) {
      box.innerHTML = `<div class="empty-state" style="padding:14px;"><p>No approved students match these filters.</p></div>`;
      saveBtn.classList.add("hidden");
      return;
    }
    saveBtn.classList.remove("hidden");
    box.innerHTML = `
      <div class="table-wrap" style="max-height:260px;overflow-y:auto;">
        <table style="min-width:420px;">
          <thead><tr><th>Student</th><th>Reg No</th><th>Status</th></tr></thead>
          <tbody>
            ${state.bulkRoster.map(s => `
              <tr>
                <td>${window.escapeHtml(s.full_name || s.email)}</td>
                <td><code>${window.escapeHtml(s.register_number)}</code></td>
                <td>
                  <select class="form-select bulk-att-status" data-sid="${s.id}" style="padding:5px 8px;">
                    <option value="present" selected>Present</option>
                    <option value="absent">Absent</option>
                    <option value="late">Late</option>
                  </select>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  });

  document.getElementById("btnSaveBulkAttendance").addEventListener("click", async () => {
    const dateVal = document.getElementById("bulkAttDate").value;
    const subjectVal = document.getElementById("bulkAttSubject").value.trim() || "General";
    if (!dateVal) return window.showToast("Choose a date for bulk attendance.", "warning");
    const rows = [...document.querySelectorAll(".bulk-att-status")].map(sel => ({
      student_id: sel.dataset.sid,
      attendance_date: dateVal,
      subject: subjectVal,
      status: sel.value,
      marked_by: state.user.id
    }));
    if (!rows.length) return;
    try {
      const sb = window.getSupabaseClient();
      const { error } = await sb.from("attendance_records").upsert(rows, {
        onConflict: "student_id,attendance_date,subject"
      });
      if (error) throw error;
      window.showToast(`Saved bulk attendance for ${rows.length} students!`, "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  });

  function getFilteredAttendance() {
    const stuMap = getStudentMap();
    const q = (document.getElementById("attHistSearch").value || "").trim().toLowerCase();
    const col = document.getElementById("attHistCollege").value;
    const dept = document.getElementById("attHistDept").value;
    const dt = document.getElementById("attHistDate").value;
    const st = document.getElementById("attHistStatus").value;
    return state.attendance.filter(a => {
      const s = stuMap[a.student_id] || {};
      if (col && (s.college_name || "").trim() !== col) return false;
      if (dept && (s.department || "").trim() !== dept) return false;
      if (dt && a.attendance_date !== dt) return false;
      if (st && a.status !== st) return false;
      if (q && !`${s.full_name || ""} ${s.register_number || ""} ${a.subject || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderAttendanceHistory() {
    const stuMap = getStudentMap();
    const rows = getFilteredAttendance();
    const box = document.getElementById("adminAttendanceHistoryBox");
    if (!rows.length) {
      box.innerHTML = `<div class="empty-state"><p>No attendance records match the current filters.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Student</th><th>Register No</th><th>Subject</th><th>Status</th><th>Remarks</th></tr></thead>
          <tbody>
            ${rows.slice(0, 200).map(a => {
              const s = stuMap[a.student_id] || {};
              return `
                <tr>
                  <td>${window.escapeHtml(window.formatDate(a.attendance_date))}</td>
                  <td>${window.escapeHtml(s.full_name || s.email || "—")}</td>
                  <td><code>${window.escapeHtml(s.register_number || "—")}</code></td>
                  <td>${window.escapeHtml(a.subject)}</td>
                  <td><span class="badge ${a.status === "present" ? "badge-success" : a.status === "late" ? "badge-warning" : "badge-danger"}">${window.escapeHtml(a.status)}</span></td>
                  <td>${window.escapeHtml(a.remarks || "—")}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  ["attHistSearch", "attHistCollege", "attHistDept", "attHistDate", "attHistStatus"].forEach(id => {
    document.getElementById(id).addEventListener("input", renderAttendanceHistory);
    document.getElementById(id).addEventListener("change", renderAttendanceHistory);
  });

  // ==================== J. CERTIFICATE & DOCUMENT MANAGEMENT ====================
  document.getElementById("docDeliveryType").addEventListener("change", (e) => {
    const mode = e.target.value;
    document.getElementById("docModeUpload").classList.toggle("hidden", mode !== "uploaded_pdf");
    document.getElementById("docModeGenerated").classList.toggle("hidden", mode !== "generated_pdf");
    document.getElementById("docModeExternal").classList.toggle("hidden", mode !== "external_url");
  });

  document.getElementById("issueDocumentForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btnIssueDocument");
    btn.disabled = true;
    btn.textContent = "Issuing Document...";
    try {
      const sb = window.getSupabaseClient();
      const studentId = document.getElementById("docStudentSelect").value;
      const title = document.getElementById("docTitle").value.trim();
      const issueDate = document.getElementById("docIssueDate").value;
      const deliveryType = document.getElementById("docDeliveryType").value;
      if (!studentId) throw new Error("Select a student.");

      let externalUrl = "";
      let storagePath = "";
      let fileSize = 0;

      if (deliveryType === "external_url") {
        externalUrl = document.getElementById("docExternalUrl").value.trim();
        if (!window.validateHttpsUrl(externalUrl)) {
          throw new Error("External document URL must be a valid HTTPS link.");
        }
      } else if (deliveryType === "uploaded_pdf") {
        const file = document.getElementById("docPdfFile").files?.[0];
        if (!file) throw new Error("Please attach a PDF file.");
        if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
          throw new Error("Only PDF files are permitted in student-documents.");
        }
        if (file.size > window.STUDENTID_CONFIG.MAX_DOCUMENT_BYTES) {
          throw new Error("PDF exceeds the 10 MB maximum file size.");
        }
        storagePath = `${studentId}/doc-${Date.now()}.pdf`;
        fileSize = file.size;
        const { error: upErr } = await sb.storage.from("student-documents").upload(storagePath, file, {
          contentType: "application/pdf",
          upsert: false
        });
        if (upErr) throw upErr;
      } else if (deliveryType === "generated_pdf") {
        const stu = state.students.find(s => s.id === studentId);
        const desc = document.getElementById("docGenDescription").value.trim() ||
          "This certifies that the student named below is officially registered under the StudentID system.";
        const { jsPDF } = window.jspdf;
        const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
        pdf.setFillColor(12, 19, 39);
        pdf.rect(0, 0, 297, 210, "F");
        pdf.setDrawColor(99, 102, 241);
        pdf.setLineWidth(1.5);
        pdf.rect(12, 12, 273, 186);
        pdf.setTextColor(56, 189, 248);
        pdf.setFontSize(14);
        pdf.text("STUDENTID OFFICIAL CERTIFICATE", 148.5, 36, { align: "center" });
        pdf.setTextColor(248, 250, 252);
        pdf.setFontSize(26);
        pdf.text(title, 148.5, 58, { align: "center" });
        pdf.setFontSize(13);
        pdf.setTextColor(203, 213, 225);
        pdf.text(`Awarded / Issued To: ${stu?.full_name || stu?.email || "Student"}`, 148.5, 84, { align: "center" });
        pdf.text(`Register Number: ${stu?.register_number || "—"}  |  College: ${stu?.college_name || "—"}`, 148.5, 96, { align: "center" });
        pdf.setFontSize(11);
        const lines = pdf.splitTextToSize(desc, 220);
        pdf.text(lines, 148.5, 118, { align: "center" });
        pdf.setFontSize(10);
        pdf.setTextColor(148, 163, 184);
        pdf.text(`Issue Date: ${issueDate}  |  Verification Token: ${stu?.verification_token || "—"}`, 148.5, 174, { align: "center" });

        const pdfBlob = pdf.output("blob");
        storagePath = `${studentId}/cert-${Date.now()}.pdf`;
        fileSize = pdfBlob.size;
        const { error: upErr } = await sb.storage.from("student-documents").upload(storagePath, pdfBlob, {
          contentType: "application/pdf",
          upsert: false
        });
        if (upErr) throw upErr;
      }

      const { error } = await sb.from("student_documents").insert({
        student_id: studentId,
        title,
        delivery_type: deliveryType,
        external_url: externalUrl,
        storage_path: storagePath,
        file_size_bytes: fileSize,
        issue_date: issueDate,
        issued_by: state.user.id
      });
      if (error) throw error;

      e.target.reset();
      document.getElementById("docIssueDate").value = todayIso;
      window.showToast("Document issued to student!", "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Issue Document";
    }
  });

  function renderDocumentsList() {
    const stuMap = getStudentMap();
    const box = document.getElementById("adminDocumentsListBox");
    if (!state.documents.length) {
      box.innerHTML = `<div class="empty-state"><p>No certificates or documents issued yet.</p></div>`;
      return;
    }
    box.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead><tr><th>Title</th><th>Student</th><th>Method</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>
            ${state.documents.map(d => {
              const s = stuMap[d.student_id] || {};
              return `
                <tr>
                  <td><strong>${window.escapeHtml(d.title)}</strong></td>
                  <td>${window.escapeHtml(s.full_name || s.register_number || "—")}</td>
                  <td><span class="badge badge-info">${window.escapeHtml(d.delivery_type.replace("_", " "))}</span></td>
                  <td>${window.escapeHtml(window.formatDate(d.issue_date))}</td>
                  <td>
                    <div style="display:flex;gap:6px;">
                      ${d.delivery_type === "external_url"
                        ? `<a href="${window.escapeHtml(d.external_url)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">Open</a>`
                        : `<button type="button" class="btn btn-secondary btn-sm" data-doc-preview="${window.escapeHtml(d.storage_path)}">Preview</button>`
                      }
                      <button type="button" class="btn btn-danger btn-sm" data-doc-del="${d.id}" data-path="${window.escapeHtml(d.storage_path || "")}">Delete</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;

    box.querySelectorAll("[data-doc-preview]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const sb = window.getSupabaseClient();
        const { data, error } = await sb.storage.from("student-documents").createSignedUrl(btn.dataset.docPreview, 60);
        if (error) return window.showToast(error.message, "error");
        window.open(data.signedUrl, "_blank", "noopener");
      });
    });

    box.querySelectorAll("[data-doc-del]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!confirm("Delete this issued document?")) return;
        const sb = window.getSupabaseClient();
        if (btn.dataset.path) {
          await sb.storage.from("student-documents").remove([btn.dataset.path]);
        }
        const { error } = await sb.from("student_documents").delete().eq("id", btn.dataset.docDel);
        if (error) return window.showToast(error.message, "error");
        window.showToast("Document removed.", "info");
        await syncAllAdminData();
      });
    });
  }

  // ==================== K. ANNOUNCEMENTS ====================
  document.getElementById("annAudience").addEventListener("change", (e) => {
    document.getElementById("annDeptWrap").classList.toggle("hidden", e.target.value !== "department");
    document.getElementById("annStudentWrap").classList.toggle("hidden", e.target.value !== "student");
  });

  document.getElementById("btnCancelAnnEdit").addEventListener("click", () => {
    document.getElementById("announcementForm").reset();
    document.getElementById("annEditId").value = "";
    document.getElementById("annFormHeading").textContent = "Create Announcement";
    document.getElementById("btnCancelAnnEdit").classList.add("hidden");
    document.getElementById("annDeptWrap").classList.add("hidden");
    document.getElementById("annStudentWrap").classList.add("hidden");
  });

  document.getElementById("announcementForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const sb = window.getSupabaseClient();
    const editId = document.getElementById("annEditId").value;
    const audience = document.getElementById("annAudience").value;
    const isPublished = document.getElementById("annPublished").checked;
    const payload = {
      title: document.getElementById("annTitle").value.trim(),
      content: document.getElementById("annContent").value.trim(),
      audience_type: audience,
      target_department: audience === "department" ? document.getElementById("annTargetDept").value.trim() : "",
      target_student_id: audience === "student" ? (document.getElementById("annTargetStudent").value || null) : null,
      is_published: isPublished,
      published_at: isPublished ? new Date().toISOString() : null,
      created_by: state.user.id
    };
    try {
      const res = editId
        ? await sb.from("announcements").update(payload).eq("id", editId)
        : await sb.from("announcements").insert(payload);
      if (res.error) throw res.error;
      document.getElementById("btnCancelAnnEdit").click();
      window.showToast(editId ? "Announcement updated!" : "Announcement saved!", "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  });

  function renderAnnouncementsList() {
    const box = document.getElementById("adminAnnouncementsListBox");
    if (!state.announcements.length) {
      box.innerHTML = `<div class="empty-state"><p>No announcements created yet.</p></div>`;
      return;
    }
    box.innerHTML = `<div class="timeline">${state.announcements.map(a => `
      <div class="timeline-item" style="flex-direction:column;gap:8px;">
        <div style="display:flex;justify-content:space-between;width:100%;flex-wrap:wrap;gap:8px;">
          <strong>${window.escapeHtml(a.title)}</strong>
          <div style="display:flex;gap:6px;">
            <span class="badge ${a.is_published ? "badge-success" : "badge-neutral"}">${a.is_published ? "Published" : "Draft"}</span>
            <span class="badge badge-indigo">${window.escapeHtml(a.audience_type)}</span>
          </div>
        </div>
        <p style="margin:0;font-size:0.88rem;color:var(--text-secondary);white-space:pre-wrap;">${window.escapeHtml(a.content)}</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-sm" data-ann-edit="${a.id}">Edit</button>
          <button type="button" class="btn btn-secondary btn-sm" data-ann-pub="${a.id}" data-pub="${a.is_published ? "0" : "1"}">${a.is_published ? "Unpublish" : "Publish"}</button>
          <button type="button" class="btn btn-danger btn-sm" data-ann-del="${a.id}">Delete</button>
        </div>
      </div>
    `).join("")}</div>`;

    box.querySelectorAll("[data-ann-edit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const a = state.announcements.find(x => x.id === btn.dataset.annEdit);
        if (!a) return;
        document.getElementById("annEditId").value = a.id;
        document.getElementById("annTitle").value = a.title;
        document.getElementById("annContent").value = a.content;
        document.getElementById("annAudience").value = a.audience_type;
        document.getElementById("annAudience").dispatchEvent(new Event("change"));
        document.getElementById("annTargetDept").value = a.target_department || "";
        if (a.target_student_id) document.getElementById("annTargetStudent").value = a.target_student_id;
        document.getElementById("annPublished").checked = a.is_published;
        document.getElementById("annFormHeading").textContent = "Edit Announcement";
        document.getElementById("btnCancelAnnEdit").classList.remove("hidden");
      });
    });

    box.querySelectorAll("[data-ann-pub]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const nextPub = btn.dataset.pub === "1";
        const sb = window.getSupabaseClient();
        const { error } = await sb.from("announcements").update({
          is_published: nextPub,
          published_at: nextPub ? new Date().toISOString() : null
        }).eq("id", btn.dataset.annPub);
        if (error) return window.showToast(error.message, "error");
        window.showToast(nextPub ? "Announcement published." : "Announcement unpublished.", "info");
        await syncAllAdminData();
      });
    });

    box.querySelectorAll("[data-ann-del]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!confirm("Delete this announcement?")) return;
        const sb = window.getSupabaseClient();
        const { error } = await sb.from("announcements").delete().eq("id", btn.dataset.annDel);
        if (error) return window.showToast(error.message, "error");
        window.showToast("Announcement deleted.", "info");
        await syncAllAdminData();
      });
    });
  }

  // ==================== L. SUPPORT TICKETS ====================
  document.getElementById("ticketStatusFilter").addEventListener("change", renderTicketsList);

  function renderTicketsList() {
    const stuMap = getStudentMap();
    const st = document.getElementById("ticketStatusFilter").value;
    const rows = state.tickets.filter(t => !st || t.status === st);
    const box = document.getElementById("adminTicketsListBox");
    if (!rows.length) {
      box.innerHTML = `<div class="empty-state"><p>No support tickets found.</p></div>`;
      return;
    }
    box.innerHTML = `<div class="timeline">${rows.map(t => {
      const s = stuMap[t.student_id] || {};
      return `
        <div class="timeline-item" style="flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;width:100%;flex-wrap:wrap;gap:8px;">
            <div>
              <strong>${window.escapeHtml(t.subject)}</strong>
              <span style="font-size:0.8rem;color:var(--text-secondary);"> • ${window.escapeHtml(s.full_name || s.email || "Student")} (${window.escapeHtml(s.register_number || "—")})</span>
            </div>
            <span class="badge ${t.status === "resolved" || t.status === "closed" ? "badge-success" : t.status === "in_progress" ? "badge-info" : "badge-warning"}">${window.escapeHtml(t.status.replace("_", " "))}</span>
          </div>
          <p style="margin:0;font-size:0.88rem;color:var(--text-secondary);white-space:pre-wrap;">${window.escapeHtml(t.message)}</p>
          ${t.admin_reply ? `<div class="alert alert-success" style="margin:2px 0;padding:8px 10px;font-size:0.84rem;"><strong>Reply:</strong> ${window.escapeHtml(t.admin_reply)}</div>` : ""}
          <div><button type="button" class="btn btn-secondary btn-sm" data-tkt-reply="${t.id}">Reply / Update Status</button></div>
        </div>
      `;
    }).join("")}</div>`;

    box.querySelectorAll("[data-tkt-reply]").forEach(btn => {
      btn.addEventListener("click", () => {
        const t = state.tickets.find(x => x.id === btn.dataset.tktReply);
        if (!t) return;
        document.getElementById("replyTicketId").value = t.id;
        document.getElementById("replyTicketStatus").value = t.status;
        document.getElementById("replyTicketText").value = t.admin_reply || "";
        document.getElementById("replyTicketMeta").innerHTML = `<strong>${window.escapeHtml(t.subject)}</strong><br/>${window.escapeHtml(t.message)}`;
        document.getElementById("replyTicketModal").classList.add("open");
      });
    });
  }

  document.getElementById("adminReplyTicketForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const sb = window.getSupabaseClient();
    const { error } = await sb.from("support_tickets").update({
      status: document.getElementById("replyTicketStatus").value,
      admin_reply: document.getElementById("replyTicketText").value.trim(),
      updated_at: new Date().toISOString()
    }).eq("id", document.getElementById("replyTicketId").value);
    if (error) return window.showToast(error.message, "error");
    document.getElementById("replyTicketModal").classList.remove("open");
    window.showToast("Ticket updated!", "success");
    await syncAllAdminData();
  });

  // ==================== M. REPORTS & EXPORTS ====================
  function runExport(dataset) {
    const stuMap = getStudentMap();
    if (dataset === "students") {
      window.downloadCsv("studentid-students.csv",
        ["Full Name", "Register Number", "Email", "College", "Course", "Department", "Academic Year", "Account Status", "ID Status", "Verification Token"],
        state.students.map(s => [s.full_name, s.register_number, s.email, s.college_name, s.course, s.department, s.academic_year, s.account_status, s.id_status, s.verification_token])
      );
    } else if (dataset === "invitations") {
      window.downloadCsv("studentid-invitations.csv",
        ["Email", "Register Number", "College", "Status", "Created At", "Claimed At"],
        state.invitations.map(i => [i.email, i.register_number, i.college_name, i.status, i.created_at, i.claimed_at || ""])
      );
    } else if (dataset === "profile_requests") {
      window.downloadCsv("studentid-profile-requests.csv",
        ["Student", "Register No", "Requested Changes", "Reason", "Status", "Admin Notes", "Created At"],
        state.profileRequests.map(r => {
          const s = stuMap[r.student_id] || {};
          return [s.full_name || s.email || "", s.register_number || "", JSON.stringify(r.requested_changes), r.reason, r.status, r.admin_notes || "", r.created_at];
        })
      );
    } else if (dataset === "colleges") {
      window.downloadCsv("studentid-college-summaries.csv",
        ["College Name", "Total Students", "Completed Profiles", "Active IDs", "Departments"],
        computeCollegeSummaries().map(c => [c.name, c.total, c.completed, c.active, [...c.depts].join("; ")])
      );
    } else if (dataset === "attendance") {
      const list = getFilteredAttendance();
      window.downloadCsv("studentid-attendance.csv",
        ["Date", "Student", "Register No", "College", "Department", "Subject", "Status", "Remarks"],
        list.map(a => {
          const s = stuMap[a.student_id] || {};
          return [a.attendance_date, s.full_name || s.email || "", s.register_number || "", s.college_name || "", s.department || "", a.subject, a.status, a.remarks || ""];
        })
      );
    }
    window.showToast(`Exported ${dataset} CSV.`, "success");
  }

  document.getElementById("btnExportStudentsCsv").addEventListener("click", () => runExport("students"));
  document.getElementById("btnExportInvitesCsv").addEventListener("click", () => runExport("invitations"));
  document.getElementById("btnExportProfReqsCsv").addEventListener("click", () => runExport("profile_requests"));
  document.getElementById("btnExportCollegesCsv").addEventListener("click", () => runExport("colleges"));
  document.getElementById("btnExportAttendanceCsv").addEventListener("click", () => runExport("attendance"));
  document.querySelectorAll("[data-report-export]").forEach(btn => {
    btn.addEventListener("click", () => runExport(btn.dataset.reportExport));
  });

  // ==================== N. ACTIVITY TIMELINE ====================
  function renderTimeline() {
    const stuMap = getStudentMap();
    const events = [];
    for (const r of state.registrations) {
      events.push({ time: r.created_at, label: `Registration submitted by ${r.email} (${r.register_number})`, badge: r.status });
      if (r.reviewed_at) {
        events.push({ time: r.reviewed_at, label: `Registration ${r.status} for ${r.register_number}`, badge: r.status });
      }
    }
    for (const pr of state.profileRequests) {
      const s = stuMap[pr.student_id] || {};
      events.push({ time: pr.created_at, label: `Profile correction requested by ${s.register_number || "student"}`, badge: pr.status });
      if (pr.reviewed_at) {
        events.push({ time: pr.reviewed_at, label: `Profile correction ${pr.status} for ${s.register_number || "student"}`, badge: pr.status });
      }
    }
    for (const ir of state.idStatusRequests) {
      const s = stuMap[ir.student_id] || {};
      events.push({ time: ir.created_at, label: `ID status (${ir.requested_status}) requested by ${s.register_number || "student"}`, badge: ir.status });
    }
    events.sort((a, b) => new Date(b.time) - new Date(a.time));

    const box = document.getElementById("adminTimelineBox");
    if (!events.length) {
      box.innerHTML = `<div class="empty-state"><p>No operational activity timestamps yet.</p></div>`;
      return;
    }
    box.innerHTML = `<div class="timeline">${events.slice(0, 60).map(ev => `
      <div class="timeline-item">
        <div class="timeline-dot"></div>
        <div style="flex:1;">
          <div style="font-size:0.9rem;font-weight:600;">${window.escapeHtml(ev.label)}</div>
          <div style="font-size:0.78rem;color:var(--text-muted);">${window.escapeHtml(window.formatDateTime(ev.time))}</div>
        </div>
        <span class="badge badge-neutral">${window.escapeHtml(ev.badge)}</span>
      </div>
    `).join("")}</div>`;
  }

  // ==================== O. ADMIN PROFILE & SETTINGS ====================
  document.getElementById("adminProfileUpdateForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const sb = window.getSupabaseClient();
      const payload = { full_name: document.getElementById("adminProfName").value.trim() };
      const photoFile = document.getElementById("adminProfPhoto").files?.[0];
      if (photoFile) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(photoFile.type)) throw new Error("JPG, PNG, or WebP only.");
        if (photoFile.size > window.STUDENTID_CONFIG.MAX_PHOTO_BYTES) throw new Error("Max photo size is 5 MB.");
        const ext = photoFile.name.split(".").pop().toLowerCase() || "jpg";
        const path = `${state.user.id}/admin-avatar-${Date.now()}.${ext}`;
        const { error: upErr } = await sb.storage.from("student-photos").upload(path, photoFile, { upsert: true, contentType: photoFile.type });
        if (upErr) throw upErr;
        const { data: pub } = sb.storage.from("student-photos").getPublicUrl(path);
        payload.avatar_url = pub.publicUrl;
      }
      const { error } = await sb.from("admin_users").update(payload).eq("user_id", state.user.id);
      if (error) throw error;
      document.getElementById("adminProfPhoto").value = "";
      window.showToast("Administrator profile saved!", "success");
      await syncAllAdminData();
    } catch (err) {
      window.showToast(err.message, "error");
    }
  });

  // Boot check
  if (window.isSupabaseConfigured()) {
    verifyAdminAndBoot();
  }
})();
