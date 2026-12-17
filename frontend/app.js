const API_BASE_URL = "http://127.0.0.1:8000";
const MOOD_OPTIONS = ["calm", "tired", "overwhelmed", "stressed", "excited", "vigorized"];

const STATUS_WEIGHT = {
  green: 100,
  yellow: 55,
  red: 15
};

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function makeThreadId() {
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createNewThread(subject, moods = ["calm"], timeMode = "got-time") {
  return {
    id: makeThreadId(),
    title: "New session",
    subject,
    createdDate: getLocalDateKey(),
    moods: [...moods],
    timeMode,
    attachmentName: null,
    attachmentContext: null,
    messages: []
  };
}

const STORAGE_KEY = "mus_abook_state_v1";

function savePersistedState() {
  try {
    const cleanedThreadsBySubject = {};
    for (const [subj, threads] of Object.entries(state.threadsBySubject || {})) {
      const activeId = state.activeThreadIdBySubject?.[subj];
      cleanedThreadsBySubject[subj] = (threads || []).filter(
        (t) => (Array.isArray(t.messages) && t.messages.length > 0) || t.id === activeId
      );
    }

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        lastSessionDate: getLocalDateKey(),
        selectedMoods: state.selectedMoods,
        timeMode: timeSelect?.value || state.profile.time,
        threadsBySubject: cleanedThreadsBySubject,
        activeThreadIdBySubject: state.activeThreadIdBySubject,
        roadmapNodes: state.roadmapNodes,
        profile: state.profile
      })
    );
  } catch {
    // Ignorar si localStorage no está disponible
  }
}

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.profile) state.profile = { ...state.profile, ...saved.profile };
    if (saved.threadsBySubject) state.threadsBySubject = saved.threadsBySubject;
    if (saved.activeThreadIdBySubject) {
      state.activeThreadIdBySubject = saved.activeThreadIdBySubject;
    }
    if (Array.isArray(saved.roadmapNodes) && saved.roadmapNodes.length) {
      state.roadmapNodes = saved.roadmapNodes;
    }
    if (saved.lastSessionDate === getLocalDateKey()) {
      if (Array.isArray(saved.selectedMoods) && saved.selectedMoods.length) {
        state.selectedMoods = saved.selectedMoods.slice(0, 2);
      }
      if (saved.timeMode && timeSelect) {
        timeSelect.value = saved.timeMode;
      }
    }
  } catch {
    // Ignorar JSON corrupto o restringido
  }
}

function buildInitialThreadsBySubject() {
  return {
    Calculus: [
      {
        id: "seed_calc_1",
        title: "Integration by parts setup",
        subject: "Calculus",
        createdDate: getLocalDateKey(),
        moods: ["calm"],
        timeMode: "got-time",
        attachmentName: null,
        attachmentContext: null,
        messages: [
          {
            role: "user",
            text: "How do I set up integration by parts without memorizing blindly?"
          }
        ]
      }
    ],
    Physics: [
      {
        id: "seed_phys_1",
        title: "Net force vs. acceleration",
        subject: "Physics",
        createdDate: getLocalDateKey(),
        moods: ["calm"],
        timeMode: "got-time",
        attachmentName: null,
        attachmentContext: null,
        messages: [
          {
            role: "user",
            text: "Why does net force relate to acceleration rather than velocity?"
          }
        ]
      }
    ],
    "Linear Algebra": [
      {
        id: "seed_lin_1",
        title: "Geometric meaning of linear independence",
        subject: "Linear Algebra",
        createdDate: getLocalDateKey(),
        moods: ["calm"],
        timeMode: "got-time",
        attachmentName: null,
        attachmentContext: null,
        messages: [
          {
            role: "user",
            text: "What does linear independence mean geometrically?"
          }
        ]
      }
    ]
  };
}

const state = {
  profile: {
    level: "university",
    usage: "main",
    habit: "struggle",
    time: "got-time",
    subjects: ["Calculus", "Physics", "Linear Algebra"]
  },
  selectedMoods: ["calm"],
  playgroundMode: "light",
  threadsBySubject: buildInitialThreadsBySubject(),
  activeThreadIdBySubject: {
    Calculus: "seed_calc_1",
    Physics: "seed_phys_1",
    "Linear Algebra": "seed_lin_1"
  },
  roadmapNodes: [
    {
      id: "alg-func",
      subject: "Calculus",
      topic: "Algebra & Functions",
      status: "green",
      prereq: "Basic arithmetic & equations",
      unlocks: "Limits, Derivatives & Integration",
      note: "Solid foundation"
    },
    {
      id: "int-tech",
      subject: "Calculus",
      topic: "Integration Techniques",
      status: "yellow",
      prereq: "Antiderivatives & chain rule",
      unlocks: "Differential Equations & Series",
      note: "Check sign rules in integration by parts"
    },
    {
      id: "diff-eq",
      subject: "Calculus",
      topic: "Differential Equations",
      status: "red",
      prereq: "Integration Techniques & ODE setup",
      unlocks: "Control Systems & Modeling",
      note: "Needs prerequisite reinforcement"
    },
    {
      id: "force-acc",
      subject: "Physics",
      topic: "Net Force vs. Acceleration",
      status: "yellow",
      prereq: "Vectors & kinematics",
      unlocks: "Work, Energy & Dynamics",
      note: "Review free-body diagrams under stress"
    },
    {
      id: "lin-indep",
      subject: "Linear Algebra",
      topic: "Linear Independence & Span",
      status: "green",
      prereq: "Vector operations & systems",
      unlocks: "Basis, Rank & Eigenvalues",
      note: "Good geometric intuition"
    }
  ]
};

let isSettingsExpanded = true;
let playgroundTimerInterval = null;

function clearPlaygroundTimer() {
  if (playgroundTimerInterval) {
    clearInterval(playgroundTimerInterval);
    playgroundTimerInterval = null;
  }
}

