/* ------------------------------------------------
   Demo data for trying every case
   To remove it: delete this file, its <script> line and the demo button
------------------------------------------------ */
const DEMO_ROWS = [
  // name, [programming, database, networks], attendance
  ["رنا أشرف", [95, 90, 93], 97],
  ["زياد ماهر", [100, 100, 100], 100],        // full marks
  ["جنى وليد", [68, 74, 71], 86],
  ["إسلام رضا", [52, 48, 50], 79],            // exactly 50
  ["نادين صلاح", [50, 49, 49.5], 66],         // 49.5
  ["باسم عادل", [48, 47, 46], 72],
  ["شهد ياسر", [44, 46, 45], 90],
  ["كنزي حازم", [40, 40, 40], 58],            // lowest mercy average
  ["فارس مدحت", [40, 40, 39], 63],            // just below 40
  ["ملك شريف", [22, 31, 27], 45],
  ["آدم سامح", [0, 0, 0], 0],                 // zero
  ["عبد الرحمن محمود عبد اللطيف البنا", [77.25, 81.5, 69.75], 88.5]
];

const demoBtn = document.getElementById("demoBtn");

function loadDemo() {
  replaceStudents(DEMO_ROWS.map((row) => new Student(...row)));
  say("تمت تعبئة بيانات تجريبية.");
}

demoBtn.onclick = () => {
  // ask first if there are real students on the sheet
  if (studentsList.length === 0) {
    loadDemo();
  } else {
    confirmFirst(demoBtn, "سيُستبدل الكشف، اضغط للتأكيد", loadDemo);
  }
};
