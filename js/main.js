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
  committeeOpen: false,  // is the final report shown?
  editing: null,         // the student whose row is being edited
  removing: null,        // the student waiting for a delete confirmation
  editInputs: [],
  newest: null,
  statusTimer: null
};

const byId = (id) => document.getElementById(id);

// Inputs of the new student row: name, three marks, attendance
const entry = {
  name: byId("inName"),
  programming: byId("inProgramming"),
  database: byId("inDatabase"),
  networks: byId("inNetworks"),
  attendance: byId("inAttendance")
};

const ui = {
  entryRow: byId("entryRow"),
  addBtn: byId("addBtn"),
  committeeBtn: byId("committeeBtn"),
  errorBox: byId("errorBox"),
  statusLine: byId("statusLine"),
  committeeBox: byId("committeeBox"),
  sheetTable: byId("sheetTable"),
  rowsBody: byId("rowsBody"),
  footRows: byId("footRows"),
  outAverage: byId("outAverage"),
  outLevel: byId("outLevel"),
  findName: byId("findName"),
  levelPick: byId("levelPick"),
  orderPick: byId("orderPick"),
  clearBtn: byId("clearBtn"),
  printBtn: byId("printBtn"),
  excelBtn: byId("excelBtn"),
  webBtn: byId("webBtn"),
  saveHint: byId("saveHint"),
  figTotal: byId("figTotal"),
  figMean: byId("figMean"),
  figPass: byId("figPass"),
  figWeak: byId("figWeak")
};

// the three parts of the spread bar and its numbers
const spread = {
  pass: { bar: byId("barPass"), key: byId("keyPass") },
  mercy: { bar: byId("barMercy"), key: byId("keyMercy") },
  fail: { bar: byId("barFail"), key: byId("keyFail") }
};

// Small drawings used inside the row buttons
const ICONS = {
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>',
  remove: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>'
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
  const button = createElement("button", `btn ${className}`, text);
  button.type = "button";
  button.onclick = onClick;
  return button;
}

// A table cell; the label is shown on small screens
function createCell(label, content, className = "") {
  const cell = createElement("td", className, "");
  if (label !== "") {
    cell.dataset.label = label;
  }
  cell.append(content);
  return cell;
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
  const countLevel = (level) => studentsList.filter((student) => student.getLevel() === level).length;
  const total = studentsList.length;

  return {
    total,
    mean: meanOf(studentsList.map((student) => student.getAverage())),
    weak: countLevel("mercy"),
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

// A short line under the toolbar, it disappears after a few seconds
function say(message) {
  clearTimeout(state.statusTimer);
  ui.statusLine.textContent = message;
  state.statusTimer = setTimeout(() => (ui.statusLine.textContent = ""), 5000);
}

// Shows the error box and keeps it visible on small screens
function showError(message) {
  ui.statusLine.textContent = "";
  ui.errorBox.textContent = message;
  ui.errorBox.scrollIntoView({ block: "nearest" });
}

// Moves the cursor to the first empty or wrong input
function focusWrong(inputs) {
  const wrong = inputs.find((input) => input.value.trim() === "" || !input.checkValidity());
  (wrong || inputs[0]).focus();
}

// Reads a row of inputs and builds a student (throws if something is wrong)
function studentFromInputs([name, programming, database, networks, attendance]) {
  return new Student(name.value, [programming.value, database.value, networks.value], attendance.value);
}

// Dangerous buttons need a second click within 4 seconds
function confirmFirst(button, question, action) {
  if (button.dataset.armed === "yes") {
    disarm(button);
    action();
    return;
  }
  button.dataset.armed = "yes";
  button.dataset.label = button.textContent;
  button.textContent = question;
  button.timer = setTimeout(() => disarm(button), 4000);
}

function disarm(button) {
  if (button.dataset.armed !== "yes") {
    return;
  }
  clearTimeout(button.timer);
  button.textContent = button.dataset.label;
  delete button.dataset.armed;
}

/* ------------------------------------------------
   Saving in the browser
------------------------------------------------ */
function persist() {
  try {
    const data = { rows: studentsList.map((student) => student.toRow()), committeeOpen: state.committeeOpen };
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
    ui.saveHint.textContent = "يُحفظ الكشف تلقائيًا في هذا المتصفح";
    ui.saveHint.classList.remove("failed");
  } catch (error) {
    ui.saveHint.textContent = "المتصفح لا يسمح بالحفظ، انسخ بياناتك قبل الإغلاق";
    ui.saveHint.classList.add("failed");
  }
}

// Returns how many saved rows were damaged, and whether reading failed
function restore() {
  studentsList.length = 0;
  state.committeeOpen = false;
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
      state.committeeOpen = data.committeeOpen === true;
    }
  } catch (error) {
    return { broken: true, dropped };
  }

  return { broken: false, dropped };
}

