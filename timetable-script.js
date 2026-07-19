// ClashBoard — client-side only. Nothing here ever leaves the browser.
// Schedule is kept in localStorage under the key below so a student's
// timetable survives a refresh, but only on their own device.

const STORAGE_KEY = "clashboard_schedule_v1";
const DAYS = ["MON", "TUE", "WED", "THU", "FRI"];

let schedule = loadSchedule();

// ---------- storage ----------

function loadSchedule() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveSchedule() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(schedule));
  } catch (e) {
    // storage unavailable (private browsing etc.) — fail silently,
    // the tool still works for the current session.
  }
}

// ---------- time helpers ----------

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function formatTime(hhmm) {
  const mins = toMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  let h12 = h24 % 12;
  if (h12 === 0) h12 = 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

// Returns a Set of indices (into `schedule`) that clash with something else.
function computeClashes(list) {
  const clashIdx = new Set();
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      if (list[i].day !== list[j].day) continue;
      if (overlaps(list[i].start, list[i].end, list[j].start, list[j].end)) {
        clashIdx.add(i);
        clashIdx.add(j);
      }
    }
  }
  return clashIdx;
}

// ---------- rendering: chip list ----------

function renderChips() {
  const container = document.getElementById("chipList");
  if (!container) return;

  if (schedule.length === 0) {
    container.innerHTML = `<div class="empty-note">No courses added yet. Fill the form, or load the sample schedule below.</div>`;
    return;
  }

  const clashIdx = computeClashes(schedule);
  container.innerHTML = schedule
    .map((c, i) => {
      const isClash = clashIdx.has(i);
      return `
        <div class="chip ${isClash ? "is-clash" : ""}">
          <div class="meta">
            <span class="code">${escapeHtml(c.code)} ${c.group ? "· " + escapeHtml(c.group) : ""}</span>
            <span class="details">${c.day} · ${formatTime(c.start)}–${formatTime(c.end)} ${c.venue ? "· " + escapeHtml(c.venue) : ""} ${isClash ? "· ⚠ clash" : ""}</span>
          </div>
          <button class="remove" title="Remove" data-index="${i}" aria-label="Remove ${escapeHtml(c.code)}">✕</button>
        </div>`;
    })
    .join("");

  container.querySelectorAll(".remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.index);
      schedule.splice(idx, 1);
      saveSchedule();
      renderAll();
    });
  });
}

// ---------- rendering: weekly board ----------

function renderBoard() {
  const grid = document.getElementById("weekGrid");
  if (!grid) return;

  const clashIdx = computeClashes(schedule);

  grid.innerHTML = DAYS.map((day) => {
    const dayItems = schedule
      .map((c, i) => ({ ...c, _i: i }))
      .filter((c) => c.day === day)
      .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

    const cards = dayItems.length
      ? dayItems
          .map((c) => {
            const isClash = clashIdx.has(c._i);
            return `
            <div class="slot-card ${isClash ? "is-clash" : ""}">
              <div class="time">${formatTime(c.start)}–${formatTime(c.end)} ${isClash ? "⚠" : ""}</div>
              <div class="code">${escapeHtml(c.code)}${c.group ? " · " + escapeHtml(c.group) : ""}</div>
              ${c.venue ? `<div class="venue">${escapeHtml(c.venue)}</div>` : ""}
            </div>`;
          })
          .join("")
      : `<div style="color:#5A6478; font-family: var(--font-mono); font-size:0.72rem; text-align:center; padding: 16px 0;">— free —</div>`;

    return `
      <div>
        <div class="day-col-head">${day}</div>
        <div class="day-col">${cards}</div>
      </div>`;
  }).join("");
}

function renderSummary() {
  const box = document.getElementById("summaryBox");
  if (!box) return;
  const total = schedule.length;
  const clashCount = computeClashes(schedule).size;

  if (total === 0) {
    box.style.display = "none";
    return;
  }
  box.style.display = "block";
  box.innerHTML = `
    <h4>📋 Week at a glance</h4>
    <ul>
      <li>${total} class${total === 1 ? "" : "es"} on the board</li>
      <li>${clashCount === 0 ? "No time overlaps found" : `${clashCount} session${clashCount === 1 ? "" : "s"} involved in a clash — flagged in red above`}</li>
      <li>Everything here stays in your browser, saved automatically</li>
    </ul>
  `;
}

