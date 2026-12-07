/* Daylight frontend — professional website that talks to the Flask API. */

const API = "/api";

const els = {
  screens: document.querySelectorAll(".screen"),
  navLinks: document.querySelectorAll(".nav-link"),
  btnPlanDay: document.getElementById("btnPlanDay"),
  btnFind: document.getElementById("btnFind"),
  btnBackAdd: document.getElementById("btnBackAdd"),
  btnBackPlan: document.getElementById("btnBackPlan"),
  btnAddCalendar: document.getElementById("btnAddCalendar"),
  taskTitle: document.getElementById("taskTitle"),
  taskDuration: document.getElementById("taskDuration"),
  taskDate: document.getElementById("taskDate"),
  taskWindow: document.getElementById("taskWindow"),
  energyLevel: document.getElementById("energyLevel"),
  dateChip: document.getElementById("dateChip"),
  siteClock: document.getElementById("siteClock"),
  scheduleCount: document.getElementById("scheduleCount"),
  weekCalendar: document.getElementById("weekCalendar"),
  scheduleDateLabel: document.getElementById("scheduleDateLabel"),
  timelineDate: document.getElementById("timelineDate"),
  dayTimeline: document.getElementById("dayTimeline"),
  fixedTasks: document.getElementById("fixedTasks"),
  planCard: document.getElementById("planCard"),
  planWhy: document.getElementById("planWhy"),
  restOfDay: document.getElementById("restOfDay"),
  ideaSuggestions: document.getElementById("ideaSuggestions"),
  planRecommendationList: document.getElementById("planRecommendationList"),
  dailyIdeas: document.getElementById("dailyIdeas"),
  taskEditor: document.getElementById("taskEditor"),
  taskEditorForm: document.getElementById("taskEditorForm"),
  editTaskTitle: document.getElementById("editTaskTitle"),
  editTaskStart: document.getElementById("editTaskStart"),
  editTaskEnd: document.getElementById("editTaskEnd"),
  suggestionTimeChoice: document.getElementById("suggestionTimeChoice"),
  suggestionTimeLabel: document.getElementById("suggestionTimeLabel"),
  customTimeFields: document.getElementById("customTimeFields"),
  customStartTime: document.getElementById("customStartTime"),
  customEndTime: document.getElementById("customEndTime"),
  availabilityControls: document.getElementById("availabilityControls"),
  focusNote: document.getElementById("focusNote"),
};

const TASK_IDEAS = {
  study: [
    { title: "Review flashcards", duration: 30 },
    { title: "Read one chapter", duration: 30 },
    { title: "Take a practice quiz", duration: 60 },
  ],
  gym: [
    { title: "Stretch and reset", duration: 30 },
    { title: "Quick gym session", duration: 60 },
    { title: "Try a new workout", duration: 60 },
  ],
  sports: [
    { title: "Go for a run", duration: 30 },
    { title: "Practice a sport", duration: 60 },
    { title: "Play badminton", duration: 60 },
  ],
  entertainment: [
    { title: "Watch an episode", duration: 60 },
    { title: "Listen to a new album", duration: 30 },
    { title: "Read for fun", duration: 30 },
  ],
  work: [
    { title: "Clear your inbox", duration: 30 },
    { title: "Prepare tomorrow's priorities", duration: 30 },
    { title: "Make progress on one project", duration: 60 },
  ],
  life: [
    { title: "Tidy one small space", duration: 30 },
    { title: "Call someone you miss", duration: 30 },
    { title: "Prepare an easy meal", duration: 60 },
  ],
};

const IDEA_WINDOWS = {
  study: [6 * 60 + 30, 12 * 60],
  gym: [6 * 60 + 30, 11 * 60],
  sports: [16 * 60, 21 * 60],
  entertainment: [18 * 60, 22 * 60],
  work: [9 * 60, 17 * 60],
  life: [9 * 60, 18 * 60],
};

const BALANCED_IDEAS = [
  { type: "work", index: 1, label: "PRODUCTIVITY" },
  { type: "sports", index: 0, label: "MOVEMENT" },
  { type: "entertainment", index: 1, label: "LEISURE" },
];

let selectedDate = new Date();
let selectedType = "study";
let selectedFeel = "before";
let latestPlan = null;
let latestPayload = null;
let scheduledTasks = [];
let tasksById = new Map();
let selectedIdeaSlot = null;
let editingTaskId = null;

