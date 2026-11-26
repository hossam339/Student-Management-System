/* ------------------------------------------------
   Export: a web page and an Excel (CSV) file
   Printing uses the sheet on the screen (see the print rules in the CSS)
------------------------------------------------ */
const EXPORT_HEADINGS = ["الاسم", "البرمجة", "قواعد البيانات", "الشبكات", "الحضور", "المتوسط", "النتيجة"];

function todayText() {
  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long" }).format(new Date());
}

function buildHtmlTable(headings, rows) {
  return `
    <table>
      <thead><tr>${headings.map((heading) => `<th>${heading}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>`;
}

// A complete web page that opens on its own
function buildWebPage() {
  const totals = getTotals();

  const studentRows = studentsList.map((student) => [
    safeText(student.fullName),
    ...student.marks,
    `${student.attendance}%`,
    `<b>${student.getAverage()}</b>`,
    LEVELS[student.getLevel()]
  ]);

  let committeePart = "";

  if (state.committeeOpen) {
    const { results, overall } = calculateMercy();
    const rows = results.map((result) => [safeText(result.fullName), result.before, `<b>${result.after}</b>`]);

    committeePart = `
      <h2>التقرير النهائي للجنة الرأفة</h2>
      <p>عدد المتعثرين: <b>${results.length}</b>، المتوسط العام بعد الرأفة: <b>${overall}</b></p>
      ${results.length > 0 ? buildHtmlTable(["الاسم", "قبل", "بعد"], rows) : "<p>لا يوجد طلاب متعثرون.</p>"}`;
  }

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>كشف رصد الدرجات</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap">
<style>
* { box-sizing: border-box; }
body { margin: 0; background: #f3f4ef; color: #18211c; font-family: "IBM Plex Sans Arabic", sans-serif; font-size: 15px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
header { max-width: 960px; margin: 0 auto; padding: 28px 20px 0; }
header h1 { margin: 0; font-size: 28px; font-weight: 700; }
header div { color: #56615a; }
main { max-width: 960px; margin: 0 auto; padding: 20px; }
.box { background: #fff; border: 1px solid #dfe3dc; border-radius: 12px; padding: 8px 20px 20px; overflow-x: auto; }
h2 { margin: 24px 0 8px; font-size: 18px; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
th { text-align: start; color: #56615a; font-size: 13px; font-weight: 500; border-bottom: 3px double #9aa79e; padding: 10px 8px; white-space: nowrap; }
td { border-bottom: 1px solid #e6e9e3; padding: 9px 8px; }
td:first-child { min-width: 120px; font-weight: 600; overflow-wrap: anywhere; }
@media print { body { background: #fff; } header, main { padding-inline: 0; } .box { border: 0; padding: 0; overflow: visible; } tr { break-inside: avoid; } }
</style>
</head>
<body>
<header>
  <h1>كشف رصد الدرجات</h1>
  <div>${todayText()} | عدد الطلاب: ${totals.total} | متوسط الكشف: ${totals.mean} | نسبة النجاح: ${totals.passPercent}%</div>
</header>
<main>
  <div class="box">
    ${buildHtmlTable(EXPORT_HEADINGS, studentRows)}
    ${committeePart}
  </div>
</main>
</body>
</html>`;
}

// One safe cell for the Excel (CSV) file
function toSheetCell(value) {
  const text = String(value);
  // stop Excel from running text as a formula
  const safe = text !== "" && "=+-@".includes(text.charAt(0)) ? `'${text}` : text;
  return `"${safe.split('"').join('""')}"`;
}

function buildSheet() {
  const lines = [[...EXPORT_HEADINGS, "بعد الرأفة"]];

  studentsList.forEach((student) => {
    const after = state.committeeOpen && student.needsMercy() ? round2(student.getAverage() + BONUS) : "";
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
  saveFile("grades-sheet.html", buildWebPage(), "text/html;charset=utf-8");
}

function downloadSheet() {
  saveFile("grades.csv", buildSheet(), "text/csv;charset=utf-8");
}