function getPrioritizedWeakNodes(subject) {
  const rank = { red: 0, yellow: 1 };
  return (state.roadmapNodes || [])
    .filter((n) => n.subject === subject && (n.status === "red" || n.status === "yellow"))
    .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
}

const PLAYGROUND_MODES = {
  light: [
    {
      title: "Flashcards",
      desc: "Quick recall prompts for short breaks.",
      prompt: "Define the chain rule in your own words and give one quick example."
    },
    {
      title: "Exercises",
      desc: "Light step-by-step practice problem.",
      prompt: "Solve d/dx [x^2 · sin(x)] and write down which rule you apply first."
    },
    {
      title: "Under a Minute Thinking",
      desc: "Fast challenge, concept explanation, or pattern spot under 60s.",
      prompt: "In <60s: spot the pattern in f(x) = x, x^2, x^3 derivatives."
    }
  ],
  exam: [
    {
      title: "Mock Up Exams",
      desc: "Timed-style exam questions to test recall under pressure.",
      prompt: "Exam drill: Set up the integral for the area between y = x^2 and y = 2x."
    },
    {
      title: "Focused Practice",
      desc: "Targeted problems on your weaker nodes.",
      prompt: "Focused drill: Identify the prerequisite gap before solving y' + 2y = e^(-t)."
    },
    {
      title: "Feynman",
      desc: "Explain the concept simply as if teaching it from scratch.",
      prompt: "Teach eigenvalues to someone who only knows matrix-vector multiplication."
    }
  ]
};

const onboardingView = document.getElementById("onboarding-view");
const appShell = document.getElementById("app-shell");
const onboardingForm = document.getElementById("onboarding-form");
const quickDemoBtn = document.getElementById("quick-demo-btn");
const reopenOnboardingBtn = document.getElementById("reopen-onboarding-btn");

const navButtons = document.querySelectorAll(".nav-btn");
const views = document.querySelectorAll(".view");

const toggleSettingsBtn = document.getElementById("toggle-settings-btn");
const contextBar = document.getElementById("context-bar");
const folderSelect = document.getElementById("folder-select");
const pgSubjectSelect = document.getElementById("pg-subject-select");
const moodDropdownBtn = document.getElementById("mood-dropdown-btn");
const moodDropdownMenu = document.getElementById("mood-dropdown-menu");
const moodSummary = document.getElementById("mood-summary");
const timeSelect = document.getElementById("time-select");
const newChatBtn = document.getElementById("new-chat-btn");

const chatMessages = document.getElementById("chat-messages");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const chatFile = document.getElementById("chat-file");
const attachedName = document.getElementById("attached-name");

const tabLight = document.getElementById("tab-light");
const tabExam = document.getElementById("tab-exam");
const pgOptions = document.getElementById("pg-options");
const pgStage = document.getElementById("pg-stage");

const backpackGroups = document.getElementById("backpack-groups");
const roadmapNodesContainer = document.getElementById("roadmap-nodes");
const rmSubjectSelect = document.getElementById("rm-subject-select");
const readinessScoreEl = document.getElementById("readiness-score");
const readinessBarEl = document.getElementById("readiness-bar");
const readinessSummaryEl = document.getElementById("readiness-summary");

const rmAddForm = document.getElementById("rm-add-form");
const rmNewSubject = document.getElementById("rm-new-subject");
const rmNewTopic = document.getElementById("rm-new-topic");
const rmNewPrereq = document.getElementById("rm-new-prereq");
const rmNewUnlocks = document.getElementById("rm-new-unlocks");
const rmNewStatus = document.getElementById("rm-new-status");

const sameDayBanner = document.getElementById("same-day-banner");
const sameDaySummary = document.getElementById("same-day-summary");
const keepSettingsBtn = document.getElementById("keep-settings-btn");
const changeSubjectBtn = document.getElementById("change-subject-btn");
const adjustMoodTimeBtn = document.getElementById("adjust-mood-time-btn");
const changeAllBtn = document.getElementById("change-all-btn");
const inlineQuickPicker = document.getElementById("inline-quick-picker");

function formatMoodLabel(mood) {
  return mood.charAt(0).toUpperCase() + mood.slice(1);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function formatTutorHtml(rawText) {
  const safe = escapeHtml(rawText || "");
  const withBold = safe.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  return withBold.replace(/\n/g, "<br>");
}

function renderMathSafely(element) {
  if (!element || typeof window.renderMathInElement !== "function") return;
  window.renderMathInElement(element, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "$", right: "$", display: false }
    ],
    throwOnError: false
  });
}

function setSettingsBarExpanded(expanded) {
  isSettingsExpanded = expanded;
  if (contextBar) {
    contextBar.classList.toggle("hidden", !expanded);
  }
  if (toggleSettingsBtn) {
    toggleSettingsBtn.textContent = expanded ? "Hide settings" : "Change settings";
  }
}

if (toggleSettingsBtn) {
  toggleSettingsBtn.addEventListener("click", () => {
    setSettingsBarExpanded(!isSettingsExpanded);
  });
}

function clearInlineQuickPicker() {
  if (!inlineQuickPicker) return;
  inlineQuickPicker.innerHTML = "";
  inlineQuickPicker.classList.add("hidden");
}

function finishQuickPickAndCollapse() {
  clearInlineQuickPicker();
  sameDayBanner?.classList.add("hidden");
  setSettingsBarExpanded(false);
  savePersistedState();
  renderChat();
}

function showSameDayBannerIfApplicable(previousDate) {
  if (!sameDayBanner) return;
  clearInlineQuickPicker();
  const today = getLocalDateKey();
  if (previousDate === today) {
    setSettingsBarExpanded(false);
    const moodsText = state.selectedMoods.map(formatMoodLabel).join(" + ");
    sameDaySummary.textContent = `Keep my settings active? (${moodsText} · ${timeSelect.value})`;
    sameDayBanner.classList.remove("hidden");
  } else {
    sameDayBanner.classList.add("hidden");
    setSettingsBarExpanded(true);
  }
}