function renderAll() {
  renderChips();
  renderBoard();
  renderSummary();
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

// ---------- form handling ----------

function initForm() {
  const form = document.getElementById("addCourseForm");
  if (!form) return;

  // populate datalist from the course catalog, if present
  const datalist = document.getElementById("courseCatalog");
  if (datalist && typeof UG_COURSES !== "undefined") {
    datalist.innerHTML = UG_COURSES.map(
      (c) => `<option value="${c.code}">${c.title}</option>`
    ).join("");
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const code = (data.get("code") || "").trim().toUpperCase();
    const group = (data.get("group") || "").trim();
    const day = data.get("day");
    const start = data.get("start");
    const end = data.get("end");
    const venue = (data.get("venue") || "").trim();

    if (!code || !day || !start || !end) return;

    if (toMinutes(end) <= toMinutes(start)) {
      alert("End time must be after start time.");
      return;
    }

    schedule.push({ code, group, day, start, end, venue });
    saveSchedule();
    renderAll();
    form.reset();
    document.getElementById("courseCode")?.focus();
  });

  const clearBtn = document.getElementById("clearAllBtn");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      if (schedule.length === 0) return;
      if (confirm("Remove every course from your board?")) {
        schedule = [];
        saveSchedule();
        renderAll();
      }
    });
  }

  const sampleBtn = document.getElementById("loadSampleBtn");
  if (sampleBtn) {
    sampleBtn.addEventListener("click", () => {
      if (typeof SAMPLE_SCHEDULE === "undefined") return;
      schedule = SAMPLE_SCHEDULE.map((c) => ({ ...c }));
      saveSchedule();
      renderAll();
      document.getElementById("board-anchor")?.scrollIntoView({ behavior: "smooth" });
    });
  }
}

// ---------- instant clash checker ----------

function initChecker() {
  const form = document.getElementById("checkerForm");
  if (!form) return;

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const day = data.get("day");
    const start = data.get("start");
    const end = data.get("end");
    const label = (data.get("label") || "this").trim();
    const result = document.getElementById("checkerResult");

    if (!day || !start || !end || toMinutes(end) <= toMinutes(start)) {
      result.className = "checker-result show clash";
      result.textContent = "Enter a valid day and time range first.";
      return;
    }

    const conflicts = schedule.filter(
      (c) => c.day === day && overlaps(c.start, c.end, start, end)
    );

    if (conflicts.length === 0) {
      result.className = "checker-result show clear";
      result.textContent = `✓ Clear. Nothing on ${day} overlaps ${formatTime(start)}–${formatTime(end)}.`;
    } else {
      const names = conflicts.map((c) => c.code).join(", ");
      result.className = "checker-result show clash";
      result.textContent = `⚠ Clash with ${names} on ${day}. Adding "${label}" here would overlap.`;
    }
  });
}

// ---------- flap board live clock (hero decoration) ----------

function initHeroFlap() {
  const el = document.getElementById("heroNextClass");
  if (!el) return;
  // Purely decorative: shows the first upcoming item in localStorage,
  // or a placeholder if the board is empty.
  if (schedule.length === 0) {
    el.textContent = "ADD A CLASS ↓";
    return;
  }
  const clashIdx = computeClashes(schedule);
  const first = schedule
    .map((c, i) => ({ ...c, _i: i }))
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || toMinutes(a.start) - toMinutes(b.start))[0];
  el.textContent = `${first.day} ${formatTime(first.start)} · ${first.code}${clashIdx.has(first._i) ? " ⚠" : ""}`;
}

document.addEventListener("DOMContentLoaded", () => {
  initForm();
  initChecker();
  renderAll();
  initHeroFlap();
});