// Call this after any change in the students list
function commit() {
  persist();
  render();
}

/* ------------------------------------------------
   Drawing the sheet
------------------------------------------------ */
function drawFigures() {
  const totals = getTotals();
  ui.figTotal.textContent = totals.total;
  ui.figMean.textContent = totals.mean;
  ui.figPass.textContent = `${totals.passPercent}%`;
  ui.figWeak.textContent = totals.weak;

  Object.entries(spread).forEach(([level, part]) => {
    const count = studentsList.filter((student) => student.getLevel() === level).length;
    part.bar.style.flexGrow = count;
    part.key.textContent = count;
  });

  const empty = totals.total === 0;
  [ui.clearBtn, ui.printBtn, ui.excelBtn, ui.webBtn].forEach((button) => (button.disabled = empty));
}

// Search, filter and sort a copy: the original list never changes
function getVisibleStudents() {
  const query = simplify(ui.findName.value);
  const level = ui.levelPick.value;
  const order = ui.orderPick.value;

  const visible = studentsList.filter((student) =>
    (level === "all" || student.getLevel() === level) && simplify(student.fullName).includes(query)
  );

  if (order === "high") {
    visible.sort((a, b) => b.getAverage() - a.getAverage());
  } else if (order === "low") {
    visible.sort((a, b) => a.getAverage() - b.getAverage());
  } else if (order === "name") {
    visible.sort((a, b) => a.fullName.localeCompare(b.fullName, "ar"));
  }

  return visible;
}

function buildViewRow(student, number) {
  const level = student.getLevel();
  const row = createElement("tr", `student-row level-${level}`, "");

  if (student === state.newest) {
    row.classList.add("just-added");
  }

  // the new average is written like a stamp next to struggling students
  const bonus = student.needsMercy()
    ? createElement("span", "stamp", round2(student.getAverage() + BONUS))
    : "–";

  row.append(
    createCell("", number, "col-num"),
    createCell("", createElement("strong", "", student.fullName), "col-name"),
    ...student.marks.map((mark, index) => createCell(SUBJECTS[index], mark, mark < PASS_MARK ? "low-mark" : "")),
    createCell("الحضور", `${student.attendance}%`),
    createCell("المتوسط", createElement("b", "average", student.getAverage())),
    createCell("النتيجة", createElement("span", `badge-level ${level}`, LEVELS[level])),
    createCell("بعد الرأفة", bonus, "col-bonus")
  );

  const actions = createElement("td", "col-actions", "");

  if (student === state.removing) {
    row.classList.add("confirming");
    actions.append(
      createElement("span", "ask", "تأكيد الحذف؟"),
      createButton("btn-danger", "احذف", () => removeStudent(student)),
      createButton("btn-plain", "لا", () => {
        state.removing = null;
        drawRows();
      })
    );
  } else {
    const editButton = createButton("btn-icon", "", () => startEdit(student));
    const removeButton = createButton("btn-icon is-remove", "", () => {
      state.removing = student;
      drawRows();
    });
    editButton.innerHTML = ICONS.edit;
    removeButton.innerHTML = ICONS.remove;
    editButton.setAttribute("aria-label", `تعديل ${student.fullName}`);
    removeButton.setAttribute("aria-label", `حذف ${student.fullName}`);
    actions.append(editButton, removeButton);
  }

  row.append(actions);
  return row;
}

// The same row, but its cells are inputs
function buildEditRow(student, number) {
  const row = createElement("tr", "edit-row", "");
  const values = [student.fullName, ...student.marks, student.attendance];
  const labels = ["اسم الطالب", ...SUBJECTS, "الحضور"];

  // reuse the typed values if the sheet is drawn again while editing
  const previous = state.editInputs.map((input) => input.value);

  state.editInputs = values.map((value, index) => {
    const input = createElement("input", "form-control", "");
    input.type = index === 0 ? "text" : "number";
    if (index === 0) {
      input.maxLength = 50;
    } else {
      input.min = 0;
      input.max = 100;
      input.step = "any";
      input.onwheel = () => input.blur();
    }
    input.value = previous.length > 0 ? previous[index] : value;
    input.setAttribute("aria-label", `${labels[index]} (تعديل)`);
    return input;
  });

  row.append(createCell("", number, "col-num"));
  state.editInputs.forEach((input, index) => {
    row.append(createCell(labels[index], input, index === 0 ? "col-name" : ""));
  });
  row.append(createCell("", ""), createCell("", ""), createCell("", "", "col-bonus"));

  const actions = createElement("td", "col-actions", "");
  actions.append(
    createButton("btn-navy", "حفظ", saveEdit),
    createButton("btn-plain", "إلغاء", cancelEdit)
  );
  row.append(actions);

  row.onkeydown = (event) => {
    if (event.key === "Enter" && event.target.tagName === "INPUT") {
      event.preventDefault();
      saveEdit();
    } else if (event.key === "Escape") {
      cancelEdit();
    }
  };

  return row;
}