if (keepSettingsBtn) {
  keepSettingsBtn.addEventListener("click", () => {
    finishQuickPickAndCollapse();
  });
}

if (changeSubjectBtn) {
  changeSubjectBtn.addEventListener("click", () => {
    if (!inlineQuickPicker) return;
    inlineQuickPicker.classList.remove("hidden");
    const opts = state.profile.subjects
      .map(
        (s) =>
          `<option value="${escapeHtml(s)}" ${s === folderSelect.value ? "selected" : ""}>${escapeHtml(s)}</option>`
      )
      .join("");
    inlineQuickPicker.innerHTML = `
      <label class="mini-field">
        <span>Pick subject</span>
        <select id="quick-subject-select">${opts}</select>
      </label>
    `;
    const quickSubj = document.getElementById("quick-subject-select");
    quickSubj?.focus();
    quickSubj?.addEventListener("change", () => {
      folderSelect.value = quickSubj.value;
      ensureActiveThread(quickSubj.value);
      finishQuickPickAndCollapse();
    });
  });
}

if (adjustMoodTimeBtn) {
  adjustMoodTimeBtn.addEventListener("click", () => {
    if (!inlineQuickPicker) return;
    inlineQuickPicker.classList.remove("hidden");
    const moodOpts = MOOD_OPTIONS.map((m) => {
      const sel = state.selectedMoods.includes(m) ? "selected" : "";
      return `<option value="${m}" ${sel}>${formatMoodLabel(m)}</option>`;
    }).join("");
    inlineQuickPicker.innerHTML = `
      <label class="mini-field">
        <span>Mood</span>
        <select id="quick-mood-select">${moodOpts}</select>
      </label>
      <label class="mini-field">
        <span>Time</span>
        <select id="quick-time-select">
          <option value="urgent" ${timeSelect.value === "urgent" ? "selected" : ""}>Urgent topic</option>
          <option value="got-time" ${timeSelect.value === "got-time" ? "selected" : ""}>I got time</option>
          <option value="quick-10" ${timeSelect.value === "quick-10" ? "selected" : ""}>10-min low-energy sprint</option>
        </select>
      </label>
      <button type="button" id="quick-apply-btn" class="btn btn-small btn-primary">Apply</button>
    `;
    document.getElementById("quick-apply-btn")?.addEventListener("click", () => {
      const mVal = document.getElementById("quick-mood-select")?.value;
      const tVal = document.getElementById("quick-time-select")?.value;
      if (mVal) state.selectedMoods = [mVal];
      if (tVal && timeSelect) timeSelect.value = tVal;
      renderMoodDropdown();
      finishQuickPickAndCollapse();
    });
  });
}

if (changeAllBtn) {
  changeAllBtn.addEventListener("click", () => {
    clearInlineQuickPicker();
    sameDayBanner?.classList.add("hidden");
    setSettingsBarExpanded(true);
  });
}

function ensureActiveThread(subject) {
  if (!state.threadsBySubject[subject]) {
    state.threadsBySubject[subject] = [];
  }
  const list = state.threadsBySubject[subject];
  let active = list.find((t) => t.id === state.activeThreadIdBySubject[subject]);

  if (!active) {
    active = list[0] || createNewThread(subject, state.selectedMoods, timeSelect?.value || state.profile.time);
    if (!list.includes(active)) {
      list.unshift(active);
    }
    state.activeThreadIdBySubject[subject] = active.id;
  }
  return active;
}

function startNewChatInSubject(subject) {
  if (!state.threadsBySubject[subject]) {
    state.threadsBySubject[subject] = [];
  }
  state.threadsBySubject[subject] = state.threadsBySubject[subject].filter(
    (t) => !(t.messages.length === 0 && !String(t.id).startsWith("seed_"))
  );

  const newThread = createNewThread(
    subject,
    state.selectedMoods,
    timeSelect?.value || state.profile.time
  );
  state.threadsBySubject[subject].unshift(newThread);
  state.activeThreadIdBySubject[subject] = newThread.id;
  renderChat();
  renderBackpack();
  return newThread;
}

function appendSessionChangeNote(labelText) {
  const subj = folderSelect.value || state.profile.subjects[0];
  const thread = ensureActiveThread(subj);
  if (!thread.messages.length) return;
  const noteText = `Updated session: ${labelText}`;
  const lastMsg = thread.messages[thread.messages.length - 1];
  if (lastMsg && lastMsg.role === "system" && lastMsg.text === noteText) return;
  thread.messages.push({ role: "system", text: noteText });
}

function renderMoodDropdown() {
  moodSummary.textContent = state.selectedMoods.map(formatMoodLabel).join(" + ");

  moodDropdownMenu.innerHTML = MOOD_OPTIONS.map((mood) => {
    const checked = state.selectedMoods.includes(mood) ? "checked" : "";
    const disabled = !state.selectedMoods.includes(mood) && state.selectedMoods.length >= 2 ? "disabled" : "";
    return `
      <label class="mood-option">
        <input type="checkbox" value="${mood}" ${checked} ${disabled} />
        <span>${formatMoodLabel(mood)}</span>
      </label>
    `;
  }).join("");

  moodDropdownMenu.querySelectorAll('input[type="checkbox"]').forEach((box) => {
    box.addEventListener("change", () => {
      const mood = box.value;
      if (box.checked) {
        if (state.selectedMoods.length < 2 && !state.selectedMoods.includes(mood)) {
          state.selectedMoods.push(mood);
        }
      } else {
        if (state.selectedMoods.length > 1) {
          state.selectedMoods = state.selectedMoods.filter((m) => m !== mood);
        } else {
          box.checked = true;
        }
      }
      const moodsLabel = state.selectedMoods.map(formatMoodLabel).join(" + ");
      appendSessionChangeNote(`Mood: ${moodsLabel}`);
      savePersistedState();
      renderMoodDropdown();
      renderChat();
    });
  });
}

moodDropdownBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const isOpen = !moodDropdownMenu.classList.contains("hidden");
  moodDropdownMenu.classList.toggle("hidden", isOpen);
  moodDropdownBtn.setAttribute("aria-expanded", String(!isOpen));
});

document.addEventListener("click", (e) => {
  if (!moodDropdownMenu.contains(e.target) && !moodDropdownBtn.contains(e.target)) {
    moodDropdownMenu.classList.add("hidden");
    moodDropdownBtn.setAttribute("aria-expanded", "false");
  }
});

function syncSubjectsUI(options = {}) {
  const subjects = state.profile.subjects?.length
    ? state.profile.subjects
    : ["General Study"];
  state.profile.subjects = subjects;

  if (options.pruneRemovedSubjects) {
    const nextThreads = {};
    const nextActive = {};
    subjects.forEach((s) => {
      nextThreads[s] = state.threadsBySubject[s] ? [...state.threadsBySubject[s]] : [];
      if (state.activeThreadIdBySubject[s]) {
        nextActive[s] = state.activeThreadIdBySubject[s];
      }
    });
    state.threadsBySubject = nextThreads;
    state.activeThreadIdBySubject = nextActive;
  }

  subjects.forEach((s) => {
    ensureActiveThread(s);
  });

  const prevFolder = folderSelect.value;
  const prevPgSubj = pgSubjectSelect.value;

  const optionsHtml = subjects
    .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
    .join("");
  folderSelect.innerHTML = optionsHtml;
  pgSubjectSelect.innerHTML = optionsHtml;

  folderSelect.value = subjects.includes(prevFolder) ? prevFolder : subjects[0];
  pgSubjectSelect.value = subjects.includes(prevPgSubj) ? prevPgSubj : subjects[0];

  document.getElementById("profile-pill").textContent =
    `${state.profile.level} · ${state.profile.time}`;
}

function appendMessageElement(msg) {
  const div = document.createElement("div");
  if (msg.role === "system") {
    div.className = "msg system-note";
    div.textContent = msg.text;
  } else if (msg.role === "user") {
    div.className = "msg user";
    div.textContent = msg.text;
  } else {
    div.className = "msg tutor";
    div.innerHTML = formatTutorHtml(msg.text);
    renderMathSafely(div);
  }
  chatMessages.appendChild(div);
}

