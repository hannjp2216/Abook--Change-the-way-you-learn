const API_BASE_URL = "http://127.0.0.1:8000";
const MOOD_OPTIONS = ["calm", "tired", "overwhelmed", "stressed", "excited", "vigorized"];

const state = {
  profile: {
    level: "university",
    usage: "main",
    habit: "struggle",
    time: "30-45 min",
    subjects: ["Calculus", "Physics", "Linear Algebra"]
  },
  selectedMoods: ["calm"],
  playgroundMode: "light",
  chatsBySubject: {
    Calculus: ["How do I set up integration by parts without memorizing blindly?"],
    Physics: ["Why does net force relate to acceleration rather than velocity?"],
    "Linear Algebra": ["What does linear independence mean geometrically?"]
  },
  roadmapNodes: [
    { topic: "Algebra & Functions", status: "green", note: "Solid foundation" },
    { topic: "Integration Techniques", status: "yellow", note: "Check sign rules in parts" },
    { topic: "Differential Equations", status: "red", note: "Needs prerequisite reinforcement" }
  ]
};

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

const folderSelect = document.getElementById("folder-select");
const pgSubjectSelect = document.getElementById("pg-subject-select");
const moodDropdownBtn = document.getElementById("mood-dropdown-btn");
const moodDropdownMenu = document.getElementById("mood-dropdown-menu");
const moodSummary = document.getElementById("mood-summary");
const timeSelect = document.getElementById("time-select");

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

function formatMoodLabel(mood) {
  return mood.charAt(0).toUpperCase() + mood.slice(1);
}

function escapeHtml(str) {
  return str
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

function syncSubjectsUI() {
  const subjects = state.profile.subjects;
  subjects.forEach((s) => {
    if (!state.chatsBySubject[s]) state.chatsBySubject[s] = [];
  });

  const optionsHtml = subjects.map((s) => `<option value="${s}">${s}</option>`).join("");
  folderSelect.innerHTML = optionsHtml;
  pgSubjectSelect.innerHTML = optionsHtml;

  document.getElementById("profile-pill").textContent =
    `${state.profile.level} · ${state.profile.time}`;
}

function renderChat() {
  const subj = folderSelect.value || state.profile.subjects[0];
  const history = state.chatsBySubject[subj] || [];
  const moodsLabel = state.selectedMoods.join(" + ");
  chatMessages.innerHTML = "";

  const intro = document.createElement("div");
  intro.className = "msg tutor";
  intro.innerHTML = formatTutorHtml(
    `Mus ready · ${subj} · Mood: ${moodsLabel} · Time: ${timeSelect.value}. Tell me your first step or where you got stuck.`
  );
  renderMathSafely(intro);
  chatMessages.appendChild(intro);

  history.forEach((item) => {
    const div = document.createElement("div");
    div.className = "msg user";
    div.textContent = item;
    chatMessages.appendChild(div);
  });
}

function renderPlayground(resetStage = true) {
  tabLight.classList.toggle("active", state.playgroundMode === "light");
  tabExam.classList.toggle("active", state.playgroundMode === "exam");

  if (resetStage) {
    pgStage.innerHTML = `<p class="muted">Select a ${state.playgroundMode} activity above to begin.</p>`;
  }

  const items = PLAYGROUND_MODES[state.playgroundMode];
  pgOptions.innerHTML = items
    .map(
      (m, idx) => `
      <div class="card">
        <h3>${m.title}</h3>
        <p>${m.desc}</p>
        <button class="btn btn-small btn-primary" data-pg-idx="${idx}">Start</button>
      </div>
    `
    )
    .join("");

  pgOptions.querySelectorAll("[data-pg-idx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = items[Number(btn.dataset.pgIdx)];
      const subj = pgSubjectSelect.value;
      pgStage.innerHTML = `
        <strong>${subj} — ${chosen.title} (${state.playgroundMode.toUpperCase()})</strong>
        <p class="muted">${chosen.prompt}</p>
      `;
    });
  });
}

function renderBackpack() {
  backpackGroups.innerHTML = Object.entries(state.chatsBySubject)
    .map(([subject, chats]) => {
      const listHtml = chats.length
        ? `<ul>${chats.map((c) => `<li>${c}</li>`).join("")}</ul>`
        : `<p class="muted">No chats yet in this folder.</p>`;
      return `
        <div class="card">
          <h3>${subject}</h3>
          ${listHtml}
        </div>
      `;
    })
    .join("");
}

function renderRoadmaps() {
  roadmapNodesContainer.innerHTML = state.roadmapNodes
    .map((n) => {
      const label = n.status === "green" ? "Strong" : n.status === "yellow" ? "Review" : "Gap";
      return `
        <div class="card">
          <span class="status-pill status-${n.status}">${label}</span>
          <h3 style="margin-top:8px;">${n.topic}</h3>
          <p>${n.note}</p>
        </div>
      `;
    })
    .join("");
}

function enterApp() {
  syncSubjectsUI();
  renderMoodDropdown();
  renderChat();
  renderPlayground(true);
  renderBackpack();
  renderRoadmaps();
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
  enterApp();
});

quickDemoBtn.addEventListener("click", enterApp);

reopenOnboardingBtn.addEventListener("click", () => {
  appShell.classList.add("hidden");
  onboardingView.classList.remove("hidden");
});

navButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    navButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.view;
    views.forEach((v) => v.classList.toggle("active", v.id === target));
    if (target === "backpack-view") renderBackpack();
  });
});

folderSelect.addEventListener("change", renderChat);
timeSelect.addEventListener("change", renderChat);

chatFile.addEventListener("change", () => {
  attachedName.textContent = chatFile.files[0] ? chatFile.files[0].name : "";
});

chatForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;

  const subj = folderSelect.value;
  const moodsLabel = state.selectedMoods.join(" + ");
  const fileObj = chatFile.files[0] || null;
  const fileLabel = fileObj ? ` [file: ${fileObj.name}]` : "";
  const entry = `${text}${fileLabel}`;

  state.chatsBySubject[subj].push(entry);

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

  try {
    const formData = new FormData();
    formData.append("message", text);
    formData.append("subject", subj);
    formData.append("moods", state.selectedMoods.join(","));
    formData.append("time_mode", timeSelect.value);
    if (fileObj) {
      formData.append("file", fileObj);
    }

    const res = await fetch(`${API_BASE_URL}/api/session`, {
      method: "POST",
      body: formData
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    thinkingDiv.innerHTML = formatTutorHtml(data.reply);
    renderMathSafely(thinkingDiv);
  } catch {
    thinkingDiv.innerHTML = formatTutorHtml(
      `Mus (${subj} · ${moodsLabel}): Good start. What is your first step or assumption before jumping to the answer?`
    );
    renderMathSafely(thinkingDiv);
  }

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