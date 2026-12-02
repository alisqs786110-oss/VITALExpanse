/* A.S.O. Expenses Portal - Eastern Products (Pvt) Limited */
const SUPABASE_URL = "https://jrpxsamryfhtodfbkmlo.supabase.co";
const SUPABASE_KEY = "sb_publishable_CwXtHcdyhdFQeZFpvy_6Qw_71rDTCT3";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const MN = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DN = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const COLS = 7; // Hotel, DA, Travelling, Mobile, DD+Postage, Fare, House Rent
const $ = id => document.getElementById(id);
const f2 = n => (+n || 0).toFixed(2);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

let me = null;          // { id, full_name, role }
let sig = "";           // signature data URL
let reports = [];       // reports visible to this user (RLS decides)
let unseen = 0;

function toast(t) {
  const x = $("toast"); x.textContent = t; x.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove("on"), 3500);
}

/* ---------- Login ---------- */
const toEmail = u => u.toLowerCase().replace(/\s+/g, "") + "@aso.local";

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  $("err").textContent = ""; $("loginBtn").disabled = true;
  const { error } = await db.auth.signInWithPassword({ email: toEmail($("un").value.trim()), password: $("pw").value });
  $("loginBtn").disabled = false;
  if (error) { $("err").textContent = "User name ya password ghalat hai"; return; }
  await start();
});

$("logoutBtn").addEventListener("click", async () => {
  await db.removeAllChannels(); await db.auth.signOut();
  me = null; reports = []; $("app").classList.add("hide"); $("login").classList.remove("hide"); $("pw").value = "";
});

async function start() {
  const { data: { user } } = await db.auth.getUser();
  if (!user) return;
  const { data: p } = await db.from("profiles").select("full_name,role").eq("id", user.id).single();
  me = { id: user.id, full_name: p?.full_name || "User", role: p?.role || "user" };
  $("login").classList.add("hide"); $("app").classList.remove("hide");
  $("wn").textContent = "Welcome, " + me.full_name;
  $("wr").textContent = me.role === "admin" ? "Administrator" : "Employee";
  blank();
  await load();
  go("dash");
  if (me.role === "admin") listen();
}

/* ---------- Data ---------- */
async function load() {
  const { data, error } = await db.from("reports").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) { toast("Reports load nahi hui: " + error.message); return; }
  reports = data || [];
  dash(); saved();
}

// Admin gets every new report instantly, no refresh needed
function listen() {
  db.channel("new-reports").on("postgres_changes", { event: "INSERT", schema: "public", table: "reports" }, p => {
    reports.unshift(p.new); unseen++;
    $("badge").textContent = unseen; $("badge").classList.remove("hide");
    toast("Nayi report aayi: " + p.new.employee_name + " (" + MN[p.new.month] + " " + p.new.year + ")");
    dash(); saved();
  }).subscribe();
}

/* ---------- Navigation ---------- */
function go(v) {
  document.querySelectorAll(".view").forEach(x => x.classList.add("hide"));
  $("v-" + v).classList.remove("hide");
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.dataset.v === v));
  if (v === "dash") dash();
  if (v === "saved") { saved(); unseen = 0; $("badge").classList.add("hide"); }
}
document.querySelectorAll("nav a").forEach(a => a.onclick = () => go(a.dataset.v));

/* ---------- Dashboard ---------- */
const act = r => `<button class="btn sm" data-a="view" data-id="${r.id}">View</button><button class="btn sm gold" data-a="print" data-id="${r.id}">Print</button>` +
  (me.role === "admin" ? `<button class="btn sm gray" data-a="del" data-id="${r.id}">Delete</button>` : "");
const row = r => `<tr><td>${esc(r.employee_name)}</td><td>${MN[r.month]} ${r.year}</td><td>${r.report_date || ""}</td><td><b>${f2(r.total)}</b></td><td>${act(r)}</td></tr>`;

function dash() {
  if (!me) return;
  const y = +$("fy").value, m = +$("fm").value;
  const L = reports.filter(r => r.year === y && (m < 0 || r.month === m));
  const sum = k => L.reduce((s, r) => s + (+r[k] || 0), 0);
  const c = [["Monthly Fare Total", sum("fare_total")], ["House Rent Total", sum("rent_total")], ["Travelling Expenses", sum("travel_total")], ["Overall Total Expenditure", sum("total")]];
  $("cards").innerHTML = c.map((x, i) => `<div class="card" style="animation-delay:${i * .08}s"><span>${x[0]}</span><b>PKR ${x[1].toLocaleString("en", { minimumFractionDigits: 2 })}</b></div>`).join("");
  $("recent").innerHTML = L.slice(0, 8).map(row).join("") || '<tr><td colspan="5" class="empty">Abhi koi report nahi</td></tr>';
}

function saved() {
  const q = $("q").value.toLowerCase();
  const L = reports.filter(r => (r.employee_name + " " + MN[r.month] + " " + r.year).toLowerCase().includes(q));
  $("sv").innerHTML = L.map(row).join("") || '<tr><td colspan="5" class="empty">Koi saved report nahi</td></tr>';
}
$("q").oninput = saved; $("fy").onchange = dash; $("fm").onchange = dash;

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const r = reports.find(x => x.id === b.dataset.id); if (!r) return;
  if (b.dataset.a === "view") open_(r);
  if (b.dataset.a === "print") { open_(r); setTimeout(() => window.print(), 300); }
  if (b.dataset.a === "del") {
    if (!confirm("Is report ko delete karna hai?")) return;
    const { error } = await db.from("reports").delete().eq("id", r.id);
    if (error) return toast("Delete nahi hui");
    reports = reports.filter(x => x.id !== r.id); dash(); saved(); toast("Report delete ho gayi");
  }
});