function renderChat() {
  const subj = folderSelect.value || state.profile.subjects[0];
  const thread = ensureActiveThread(subj);
  const moodsLabel = state.selectedMoods.join(" + ");
  chatMessages.innerHTML = "";

  const docSuffix = thread.attachmentName ? ` · File: ${thread.attachmentName}` : "";
  const intro = document.createElement("div");
  intro.className = "msg tutor";
  intro.innerHTML = formatTutorHtml(
    `Mus ready · ${subj} · Mood: ${moodsLabel} · Time: ${timeSelect.value}${docSuffix}. Tell me your first step or where you got stuck.`
  );
  renderMathSafely(intro);
  chatMessages.appendChild(intro);

  thread.messages.forEach((msg) => appendMessageElement(msg));
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function syncPlaygroundTabAria() {
  const isLight = state.playgroundMode === "light";
  tabLight?.classList.toggle("active", isLight);
  tabLight?.setAttribute("aria-selected", String(isLight));
  tabExam?.classList.toggle("active", !isLight);
  tabExam?.setAttribute("aria-selected", String(!isLight));
}

function renderPlayground(resetStage = true) {
  clearPlaygroundTimer();
  syncPlaygroundTabAria();

  if (resetStage) {
    pgStage.innerHTML = `<p class="muted">Select a ${escapeHtml(state.playgroundMode)} activity above to begin.</p>`;
  }

  const items = PLAYGROUND_MODES[state.playgroundMode];
  pgOptions.innerHTML = items
    .map(
      (m, idx) => `
      <div class="card">
        <h3>${escapeHtml(m.title)}</h3>
        <p>${escapeHtml(m.desc)}</p>
        <button class="btn btn-small btn-primary" data-pg-idx="${idx}">Start</button>
      </div>
    `
    )
    .join("");

  pgOptions.querySelectorAll("[data-pg-idx]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      clearPlaygroundTimer();
      const chosen = items[Number(btn.dataset.pgIdx)];
      const subj = pgSubjectSelect.value || state.profile.subjects[0];
      const weakNodes = getPrioritizedWeakNodes(subj);
      const weakTopics = weakNodes.map((n) => n.topic);
      const topWeak = weakNodes[0];

      const effectiveFallbackPrompt =
        chosen.title === "Focused Practice"
          ? topWeak
            ? `**Focused Practice (${subj} · ${topWeak.topic}):** Try a practice exercise on **${topWeak.topic}**—for instance, set up and start solving a core problem on ${topWeak.topic}. What is your first step?`
            : `**Focused Practice (${subj}):** Try a practice exercise on a core topic in **${subj}** and write your first step.`
          : chosen.prompt;

      pgStage.innerHTML = `
        <strong>${escapeHtml(subj)} — ${escapeHtml(chosen.title)} (${escapeHtml(state.playgroundMode.toUpperCase())})</strong>
        <p class="muted">Mus is preparing your activity...</p>
      `;

      let data;
      try {
        const res = await fetch(`${API_BASE_URL}/api/playground`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            subject: subj,
            mode: state.playgroundMode,
            activity: chosen.title,
            level: state.profile.level,
            habit: state.profile.habit,
            time_budget: state.profile.time,
            weak_topics: weakTopics
          })
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        data = await res.json();
      } catch {
        data = {
          prompt: effectiveFallbackPrompt,
          hint: "Write your first step or key idea before checking.",
          timer_seconds: chosen.title === "Under a Minute Thinking" ? 60 : null,
          format: chosen.title === "Flashcards" ? "flashcards" : "interactive_prompt",
          cards: [],
          questions: []
        };
      }

      const hintHtml = data.hint
        ? `<p class="muted" style="margin-top:8px;"><strong>Hint:</strong> ${formatTutorHtml(data.hint)}</p>`
        : "";

      const hasTimer = Number(data.timer_seconds) > 0;
      const timerHtml = hasTimer
        ? `
          <div id="pg-timer-bar" style="margin-top:10px; display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span id="pg-timer-display" class="pill" style="margin-top:0; font-weight:700;">01:00</span>
            <button type="button" id="pg-timer-toggle" class="btn btn-small btn-ghost">Pause</button>
            <button type="button" id="pg-timer-reset" class="btn btn-small btn-ghost">Reset 60s</button>
            <span id="pg-timer-status" class="muted"></span>
          </div>
        `
        : "";

      let bodyHtml = "";
      if (data.format === "flashcards" && Array.isArray(data.cards) && data.cards.length) {
        bodyHtml = `
          <div class="cards-grid" style="margin-top:12px;">
            ${data.cards
              .map(
                (c, i) => `
              <div class="card">
                <span class="muted">Card ${i + 1}</span>
                <p style="margin-top:6px;"><strong>${formatTutorHtml(c.front)}</strong></p>
                <div class="hidden" data-card-back="${i}" style="margin-bottom:10px; font-size:13px;">
                  ${formatTutorHtml(c.back)}
                </div>
                <button type="button" class="btn btn-small btn-ghost" data-flip-card="${i}">Show answer</button>
              </div>
            `
              )
              .join("")}
          </div>
        `;
      } else if (data.format === "exam_set" && Array.isArray(data.questions) && data.questions.length) {
        bodyHtml = `
          <div style="margin-top:12px; display:flex; flex-direction:column; gap:12px;">
            ${data.questions
              .map(
                (q, i) => `
              <div class="card">
                <span class="muted">Question ${i + 1} of ${data.questions.length}</span>
                <div style="margin-top:6px;">${formatTutorHtml(q)}</div>
                <textarea
                  data-exam-input="${i}"
                  rows="2"
                  placeholder="Write your setup, method, or first step for Question ${i + 1}..."
                  style="width:100%; margin-top:8px; padding:10px 12px; border:1px solid var(--border); border-radius:10px; font-family:inherit; font-size:14px;"
                ></textarea>
                <div style="margin-top:8px; display:flex; gap:8px; align-items:center;">
                  <button type="button" class="btn btn-small btn-primary" data-exam-check="${i}">Check with Mus</button>
                </div>
                <div data-exam-feedback="${i}" class="muted" style="margin-top:6px;"></div>
              </div>
            `
              )
              .join("")}
          </div>
        `;
      } else {
        bodyHtml = `
          <div style="margin-top:12px; display:flex; flex-direction:column; gap:8px;">
            <textarea
              id="pg-attempt-input"
              rows="3"
              placeholder="Write your first step, reasoning, or explanation here..."
              style="width:100%; padding:10px 12px; border:1px solid var(--border); border-radius:10px; font-family:inherit; font-size:14px;"
            ></textarea>
            <div style="display:flex; gap:8px; align-items:center;">
              <button type="button" id="pg-check-btn" class="btn btn-small btn-primary">Check with Mus</button>
            </div>
            <div id="pg-feedback" class="muted"></div>
          </div>
        `;
      }

      pgStage.innerHTML = `
        <strong>${escapeHtml(subj)} — ${escapeHtml(chosen.title)} (${escapeHtml(state.playgroundMode.toUpperCase())})</strong>
        <div style="margin-top:8px;">${formatTutorHtml(data.prompt || effectiveFallbackPrompt)}</div>
        ${hintHtml}
        ${timerHtml}
        ${bodyHtml}
      `;
      renderMathSafely(pgStage);

      if (hasTimer) {
        const initialSec = Number(data.timer_seconds) || 60;
        let remaining = initialSec;
        let paused = false;
        const displayEl = document.getElementById("pg-timer-display");
        const toggleBtn = document.getElementById("pg-timer-toggle");
        const resetBtn = document.getElementById("pg-timer-reset");
        const statusEl = document.getElementById("pg-timer-status");

        const paintTimer = () => {
          const mins = String(Math.floor(remaining / 60)).padStart(2, "0");
          const secs = String(remaining % 60).padStart(2, "0");
          if (displayEl) displayEl.textContent = `${mins}:${secs}`;
        };

        const startTick = () => {
          clearPlaygroundTimer();
          playgroundTimerInterval = setInterval(() => {
            if (paused) return;
            if (remaining > 0) {
              remaining -= 1;
              paintTimer();
            } else {
              clearPlaygroundTimer();
              if (statusEl) statusEl.textContent = "Time's up—share your quick thought or try another 60s!";
            }
          }, 1000);
        };

        paintTimer();
        startTick();

        toggleBtn?.addEventListener("click", () => {
          paused = !paused;
          toggleBtn.textContent = paused ? "Resume" : "Pause";
        });

        resetBtn?.addEventListener("click", () => {
          remaining = initialSec;
          paused = false;
          if (toggleBtn) toggleBtn.textContent = "Pause";
          if (statusEl) statusEl.textContent = "";
          paintTimer();
          startTick();
        });
      }

      pgStage.querySelectorAll("[data-flip-card]").forEach((flipBtn) => {
        flipBtn.addEventListener("click", () => {
          const idx = flipBtn.dataset.flipCard;
          const backEl = pgStage.querySelector(`[data-card-back="${idx}"]`);
          if (!backEl) return;
          const isHidden = backEl.classList.toggle("hidden");
          flipBtn.textContent = isHidden ? "Show answer" : "Hide answer";
          if (!isHidden) {
            renderMathSafely(backEl);
          }
        });
      });

      const sendAttemptToMus = async (questionLabel, attemptText, feedbackEl) => {
        if (!attemptText) {
          if (feedbackEl) feedbackEl.textContent = "Write a quick first step or idea first.";
          return;
        }
        if (feedbackEl) feedbackEl.textContent = "Mus is reviewing your attempt...";

        try {
          const formData = new FormData();
          formData.append(
            "message",
            `[Playground · ${chosen.title} (${state.playgroundMode})] ${questionLabel}\nStudent attempt: ${attemptText}`
          );
          formData.append("subject", subj);
          formData.append("moods", (state.selectedMoods || ["calm"]).join(","));
          formData.append("time_mode", timeSelect?.value || "got-time");
          formData.append("level", state.profile.level || "university");
          formData.append("habit", state.profile.habit || "struggle");

          const res = await fetch(`${API_BASE_URL}/api/session`, {
            method: "POST",
            body: formData
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const replyData = await res.json();
          if (feedbackEl) {
            feedbackEl.innerHTML = `<strong>Mus:</strong> ${formatTutorHtml(replyData.reply || "")}`;
            renderMathSafely(feedbackEl);
          }
          updateRoadmapFromActivity(subj, `${questionLabel} ${attemptText}`);
        } catch {
          if (feedbackEl) {
            feedbackEl.textContent = "Could not reach Mus right now—try again in a moment.";
          }
        }
      };

      pgStage.querySelectorAll("[data-exam-check]").forEach((qBtn) => {
        qBtn.addEventListener("click", async () => {
          const idx = Number(qBtn.dataset.examCheck);
          const inputEl = pgStage.querySelector(`[data-exam-input="${idx}"]`);
          const feedbackEl = pgStage.querySelector(`[data-exam-feedback="${idx}"]`);
          const qText = (data.questions || [])[idx] || `Question ${idx + 1}`;
          await sendAttemptToMus(`Question ${idx + 1}: ${qText}`, (inputEl?.value || "").trim(), feedbackEl);
        });
      });

      const checkBtn = document.getElementById("pg-check-btn");
      if (checkBtn) {
        checkBtn.addEventListener("click", async () => {
          const attemptEl = document.getElementById("pg-attempt-input");
          const feedbackEl = document.getElementById("pg-feedback");
          await sendAttemptToMus(
            `Prompt: ${data.prompt || effectiveFallbackPrompt}`,
            (attemptEl?.value || "").trim(),
            feedbackEl
          );
        });
      }
    });
  });
}