function buildMessageRow(message) {
  const row = createElement("tr", "message-row", "");
  const cell = createElement("td", "", message);
  cell.colSpan = 10;
  row.append(cell);
  return row;
}

function drawRows() {
  if (studentsList.length === 0) {
    ui.rowsBody.replaceChildren(buildMessageRow("الكشف فارغ. اكتب بيانات أول طالب في السطر الأعلى."));
    return;
  }

  const visible = getVisibleStudents();

  // the row being edited stays visible even if the filter changes
  if (state.editing && !visible.includes(state.editing)) {
    visible.unshift(state.editing);
  }

  if (visible.length === 0) {
    ui.rowsBody.replaceChildren(buildMessageRow("لا يوجد طالب بهذا البحث أو العرض."));
    return;
  }

  ui.rowsBody.replaceChildren(...visible.map((student) => {
    const number = studentsList.indexOf(student) + 1;
    return student === state.editing ? buildEditRow(student, number) : buildViewRow(student, number);
  }));
}

// Subject statistics sit under their own columns
function drawFooter() {
  if (studentsList.length === 0) {
    ui.footRows.innerHTML = "";
    return;
  }

  const columns = SUBJECTS.map((subject, index) => ({
    label: subject,
    values: studentsList.map((student) => student.marks[index])
  }));
  columns.push({ label: "الحضور", values: studentsList.map((student) => student.attendance) });
  columns.push({ label: "المتوسط", values: studentsList.map((student) => student.getAverage()) });

  const footerRow = (title, calculate) => `
    <tr>
      <th class="col-num"></th>
      <th class="col-name" scope="row">${title}</th>
      ${columns.map((column) => `<td data-label="${column.label}">${calculate(column.values)}</td>`).join("")}
      <td class="foot-gap"></td>
      <td class="col-bonus"></td>
      <td class="col-actions"></td>
    </tr>`;

  ui.footRows.innerHTML =
    footerRow("متوسط العمود", meanOf) +
    footerRow("أعلى قيمة", (values) => Math.max(...values)) +
    footerRow("أقل قيمة", (values) => Math.min(...values));
}

/* ------------------------------------------------
   Final report of the committee
------------------------------------------------ */
function drawCommittee() {
  ui.sheetTable.classList.toggle("with-bonus", state.committeeOpen);

  if (!state.committeeOpen) {
    ui.committeeBox.innerHTML = "";
    return;
  }

  const { results, overall } = calculateMercy();

  // template literals: build the report
  const names = results.length === 0
    ? "<p class=\"none\">لا يوجد طلاب متعثرون.</p>"
    : `<ol class="mercy-names">
        ${results.map((result) => `
          <li>
            <span class="who">${safeText(result.fullName)}</span>
            <span class="change">
              <s title="المتوسط قبل الرأفة">${result.before}</s>
              <b title="المتوسط بعد الرأفة">${result.after}</b>
            </span>
          </li>`).join("")}
      </ol>`;

  ui.committeeBox.innerHTML = `
    <section class="report">
      <span class="seal" aria-hidden="true"><b>+${BONUS}</b>رأفة</span>
      <div class="report-top">
        <h2>التقرير النهائي للجنة الرأفة</h2>
        <button class="btn btn-close-report" type="button" id="closeReport">إغلاق التقرير</button>
      </div>
      <div class="report-grid">
        <p class="big"><b>${results.length}</b> عدد الطلاب المتعثرين</p>
        <p class="big"><b>${overall}</b> المتوسط العام بعد الرأفة</p>
        <div class="report-list">
          <h3>أسماء المتعثرين</h3>
          ${names}
        </div>
      </div>
    </section>`;

  byId("closeReport").onclick = () => {
    state.committeeOpen = false;
    commit();
  };
}

function render() {
  drawFigures();
  drawRows();
  drawFooter();
  drawCommittee();
}

