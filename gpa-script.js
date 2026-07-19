// GPA Tracker — client-side only, same privacy model as ClashBoard:
// nothing leaves the browser, schedule/grades saved via localStorage.

const STORAGE_KEY = "unisphere_gpa_v1";

// UG official grade scale
const GRADE_POINTS = {
  "A": 4.0,
  "B+": 3.5,
  "B": 3.0,
  "C+": 2.5,
  "C": 2.0,
  "D+": 1.5,
  "D": 1.0,
  "E": 0.0,
  "F": 0.0,
};

let semesters = loadData();
let pendingCourses = []; // courses staged for the semester currently being built

// ---------- storage ----------

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(semesters));
  } catch (e) {
    // storage unavailable — session-only fallback, no crash
  }
}

// ---------- GPA math ----------

function semesterStats(courses) {
  let credits = 0;
  let qualityPoints = 0;
  courses.forEach((c) => {
    credits += c.credits;
    qualityPoints += c.credits * GRADE_POINTS[c.grade];
  });
  const gpa = credits > 0 ? qualityPoints / credits : 0;
  return { credits, qualityPoints, gpa };
}

function cumulativeStats() {
  let credits = 0;
  let qualityPoints = 0;
  semesters.forEach((s) => {
    const stats = semesterStats(s.courses);
    credits += stats.credits;
    qualityPoints += stats.qualityPoints;
  });
  const gpa = credits > 0 ? qualityPoints / credits : 0;
  return { credits, qualityPoints, gpa };
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

// ---------- rendering ----------

function renderCumulative() {
  const stats = cumulativeStats();
  document.getElementById("cumGpa").textContent = stats.gpa.toFixed(2);
  document.getElementById("cumCredits").textContent = stats.credits;
  document.getElementById("cumSemesters").textContent = semesters.length;
}

function renderPending() {
  const list = document.getElementById("pendingList");
  if (pendingCourses.length === 0) {
    list.innerHTML = `<div style="color:var(--text-tertiary); font-size:0.82rem; padding:10px 2px;">No courses added to this semester yet.</div>`;
    return;
  }
  list.innerHTML = pendingCourses
    .map(
      (c, i) => `
      <div class="pending-row">
        <span><span class="code">${escapeHtml(c.code)}</span> · ${c.credits} cr <span class="grade-tag">${c.grade}</span></span>
        <button data-index="${i}" aria-label="Remove">✕</button>
      </div>`
    )
    .join("");

  list.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingCourses.splice(Number(btn.dataset.index), 1);
      renderPending();
    });
  });
}

function renderSemesters() {
  const container = document.getElementById("semesterList");
  if (semesters.length === 0) {
    container.innerHTML = `<div class="empty-note">No semesters saved yet. Build one on the left, then hit "Save semester."</div>`;
    return;
  }

  container.innerHTML = semesters
    .map((s, i) => {
      const stats = semesterStats(s.courses);
      const rows = s.courses
        .map(
          (c) => `
          <tr>
            <td class="code">${escapeHtml(c.code)}</td>
            <td>${c.credits}</td>
            <td>${c.grade}</td>
          </tr>`
        )
        .join("");

      return `
        <div class="semester-card">
          <div class="head-row">
            <h4>${escapeHtml(s.label)}</h4>
            <span class="gpa-badge">${stats.gpa.toFixed(2)} GPA</span>
          </div>
          <table class="course-table">
            <thead><tr><th>Course</th><th>Credits</th><th>Grade</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div style="margin-top:12px; display:flex; justify-content:space-between; align-items:center;">
            <span style="font-family:var(--font-mono); font-size:0.75rem; color:var(--text-tertiary);">${stats.credits} credit hours</span>
            <button class="remove-semester" data-index="${i}">Remove semester</button>
          </div>
        </div>`;
    })
    .join("");

  container.querySelectorAll(".remove-semester").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (confirm("Remove this semester from your GPA history?")) {
        semesters.splice(Number(btn.dataset.index), 1);
        saveData();
        renderAll();
      }
    });
  });
}

function renderAll() {
  renderCumulative();
  renderSemesters();
}

// ---------- form handling ----------

function initCourseForm() {
  const form = document.getElementById("courseRowForm");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const code = (data.get("code") || "").trim().toUpperCase();
    const credits = Number(data.get("credits"));
    const grade = data.get("grade");

    if (!code || !credits || !grade) return;

    pendingCourses.push({ code, credits, grade });
    renderPending();
    form.reset();
    document.getElementById("gCode")?.focus();
  });
}

function initSemesterForm() {
  const form = document.getElementById("semesterForm");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const label = (new FormData(form).get("label") || "").trim();

    if (!label) {
      alert("Give this semester a label, e.g. \"Year 1, Semester 1\".");
      return;
    }
    if (pendingCourses.length === 0) {
      alert("Add at least one course before saving the semester.");
      return;
    }

    semesters.push({ label, courses: pendingCourses.slice() });
    pendingCourses = [];
    saveData();
    renderAll();
    renderPending();
    form.reset();
  });
}

// ---------- what-if simulator ----------

function initSimulator() {
  const form = document.getElementById("simForm");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const targetGpa = parseFloat(data.get("targetGpa"));
    const nextCredits = parseFloat(data.get("nextCredits"));
    const result = document.getElementById("simResult");

    if (!targetGpa || !nextCredits || targetGpa < 0 || targetGpa > 4) {
      result.className = "sim-result show warn";
      result.textContent = "Enter a valid target GPA (0–4.0) and credit load.";
      return;
    }

    const cur = cumulativeStats();
    const requiredTotalPoints = targetGpa * (cur.credits + nextCredits);
    const requiredNextPoints = requiredTotalPoints - cur.qualityPoints;
    const requiredNextGpa = requiredNextPoints / nextCredits;

    if (requiredNextGpa <= 0) {
      result.className = "sim-result show ok";
      result.textContent = `✓ You're already on track. Even a 0.0 next semester keeps you at or above ${targetGpa.toFixed(2)}.`;
    } else if (requiredNextGpa > 4.0) {
      result.className = "sim-result show warn";
      result.textContent = `⚠ Not reachable in one semester — you'd need a ${requiredNextGpa.toFixed(2)} average next semester, above the 4.0 max. It'll take more than one semester to get there.`;
    } else {
      const closest = closestGrade(requiredNextGpa);
      result.className = "sim-result show ok";
      result.textContent = `You need at least a ${requiredNextGpa.toFixed(2)} average across ${nextCredits} credit hours next semester (roughly a ${closest} average) to reach a ${targetGpa.toFixed(2)} cumulative GPA.`;
    }
  });
}

function closestGrade(points) {
  let best = "A";
  let bestDiff = Infinity;
  for (const [grade, val] of Object.entries(GRADE_POINTS)) {
    const diff = Math.abs(val - points);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = grade;
    }
  }
  return best;
}

document.addEventListener("DOMContentLoaded", () => {
  initCourseForm();
  initSemesterForm();
  initSimulator();
  renderAll();
  renderPending();
});