function openThreadFromBackpack(subject, threadId) {
  if (!state.threadsBySubject[subject]) return;
  const targetThread = state.threadsBySubject[subject].find((t) => t.id === threadId);
  if (!targetThread) return;

  state.activeThreadIdBySubject[subject] = targetThread.id;
  folderSelect.value = subject;
  sameDayBanner?.classList.add("hidden");
  clearInlineQuickPicker();
  savePersistedState();

  navButtons.forEach((b) => b.classList.toggle("active", b.dataset.view === "chat-view"));
  views.forEach((v) => v.classList.toggle("active", v.id === "chat-view"));
  renderChat();
}

function renderBackpack() {
  backpackGroups.innerHTML = Object.entries(state.threadsBySubject)
    .map(([subject, threads]) => {
      const activeId = state.activeThreadIdBySubject[subject];
      const visibleThreads = (threads || []).filter(
        (t) => Array.isArray(t.messages) && t.messages.length > 0
      );
      const listHtml = visibleThreads.length
        ? `<ul class="backpack-list">${visibleThreads
            .map((t) => {
              const isActive = t.id === activeId;
              const moodsInfo = Array.isArray(t.moods) && t.moods.length
                ? ` · ${t.moods.map(formatMoodLabel).join(" + ")}`
                : "";
              const fileBadge = t.attachmentName ? ` · 📎 ${t.attachmentName}` : "";
              return `
                <li>
                  <button
                    type="button"
                    class="backpack-thread-btn ${isActive ? "is-active" : ""}"
                    data-subject="${escapeHtml(subject)}"
                    data-thread-id="${escapeHtml(t.id)}"
                  >
                    <strong>${escapeHtml(t.title)}</strong>
                    <span class="muted">(${t.messages.length} msg${moodsInfo}${escapeHtml(fileBadge)})</span>
                  </button>
                </li>
              `;
            })
            .join("")}</ul>`
        : `<p class="muted">No chats yet in this folder.</p>`;
      return `
        <div class="card">
          <h3>${escapeHtml(subject)}</h3>
          ${listHtml}
        </div>
      `;
    })
    .join("");

  backpackGroups.querySelectorAll(".backpack-thread-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      openThreadFromBackpack(btn.dataset.subject, btn.dataset.threadId);
    });
  });
}

function syncRoadmapSubjectsFilter() {
  const fromProfile = Array.isArray(state.profile?.subjects) ? state.profile.subjects : [];
  const fromNodes = (state.roadmapNodes || []).map((n) => n.subject).filter(Boolean);
  const subjects = [...new Set([...fromProfile, ...fromNodes])];

  if (rmSubjectSelect) {
    const currentVal = rmSubjectSelect.value || "*";
    rmSubjectSelect.innerHTML =
      `<option value="*">All subjects</option>` +
      subjects.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
    rmSubjectSelect.value = [...rmSubjectSelect.options].some((o) => o.value === currentVal)
      ? currentVal
      : "*";
  }

  if (rmNewSubject) {
    const currentNewSubj = rmNewSubject.value;
    const activeFilter = rmSubjectSelect?.value;
    rmNewSubject.innerHTML = subjects
      .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
      .join("");
    if (activeFilter && activeFilter !== "*" && subjects.includes(activeFilter)) {
      rmNewSubject.value = activeFilter;
    } else if (subjects.includes(currentNewSubj)) {
      rmNewSubject.value = currentNewSubj;
    } else if (subjects[0]) {
      rmNewSubject.value = subjects[0];
    }
  }
}

