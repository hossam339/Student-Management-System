// Subjects in the same order as the input fields
const SUBJECTS = ["البرمجة", "قواعد البيانات", "الشبكات"];

// Passing range for the mercy committee: 40 <= average < 50
const MERCY_MIN = 40;
const PASS_MARK = 50;
const BONUS = 5;

const LEVELS = {
  pass: "ناجح",
  mercy: "يحتاج رأفة",
  fail: "أقل من 40"
};

// Checks one number coming from an input and returns it, or throws an error
function toValidScore(rawValue, fieldName) {
  const text = String(rawValue).trim();

  if (text === "") {
    throw new Error(`من فضلك أدخل رقمًا في خانة ${fieldName}.`);
  }

  const score = Number(text);

  if (!Number.isFinite(score)) {
    throw new Error(`خانة ${fieldName} تقبل الأرقام فقط.`);
  }

  if (score < 0) {
    throw new Error(`خانة ${fieldName}: لا يمكن أن تكون القيمة أقل من 0.`);
  }

  if (score > 100) {
    throw new Error(`خانة ${fieldName}: لا يمكن أن تكون القيمة أكبر من 100.`);
  }

  return round2(score);
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

// Average of a list of numbers (0 for an empty list, so we never divide by zero)
function meanOf(values) {
  if (values.length === 0) {
    return 0;
  }
  return round2(values.reduce((total, value) => total + value, 0) / values.length);
}

/* ------------------------------------------------
   Student class
------------------------------------------------ */
class Student {
  // Private fields: cannot be reached from outside the class
  #fullName = "";
  #marks = [];
  #attendance = 0;

  constructor(fullName, marks, attendance) {
    this.fullName = fullName;      // runs set fullName()
    this.marks = marks;            // runs set marks()
    this.attendance = attendance;  // runs set attendance()
  }

  set fullName(value) {
    const name = String(value ?? "").split(/\s+/).filter(Boolean).join(" ");

    if (name === "") {
      throw new Error("لا يمكن إضافة طالب بدون اسم.");
    }
    if (!/\p{L}/u.test(name)) {
      throw new Error("اكتب الاسم بالحروف، وليس أرقامًا فقط.");
    }
    if (name.length > 50) {
      throw new Error("الاسم طويل، الحد الأقصى 50 حرفًا.");
    }
    this.#fullName = name;
  }

  get fullName() {
    return this.#fullName;
  }

  set marks(list) {
    if (!Array.isArray(list) || list.length !== SUBJECTS.length) {
      throw new Error("يجب إدخال درجات المواد الثلاث.");
    }
    this.#marks = list.map((value, index) => toValidScore(value, SUBJECTS[index]));
  }

  get marks() {
    return [...this.#marks]; // a copy, so the original stays protected
  }

  set attendance(value) {
    this.#attendance = toValidScore(value, "الحضور");
  }

  get attendance() {
    return this.#attendance;
  }

  getAverage() {
    return meanOf(this.#marks);
  }

  needsMercy() {
    const average = this.getAverage();
    return average >= MERCY_MIN && average < PASS_MARK;
  }

  getLevel() {
    if (this.needsMercy()) {
      return "mercy";
    }
    return this.getAverage() >= PASS_MARK ? "pass" : "fail";
  }

  // Private fields are not saved automatically, so we return them as a list
  toRow() {
    return [this.#fullName, [...this.#marks], this.#attendance];
  }
}

/* ------------------------------------------------
   Data and page elements
------------------------------------------------ */
const studentsList = [];
const STORE_KEY = "gradebook-data";

const state = {
  editIndex: -1,        // -1 means we are adding a new student
  filter: "all",
  sort: 0,              // 0: as added, 1: highest first, 2: lowest first
  mercyDone: false,     // is the report valid for the current data?
  mercyExpired: false,
  undoCopy: null,
  noticeTimer: null
};

const byId = (id) => document.getElementById(id);

const fields = {
  name: byId("fullName"),
  programming: byId("markProgramming"),
  database: byId("markDatabase"),
  networks: byId("markNetworks"),
  presence: byId("presence")
};

const ui = {
  entryCard: byId("entryCard"),
  formHeading: byId("formHeading"),
  saveBtn: byId("saveBtn"),
  cancelBtn: byId("cancelBtn"),
  mercyBtn: byId("mercyBtn"),
  alertArea: byId("alertArea"),
  liveBubble: byId("liveBubble"),
  liveText: byId("liveText"),
  searchBox: byId("searchBox"),
  sortBtn: byId("sortBtn"),
  wipeBtn: byId("wipeBtn"),
  roster: byId("roster"),
  numbersArea: byId("numbersArea"),
  mercyReport: byId("mercyReport"),
  paper: byId("paper"),
  exportNote: byId("exportNote"),
  printBtn: byId("printBtn"),
  pageBtn: byId("pageBtn"),
  sheetBtn: byId("sheetBtn"),
  navTotal: byId("navTotal"),
  navWeak: byId("navWeak"),
  storageNote: byId("storageNote"),
  notice: byId("notice"),
  noticeText: byId("noticeText"),
  noticeUndo: byId("noticeUndo")
};

const chips = {
  all: byId("chipAll"),
  pass: byId("chipPass"),
  mercy: byId("chipMercy"),
  fail: byId("chipFail")
};

const PAGES = {
  students: { section: byId("pageStudents"), link: byId("navStudents") },
  numbers: { section: byId("pageNumbers"), link: byId("navNumbers") },
  mercy: { section: byId("pageMercy"), link: byId("navMercy") },
  report: { section: byId("pageReport"), link: byId("navReport") }
};

/* ------------------------------------------------
   Small helpers
------------------------------------------------ */
// textContent treats the name as plain text, never as HTML
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

function createButton(className, text, onClick) {
  const button = createElement("button", className, text);
  button.type = "button";
  button.onclick = onClick;
  return button;
}

// Turns special characters into safe text before using it inside HTML
function safeText(text) {
  const box = document.createElement("div");
  box.textContent = text;
  return box.innerHTML.replaceAll('"', "&quot;");
}

// Makes similar Arabic letters equal, so searching is easier
function simplify(text) {
  return text
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replaceAll("ة", "ه")
    .replaceAll("ى", "ي")
    .trim();
}

function getTotals() {
  const averages = studentsList.map((student) => student.getAverage());
  const countLevel = (level) => studentsList.filter((student) => student.getLevel() === level).length;
  const total = studentsList.length;

  return {
    total,
    mean: meanOf(averages),
    best: total > 0 ? Math.max(...averages) : 0,
    presence: meanOf(studentsList.map((student) => student.attendance)),
    pass: countLevel("pass"),
    mercy: countLevel("mercy"),
    fail: countLevel("fail"),
    passPercent: total > 0 ? Math.round((countLevel("pass") / total) * 100) : 0
  };
}

// The committee: filter, then map, then reduce
function calculateMercy() {
  // 1) filter: only students with an average from 40 to below 50
  const weakStudents = studentsList.filter((student) => student.needsMercy());

  // 2) map: new list with the average after adding the bonus
  const results = weakStudents.map((student) => ({
    fullName: student.fullName,
    before: student.getAverage(),
    after: round2(student.getAverage() + BONUS)
  }));

  // 3) reduce: add the new averages, then divide (never by zero)
  const sum = results.reduce((total, result) => total + result.after, 0);
  const overall = results.length === 0 ? 0 : round2(sum / results.length);

  return { results, overall };
}

/* ------------------------------------------------
   Saving in the browser
------------------------------------------------ */
function persist() {
  try {
    const data = { rows: studentsList.map((student) => student.toRow()), mercyDone: state.mercyDone };
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
    ui.storageNote.textContent = "محفوظ في متصفحك";
    ui.storageNote.classList.remove("failed");
  } catch (error) {
    ui.storageNote.textContent = "المتصفح لا يسمح بالحفظ";
    ui.storageNote.classList.add("failed");
  }
}

// Returns how many saved rows were damaged, and whether reading failed
function restore() {
  studentsList.length = 0;
  state.mercyDone = false;
  let dropped = 0;

  try {
    const data = JSON.parse(localStorage.getItem(STORE_KEY));

    if (data !== null) {
      data.rows.forEach((row) => {
        try {
          studentsList.push(new Student(...row)); // checked again by the setters
        } catch (error) {
          dropped++;
        }
      });
      state.mercyDone = data.mercyDone === true && dropped === 0;
    }
  } catch (error) {
    return { broken: true, dropped };
  }

  return { broken: false, dropped };
}

// Call this after any change in the students list
function commit() {
  if (state.mercyDone) {
    state.mercyDone = false;
    state.mercyExpired = true; // the old report is outdated
  }
  persist();
  refresh();
}

/* ------------------------------------------------
   Message at the bottom, with undo
------------------------------------------------ */
function showNotice(message, undoCopy = null) {
  clearTimeout(state.noticeTimer);
  state.undoCopy = undoCopy;
  ui.noticeText.textContent = message;
  ui.noticeUndo.hidden = undoCopy === null;

  // hide then show again so the animation restarts
  ui.notice.hidden = true;
  void ui.notice.offsetWidth;
  ui.notice.hidden = false;

  state.noticeTimer = setTimeout(() => (ui.notice.hidden = true), undoCopy ? 8000 : 3500);
}

// Keeps a copy of the list, applies the change, and offers undo
function changeWithUndo(message, change) {
  const copy = [...studentsList];
  change();
  commit();
  showNotice(message, copy);
}

function undoLastChange() {
  if (state.undoCopy === null) {
    return;
  }
  studentsList.splice(0, studentsList.length, ...state.undoCopy);
  state.undoCopy = null;
  ui.notice.hidden = true;
  closeEditor();
  commit();
}

/* ------------------------------------------------
   The form: add and edit
------------------------------------------------ */
function showLiveAverage() {
  const marks = [fields.programming.value, fields.database.value, fields.networks.value];

  try {
    // try to build a student with these marks, using the same class
    const draft = new Student("تجربة", marks, 0);
    ui.liveBubble.textContent = draft.getAverage();
    ui.liveBubble.className = `score-bubble level-${draft.getLevel()}`;
    ui.liveText.textContent = `المتوسط المتوقع: ${LEVELS[draft.getLevel()]}`;
  } catch (error) {
    ui.liveBubble.textContent = "؟";
    ui.liveBubble.className = "score-bubble";
    ui.liveText.textContent = "المتوسط يظهر بعد إدخال الدرجات";
  }
}

function closeEditor() {
  state.editIndex = -1;
  Object.values(fields).forEach((input) => (input.value = ""));
  ui.alertArea.textContent = "";
  ui.formHeading.textContent = "سجّل طالبًا";
  ui.saveBtn.textContent = "إضافة طالب";
  ui.cancelBtn.hidden = true;
  ui.entryCard.classList.remove("editing");
  showLiveAverage();
}

function openEditor(student) {
  state.editIndex = studentsList.indexOf(student);

  const [programming, database, networks] = student.marks;
  fields.name.value = student.fullName;
  fields.programming.value = programming;
  fields.database.value = database;
  fields.networks.value = networks;
  fields.presence.value = student.attendance;

  ui.alertArea.textContent = "";
  ui.formHeading.textContent = "تعديل بيانات طالب";
  ui.saveBtn.textContent = "حفظ التغييرات";
  ui.cancelBtn.hidden = false;
  ui.entryCard.classList.add("editing");
  showLiveAverage();
  drawRoster();
  ui.entryCard.scrollIntoView({ block: "nearest" });
  fields.name.focus();
}

function registerStudent() {
  ui.alertArea.textContent = "";

  try {
    const marks = [fields.programming.value, fields.database.value, fields.networks.value];
    const student = new Student(fields.name.value, marks, fields.presence.value);

    const editing = state.editIndex !== -1;
    const repeated = studentsList.some((other, index) =>
      index !== state.editIndex && simplify(other.fullName) === simplify(student.fullName)
    );

    if (editing) {
      studentsList[state.editIndex] = student;
    } else {
      studentsList.push(student);
      // show the new student even if a filter was active
      state.filter = "all";
      ui.searchBox.value = "";
    }

    // empty all inputs for the next student
    closeEditor();
    commit();
    fields.name.focus();

    const warning = repeated ? " (الاسم مكرر في السجل)" : "";
    showNotice(`${editing ? "اتحفظ تعديل" : "اتسجل"} ${student.fullName}${warning}`);
  } catch (error) {
    ui.alertArea.textContent = error.message;

    // move the cursor to the first empty or wrong field
    const order = [fields.name, fields.programming, fields.database, fields.networks, fields.presence];
    const wrong = order.find((input) => input.value.trim() === "" || !input.checkValidity());
    (wrong || fields.name).focus();
  }
}

function removeStudent(student) {
  closeEditor();
  changeWithUndo(`اتحذف ${student.fullName}`, () => {
    studentsList.splice(studentsList.indexOf(student), 1);
  });
}

/* ------------------------------------------------
   Page 1: the students cards
------------------------------------------------ */
function buildStudentCard(student) {
  const level = student.getLevel();
  const card = createElement("article", `student-card level-${level}`, "");

  if (studentsList.indexOf(student) === state.editIndex) {
    card.classList.add("being-edited");
  }

  const bubble = createElement("div", `score-bubble level-${level}`, student.getAverage());

  const info = createElement("div", "student-info", "");
  const marks = createElement("ul", "mark-list", "");
  student.marks.forEach((mark, index) => {
    const item = createElement("li", "", `${SUBJECTS[index]} `);
    item.append(createElement("b", "", mark));
    marks.append(item);
  });
  info.append(
    createElement("h3", "", student.fullName),
    createElement("span", `level-tag level-${level}`, LEVELS[level]),
    createElement("span", "presence-text", `الحضور ${student.attendance}%`)
  );

  const actions = createElement("div", "card-actions", "");
  const editBtn = createButton("mini-btn", "تعديل", () => openEditor(student));
  const removeBtn = createButton("mini-btn danger", "حذف", () => removeStudent(student));
  editBtn.setAttribute("aria-label", `تعديل ${student.fullName}`);
  removeBtn.setAttribute("aria-label", `حذف ${student.fullName}`);
  actions.append(editBtn, removeBtn);

  card.append(bubble, info, marks, actions);
  return card;
}

function drawRoster() {
  const totals = getTotals();
  ui.navTotal.textContent = totals.total;
  ui.navWeak.textContent = totals.mercy;
  ui.wipeBtn.disabled = totals.total === 0;
  ui.sortBtn.textContent = ["الترتيب: حسب الإضافة", "الترتيب: الأعلى أولًا", "الترتيب: الأقل أولًا"][state.sort];

  Object.entries(chips).forEach(([level, chip]) => {
    chip.setAttribute("aria-pressed", String(level === state.filter));
    chip.querySelector("b").textContent = level === "all" ? totals.total : totals[level];
  });

  // search, filter and sort a copy, the original list never changes
  const query = simplify(ui.searchBox.value);
  const visible = studentsList.filter((student) =>
    (state.filter === "all" || student.getLevel() === state.filter) &&
    simplify(student.fullName).includes(query)
  );

  if (state.sort !== 0) {
    const direction = state.sort === 1 ? -1 : 1;
    visible.sort((a, b) => direction * (a.getAverage() - b.getAverage()));
  }

  if (visible.length === 0) {
    const message = totals.total === 0
      ? "القائمة فارغة، أضف أول طالب."
      : "لا يوجد طالب بهذا البحث أو التصنيف.";
    ui.roster.replaceChildren(createElement("p", "empty-box", message));
    return;
  }

  ui.roster.replaceChildren(...visible.map(buildStudentCard));
}

/* ------------------------------------------------
   Page 2: the numbers
------------------------------------------------ */
function emptyPage(message) {
  return `<div class="empty-box">${message}<a class="mini-btn" href="#students">روح لصفحة الطلاب</a></div>`;
}

function drawNumbers() {
  if (studentsList.length === 0) {
    ui.numbersArea.innerHTML = emptyPage("الأرقام تظهر بعد إضافة الطلاب.");
    return;
  }

  const totals = getTotals();

  const stickers = [
    ["عدد الطلاب", totals.total],
    ["متوسط الجميع", totals.mean],
    ["أعلى متوسط", totals.best],
    ["نسبة النجاح", `${totals.passPercent}%`],
    ["متوسط الحضور", `${totals.presence}%`]
  ];

  const levelRows = Object.entries(LEVELS).map(([level, label]) => `
    <li>
      <span>${label}</span>
      <span class="level-bar"><i class="level-${level}" style="width: ${(totals[level] / totals.total) * 100}%"></i></span>
      <b>${totals[level]}</b>
    </li>`);

  const subjectCards = SUBJECTS.map((subject, index) => {
    const marks = studentsList.map((student) => student.marks[index]);
    return `
      <article class="subject-card">
        <h3>${subject}</h3>
        <p class="subject-mean">${meanOf(marks)}</p>
        <dl>
          <div><dt>أعلى درجة</dt><dd>${Math.max(...marks)}</dd></div>
          <div><dt>أقل درجة</dt><dd>${Math.min(...marks)}</dd></div>
          <div><dt>أقل من 50</dt><dd>${marks.filter((mark) => mark < PASS_MARK).length}</dd></div>
        </dl>
      </article>`;
  });

  const winners = [...studentsList]
    .sort((a, b) => b.getAverage() - a.getAverage())
    .slice(0, 3)
    .map((student, index) => `
      <li class="place-${index + 1}">
        <span class="place">${index + 1}</span>
        <span class="winner-name">${safeText(student.fullName)}</span>
        <b>${student.getAverage()}</b>
      </li>`);

  ui.numbersArea.innerHTML = `
    <dl class="sticker-row">
      ${stickers.map(([label, value]) => `<div class="sticker"><dt>${label}</dt><dd>${value}</dd></div>`).join("")}
    </dl>

    <div class="numbers-pair">
      <div class="box">
        <h2>المستويات</h2>
        <ul class="level-list">${levelRows.join("")}</ul>
      </div>
      <div class="box">
        <h2>المتصدرون</h2>
        <ol class="winners">${winners.join("")}</ol>
      </div>
    </div>

    <h2 class="section-title">المواد</h2>
    <div class="subjects-row">${subjectCards.join("")}</div>`;
}

/* ------------------------------------------------
   Page 3: mercy committee report
------------------------------------------------ */
function drawMercy() {
  if (!state.mercyDone) {
    const text = state.mercyExpired
      ? "البيانات اتغيرت، فعّل اللجنة من جديد لتحديث التقرير."
      : "التقرير النهائي يظهر هنا بعد تفعيل اللجنة.";
    ui.mercyReport.innerHTML = `<p class="empty-box">${text}</p>`;
    return;
  }

  const { results, overall } = calculateMercy();

  // template literals: build the report
  let names = "<p class=\"mb-0\">لا يوجد طلاب متعثرون حاليًا.</p>";

  if (results.length > 0) {
    const rows = results.map((result) => `
      <li>
        <span class="graced-name">${safeText(result.fullName)}</span>
        <span class="graced-from">${result.before}</span>
        <span class="graced-plus">+${BONUS}</span>
        <span class="graced-to ${result.after >= PASS_MARK ? "passed" : ""}">${result.after}</span>
      </li>`);
    names = `<ul class="graced">${rows.join("")}</ul>`;
  }

  ui.mercyReport.innerHTML = `
    <div class="certificate">
      <div class="report-head">
        <h2>التقرير النهائي</h2>
      </div>
      <div class="report-body">
        <div class="summary">
          <div class="summary-box">
            <span class="summary-number">${results.length}</span>
            عدد المتعثرين
          </div>
          <div class="summary-box">
            <span class="summary-number">${overall}</span>
            المتوسط العام بعد الرأفة
          </div>
        </div>
        <h3 class="h5">أسماؤهم</h3>
        ${names}
        <a class="mini-btn mt-3" href="#report">الخطوة التالية: خد نسخة</a>
      </div>
    </div>`;
}

function runMercyCommittee() {
  state.mercyDone = true;
  state.mercyExpired = false;
  persist();
  drawMercy();
  drawReport();
  ui.mercyReport.scrollIntoView({ block: "nearest" });
}

/* ------------------------------------------------
   Page 4: preview of the exported report
------------------------------------------------ */
function drawReport() {
  const empty = studentsList.length === 0;
  ui.printBtn.disabled = empty;
  ui.pageBtn.disabled = empty;
  ui.sheetBtn.disabled = empty;

  if (empty) {
    ui.exportNote.textContent = "أضف طلابًا أولًا.";
    ui.paper.innerHTML = emptyPage("لا يوجد ما يمكن تصديره بعد.");
    return;
  }

  ui.exportNote.innerHTML = state.mercyDone
    ? "النسخة تشمل نتيجة لجنة الرأفة."
    : 'لجنة الرأفة غير مفعّلة، <a href="#mercy">فعّلها</a> لتظهر في النسخة.';
  ui.paper.innerHTML = buildPaper();
}

/* ------------------------------------------------
   Pages and start
------------------------------------------------ */
function refresh() {
  drawRoster();
  drawNumbers();
  drawMercy();
  drawReport();
}

function openPage() {
  const requested = location.hash.slice(1);
  const current = Object.hasOwn(PAGES, requested) ? requested : "students";

  Object.entries(PAGES).forEach(([name, page]) => {
    page.section.hidden = name !== current;
    page.link.setAttribute("aria-current", name === current ? "page" : "false");
  });

  window.scrollTo(0, 0);
}

ui.saveBtn.onclick = registerStudent;
ui.mercyBtn.onclick = runMercyCommittee;
ui.noticeUndo.onclick = undoLastChange;
ui.printBtn.onclick = () => window.print();
ui.pageBtn.onclick = downloadPage;
ui.sheetBtn.onclick = downloadSheet;

ui.cancelBtn.onclick = () => {
  closeEditor();
  drawRoster();
};

ui.entryCard.oninput = () => {
  ui.alertArea.textContent = "";
  showLiveAverage();
};

// Enter saves, Escape cancels editing
ui.entryCard.onkeydown = (event) => {
  if (event.key === "Enter" && event.target.tagName === "INPUT") {
    event.preventDefault();
    registerStudent();
  } else if (event.key === "Escape" && state.editIndex !== -1) {
    ui.cancelBtn.click();
  }
};

// the mouse wheel must not change numbers by mistake
Object.values(fields).forEach((input) => (input.onwheel = () => input.blur()));

ui.searchBox.oninput = drawRoster;

ui.sortBtn.onclick = () => {
  state.sort = (state.sort + 1) % 3;
  drawRoster();
};

Object.entries(chips).forEach(([level, chip]) => {
  chip.onclick = () => {
    state.filter = level;
    drawRoster();
  };
});

ui.wipeBtn.onclick = () => {
  closeEditor();
  changeWithUndo("اتحذف كل الطلاب", () => (studentsList.length = 0));
};

window.onhashchange = openPage;

// update this tab when the data changes in another tab
window.onstorage = (event) => {
  if (event.key === STORE_KEY || event.key === null) {
    restore();
    closeEditor();
    state.undoCopy = null;
    ui.notice.hidden = true;
    refresh();
  }
};

const loadResult = restore();
closeEditor();
refresh();
openPage();

if (loadResult.broken) {
  showNotice("لم نقدر نقرأ البيانات المحفوظة.");
} else if (loadResult.dropped > 0) {
  showNotice(`تم تجاهل ${loadResult.dropped} من الصفوف التالفة.`);
}