// ---------- clock ----------
function tick() {
  const now = new Date();
  if (els.siteClock) els.siteClock.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
setInterval(tick, 1000);
tick();

// ---------- date chip ----------
function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function setTaskType(type) {
  if (!TASK_IDEAS[type]) return;
  selectedIdeaSlot = null;
  updateTimeChoiceUI();
  selectedType = type;
  document.querySelectorAll(".type-chip").forEach(chip => {
    const active = chip.dataset.type === type;
    chip.classList.toggle("active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
  renderIdeaSuggestions();
}

function renderIdeaSuggestions() {
  const ideas = TASK_IDEAS[selectedType] || [];
  els.ideaSuggestions.innerHTML = ideas.map((idea, index) => {
    const alreadyScheduled = hasScheduledTask(idea.title);
    const slot = findBestIdeaSlot(idea, selectedType);
    const timeLabel = alreadyScheduled
      ? "Already on your schedule"
      : slot ? `Best fit · ${formatIdeaSlot(slot)}` : "No open time that day";
    return `<button class="idea-chip" type="button" data-idea-index="${index}" ${alreadyScheduled ? "disabled" : ""}>
      <span>${escapeHtml(idea.title)}</span>
      <small>${idea.duration} min</small>
      <small class="idea-slot">${timeLabel}</small>
    </button>`;
  }).join("");
}

function applyIdea(type, index) {
  const idea = (TASK_IDEAS[type] || [])[index];
  if (!idea) return;
  startPlanningIdea(type, idea);
}

function startPlanningIdea(type, idea) {
  const slot = findBestIdeaSlot(idea, type);
  setTaskType(type);
  els.taskTitle.value = idea.title;
  els.taskDuration.value = String(idea.duration);
  els.taskDate.value = toDateInputValue(selectedDate);
  selectedIdeaSlot = slot ? {
    ...slot,
    date: toDateInputValue(selectedDate),
    title: idea.title,
    duration: idea.duration,
  } : null;
  els.customStartTime.value = "";
  els.customEndTime.value = "";
  document.querySelectorAll('input[name="suggestionTimeChoice"]').forEach(input => { input.checked = false; });
  updateTimeChoiceUI();
  show("add");
  els.taskTitle.focus();
}

function getActiveSuggestionSlot() {
  const date = els.taskDate.value || toDateInputValue(selectedDate);
  const duration = Number(els.taskDuration.value) || 60;
  return selectedIdeaSlot
    && selectedIdeaSlot.date === date
    && selectedIdeaSlot.title === els.taskTitle.value.trim()
    && selectedIdeaSlot.duration === duration
    ? selectedIdeaSlot
    : null;
}

function updateTimeChoiceUI() {
  const slot = getActiveSuggestionSlot();
  els.suggestionTimeChoice.hidden = !slot;
  if (!slot) {
    els.customTimeFields.hidden = true;
    els.availabilityControls.hidden = false;
    els.focusNote.hidden = false;
    return;
  }

  els.suggestionTimeLabel.textContent = `Suggested time: ${formatIdeaSlot(slot)}. Choose it or set another time.`;
  const choiceElement = document.querySelector('input[name="suggestionTimeChoice"]:checked');
  const choice = choiceElement ? choiceElement.value : "";
  const useSuggested = choice === "suggested";
  els.customTimeFields.hidden = choice !== "custom";
  els.availabilityControls.hidden = useSuggested;
  els.focusNote.hidden = useSuggested;
}

function selectCustomTimeChoice() {
  const slot = getActiveSuggestionSlot();
  if (!slot) return;
  const customOption = document.querySelector('input[name="suggestionTimeChoice"][value="custom"]');
  customOption.checked = true;
  updateTimeChoiceUI();
}

function renderRecommendations(payload) {
  const categories = [...new Set([
    payload.type,
    payload.type === "sports" ? "entertainment" : "sports",
    "entertainment",
    "study",
  ])].slice(0, 3);
  els.planRecommendationList.innerHTML = categories.map(category => {
    const categoryIdeas = TASK_IDEAS[category] || [];
    const available = findAvailableIdea(category, 0, payload.title);
    const index = available.index;
    const idea = available.idea;
    if (!idea) return "";
    const slot = findBestIdeaSlot(idea, category);
    const timeLabel = slot ? formatIdeaSlot(slot) : "No open time that day";
    return `<button class="recommendation-card" type="button" data-category="${category}" data-idea-index="${index}">
      <span class="recommendation-icon">${taskIcon(category)}</span>
      <span class="recommendation-copy"><small>${escapeHtml(category)}</small><strong>${escapeHtml(idea.title)}</strong><small class="recommendation-slot">${timeLabel}</small></span>
      <span class="recommendation-duration">${idea.duration} min</span>
    </button>`;
  }).join("");
}

function renderBalancedSuggestions() {
  els.dailyIdeas.innerHTML = BALANCED_IDEAS.map(({ type, index, label }) => {
    const available = findAvailableIdea(type, index);
    const idea = available.idea;
    if (!idea) return "";
    const slot = findBestIdeaSlot(idea, type);
    const timeLabel = slot ? formatIdeaSlot(slot) : "No open time that day";
    return `<button class="daily-idea" type="button" data-category="${type}" data-idea-index="${available.index}">
      <span class="daily-idea-icon">${taskIcon(type)}</span>
      <span class="daily-idea-copy">
        <small>${label} · ${idea.duration} MIN</small>
        <strong>${escapeHtml(idea.title)}</strong>
        <span>Best fit · ${timeLabel}</span>
      </span>
      <span class="daily-idea-arrow">↗</span>
    </button>`;
  }).join("");
}

function hasScheduledTask(title) {
  const normalized = title.trim().toLowerCase();
  return scheduledTasks.some(task => String(task.title || "").trim().toLowerCase() === normalized);
}

function findAvailableIdea(type, preferredIndex, excludedTitle = "") {
  const ideas = TASK_IDEAS[type] || [];
  const excluded = new Set(scheduledTasks.map(task => String(task.title || "").trim().toLowerCase()));
  if (excludedTitle) excluded.add(excludedTitle.trim().toLowerCase());
  if (ideas[preferredIndex] && !excluded.has(ideas[preferredIndex].title.trim().toLowerCase())) {
    return { idea: ideas[preferredIndex], index: preferredIndex };
  }
  const index = ideas.findIndex(idea => !excluded.has(idea.title.trim().toLowerCase()));
  return index < 0 ? { idea: null, index: -1 } : { idea: ideas[index], index };
}

async function throwIfResponseFailed(response, fallbackMessage) {
  if (response.ok) return;
  const contentType = response.headers.get("content-type") || "";
  let message = `${fallbackMessage} (${response.status})`;
  if (contentType.includes("application/json")) {
    const body = await response.json();
    if (typeof body.error === "string" && body.error) message = body.error;
  }
  throw new Error(message);
}

function isSameDay(first, second) {
  return toDateInputValue(first) === toDateInputValue(second);
}

function updateSelectedDate(date) {
  selectedIdeaSlot = null;
  updateTimeChoiceUI();
  selectedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const formatted = selectedDate.toLocaleDateString("en-US", {
    weekday: "long", day: "numeric", month: "long",
  });
  els.dateChip.textContent = isSameDay(selectedDate, new Date()) ? `TODAY · ${formatted}` : formatted.toUpperCase();
  els.scheduleDateLabel.textContent = isSameDay(selectedDate, new Date()) ? "YOUR COMMITMENTS" : formatted.toUpperCase();
  els.taskDate.value = toDateInputValue(selectedDate);
  renderWeek();
  loadDay();
}

function renderWeek() {
  const today = new Date();
  const firstDay = new Date(selectedDate);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  firstDay.setDate(firstDay.getDate() - mondayOffset);
  els.weekCalendar.innerHTML = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay);
    date.setDate(firstDay.getDate() + index);
    const classes = ["cal-day"];
    if (isSameDay(date, today)) classes.push("today");
    if (isSameDay(date, selectedDate)) classes.push("selected");
    return `<button type="button" class="${classes.join(" ")}" data-date="${toDateInputValue(date)}" aria-pressed="${isSameDay(date, selectedDate)}">
      <span>${date.toLocaleDateString("en-US", { weekday: "short" }).slice(0, 1)}</span>
      <span class="num">${date.getDate()}</span>
    </button>`;
  }).join("");
}

els.weekCalendar.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-date]");
  if (!button) return;
  const [year, month, day] = button.dataset.date.split("-").map(Number);
  updateSelectedDate(new Date(year, month - 1, day));
});