function setRoadmapNodeStatus(nodeId, newStatus, customNote = null) {
  const node = (state.roadmapNodes || []).find((n) => n.id === nodeId);
  if (!node) return;
  node.status = newStatus;
  if (customNote) {
    node.note = customNote;
  } else if (newStatus === "green") {
    node.note = "Marked strong—ready to build on this topic";
  } else if (newStatus === "yellow") {
    node.note = "Needs targeted review before moving deeper";
  } else {
    node.note = "Gap detected—reinforce prerequisites first";
  }
  savePersistedState();
  renderRoadmaps();
}

function updateRoadmapFromActivity(subject, text) {
  const lower = String(text || "").toLowerCase();
  if (!lower.trim() || !Array.isArray(state.roadmapNodes)) return;

  const matched = state.roadmapNodes.find((n) => {
    const topicWords = n.topic
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
    const sameSubj = !subject || n.subject.toLowerCase() === String(subject).toLowerCase();
    return sameSubj && topicWords.some((w) => lower.includes(w));
  });

  if (!matched) return;

  const signalsStuck =
    lower.includes("stuck") ||
    lower.includes("confused") ||
    lower.includes("don't get") ||
    lower.includes("dont get") ||
    lower.includes("no entiendo") ||
    lower.includes("atorado");

  if (signalsStuck && matched.status === "green") {
    matched.status = "yellow";
    matched.note = "Flagged for review after a recent roadblock";
  } else if (!signalsStuck && matched.status === "red") {
    matched.status = "yellow";
    matched.note = "Moved from Gap to Review after a new practice attempt";
  } else {
    matched.note = `Practiced recently in ${matched.subject}`;
  }
  savePersistedState();
}

function renderRoadmaps() {
  if (!roadmapNodesContainer) return;
  syncRoadmapSubjectsFilter();

  const selectedSubj = rmSubjectSelect?.value || "*";
  const visibleNodes = (state.roadmapNodes || []).filter(
    (n) => selectedSubj === "*" || n.subject === selectedSubj
  );

  if (!visibleNodes.length) {
    if (readinessScoreEl) readinessScoreEl.textContent = "—";
    if (readinessBarEl) readinessBarEl.style.width = "0%";
    if (readinessSummaryEl) readinessSummaryEl.textContent = "No roadmap nodes for this subject yet.";
    roadmapNodesContainer.innerHTML = `<p class="muted">No topics tracked here yet. Use the form above to add one.</p>`;
    return;
  }

  const totalWeight = visibleNodes.reduce(
    (acc, n) => acc + (STATUS_WEIGHT[n.status] ?? 50),
    0
  );
  const pct = Math.round(totalWeight / visibleNodes.length);
  const greenCount = visibleNodes.filter((n) => n.status === "green").length;
  const yellowCount = visibleNodes.filter((n) => n.status === "yellow").length;
  const redCount = visibleNodes.filter((n) => n.status === "red").length;

  if (readinessScoreEl) readinessScoreEl.textContent = `${pct}%`;
  if (readinessBarEl) readinessBarEl.style.width = `${pct}%`;
  if (readinessSummaryEl) {
    readinessSummaryEl.textContent = `${greenCount} Strong · ${yellowCount} Review · ${redCount} Gap (${
      selectedSubj === "*" ? "all subjects" : selectedSubj
    })`;
  }

  roadmapNodesContainer.innerHTML = visibleNodes
    .map((n) => {
      const label = n.status === "green" ? "Strong" : n.status === "yellow" ? "Review" : "Gap";
      return `
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span class="status-pill status-${n.status}">${label}</span>
            <span class="muted">${escapeHtml(n.subject || "")}</span>
          </div>
          <h3 style="margin-top:8px;">${escapeHtml(n.topic)}</h3>
          <p>${escapeHtml(n.note)}</p>
          <div class="roadmap-meta">
            <span><strong>Prereq:</strong> ${escapeHtml(n.prereq || "Core basics")}</span>
            <span><strong>Unlocks:</strong> ${escapeHtml(n.unlocks || "Next unit")}</span>
          </div>
          <div class="roadmap-actions">
            <button type="button" class="status-btn ${n.status === "green" ? "active-status" : ""}" data-rm-id="${escapeHtml(n.id)}" data-rm-status="green">Strong</button>
            <button type="button" class="status-btn ${n.status === "yellow" ? "active-status" : ""}" data-rm-id="${escapeHtml(n.id)}" data-rm-status="yellow">Review</button>
            <button type="button" class="status-btn ${n.status === "red" ? "active-status" : ""}" data-rm-id="${escapeHtml(n.id)}" data-rm-status="red">Gap</button>
          </div>
        </div>
      `;
    })
    .join("");

  roadmapNodesContainer.querySelectorAll("[data-rm-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setRoadmapNodeStatus(btn.dataset.rmId, btn.dataset.rmStatus);
    });
  });
}

rmSubjectSelect?.addEventListener("change", renderRoadmaps);

rmAddForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const topic = (rmNewTopic?.value || "").trim();
  if (!topic) return;

  const subject = rmNewSubject?.value || state.profile.subjects[0] || "General Study";
  const prereq = (rmNewPrereq?.value || "").trim() || "Foundational concepts";
  const unlocks = (rmNewUnlocks?.value || "").trim() || "Next course module";
  const status = rmNewStatus?.value || "yellow";

  const defaultNote =
    status === "green"
      ? "Added as strong topic"
      : status === "red"
      ? "Added as prerequisite gap to reinforce"
      : "Added for active review";

  state.roadmapNodes.push({
    id: `node_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    subject,
    topic,
    status,
    prereq,
    unlocks,
    note: defaultNote
  });

  if (rmNewTopic) rmNewTopic.value = "";
  if (rmNewPrereq) rmNewPrereq.value = "";
  if (rmNewUnlocks) rmNewUnlocks.value = "";

  savePersistedState();
  renderRoadmaps();
});

function enterApp(options = {}) {
  const fromOnboarding = Boolean(options.fromOnboarding);
  if (!fromOnboarding) {
    loadPersistedState();
  }
  syncSubjectsUI({ pruneRemovedSubjects: fromOnboarding });
  renderMoodDropdown();
  setSettingsBarExpanded(true);
  renderChat();
  renderPlayground(true);
  renderBackpack();
  renderRoadmaps();
  savePersistedState();
  onboardingView.classList.add("hidden");
  appShell.classList.remove("hidden");
}

onboardingForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const rawSubjects = document.getElementById("onb-subjects").value.trim();
  const parsed = rawSubjects
    ? rawSubjects.split(",").map((s) => s.trim()).filter(Boolean)
    : ["General Study"];

  state.profile = {
    level: document.getElementById("onb-level").value,
    usage: document.getElementById("onb-usage").value,
    habit: document.getElementById("onb-habit").value,
    time: document.getElementById("onb-time").value,
    subjects: parsed
  };

  if (timeSelect && state.profile.time) {
    timeSelect.value = state.profile.time;
  }

  enterApp({ fromOnboarding: true });
});

quickDemoBtn.addEventListener("click", () => enterApp({ fromOnboarding: false }));

reopenOnboardingBtn.addEventListener("click", () => {
  clearPlaygroundTimer();
  appShell.classList.add("hidden");
  onboardingView.classList.remove("hidden");
});

navButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    clearPlaygroundTimer();
    navButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.view;
    views.forEach((v) => v.classList.toggle("active", v.id === target));
    if (target === "backpack-view") renderBackpack();
    if (target === "roadmaps-view") renderRoadmaps();
  });
});

folderSelect.addEventListener("change", () => {
  renderChat();
  savePersistedState();
});

timeSelect.addEventListener("change", () => {
  appendSessionChangeNote(`Time: ${timeSelect.value}`);
  savePersistedState();
  renderChat();
});

if (newChatBtn) {
  newChatBtn.addEventListener("click", () => {
    let previousDate = getLocalDateKey();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (saved.lastSessionDate) previousDate = saved.lastSessionDate;
    } catch {}
    const subj = folderSelect.value || state.profile.subjects[0];
    startNewChatInSubject(subj);
    showSameDayBannerIfApplicable(previousDate);
    savePersistedState();
  });
}

chatFile.addEventListener("change", () => {
  attachedName.textContent = chatFile.files[0] ? chatFile.files[0].name : "";
});

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;

  if (isSettingsExpanded) {
    setSettingsBarExpanded(false);
  }

  const subj = folderSelect.value;
  const thread = ensureActiveThread(subj);
  const moodsLabel = state.selectedMoods.join(" + ");
  const fileObj = chatFile.files[0] || null;

  if (fileObj) {
    thread.attachmentName = fileObj.name;
  }

  const fileLabel = fileObj ? ` [file: ${fileObj.name}]` : "";
  const entry = `${text}${fileLabel}`;

  if (thread.title === "New session") {
    thread.title = text.length > 45 ? `${text.slice(0, 45).trim()}...` : text;
  }
  thread.moods = [...state.selectedMoods];
  thread.timeMode = timeSelect.value;
  thread.messages.push({ role: "user", text: entry });
  updateRoadmapFromActivity(subj, text);

  const userDiv = document.createElement("div");
  userDiv.className = "msg user";
  userDiv.textContent = entry;
  chatMessages.appendChild(userDiv);

  const thinkingDiv = document.createElement("div");
  thinkingDiv.className = "msg tutor";
  thinkingDiv.textContent = "Mus is thinking...";
  chatMessages.appendChild(thinkingDiv);

  chatInput.value = "";
  chatFile.value = "";
  attachedName.textContent = "";
  chatMessages.scrollTop = chatMessages.scrollHeight;

  let finalReply = "";
  try {
    const formData = new FormData();
    formData.append("message", text);
    formData.append("subject", subj);
    formData.append("moods", state.selectedMoods.join(","));
    formData.append("time_mode", timeSelect.value);
    formData.append("level", state.profile.level || "university");
    formData.append("habit", state.profile.habit || "struggle");
    if (fileObj) {
      formData.append("file", fileObj);
    } else if (thread.attachmentContext) {
      formData.append("attachment_context", thread.attachmentContext);
    }

    const res = await fetch(`${API_BASE_URL}/api/session`, {
      method: "POST",
      body: formData
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    if (data.attachment_text) {
      thread.attachmentContext = data.attachment_text;
    }
    finalReply = data.reply;
  } catch {
    finalReply = `Mus (${subj} · ${moodsLabel}): Good start. What is your first step or assumption before jumping to the answer?`;
  }

  thread.messages.push({ role: "assistant", text: finalReply });
  savePersistedState();
  thinkingDiv.innerHTML = formatTutorHtml(finalReply);
  renderMathSafely(thinkingDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
});

tabLight.addEventListener("click", () => {
  state.playgroundMode = "light";
  renderPlayground(true);
});

tabExam.addEventListener("click", () => {
  state.playgroundMode = "exam";
  renderPlayground(true);
});
