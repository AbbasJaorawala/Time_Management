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
  dayJourney: document.getElementById("dayJourney"),
  previousDay: document.getElementById("previousDay"),
  nextDay: document.getElementById("nextDay"),
  journeyTitle: document.getElementById("journeyTitle"),
  scheduleNotice: document.getElementById("scheduleNotice"),
  scheduleDateLabel: document.getElementById("scheduleDateLabel"),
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
  fixedCommitment: document.getElementById("fixedCommitment"),
  fixedEventTimes: document.getElementById("fixedEventTimes"),
  fixedStartTime: document.getElementById("fixedStartTime"),
  fixedEndTime: document.getElementById("fixedEndTime"),
  durationControl: document.getElementById("durationControl"),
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
  prayer: [
    { title: "Prayer and quiet reflection", duration: 15 },
    { title: "Evening prayer", duration: 15 },
  ],
  meal: [
    { title: "Breakfast", duration: 30 },
    { title: "Lunch", duration: 45 },
    { title: "Dinner", duration: 45 },
  ],
  break: [
    { title: "Have a snack", duration: 15 },
    { title: "Take a mindful break", duration: 15 },
  ],
};

const IDEA_WINDOWS = {
  study: [6 * 60 + 30, 12 * 60],
  gym: [6 * 60 + 30, 11 * 60],
  sports: [16 * 60, 21 * 60],
  entertainment: [18 * 60, 22 * 60],
  work: [9 * 60, 17 * 60],
  prayer: [6 * 60, 21 * 60],
  meal: [6 * 60, 21 * 60],
  break: [10 * 60, 17 * 60],
  life: [9 * 60, 18 * 60],
};