/* ---------- Report form ---------- */
(function init() {
  const y = new Date().getFullYear(), m = new Date().getMonth();
  $("mo").innerHTML = MN.map((n, i) => `<option value="${i}" ${i === m ? "selected" : ""}>${n}</option>`).join("");
  const ys = [y - 1, y, y + 1].map(v => `<option ${v === y ? "selected" : ""}>${v}</option>`).join("");
  $("yr").innerHTML = ys; $("fy").innerHTML = ys;
  $("fm").innerHTML = '<option value="-1">All Months</option>' + MN.map((n, i) => `<option value="${i}">${n}</option>`).join("");
  $("mo").onchange = () => rows(); $("yr").onchange = () => rows();
  rows();
})();

function rows(data) {
  const y = +$("yr").value, m = +$("mo").value, d = new Date(y, m + 1, 0).getDate();
  let h = "";
  for (let i = 1; i <= d; i++) {
    const r = data && data[i - 1];
    h += `<tr><td>${i}</td><td>${DN[new Date(y, m, i).getDay()]}</td><td><input class="v" placeholder="Enter visit..." value="${esc(r ? r.v : "")}"></td>` +
      Array.from({ length: COLS }, (_, j) => `<td><input type="number" step="any" min="0" style="width:62px" placeholder="0.00" value="${r && r.n[j] ? r.n[j] : ""}"></td>`).join("") +
      `<td class="rt">0.00</td></tr>`;
  }
  $("tb").innerHTML = h; calc();
}
$("tb").addEventListener("input", calc);

function calc() {
  const ts = Array(COLS).fill(0); let g = 0;
  $("tb").querySelectorAll("tr").forEach(tr => {
    let s = 0;
    tr.querySelectorAll("input[type=number]").forEach((x, j) => { const v = +x.value || 0; ts[j] += v; s += v; });
    tr.querySelector(".rt").textContent = f2(s); g += s;
  });
  ts.forEach((v, j) => $("t" + j).textContent = f2(v));
  $("tt").textContent = f2(g);
}

function blank() {
  $("emp").value = me.full_name; $("zone").value = ""; $("rd").valueAsDate = new Date();
  sig = ""; $("simg").innerHTML = ""; rows();
}
$("clearBtn").onclick = blank;

function open_(r) {
  go("new");
  $("emp").value = r.employee_name; $("zone").value = r.zone || ""; $("rd").value = r.report_date || "";
  $("mo").value = r.month; $("yr").value = r.year; rows(r.rows);
  sig = r.signature || ""; $("simg").innerHTML = sig ? `<img src="${sig}" alt="signature">` : "";
}

/* Signature upload (resized so it stays small) */
$("sf").addEventListener("change", e => {
  const f = e.target.files[0]; if (!f) return;
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 360 / img.width), c = document.createElement("canvas");
      c.width = img.width * k; c.height = img.height * k;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      sig = c.toDataURL("image/png"); $("simg").innerHTML = `<img src="${sig}" alt="signature">`;
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(f);
});

/* ---------- Save / Print / CSV ---------- */
function collect() {
  const rs = [...$("tb").querySelectorAll("tr")].map(tr => ({ v: tr.querySelector(".v").value, n: [...tr.querySelectorAll("input[type=number]")].map(x => x.value) }));
  const sum = j => rs.reduce((s, x) => s + (+x.n[j] || 0), 0);
  return {
    employee_name: $("emp").value.trim(), zone: $("zone").value.trim(), month: +$("mo").value, year: +$("yr").value,
    report_date: $("rd").value || null, rows: rs, signature: sig || null,
    total: rs.reduce((s, x) => s + x.n.reduce((a, b) => a + (+b || 0), 0), 0),
    fare_total: sum(5), rent_total: sum(6), travel_total: sum(2)
  };
}

$("saveBtn").onclick = async () => {
  const r = collect();
  if (!r.employee_name) { toast("Pehle Employee Name likhein"); $("emp").focus(); return; }
  $("saveBtn").disabled = true;
  const { data, error } = await db.from("reports").insert(r).select().single();
  $("saveBtn").disabled = false;
  if (error) { toast("Save nahi hui: " + error.message); return; }
  if (!reports.find(x => x.id === data.id)) reports.unshift(data);
  dash(); saved();
  toast("Report save ho gayi aur Admin ke paas pohanch gayi ✓");
};

$("printBtn").onclick = () => window.print();

$("csvBtn").onclick = () => {
  const r = collect();
  let s = "Date,Market Visit,Hotel,DA,Travelling,Mobile,DD+Postage,Fare,House Rent,Total\n";
  r.rows.forEach((x, i) => s += [i + 1, '"' + x.v.replace(/"/g, '""') + '"', ...x.n.map(v => +v || 0), x.n.reduce((a, b) => a + (+b || 0), 0)].join(",") + "\n");
  const a = document.createElement("a");
  a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(s);
  a.download = `${r.employee_name || "report"}-${MN[r.month]}-${r.year}.csv`; a.click();
};

/* Keep the user signed in after a page refresh */
db.auth.getSession().then(({ data }) => { if (data.session) start(); });