els.taskDate.addEventListener("change", () => {
  if (!els.taskDate.value) return;
  const [year, month, day] = els.taskDate.value.split("-").map(Number);
  updateSelectedDate(new Date(year, month - 1, day));
});
els.taskTitle.addEventListener("input", () => {
  selectedIdeaSlot = null;
  updateTimeChoiceUI();
});
els.taskDuration.addEventListener("change", () => {
  selectedIdeaSlot = null;
  updateTimeChoiceUI();
});
els.taskWindow.addEventListener("change", selectCustomTimeChoice);
document.getElementById("focusToggle").addEventListener("change", selectCustomTimeChoice);
document.querySelectorAll('input[name="suggestionTimeChoice"]').forEach(input => {
  input.addEventListener("change", updateTimeChoiceUI);
});

els.taskDate.value = toDateInputValue(selectedDate);
renderWeek();
updateSelectedDate(selectedDate);

function minToTime(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

function minFromStr(hhmm) {
  if (!hhmm) return 0;
  const p = String(hhmm).split(":");
  return (parseInt(p[0]) || 0) * 60 + (parseInt(p[1]) || 0);
}

function findBestIdeaSlot(idea, type) {
  const dateValue = toDateInputValue(selectedDate);
  const todayValue = toDateInputValue(new Date());
  if (dateValue < todayValue) return null;

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const earliest = dateValue === todayValue
    ? Math.ceil(nowMinutes / 15) * 15
    : 6 * 60;
  const busy = scheduledTasks
    .filter(task => task.start_time && task.end_time)
    .map(task => [minFromStr(task.start_time), minFromStr(task.end_time)])
    .sort((a, b) => a[0] - b[0]);

  function findInRange(start, end) {
    let cursor = Math.max(start, earliest);
    for (const [busyStart, busyEnd] of busy) {
      if (busyEnd <= cursor) continue;
      if (busyStart >= end) break;
      if (busyStart - cursor >= idea.duration) {
        return { start: cursor, end: cursor + idea.duration };
      }
      cursor = Math.max(cursor, busyEnd);
      if (cursor >= end) return null;
    }
    return end - cursor >= idea.duration
      ? { start: cursor, end: cursor + idea.duration }
      : null;
  }

  const preferred = IDEA_WINDOWS[type] || [6 * 60, 23 * 60];
  return findInRange(preferred[0], preferred[1]) || findInRange(6 * 60, 23 * 60);
}

function formatIdeaSlot(slot) {
  const format = (minutes) => {
    const hour = Math.floor(minutes / 60);
    const minute = String(minutes % 60).padStart(2, "0");
    const period = hour >= 12 ? "PM" : "AM";
    return `${hour % 12 || 12}:${minute} ${period}`;
  };
  return `${format(slot.start)}–${format(slot.end)}`;
}

function renderSuggestedTaskTime() {
  const slot = findBestIdeaSlot({ duration: 60 }, "study");
  const time = document.querySelector("#suggestedTask .task-time");
  if (time) time.textContent = slot
    ? `Best fit · ${formatIdeaSlot(slot)}`
    : "No open time · choose another day";
}

function taskIcon(kind) {
  const map = { study: '📖', gym: '🏃‍♂️', sports: '⚽', entertainment: '♫', work: '🏢', life: '📅' };
  return map[kind] || '📅';
}

function cardKind(kind) {
  const map = { study: 'suggested', gym: 'gym', sports: 'gym', entertainment: 'evening', work: 'office', life: 'office' };
  return map[kind] || 'office';
}

function taskCategory(task) {
  if (task.type) return task.type;
  const title = String(task.title || "").toLowerCase();
  if (title.includes("gym") || title.includes("workout") || title.includes("exercise")) return "gym";
  if (title.includes("sport") || title.includes("run") || title.includes("badminton") || title.includes("football")) return "sports";
  if (title.includes("movie") || title.includes("film") || title.includes("episode") || title.includes("album") || title.includes("podcast")) return "entertainment";
  if (title.includes("office") || title.includes("work")) return "work";
  return "life";
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s || '';
  return d.innerHTML;
}

function renderTaskCardHTML(t, kind, editable = false) {
  const icon = taskIcon(kind);
  const cls = `task-card fixed ${cardKind(kind)}`;
  const taskId = t.id || t.task_id;
  const actions = editable && taskId ? `
    <div class="task-actions">
      <button class="task-action" type="button" data-task-action="edit" data-task-id="${escapeHtml(taskId)}" aria-label="Edit timing for ${escapeHtml(t.title)}">Edit timing</button>
      <button class="task-action remove" type="button" data-task-action="delete" data-task-id="${escapeHtml(taskId)}" aria-label="Remove ${escapeHtml(t.title)}">Remove</button>
    </div>` : "";
  let subtitle, timeRight;
  if (t.start_time && t.end_time) {
    subtitle = `Fixed · ${t.duration_min} min`;
    timeRight = `${minToTime(minFromStr(t.start_time))} · ${minToTime(minFromStr(t.end_time))}`;
  } else {
    subtitle = `Flexible · ${t.duration_min} min`;
    timeRight = `${minToTime(minFromStr(t.start_time || 360))} · onwards`;
  }
  return `
    <div class="${cls}">
      <div class="task-icon">${icon}</div>
      <div class="task-info">
        <div class="task-title">${escapeHtml(t.title)}</div>
        <div class="task-time">${subtitle}</div>
      </div>
      <div class="task-time-right">${timeRight}</div>
      ${actions}
    </div>
  `;
}

function renderTimeline(tasks) {
  const dayStart = 6 * 60;
  const dayEnd = 21 * 60;
  const minutesShown = dayEnd - dayStart;
  const events = tasks.map(task => {
    const start = minFromStr(task.start_time);
    const end = minFromStr(task.end_time);
    const left = Math.max(0, (start - dayStart) / minutesShown * 100);
    const right = Math.min(100, (end - dayStart) / minutesShown * 100);
    if (right <= left) return "";
    const startLabel = minToTime(start);
    const endLabel = minToTime(end);
    const category = taskCategory(task);
    return `<div class="timeline-event ${cardKind(category)}" style="left:${left}%;width:${right - left}%"
      title="${escapeHtml(task.title)} · ${startLabel}–${endLabel}" aria-label="${escapeHtml(task.title)}, ${startLabel} to ${endLabel}">
      <strong>${escapeHtml(task.title)}</strong><span>${startLabel} – ${endLabel}</span>
    </div>`;
  }).join("");

  els.timelineDate.textContent = isSameDay(selectedDate, new Date())
    ? "TODAY"
    : selectedDate.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }).toUpperCase();
  els.dayTimeline.innerHTML = events || `<span class="timeline-empty">No commitments yet — keep the day open.</span>`;
}