const BALANCED_IDEAS = [
  { type: "work", index: 1, label: "PRODUCTIVITY" },
  { type: "sports", index: 0, label: "MOVEMENT" },
  { type: "prayer", index: 0, label: "REFLECTION" },
  { type: "meal", index: 1, label: "NOURISHMENT" },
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
let reschedulingTaskId = null;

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
  reschedulingTaskId = null;
  const ideaWindow = getIdeaWindow(idea);
  els.taskWindow.value = ideaWindow;
  document.querySelectorAll(".feel-chip").forEach(chip => {
    const active = (ideaWindow === "morning" && chip.dataset.feel === "before")
      || (ideaWindow === "evening" && chip.dataset.feel === "after")
      || (ideaWindow !== "morning" && ideaWindow !== "evening" && chip.dataset.feel === "flexible");
    chip.classList.toggle("active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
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
  if (els.fixedCommitment.checked) {
    els.suggestionTimeChoice.hidden = true;
    els.customTimeFields.hidden = true;
    els.availabilityControls.hidden = true;
    els.focusNote.hidden = true;
    els.fixedEventTimes.hidden = false;
    els.durationControl.hidden = true;
    els.btnFind.innerHTML = "Add this fixed event <span>→</span>";
    return;
  }
  els.fixedEventTimes.hidden = true;
  els.durationControl.hidden = false;
  els.btnFind.innerHTML = "Find my best time <span>→</span>";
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
  els.journeyTitle.textContent = isSameDay(selectedDate, new Date())
    ? "Today's journey"
    : `${selectedDate.toLocaleDateString("en-US", { weekday: "long" })}'s journey`;
  els.scheduleDateLabel.textContent = isSameDay(selectedDate, new Date())
    ? "YOUR COMMITMENTS"
    : formatted.toUpperCase();
  els.taskDate.value = toDateInputValue(selectedDate);
  els.scheduleNotice.hidden = true;
  loadDay();
}

function formatClock(value) {
  const minutes = minFromStr(value);
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

function renderJourney(tasks) {
  const ordered = [...tasks].sort((first, second) => {
    if (!first.start_time) return second.start_time ? 1 : 0;
    if (!second.start_time) return -1;
    return minFromStr(first.start_time) - minFromStr(second.start_time);
  });
  const routePoints = [
    { kind: "start", x: 336, time: "06:00" },
    ...ordered.map((task, index) => ({
      kind: "task",
      task,
      x: [520, 280, 520, 280, 472, 328][index % 6],
      time: task.start_time || "",
    })),
    {
      kind: "finish",
      x: 464,
      time: minToTime(Math.max(
        21 * 60,
        ...ordered.map(task => minFromStr(task.end_time))
      )),
    },
  ].map((point, index) => ({ ...point, y: 76 + index * 138 }));
  const routeHeight = routePoints[routePoints.length - 1].y + 84;
  const routePath = routePoints.slice(1).reduce((path, point, index) => {
    const previous = routePoints[index];
    const middleY = Math.round((previous.y + point.y) / 2);
    return `${path} C ${previous.x} ${middleY}, ${point.x} ${middleY}, ${point.x} ${point.y}`;
  }, `M ${routePoints[0].x} ${routePoints[0].y}`);
  const streetLines = [180, 340, 500, 660].map(x =>
    `<path d="M ${x} 0 V ${routeHeight}" />`
  ).join("");
  const crossStreets = routePoints.filter((_, index) => index % 2 === 0).map(point =>
    `<path d="M 0 ${point.y + 32} H 800" />`
  ).join("");
  const routeRows = routePoints.map((point, index) => {
    const centered = index === 0 || point.kind === "finish";
    const cardSide = centered ? (point.kind === "start" ? "right" : "left") : point.x > 400 ? "left" : "right";
    const pointStyle = `--route-x:${point.x / 8}%;--route-y:${point.y}px`;
    if (point.kind === "start" || point.kind === "finish") {
      const start = point.kind === "start";
      const icon = start ? "⌂" : "☾";
      const label = start ? "START · POINT A" : "DAY COMPLETE · POINT B";
      const title = start ? "Home" : "Wind down";
      const time = formatClock(point.time);
      return `<div class="route-stop route-stop-${point.kind} ${cardSide}" style="${pointStyle}">
        <span class="route-pin route-pin-${point.kind}" aria-hidden="true"><span>${icon}</span></span>
        <div class="route-card route-card-${point.kind}">
          <small>${label}</small><strong>${title}</strong><span>${time} · ${start ? "Your day begins" : "You made it through today"}</span>
        </div>
      </div>`;
    }

    const task = point.task;
    const category = taskCategory(task);
    const scheduled = Boolean(task.start_time && task.end_time);
    const timeLabel = scheduled
      ? `${formatClock(task.start_time)} – ${formatClock(task.end_time)}`
      : "TIME NEEDED";
    const place = task.location
      ? escapeHtml(task.location)
      : `${task.duration_min} min · ${escapeHtml(category)}`;
    const card = `<span class="route-card-copy"><small>${scheduled ? escapeHtml(timeLabel) : timeLabel} · STOP ${String(index).padStart(2, "0")}</small>
      <strong>${escapeHtml(task.title)}</strong><span>${scheduled ? place : "Couldn't fit around fixed events"}</span></span>`;
    const icon = `<span class="route-pin route-pin-task ${cardKind(category)}" aria-hidden="true"><span>${taskIcon(category)}</span></span>`;
    const ariaLabel = `${scheduled ? timeLabel : "Needs a time"}: ${task.title}`;
    if (scheduled && task.id) {
      return `<button class="route-stop ${cardSide}" style="${pointStyle}" type="button"
        data-task-action="edit" data-task-id="${escapeHtml(task.id)}" aria-label="Edit ${escapeHtml(ariaLabel)}">
        ${icon}<span class="route-card">${card}</span></button>`;
    }
    if (!scheduled && task.id) {
      return `<button class="route-stop ${cardSide} route-stop-unscheduled" style="${pointStyle}" type="button"
        data-reschedule-task-id="${escapeHtml(task.id)}" aria-label="Find a time for ${escapeHtml(task.title)}">
        ${icon}<span class="route-card">${card}</span></button>`;
    }
    return `<div class="route-stop ${cardSide} route-stop-unscheduled" style="${pointStyle}">
      ${icon}<span class="route-card">${card}</span></div>`;
  }).join("");

  els.dayJourney.innerHTML = `
    <div class="route-map" style="--route-height:${routeHeight}px">
      <svg class="route-art" viewBox="0 0 800 ${routeHeight}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <marker id="route-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L0,6 L6,3 z" fill="#d39a55" />
          </marker>
        </defs>
        <path class="map-river" d="M 0 300 C 190 265, 150 420, 330 400 S 570 430, 800 350" />
        <path class="map-park" d="M 24 56 H 164 V 112 H 24 Z M 634 220 H 770 V 278 H 634 Z M 28 590 H 164 V 650 H 28 Z" />
        <g class="map-streets">${streetLines}${crossStreets}</g>
        <path class="route-road-edge" d="${routePath}" />
        <path class="route-road" d="${routePath}" />
        <path class="route-centerline" d="${routePath}" marker-mid="url(#route-arrow)" marker-end="url(#route-arrow)" />
      </svg>
      <div class="route-stops">
        ${routeRows}
      </div>
    </div>
    ${ordered.length ? "" : `<div class="route-empty"><span>Your route is open.</span><button type="button" data-add-event>Plan your first stop <span>→</span></button></div>`}
    <div class="route-legend"><span><i class="route-legend-line"></i> Your day’s route</span><span>Tap any stop to edit it</span></div>
  `;
}

els.previousDay.addEventListener("click", () => {
  const date = new Date(selectedDate);
  date.setDate(date.getDate() - 1);
  updateSelectedDate(date);
});
els.nextDay.addEventListener("click", () => {
  const date = new Date(selectedDate);
  date.setDate(date.getDate() + 1);
  updateSelectedDate(date);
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
els.fixedCommitment.addEventListener("change", updateTimeChoiceUI);

els.taskDate.value = toDateInputValue(selectedDate);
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

  const title = String(idea.title || "").toLowerCase();
  const mealWindow = title.includes("breakfast") ? [7 * 60, 10 * 60]
    : title.includes("lunch") ? [11 * 60 + 30, 14 * 60]
      : title.includes("dinner") ? [17 * 60, 20 * 60]
        : null;
  const preferred = mealWindow || IDEA_WINDOWS[type] || [6 * 60, 23 * 60];
  return findInRange(preferred[0], preferred[1])
    || (mealWindow ? null : findInRange(6 * 60, 23 * 60));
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

function findAlternativeSlots(payload, plannedStart, count = 2) {
  const duration = Number(payload.duration_min) || 60;
  const preferred = payload.preferred_window;
  const customRange = payload.window_start && payload.window_end
    ? [minFromStr(payload.window_start), minFromStr(payload.window_end)]
    : null;
  const ranges = customRange
    ? [customRange]
    : preferred === "morning"
      ? [[6 * 60, 12 * 60]]
      : preferred === "afternoon"
        ? [[12 * 60, 17 * 60]]
        : preferred === "evening"
          ? [[17 * 60, 21 * 60]]
          : [[6 * 60, 23 * 60]];
  const busy = scheduledTasks
    .filter(task => task.start_time && task.end_time)
    .map(task => [minFromStr(task.start_time), minFromStr(task.end_time)])
    .sort((a, b) => a[0] - b[0]);

  const alternatives = [];
  for (const [rangeStart, rangeEnd] of ranges) {
    let cursor = rangeStart;
    for (const [busyStart, busyEnd] of busy) {
      if (busyEnd <= cursor) continue;
      if (busyStart >= rangeEnd) break;
      if (busyStart - cursor >= duration) {
        const slot = { start: cursor, end: cursor + duration };
        if (slot.start !== plannedStart) alternatives.push(slot);
        cursor = busyStart + duration;
      } else {
        cursor = Math.max(cursor, busyEnd);
      }
      if (cursor >= rangeEnd) break;
    }
    if (rangeEnd - cursor >= duration) {
      const slot = { start: cursor, end: cursor + duration };
      if (slot.start !== plannedStart) alternatives.push(slot);
    }
  }
  return alternatives
    .sort((first, second) => Math.abs(first.start - plannedStart) - Math.abs(second.start - plannedStart))
    .slice(0, count);
}

function renderSuggestedTaskTime() {
  const slot = findBestIdeaSlot({ duration: 60 }, "study");
  const time = document.querySelector("#suggestedTask .task-time");
  if (time) time.textContent = slot
    ? `Best fit · ${formatIdeaSlot(slot)}`
    : "No open time · choose another day";
}

function getIdeaWindow(idea) {
  const title = idea.title.toLowerCase();
  if (title.includes("breakfast")) return "morning";
  if (title.includes("lunch")) return "afternoon";
  if (title.includes("dinner") || title.includes("evening")) return "evening";
  if (title.includes("snack")) return "afternoon";
  return "morning";
}

function taskIcon(kind) {
  const map = {
    study: '📖', gym: '🏃‍♂️', sports: '⚽', entertainment: '♫',
    work: '🏢', prayer: '☼', meal: '◒', break: '☕', life: '⌂',
  };
  return map[kind] || '📅';
}

function cardKind(kind) {
  const map = {
    study: 'suggested', gym: 'gym', sports: 'gym', entertainment: 'evening',
    work: 'office', prayer: 'prayer', meal: 'meal', break: 'break', life: 'office',
  };
  return map[kind] || 'office';
}

function taskCategory(task) {
  if (task.type) return task.type;
  const title = String(task.title || "").toLowerCase();
  if (title.includes("gym") || title.includes("workout") || title.includes("exercise")) return "gym";
  if (title.includes("sport") || title.includes("run") || title.includes("badminton") || title.includes("football")) return "sports";
  if (title.includes("movie") || title.includes("film") || title.includes("episode") || title.includes("album") || title.includes("podcast")) return "entertainment";
  if (title.includes("office") || title.includes("work")) return "work";
  if (title.includes("prayer") || title.includes("pray")) return "prayer";
  if (title.includes("breakfast") || title.includes("lunch") || title.includes("dinner")) return "meal";
  if (title.includes("snack") || title.includes("break")) return "break";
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
  if (n.dataset.screen === "add") {
    reschedulingTaskId = null;
    els.taskDate.value = toDateInputValue(selectedDate);
  }
  show(n.dataset.screen);
}));
document.querySelector(".site-brand").addEventListener("click", event => {
  event.preventDefault();
  show("day");
  window.location.hash = "day";
});
els.btnPlanDay.addEventListener("click", () => {
  reschedulingTaskId = null;
  show("add");
});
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
  const fixedStart = els.fixedStartTime.value;
  const fixedEnd = els.fixedEndTime.value;
  const isFixed = els.fixedCommitment.checked;
  return {
    title: els.taskTitle.value.trim(),
    type: selectedType,
    location: "",
    duration_min: isFixed ? minFromStr(fixedEnd) - minFromStr(fixedStart) : duration,
    start_time: isFixed ? fixedStart : "",
    end_time: isFixed ? fixedEnd : "",
    priority: "medium",
    movable: !isFixed,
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
  if (els.fixedCommitment.checked) {
    const start = els.fixedStartTime.value;
    const end = els.fixedEndTime.value;
    if (!start || !end || minFromStr(end) - minFromStr(start) < 5) {
      alert("Choose a fixed start and end time at least 5 minutes apart.");
      return false;
    }
    return true;
  }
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
    const dayTasks = tasks.filter(t => {
      if ((t.date && t.date !== dateKey) || (!t.date && (!t.start_time || !t.end_time))) return false;
      const signature = `${t.date || dateKey}|${t.start_time}|${t.end_time}|${t.title}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
    const fixed = dayTasks.filter(task => task.start_time && task.end_time);
    const unscheduled = dayTasks.filter(task => task.movable && !task.start_time);
    scheduledTasks = fixed;
    tasksById = new Map(dayTasks.filter(task => task.id).map(task => [task.id, task]));
    els.scheduleCount.textContent = `${fixed.length} ${fixed.length === 1 ? "thing" : "things"}`;
    els.fixedTasks.innerHTML = fixed.map(t => renderTaskCardHTML(t, taskCategory(t), true)).join('') ||
      `<div class="empty-state">Nothing fixed in your day yet. Add a task and we’ll make room.</div>`;
    renderJourney([...fixed, ...unscheduled]);
    renderIdeaSuggestions();
    renderSuggestedTaskTime();
    renderBalancedSuggestions();
  } catch (e) {
    scheduledTasks = [];
    tasksById = new Map();
    els.fixedTasks.innerHTML = `<div class="empty-state">We couldn’t load your schedule. Please refresh to try again.</div>`;
    els.dayJourney.innerHTML = `<div class="journey-empty">Your day couldn't be loaded. Please refresh to try again.</div>`;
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

els.dayJourney.addEventListener("click", event => {
  if (event.target.closest("[data-add-event]")) {
    reschedulingTaskId = null;
    show("add");
    return;
  }
  const unscheduled = event.target.closest("[data-reschedule-task-id]");
  if (unscheduled) {
    const task = tasksById.get(unscheduled.dataset.rescheduleTaskId);
    if (task) startReschedulingTask(task);
    return;
  }
  const stop = event.target.closest("[data-task-action='edit'][data-task-id]");
  if (stop) openTaskEditor(stop.dataset.taskId);
});

function startReschedulingTask(task) {
  reschedulingTaskId = task.id;
  setTaskType(taskCategory(task));
  els.taskTitle.value = task.title;
  els.taskDuration.value = String(task.duration_min);
  els.taskDate.value = toDateInputValue(selectedDate);
  els.fixedCommitment.checked = false;
  const preferredWindow = task.preferred_window;
  els.taskWindow.value = ["morning", "afternoon", "evening"].includes(preferredWindow)
    ? preferredWindow
    : "morning";
  selectedIdeaSlot = null;
  updateTimeChoiceUI();
  show("add");
}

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
    const requestPayload = reschedulingTaskId
      ? { ...payload, exclude_task_id: reschedulingTaskId }
      : payload;
    const res = await fetch(`${API}/plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestPayload),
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

async function saveFixedEvent(payload) {
  try {
    const response = await fetch(`${API}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await throwIfResponseFailed(response, "Could not add this event");
    const result = await response.json();
    await loadDay();
    show("day");
    reschedulingTaskId = null;
    const moved = Array.isArray(result.rescheduled) ? result.rescheduled.length : 0;
    const unscheduled = Array.isArray(result.unscheduled) ? result.unscheduled : [];
    els.scheduleNotice.classList.toggle("warning", unscheduled.length > 0);
    els.scheduleNotice.textContent = unscheduled.length
      ? `Added ${payload.title}. ${moved} ${moved === 1 ? "activity was" : "activities were"} moved; ${unscheduled.length} ${unscheduled.length === 1 ? "activity needs" : "activities need"} a new time.`
      : moved
        ? `Added ${payload.title}. ${moved} ${moved === 1 ? "activity was" : "activities were"} moved to make room.`
        : `Added ${payload.title}. Your other plans still fit around it.`;
    els.scheduleNotice.hidden = false;
    els.fixedCommitment.checked = false;
    els.fixedStartTime.value = "";
    els.fixedEndTime.value = "";
    updateTimeChoiceUI();
  } catch (error) {
    console.error("Could not add the fixed event:", error);
    alert(error.message || "We couldn't add this event. Please check your connection and try again.");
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
    const alternativeSlots = findAlternativeSlots(payload, newBlock.start_min);
    const alternativesLabel = alternativeSlots.length
      ? `Other adjustable times: ${alternativeSlots.map(formatIdeaSlot).join(" · ")}`
      : "This task can move if another fixed commitment changes.";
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
        <div class="plan-flexibility" aria-label="Task flexibility">
          <span><b>Adjustable</b> This time can shift around new commitments.</span>
          <span><b>Replaceable</b> It can be swapped for another ${payload.duration_min}-minute activity.</span>
          <small>${escapeHtml(alternativesLabel)}</small>
        </div>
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
  if (!payload.movable) {
    saveFixedEvent(payload);
    return;
  }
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
    const res = await fetch(reschedulingTaskId
      ? `${API}/tasks/${encodeURIComponent(reschedulingTaskId)}`
      : `${API}/tasks`, {
      method: reschedulingTaskId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await throwIfResponseFailed(res, "Could not save your task");
    reschedulingTaskId = null;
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

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(error => {
      console.warn("Daylight offline mode could not start:", error);
    });
  });
}