/* ------------------------------------------------
   Actions
------------------------------------------------ */
function showLiveAverage() {
  const marks = [entry.programming.value, entry.database.value, entry.networks.value];

  try {
    // try to build a student with these marks, using the same class
    const draft = new Student("تجربة", marks, 0);
    ui.outAverage.textContent = draft.getAverage();
    ui.outLevel.textContent = LEVELS[draft.getLevel()];
    ui.outLevel.className = `badge-level ${draft.getLevel()}`;
  } catch (error) {
    ui.outAverage.textContent = "–";
    ui.outLevel.textContent = "";
    ui.outLevel.className = "";
  }
}

function addStudent() {
  ui.errorBox.textContent = "";

  try {
    const student = studentFromInputs(Object.values(entry));
    const repeated = studentsList.some((other) => simplify(other.fullName) === simplify(student.fullName));

    studentsList.push(student);
    state.newest = student;

    // make sure the new row can be seen
    ui.findName.value = "";
    ui.levelPick.value = "all";

    // empty all inputs for the next student
    Object.values(entry).forEach((input) => (input.value = ""));
    showLiveAverage();
    commit();
    entry.name.focus();

    say(`تمت إضافة ${student.fullName}${repeated ? " (الاسم مكرر في الكشف)" : ""}.`);
  } catch (error) {
    showError(error.message);
    focusWrong(Object.values(entry));
  }
}

function startEdit(student) {
  state.editing = student;
  state.removing = null;
  state.editInputs = [];
  ui.errorBox.textContent = "";
  drawRows();
  state.editInputs[0].focus();
}

function saveEdit() {
  ui.errorBox.textContent = "";

  try {
    const updated = studentFromInputs(state.editInputs);
    studentsList.splice(studentsList.indexOf(state.editing), 1, updated);
    state.editing = null;
    state.editInputs = [];
    state.newest = updated;
    commit();
    say(`تم حفظ تعديل ${updated.fullName}.`);
  } catch (error) {
    showError(error.message); // the old values stay as they were
    focusWrong(state.editInputs);
  }
}

function cancelEdit() {
  state.editing = null;
  state.editInputs = [];
  ui.errorBox.textContent = "";
  drawRows();
}

function removeStudent(student) {
  if (state.editing === student) {
    cancelEdit();
  }
  studentsList.splice(studentsList.indexOf(student), 1);
  state.removing = null;
  commit();
  say(`تم حذف ${student.fullName}.`);
}

// Used by "clear" and by the demo data
function replaceStudents(list) {
  state.editing = null;
  state.removing = null;
  state.newest = null;
  state.editInputs = [];
  ui.errorBox.textContent = "";
  studentsList.splice(0, studentsList.length, ...list);
  commit();
}

function openCommittee() {
  const firstTime = !state.committeeOpen;
  state.committeeOpen = true;
  commit();
  // the stamps appear with a small press only when the committee opens
  document.body.classList.toggle("stamping", firstTime);
  ui.committeeBox.scrollIntoView({ block: "nearest" });
}

/* ------------------------------------------------
   Events and start
------------------------------------------------ */
ui.addBtn.onclick = addStudent;
ui.committeeBtn.onclick = openCommittee;

ui.entryRow.oninput = () => {
  ui.errorBox.textContent = "";
  showLiveAverage();
};

ui.entryRow.onkeydown = (event) => {
  if (event.key === "Enter" && event.target.tagName === "INPUT") {
    event.preventDefault();
    addStudent();
  }
};

// the mouse wheel must not change numbers by mistake
Object.values(entry).forEach((input) => (input.onwheel = () => input.blur()));

ui.findName.oninput = drawRows;
ui.levelPick.onchange = drawRows;
ui.orderPick.onchange = drawRows;

ui.clearBtn.onclick = () => {
  confirmFirst(ui.clearBtn, "اضغط مرة أخرى للمسح", () => {
    replaceStudents([]);
    say("تم مسح الكشف.");
  });
};

ui.printBtn.onclick = () => window.print();
ui.excelBtn.onclick = downloadSheet;
ui.webBtn.onclick = downloadPage;

// update this tab when the data changes in another tab
window.onstorage = (event) => {
  if (event.key === STORE_KEY || event.key === null) {
    state.editing = null;
    state.removing = null;
    state.editInputs = [];
    restore();
    render();
  }
};

const loadResult = restore();
showLiveAverage();
render();

if (loadResult.broken) {
  showError("لم نستطع قراءة البيانات المحفوظة.");
} else if (loadResult.dropped > 0) {
  showError(`تم تجاهل ${loadResult.dropped} من الصفوف التالفة.`);
}