// ---------- screen navigation ----------
function show(screenId) {
  if (screenId === "add") {
    latestPlan = null;
    latestPayload = null;
    els.btnAddCalendar.disabled = true;
  }
  els.screens.forEach(s => s.classList.remove("active"));
  const target = document.getElementById(screenId);
  if (target) target.classList.add("active");
  els.navLinks.forEach(n => n.classList.remove("active"));
  const active = document.querySelector(`.nav-link[data-screen="${screenId}"]`);
  if (active) active.classList.add("active");
}

els.navLinks.forEach(n => n.addEventListener("click", (e) => {
  e.preventDefault();
  if (n.dataset.screen === "add") els.taskDate.value = toDateInputValue(selectedDate);
  show(n.dataset.screen);
}));
document.querySelector(".site-brand").addEventListener("click", event => {
  event.preventDefault();
  show("day");
  window.location.hash = "day";
});
els.btnPlanDay.addEventListener("click", () => show("add"));
els.btnBackAdd.addEventListener("click", () => show("day"));
els.btnBackPlan.addEventListener("click", () => show("day"));
document.getElementById("suggestedTask").addEventListener("click", () => {
  startPlanningIdea("study", { title: "Study for my exam", duration: 60 });
});

els.ideaSuggestions.addEventListener("click", event => {
  const button = event.target.closest("[data-idea-index]");
  if (button) applyIdea(selectedType, Number(button.dataset.ideaIndex));
});

