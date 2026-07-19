// Academic Calendar — client-side only, localStorage persistence.
// Cross-checks against the Timetable module's saved weekly schedule
// (day-of-week + time only — Timetable has no concept of specific
// calendar dates, so a "clash" here means: this deadline falls on a
// weekday your recurring timetable has classes on.

const STORAGE_KEY = "unisphere_calendar_v1";
const TIMETABLE_KEY = "clashboard_schedule_v1";

const CATEGORIES = {
  registration: { label: "Registration", cls: "cat-registration" },
  exams: { label: "Exams", cls: "cat-exams" },
  adddrop: { label: "Add/Drop Deadline", cls: "cat-adddrop" },
  start: { label: "Semester Start", cls: "cat-start" },
  end: { label: "Semester End", cls: "cat-end" },
};

const DOW_ABBR = { 1: "MON", 2: "TUE", 3: "WED", 4: "THU", 5: "FRI" };

let events = loadEvents();
let currentView = "list";
let calMonth = new Date().getMonth();
let calYear = new Date().getFullYear();
let selectedDay = null;

// ---------- storage ----------

function loadEvents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveEvents() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch (e) {}
}

function loadTimetable() {
  try {
    const raw = localStorage.getItem(TIMETABLE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

// ---------- helpers ----------

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function formatTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function classesOnDate(dateStr) {
  const date = new Date(dateStr + "T00:00:00");
  const abbr = DOW_ABBR[date.getDay()];
  if (!abbr) return []; // weekend — timetable only covers Mon-Fri
  const schedule = loadTimetable();
  return schedule.filter((c) => c.day === abbr);
}

function daysUntil(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr + "T00:00:00");
  const diff = Math.round((target - today) / (1000 * 60 * 60 * 24));
  return diff;
}

function countdownLabel(diff) {
  if (diff === 0) return { text: "Today", cls: "is-today" };
  if (diff < 0) return { text: `${Math.abs(diff)} day${Math.abs(diff) === 1 ? "" : "s"} ago`, cls: "is-past" };
  return { text: `in ${diff} day${diff === 1 ? "" : "s"}`, cls: "" };
}

// ---------- rendering: list view ----------

function renderList() {
  const container = document.getElementById("eventList");
  if (events.length === 0) {
    container.innerHTML = `<div class="empty-note">No dates added yet. Pick a category, add a date, and it'll show up here sorted by how soon it's coming up.</div>`;
    return;
  }

  const sorted = events
    .map((e, i) => ({ ...e, _i: i }))
    .sort((a, b) => a.date.localeCompare(b.date));

  container.innerHTML = sorted
    .map((e) => {
      const cat = CATEGORIES[e.category];
      const diff = daysUntil(e.date);
      const cd = countdownLabel(diff);
      const classes = classesOnDate(e.date);
      const clashNote = classes.length
        ? `<div class="clash-note">⚠ Your timetable has ${classes.length} class${classes.length === 1 ? "" : "es"} on this weekday: ${classes.map((c) => `${escapeHtml(c.code)} ${formatTime(c.start)}`).join(", ")}</div>`
        : "";

      return `
        <div class="event-row">
          <div class="left">
            <span class="cat-tag ${cat.cls}">${cat.label}</span>
            <span class="title">${escapeHtml(e.title)}</span>
            <span class="date">${new Date(e.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
          </div>
          <div style="display:flex; align-items:center; gap:14px;">
            <span class="countdown ${cd.cls}">${cd.text}</span>
            <button class="remove" data-index="${e._i}" aria-label="Remove">✕</button>
          </div>
          ${clashNote}
        </div>`;
    })
    .join("");

  container.querySelectorAll(".remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      events.splice(Number(btn.dataset.index), 1);
      saveEvents();
      renderAll();
    });
  });
}

// ---------- rendering: calendar grid view ----------

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function renderCalendar() {
  const label = document.getElementById("calMonthLabel");
  label.textContent = `${MONTH_NAMES[calMonth]} ${calYear}`;

  const grid = document.getElementById("calGrid");
  const firstOfMonth = new Date(calYear, calMonth, 1);
  const startOffset = (firstOfMonth.getDay() + 6) % 7; // Monday-first index
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);

  const eventsByDate = {};
  events.forEach((e) => {
    (eventsByDate[e.date] = eventsByDate[e.date] || []).push(e);
  });

  let cells = "";
  for (let i = 0; i < startOffset; i++) {
    cells += `<div class="cal-cell is-blank"></div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayEvents = eventsByDate[dateStr] || [];
    const dots = dayEvents
      .map((e) => `<span style="background: var(--accent-strong);" title="${escapeHtml(e.title)}"></span>`)
      .join("");
    const isToday = dateStr === todayStr ? "is-today" : "";
    cells += `
      <div class="cal-cell ${isToday}" data-date="${dateStr}" style="cursor:pointer;">
        <div class="num">${d}</div>
        <div class="dots">${dots}</div>
      </div>`;
  }

  grid.innerHTML = cells;

  grid.querySelectorAll(".cal-cell[data-date]").forEach((cell) => {
    cell.addEventListener("click", () => {
      selectedDay = cell.dataset.date;
      renderDayDetail();
    });
  });

  renderDayDetail();
}

function renderDayDetail() {
  const box = document.getElementById("calDayDetail");
  if (!selectedDay) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";

  const dayEvents = events.filter((e) => e.date === selectedDay);
  const classes = classesOnDate(selectedDay);
  const niceDate = new Date(selectedDay + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  let html = `<strong style="color:var(--text-primary); font-family:var(--font-body);">${niceDate}</strong><br><br>`;

  html += dayEvents.length
    ? dayEvents.map((e) => `${CATEGORIES[e.category].label}: ${escapeHtml(e.title)}`).join("<br>")
    : "No calendar dates logged for this day.";

  if (classes.length) {
    html += `<br><br><span style="color:#EB5757;">⚠ Timetable: ${classes.map((c) => `${escapeHtml(c.code)} ${formatTime(c.start)}–${formatTime(c.end)}`).join(", ")}</span>`;
  }

  box.innerHTML = html;
}

function renderAll() {
  renderList();
  if (currentView === "calendar") renderCalendar();
}

// ---------- view toggle ----------

function initViewToggle() {
  document.querySelectorAll("[data-view-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      currentView = btn.dataset.viewBtn;
      document.querySelectorAll("[data-view-btn]").forEach((b) => b.classList.toggle("is-active", b === btn));
      document.getElementById("listView").style.display = currentView === "list" ? "block" : "none";
      document.getElementById("calendarView").style.display = currentView === "calendar" ? "block" : "none";
      if (currentView === "calendar") renderCalendar();
    });
  });
}

function initMonthNav() {
  document.getElementById("prevMonth").addEventListener("click", () => {
    calMonth -= 1;
    if (calMonth < 0) { calMonth = 11; calYear -= 1; }
    renderCalendar();
  });
  document.getElementById("nextMonth").addEventListener("click", () => {
    calMonth += 1;
    if (calMonth > 11) { calMonth = 0; calYear += 1; }
    renderCalendar();
  });
}

// ---------- add-event form ----------

function initForm() {
  const form = document.getElementById("eventForm");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const category = data.get("category");
    const title = (data.get("title") || "").trim();
    const date = data.get("date");

    if (!category || !title || !date) return;

    events.push({ category, title, date });
    saveEvents();
    renderAll();
    form.reset();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initForm();
  initViewToggle();
  initMonthNav();
  renderAll();
});
