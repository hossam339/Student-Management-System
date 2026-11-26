/* ------------------------------------------------
   Exported report
   The same "paper" is shown on the page, printed, and downloaded
------------------------------------------------ */
const PAPER_STYLE = `
.sheet { background: #fff; color: #1c2417; border: 3px solid #1c2417; border-radius: 22px; overflow: hidden; font-size: 1rem; }
.sheet-head { background: #1d6b45; color: #fff; padding: 18px 24px; border-bottom: 3px solid #1c2417; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
.sheet-head h2 { margin: 0; font-size: 1.75rem; color: #fff; }
.sheet-body { padding: 20px 24px 28px; }
.sheet-facts { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 20px; padding: 0; list-style: none; }
.sheet-facts li { flex: 1 1 130px; background: #ffe98a; border: 2px solid #1c2417; border-radius: 16px; padding: 8px 12px; text-align: center; }
.sheet-facts b { display: block; font-size: 1.6rem; }
.sheet h3 { margin: 20px 0 10px; font-size: 1.25rem; }
.sheet .scroller { overflow-x: auto; }
.sheet table { width: 100%; border-collapse: separate; border-spacing: 0; border: 2px solid #1c2417; border-radius: 14px; overflow: hidden; }
.sheet th { background: #ffb3cb; text-align: start; padding: 8px 10px; border-bottom: 2px solid #1c2417; white-space: nowrap; }
.sheet td { padding: 8px 10px; border-bottom: 1px solid #d8d8c8; text-align: start; }
.sheet tr:last-child td { border-bottom: 0; }
.sheet td:last-child { white-space: nowrap; }
.sheet td:first-child { min-width: 110px; font-weight: 700; overflow-wrap: anywhere; }
.sheet p { margin: 0 0 10px; }
@media print {
  .sheet { border: 0; border-radius: 0; }
  .sheet-body { padding-inline: 0; }
  .sheet .scroller { overflow: visible; }
  .sheet tr, .sheet .mercy-block { break-inside: avoid; }
}
`;

const paperStyle = document.createElement("style");
paperStyle.textContent = PAPER_STYLE;
document.head.append(paperStyle);

function buildTable(headings, rows) {
  return `
    <div class="scroller">
      <table>
        <thead><tr>${headings.map((heading) => `<th>${heading}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>`;
}

function buildPaper() {
  const totals = getTotals();
  const today = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long" }).format(new Date());

  const studentRows = studentsList.map((student) => [
    safeText(student.fullName),
    ...student.marks,
    `${student.attendance}%`,
    `<b>${student.getAverage()}</b>`,
    LEVELS[student.getLevel()]
  ]);

  let mercyPart = "<p>لم يتم تفعيل لجنة الرأفة.</p>";

  if (state.mercyDone) {
    const { results, overall } = calculateMercy();
    const rows = results.map((result) => [safeText(result.fullName), result.before, `<b>${result.after}</b>`]);

    mercyPart = `
      <p>عدد المتعثرين: <b>${results.length}</b> | المتوسط العام بعد الرأفة: <b>${overall}</b></p>
      ${results.length > 0 ? buildTable(["الاسم", "قبل", "بعد"], rows) : "<p>لا يوجد طلاب متعثرون.</p>"}`;
  }

  return `
    <div class="sheet">
      <div class="sheet-head">
        <h2>كشف نتائج الطلاب</h2>
        <span>${today}</span>
      </div>
      <div class="sheet-body">
        <ul class="sheet-facts">
          <li><b>${totals.total}</b>طالب</li>
          <li><b>${totals.mean}</b>متوسط الجميع</li>
          <li><b>${totals.passPercent}%</b>نسبة النجاح</li>
          <li><b>${totals.presence}%</b>متوسط الحضور</li>
        </ul>
        ${buildTable(["الاسم", ...SUBJECTS, "الحضور", "المتوسط", "المستوى"], studentRows)}
        <div class="mercy-block">
          <h3>لجنة الرأفة</h3>
          ${mercyPart}
        </div>
      </div>
    </div>`;
}

// A complete web page that opens on its own
function buildWebPage() {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>كشف نتائج الطلاب</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@600;800&family=Tajawal:wght@400;500;700&display=swap">
<style>
* { box-sizing: border-box; }
body { margin: 0; padding: 20px; background: #ffe98a; font-family: "Tajawal", sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h2, h3, b { font-family: "Baloo Bhaijaan 2", "Tajawal", sans-serif; }
main { max-width: 900px; margin: 0 auto; }
@media print { body { padding: 0; background: #fff; } }
${PAPER_STYLE}
</style>
</head>
<body>
<main>${buildPaper()}</main>
</body>
</html>`;
}

// One safe cell for the Excel (CSV) file
function toSheetCell(value) {
  const text = String(value);
  // stop Excel from running text as a formula
  const safe = "=+-@".includes(text.charAt(0)) && text !== "" ? `'${text}` : text;
  return `"${safe.split('"').join('""')}"`;
}

function buildSheet() {
  const lines = [["الاسم", ...SUBJECTS, "الحضور", "المتوسط", "المستوى", "بعد الرأفة"]];

  studentsList.forEach((student) => {
    const after = state.mercyDone && student.needsMercy() ? round2(student.getAverage() + BONUS) : "";
    lines.push([
      student.fullName, ...student.marks, student.attendance,
      student.getAverage(), LEVELS[student.getLevel()], after
    ]);
  });

  // the first character tells Excel that the file is UTF-8
  return "﻿" + lines.map((line) => line.map(toSheetCell).join(",")).join("\r\n");
}

function saveFile(fileName, text, type) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function downloadPage() {
  saveFile("grades-report.html", buildWebPage(), "text/html;charset=utf-8");
}

function downloadSheet() {
  saveFile("grades.csv", buildSheet(), "text/csv;charset=utf-8");
}