els.planRecommendationList.addEventListener("click", event => {
  const button = event.target.closest("[data-category][data-idea-index]");
  if (button) applyIdea(button.dataset.category, Number(button.dataset.ideaIndex));
});

els.dailyIdeas.addEventListener("click", event => {
  const button = event.target.closest("[data-category][data-idea-index]");
  if (button) applyIdea(button.dataset.category, Number(button.dataset.ideaIndex));
});

// ---------- chip selection ----------
document.querySelectorAll(".chips").forEach(box => {
  box.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip || !box.contains(chip)) return;
    box.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
    box.querySelectorAll(".chip").forEach(c => c.setAttribute("aria-pressed", "false"));
    chip.classList.add("active");
    chip.setAttribute("aria-pressed", "true");
    if (chip.classList.contains("type-chip")) setTaskType(chip.dataset.type);
    if (chip.classList.contains("feel-chip")) {
      selectCustomTimeChoice();
      selectedFeel = chip.dataset.feel;
      if (selectedFeel === "before") els.taskWindow.value = "morning";
      if (selectedFeel === "after") els.taskWindow.value = "evening";
    }
  });
});

// ---------- form payload ----------
function formPayload() {
  const selectedWindow = els.taskWindow.value;
  const date = els.taskDate.value || toDateInputValue(selectedDate);
  const duration = Number(els.taskDuration.value) || 60;
  const activeSlot = getActiveSuggestionSlot();
  const choiceElement = document.querySelector('input[name="suggestionTimeChoice"]:checked');
  const choice = choiceElement ? choiceElement.value : "";
  const useSuggestedTime = Boolean(activeSlot && choice === "suggested");
  const useExactCustomTime = Boolean(
    activeSlot && choice === "custom" && els.customStartTime.value && els.customEndTime.value
  );
  const windowPreferences = { morning: "morning", daytime: "morning", afternoon: "afternoon", evening: "evening" };
  const windowLabels = { morning: "early morning", daytime: "late morning", afternoon: "afternoon", evening: "evening" };
  const timeRange = useSuggestedTime
    ? [minToTime(activeSlot.start), minToTime(activeSlot.end)]
    : useExactCustomTime
      ? [els.customStartTime.value, els.customEndTime.value]
      : ({
    morning: ["06:30", "08:30"],
    daytime: ["08:30", "12:00"],
    afternoon: ["12:00", "17:00"],
    evening: ["17:00", "21:00"],
    }[selectedWindow] || ["06:00", "23:00"]);
  return {
    title: els.taskTitle.value.trim(),
    type: selectedType,
    location: "",
    duration_min: duration,
    start_time: "",
    end_time: "",
    priority: "medium",
    preferred_window: useSuggestedTime || useExactCustomTime
      ? "any"
      : (document.getElementById("focusToggle").checked
      ? "morning"
      : (windowPreferences[selectedWindow] || "any")),
    window_label: useSuggestedTime
      ? "recommended time"
      : useExactCustomTime ? "custom time" : (windowLabels[selectedWindow] || "available"),
    window_start: timeRange[0],
    window_end: timeRange[1],
    date,
    energy: els.energyLevel.value,
  };
}

function validateTimeChoice() {
  const slot = getActiveSuggestionSlot();
  if (!slot) return true;

  const choice = document.querySelector('input[name="suggestionTimeChoice"]:checked');
  if (!choice) {
    alert("Choose the suggested time or select another time before continuing.");
    els.suggestionTimeChoice.scrollIntoView({ behavior: "smooth", block: "center" });
    return false;
  }
  if (choice.value !== "custom") return true;

  const startValue = els.customStartTime.value;
  const endValue = els.customEndTime.value;
  if (Boolean(startValue) !== Boolean(endValue)) {
    alert("Enter both a custom start time and end time, or leave both blank.");
    return false;
  }
  if (startValue && endValue) {
    const start = minFromStr(startValue);
    const end = minFromStr(endValue);
    const duration = Number(els.taskDuration.value) || 60;
    if (end <= start || end - start < duration) {
      alert("Choose a custom time range long enough for this task.");
      return false;
    }
  }
  return true;
}

// ---------- day screen: load fixed tasks ----------
async function loadDay() {
  try {
    const res = await fetch(`${API}/tasks`);
    if (!res.ok) throw new Error(`Could not load tasks (${res.status})`);
    const tasks = await res.json();
    const dateKey = toDateInputValue(selectedDate);
    const seen = new Set();
    const fixed = tasks.filter(t => {
      if (!t.start_time || !t.end_time || (t.date && t.date !== dateKey)) return false;
      const signature = `${t.date || dateKey}|${t.start_time}|${t.end_time}|${t.title}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
    scheduledTasks = fixed;
    tasksById = new Map(fixed.filter(task => task.id).map(task => [task.id, task]));
    els.scheduleCount.textContent = `${fixed.length} ${fixed.length === 1 ? "thing" : "things"}`;
    els.fixedTasks.innerHTML = fixed.map(t => renderTaskCardHTML(t, taskCategory(t), true)).join('') ||
      `<div class="empty-state">Nothing fixed in your day yet. Add a task and we’ll make room.</div>`;
    renderTimeline(fixed);
    renderIdeaSuggestions();
    renderSuggestedTaskTime();
    renderBalancedSuggestions();
  } catch (e) {
    scheduledTasks = [];
    tasksById = new Map();
    els.fixedTasks.innerHTML = `<div class="empty-state">We couldn’t load your schedule. Please refresh to try again.</div>`;
    els.dayTimeline.innerHTML = `<span class="timeline-empty">Your timeline couldn't be loaded.</span>`;
    renderIdeaSuggestions();
    renderSuggestedTaskTime();
    renderBalancedSuggestions();
    console.error("Could not load the schedule:", e);
  }
}

function openTaskEditor(taskId) {
  const task = tasksById.get(taskId);
  if (!task || !task.start_time || !task.end_time) return;
  editingTaskId = taskId;
  els.editTaskTitle.value = task.title;
  els.editTaskStart.value = task.start_time;
  els.editTaskEnd.value = task.end_time;
  els.taskEditor.showModal();
}

function closeTaskEditor() {
  editingTaskId = null;
  els.taskEditor.close();
}

els.fixedTasks.addEventListener("click", async event => {
  const button = event.target.closest("[data-task-action]");
  if (!button) return;
  const task = tasksById.get(button.dataset.taskId);
  if (!task) return;

  if (button.dataset.taskAction === "edit") {
    openTaskEditor(task.id);
    return;
  }
  if (button.dataset.taskAction !== "delete") return;
  if (!confirm(`Remove "${task.title}" from your schedule?`)) return;

  try {
    const response = await fetch(`${API}/tasks/${encodeURIComponent(task.id)}`, { method: "DELETE" });
    await throwIfResponseFailed(response, "Could not remove the task");
    await loadDay();
  } catch (error) {
    console.error("Could not remove the task:", error);
    alert(error.message || "We couldn't remove this task. Please try again.");
  }
});

els.taskEditorForm.addEventListener("submit", async event => {
  event.preventDefault();
  const task = tasksById.get(editingTaskId);
  if (!task) {
    closeTaskEditor();
    return;
  }

  const start = minFromStr(els.editTaskStart.value);
  const end = minFromStr(els.editTaskEnd.value);
  const duration = end - start;
  if (duration < 5) {
    alert("Choose an end time at least 5 minutes after the start time.");
    return;
  }

  const updatedTask = {
    ...task,
    title: els.editTaskTitle.value.trim(),
    duration_min: duration,
    start_time: els.editTaskStart.value,
    end_time: els.editTaskEnd.value,
  };
  try {
    const response = await fetch(`${API}/tasks/${encodeURIComponent(task.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedTask),
    });
    await throwIfResponseFailed(response, "Could not update the task");
    closeTaskEditor();
    await loadDay();
  } catch (error) {
    console.error("Could not update the task:", error);
    alert(error.message || "We couldn't update this task. Please try again.");
  }
});

document.getElementById("btnCloseTaskEditor").addEventListener("click", closeTaskEditor);
document.getElementById("btnCancelTaskEditor").addEventListener("click", closeTaskEditor);
els.taskEditor.addEventListener("click", event => {
  if (event.target === els.taskEditor) closeTaskEditor();
});

// ---------- plan screen: POST new task, render real schedule ----------
async function planTask(payload) {
  if (!payload.title) {
    els.taskTitle.focus();
    els.taskTitle.setCustomValidity("Add a task name to find a time for it.");
    els.taskTitle.reportValidity();
    els.taskTitle.setCustomValidity("");
    return;
  }
  try {
    const res = await fetch(`${API}/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await throwIfResponseFailed(res, "Could not create a plan");
    const plan = await res.json();
    latestPlan = plan;
    latestPayload = payload;
    renderPlan(plan, payload);
    show("plan");
  } catch (error) {
    console.error("Could not create a schedule plan:", error);
    alert(error.message || "We couldn't reach your planner. Check that the Daylight server is running, then try again.");
  }
}

function formatDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  return d.toLocaleDateString('en-US', {
    weekday: 'short', month: 'long', day: 'numeric', year: 'numeric'
  }).replace(',', '');
}

function renderPlan(plan, payload) {
  const dateStr = formatDate(plan.date || new Date().toISOString().slice(0, 10));
  const newBlock = plan.schedule.find(b => b.task_id == null && b.type === 'task');
  const fixedBlocks = plan.schedule.filter(b => b.type === 'fixed');
  els.btnAddCalendar.disabled = !newBlock;

  if (newBlock) {
    const start = minToTime(newBlock.start_min);
    const end = minToTime(newBlock.end_min);
    let focusBlocks;
    if (payload.duration_min <= 20) {
      focusBlocks = `<span class="block focus">Focus ${payload.duration_min} min</span>`;
    } else if (payload.duration_min <= 35) {
      const breakLength = payload.energy === "gentle" ? 10 : payload.energy === "focused" ? 3 : 5;
      focusBlocks = `<span class="block focus">Focus ${payload.duration_min - breakLength} min</span><span class="block reset">Reset ${breakLength} min</span>`;
    } else {
      const breakLength = payload.energy === "gentle" ? 15 : payload.energy === "focused" ? 5 : 10;
      const firstFocus = Math.floor((payload.duration_min - breakLength) / 2);
      const secondFocus = payload.duration_min - firstFocus - breakLength;
      focusBlocks = `<span class="block focus">Focus ${firstFocus} min</span><span class="block reset">Reset ${breakLength} min</span><span class="block focus">Focus ${secondFocus} min</span>`;
    }
    els.planCard.innerHTML = `
      <div class="plan-card">
        <div class="plan-badge">BEST FIT FOR YOUR RHYTHM</div>
        <div class="plan-title">${escapeHtml(payload.title)}</div>
        <div class="plan-meta">
          <span class="plan-date">${dateStr}</span>
          <div class="plan-time"><span class="lbl">START</span> <span class="val">${start}</span> <span class="lbl">END</span> <span class="val">${end}</span></div>
        </div>
        <div class="plan-note">${start} – ${end} · ${payload.duration_min} min planned</div>
        <div class="plan-blocks">
          ${focusBlocks}
        </div>
      </div>
    `;
  } else {
    const nextStep = payload.duration_min > 30
      ? `<button class="btn-shorter" type="button" id="btnTryShorter">Try a 30-minute session instead</button>`
      : `<button class="btn-shorter" type="button" id="btnChangeWindow">Choose another time window</button>`;
    els.planCard.innerHTML = `
      <div class="plan-card">
        <div class="plan-badge">BEST FIT FOR YOUR RHYTHM</div>
        <div class="plan-title">${escapeHtml(payload.title)}</div>
        <div class="plan-note">This time is too full for your task. Let's find another way.</div>
        ${nextStep}
      </div>
    `;
  }

  els.planWhy.innerHTML = newBlock ? `
    <div class="why-box">
      <h3>Why this feels more doable</h3>
      <ul>
        <li><span>✔</span> Uses the ${escapeHtml(payload.window_label || payload.preferred_window)} you chose.</li>
        <li><span>✔</span> Leaves your existing commitments in place.</li>
        <li><span>✔</span> Fits your ${payload.duration_min}-minute session at a ${payload.energy === "gentle" ? "gentler" : payload.energy} pace.</li>
      </ul>
    </div>
  ` : `
    <div class="why-box">
      <h3>Let's make it work</h3>
      <ul>
        <li><span>•</span> Your existing commitments are protected.</li>
        <li><span>•</span> Try one of the activity ideas below or choose a different time.</li>
      </ul>
    </div>
  `;

  renderRecommendations(payload);
  els.restOfDay.innerHTML = fixedBlocks.map(b => renderTaskCardHTML(b, b.task_category || 'life')).join('') ||
    `<div class="empty-state">Your day is clear around this time.</div>`;
}

// ---------- button actions ----------
els.btnFind.addEventListener("click", () => {
  if (!validateTimeChoice()) return;
  const payload = formPayload();
  planTask(payload);
});

els.planCard.addEventListener("click", event => {
  if (event.target.id === "btnTryShorter") {
    els.taskDuration.value = "30";
    planTask(formPayload());
  }
  if (event.target.id === "btnChangeWindow") show("add");
});

els.btnAddCalendar.addEventListener("click", async () => {
  if (!latestPlan || !latestPayload) {
    alert("Find a time for your task before adding it to your day.");
    return;
  }
  const taskBlock = latestPlan.schedule.find(block => block.type === "task" && block.task_id == null);
  if (!taskBlock) {
    alert("There isn’t a free time for this task on that day. Try a shorter session or another date.");
    return;
  }
  const payload = {
    ...latestPayload,
    start_time: minToTime(taskBlock.start_min),
    end_time: minToTime(taskBlock.end_min),
  };
  try {
    const res = await fetch(`${API}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await throwIfResponseFailed(res, "Could not save your task");
    await loadDay();
    show("day");
    latestPlan = null;
    latestPayload = null;
  } catch (error) {
    console.error("Could not add task to the schedule:", error);
    alert(error.message || "We couldn't save your task. Please check your connection and try again.");
  }
});

// ---------- init ----------
show("day");
renderIdeaSuggestions();
