"use client";
import { useState, useMemo, useRef, useCallback, useEffect } from "react";

const FONT_URL =
  "https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap";

// ── デフォルトデータ ──────────────────────────────────────────
const DEFAULT_STATE = {
  members: [{ id: 1, name: "山田 誠一", parentId: null }],
  salesHistory: {},
  edgeRates: {},
  defaultRate: 10,
};

// ── デザイントークン ──────────────────────────────────────────
const C = {
  bg: "#F7F6F3",
  surface: "#FFFFFF",
  border: "#E8E6E1",
  text: "#1A1917",
  muted: "#9B9690",
  faint: "#C8C5BF",
  accent: "#2A5298",
  accentL: "#EEF2FB",
  ink: "#3D3B38",
  green: "#3A7D6B",
  red: "#C0693A",
};
const TIER = ["#2A5298", "#C0693A", "#3A7D6B", "#7B5EA7", "#5C8A3C", "#9B5B3A"];
const tc = (d) => TIER[Math.min(d, TIER.length - 1)];
const fmt = (n) => "¥" + Math.floor(n || 0).toLocaleString();

// ── ロジック ──────────────────────────────────────────────────
function buildMap(members) {
  const map = {};
  members.forEach((m) => { map[m.id] = { ...m, children: [] }; });
  members.forEach((m) => {
    if (m.parentId !== null && map[m.parentId])
      map[m.parentId].children.push(map[m.id]);
  });
  return map;
}
function getDepth(id, map) {
  let d = 0, cur = map[id];
  while (cur && cur.parentId !== null) { cur = map[cur.parentId]; d++; }
  return d;
}
function edgeKey(p, c) { return `${p}-${c}`; }

function calcCommissions(members, salesData, edgeRates, defaultRate) {
  const map = buildMap(members);
  const out = {};
  members.forEach((m) => { out[m.id] = 0; });
  members.forEach((member) => {
    const sales = salesData[member.id] || 0;
    if (!sales) return;
    out[member.id] += sales * 0.5;
    let cur = map[member.id];
    while (cur && cur.parentId !== null) {
      const parent = map[cur.parentId];
      if (!parent) break;
      const rate = edgeRates[edgeKey(parent.id, cur.id)] ?? defaultRate;
      out[parent.id] += (sales * rate) / 100;
      cur = parent;
    }
  });
  return out;
}

// ── ピラミッドレイアウト ──────────────────────────────────────
const NW = 138, NH = 68, HGAP = 20, VGAP = 88;
function countLeaves(n) {
  return !n.children || !n.children.length
    ? 1
    : n.children.reduce((s, c) => s + countLeaves(c), 0);
}
function assignPos(node, x, y, w) {
  node._x = x; node._y = y;
  if (!node.children || !node.children.length) return;
  const lc = node.children.map((c) => countLeaves(c));
  const tot = lc.reduce((a, b) => a + b, 0);
  let sx = x - w / 2;
  node.children.forEach((c, i) => {
    const cw = (w * lc[i]) / tot;
    assignPos(c, sx + cw / 2, y + NH + VGAP, cw);
    sx += cw;
  });
}
function collect(node, ns = [], es = []) {
  ns.push(node);
  (node.children || []).forEach((c) => {
    es.push({ parent: node, child: c });
    collect(c, ns, es);
  });
  return { nodes: ns, edges: es };
}

// ── 週ユーティリティ ──────────────────────────────────────────
function parseWeek(k) {
  const [y, w] = k.split("-W");
  return { year: parseInt(y), week: parseInt(w) };
}
function fmtWK(y, w) { return `${y}-W${String(w).padStart(2, "0")}`; }
function prevWeek(k) {
  let { year, week } = parseWeek(k);
  week--;
  if (week < 1) { year--; week = 52; }
  return fmtWK(year, week);
}
function nextWeek(k) {
  let { year, week } = parseWeek(k);
  week++;
  if (week > 52) { year++; week = 1; }
  return fmtWK(year, week);
}
function weekLabel(k) {
  const { year, week } = parseWeek(k);
  return `${year}年 第${week}週`;
}
function getCurWeek() {
  const now = new Date(), s = new Date(now.getFullYear(), 0, 1);
  return fmtWK(
    now.getFullYear(),
    Math.ceil(((now - s) / 86400000 + s.getDay() + 1) / 7)
  );
}

// ── localStorage ─────────────────────────────────────────────
const LS_KEY = "pyramidpay_v1";
function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {}
  return DEFAULT_STATE;
}
function saveState(state) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch {}
}

// ── 小コンポーネント ──────────────────────────────────────────
function Pill({ label, color }) {
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 99, fontSize: 10, fontWeight: 500, background: `${color}18`, color, border: `1px solid ${color}30` }}>
      {label}
    </span>
  );
}
function StatCard({ label, value, sub }) {
  return (
    <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 12, padding: "20px 24px" }}>
      <div style={{ fontSize: 11, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600, color: C.text, fontFamily: "'DM Mono',monospace" }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}
const btnBase = {
  display: "flex", alignItems: "center", gap: 6,
  padding: "6px 14px", borderRadius: 8, border: `1px solid ${C.border}`,
  background: C.surface, color: C.ink, fontSize: 12, fontWeight: 500,
  cursor: "pointer", fontFamily: "'DM Sans',sans-serif", transition: "all 0.15s",
};

// ── メインApp ─────────────────────────────────────────────────
export default function App() {
  const [ready, setReady]               = useState(false);
  const [members, setMembers]           = useState(DEFAULT_STATE.members);
  const [salesHistory, setSalesHistory] = useState(DEFAULT_STATE.salesHistory);
  const [edgeRates, setEdgeRates]       = useState(DEFAULT_STATE.edgeRates);
  const [defaultRate, setDefaultRate]   = useState(DEFAULT_STATE.defaultRate);
  const [currentWeek, setCurrentWeek]   = useState(getCurWeek());
  const [selectedId, setSelectedId]     = useState(null);
  const [editingEdge, setEditingEdge]   = useState(null);
  const [editVal, setEditVal]           = useState("");
  const [tab, setTab]                   = useState("tree");
  const [newName, setNewName]           = useState("");
  const [newParent, setNewParent]       = useState("1");
  const [offset, setOffset]             = useState({ x: 0, y: 0 });
  const [scale, setScale]               = useState(0.9);
  const [lastSaved, setLastSaved]       = useState(null);
  const dragRef  = useRef(null);
  const saveTimer = useRef(null);

  // 初回ロード
  useEffect(() => {
    const s = loadState();
    setMembers(s.members);
    setSalesHistory(s.salesHistory);
    setEdgeRates(s.edgeRates);
    setDefaultRate(s.defaultRate);
    setReady(true);
  }, []);

  // 自動保存（デバウンス1秒）
  useEffect(() => {
    if (!ready) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveState({ members, salesHistory, edgeRates, defaultRate });
      setLastSaved(new Date());
    }, 1000);
  }, [members, salesHistory, edgeRates, defaultRate, ready]);

  const currentSales = useMemo(() => salesHistory[currentWeek] || {}, [salesHistory, currentWeek]);
  const updateSales = useCallback((id, val) => {
    setSalesHistory((p) => ({ ...p, [currentWeek]: { ...(p[currentWeek] || {}), [id]: parseInt(val) || 0 } }));
  }, [currentWeek]);

  const memberMap  = useMemo(() => buildMap(members), [members]);
  const commMap    = useMemo(() => calcCommissions(members, currentSales, edgeRates, defaultRate), [members, currentSales, edgeRates, defaultRate]);
  const totalSales = useMemo(() => Object.values(currentSales).reduce((s, v) => s + (v || 0), 0), [currentSales]);
  const totalComm  = useMemo(() => Object.values(commMap).reduce((s, v) => s + v, 0), [commMap]);
  const allWeeks   = useMemo(() => Object.keys(salesHistory).sort().reverse(), [salesHistory]);

  const { nodes, edges } = useMemo(() => {
    const root = Object.values(memberMap).find((m) => m.parentId === null);
    if (!root) return { nodes: [], edges: [] };
    const lv = countLeaves(root);
    const tw = Math.max(lv * (NW + HGAP), 760);
    assignPos(root, tw / 2, 60, tw);
    return collect(root);
  }, [memberMap]);

  // Pan / zoom
  const onMouseDown = useCallback((e) => { if (e.target.closest("[data-ui]")) return; dragRef.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y }; }, [offset]);
  const onMouseMove = useCallback((e) => { if (!dragRef.current) return; setOffset({ x: dragRef.current.ox + e.clientX - dragRef.current.sx, y: dragRef.current.oy + e.clientY - dragRef.current.sy }); }, []);
  const onMouseUp   = useCallback(() => { dragRef.current = null; }, []);
  const onWheel     = useCallback((e) => { e.preventDefault(); setScale((s) => Math.max(0.3, Math.min(2, s - e.deltaY * 0.001))); }, []);

  const commitEdit = useCallback(() => {
    if (editingEdge) { const v = Math.max(0, Math.min(100, parseFloat(editVal) || 0)); setEdgeRates((p) => ({ ...p, [editingEdge]: v })); }
    setEditingEdge(null);
  }, [editingEdge, editVal]);

  const addMember = () => {
    if (!newName.trim()) return;
    const id = Math.max(...members.map((m) => m.id), 0) + 1;
    setMembers((p) => [...p, { id, name: newName.trim(), parentId: parseInt(newParent) }]);
    setNewName("");
  };

  const selectedMember = members.find((m) => m.id === selectedId);
  const TABS = [
    { id: "tree",    icon: "◇", label: "ツリー" },
    { id: "sales",   icon: "○", label: "売上入力" },
    { id: "history", icon: "△", label: "週次履歴" },
    { id: "members", icon: "□", label: "会員管理" },
  ];

  if (!ready) return (
    <div style={{ minHeight: "100vh", background: C.bg, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'DM Sans',sans-serif" }}>
      <div style={{ textAlign: "center" }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: C.accent, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, color: "#fff", margin: "0 auto 16px" }}>P</div>
        <div style={{ fontSize: 13, color: C.muted }}>読み込み中…</div>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'DM Sans',sans-serif", display: "flex", flexDirection: "column" }}>
      <style>{`
        @import url('${FONT_URL}');
        *{box-sizing:border-box;margin:0;padding:0;}
        input,select{outline:none;font-family:'DM Sans',sans-serif;}
        ::-webkit-scrollbar{width:4px;height:4px;}
        ::-webkit-scrollbar-thumb{background:${C.border};border-radius:2px;}
        .r:hover{background:${C.bg} !important;}
        .nb:focus-within{border-color:${C.accent} !important;}
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}
      `}</style>

      {/* ── ナビ ── */}
      <nav style={{ background: C.surface, borderBottom: `1px solid ${C.border}`, height: 56, padding: "0 32px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 30, height: 30, borderRadius: 7, background: C.accent, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 14, fontWeight: 700 }}>P</div>
          <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: 0.2 }}>PyramidPay</span>
        </div>
        <div style={{ display: "flex", gap: 2 }}>
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 500, transition: "all 0.15s", background: tab === t.id ? C.accentL : "transparent", color: tab === t.id ? C.accent : C.muted }}>
              <span style={{ fontSize: 10 }}>{t.icon}</span>{t.label}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ fontSize: 11, color: C.faint, display: "flex", alignItems: "center", gap: 5 }}>
            {lastSaved && <><span style={{ width: 6, height: 6, borderRadius: "50%", background: C.green, display: "inline-block" }} />保存済み {lastSaved.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}</>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12, color: C.muted }}>デフォルト率</span>
            <div style={{ display: "flex", alignItems: "center", border: `1px solid ${C.border}`, borderRadius: 8, overflow: "hidden", background: C.surface }} data-ui="1" className="nb">
              <input type="number" min={0} max={100} step={0.5} value={defaultRate}
                onChange={(e) => setDefaultRate(parseFloat(e.target.value) || 0)}
                style={{ border: "none", background: "transparent", color: C.accent, fontSize: 13, fontWeight: 600, padding: "5px 10px", width: 50, fontFamily: "'DM Mono',monospace", textAlign: "center" }} />
              <span style={{ color: C.faint, paddingRight: 10, fontSize: 12 }}>%</span>
            </div>
          </div>
        </div>
      </nav>

      {/* ── 週ナビバー ── */}
      <div style={{ background: C.surface, borderBottom: `1px solid ${C.border}`, padding: "10px 32px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => setCurrentWeek(prevWeek(currentWeek))} style={{ ...btnBase, width: 32, padding: 0, justifyContent: "center" }}>‹</button>
          <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, padding: "6px 16px", textAlign: "center", minWidth: 140 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{weekLabel(currentWeek)}</div>
            <div style={{ fontSize: 10, color: C.muted, fontFamily: "'DM Mono',monospace" }}>{currentWeek}</div>
          </div>
          <button onClick={() => setCurrentWeek(nextWeek(currentWeek))} style={{ ...btnBase, width: 32, padding: 0, justifyContent: "center" }}>›</button>
          <button onClick={() => setCurrentWeek(getCurWeek())} style={{ ...btnBase, fontSize: 11, color: C.accent, background: C.accentL, border: `1px solid ${C.accent}30` }}>今週</button>
          {!salesHistory[currentWeek] && <Pill label="未入力" color={C.red} />}
        </div>
        <div style={{ display: "flex", gap: 32 }}>
          {[{ l: "週次売上合計", v: fmt(totalSales) }, { l: "報酬支払合計", v: fmt(totalComm), a: true }, { l: "会員数", v: `${members.length}名` }].map((x) => (
            <div key={x.l} style={{ textAlign: "right" }}>
              <div style={{ fontSize: 10, color: C.muted, letterSpacing: 0.5, textTransform: "uppercase" }}>{x.l}</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: x.a ? C.accent : C.text, fontFamily: "'DM Mono',monospace" }}>{x.v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ── ツリー ── */}
      {tab === "tree" && (
        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
          <div style={{ flex: 1, overflow: "hidden", position: "relative", cursor: "grab", background: C.bg }}
            onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp} onMouseLeave={onMouseUp} onWheel={onWheel}>
            <div style={{ position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)", fontSize: 11, color: C.faint, pointerEvents: "none", whiteSpace: "nowrap" }}>
              ドラッグで移動 · スクロールでズーム · 線上の % をクリックして編集
            </div>
            <svg width="100%" height="100%" style={{ display: "block" }}>
              <g transform={`translate(${offset.x},${offset.y}) scale(${scale})`}>
                {edges.map(({ parent, child }) => {
                  const key = edgeKey(parent.id, child.id), rate = edgeRates[key] ?? defaultRate;
                  const col = tc(getDepth(child.id, memberMap));
                  const px = parent._x + NW / 2, py = parent._y + NH;
                  const cx2 = child._x + NW / 2, cy2 = child._y;
                  const mx = (px + cx2) / 2, my = (py + cy2) / 2;
                  return (
                    <g key={key}>
                      <path d={`M${px},${py} C${px},${my} ${cx2},${my} ${cx2},${cy2}`} stroke={col} strokeWidth={1.5} strokeOpacity={0.2} fill="none" />
                      <path d={`M${px},${py} C${px},${my} ${cx2},${my} ${cx2},${cy2}`} stroke={col} strokeWidth={1} strokeOpacity={0.55} fill="none" strokeDasharray="4,5" />
                      {editingEdge !== key && (
                        <g data-ui="1" style={{ cursor: "pointer" }} onClick={() => { setEditingEdge(key); setEditVal(String(rate)); }}>
                          <rect x={mx - 20} y={my - 11} width={40} height={22} rx={6} fill={C.surface} stroke={col} strokeWidth={1} strokeOpacity={0.5} />
                          <text x={mx} y={my + 4} textAnchor="middle" style={{ fontSize: 10, fontFamily: "'DM Mono',monospace", fill: col, fontWeight: 500, userSelect: "none" }}>{rate}%</text>
                        </g>
                      )}
                    </g>
                  );
                })}
                {nodes.map((node) => {
                  const depth = getDepth(node.id, memberMap), col = tc(depth);
                  const comm = commMap[node.id] ?? 0, sales = currentSales[node.id] || 0;
                  const isSel = selectedId === node.id, isTop = node.parentId === null;
                  return (
                    <g key={node.id} data-ui="1" style={{ cursor: "pointer" }} onClick={() => setSelectedId(node.id === selectedId ? null : node.id)}>
                      <rect x={node._x + 2} y={node._y + 3} width={NW} height={NH} rx={10} fill={col} opacity={0.05} />
                      <rect x={node._x} y={node._y} width={NW} height={NH} rx={10} fill={C.surface} stroke={isSel ? col : C.border} strokeWidth={isSel ? 1.5 : 1} />
                      <rect x={node._x} y={node._y} width={NW} height={3} rx={2} fill={col} opacity={isTop ? 1 : 0.7} />
                      <text x={node._x + 12} y={node._y + 22} style={{ fontSize: 11, fontFamily: "'DM Sans',sans-serif", fontWeight: 600, fill: C.text, userSelect: "none" }}>{node.name.length > 7 ? node.name.slice(0, 7) + "…" : node.name}</text>
                      <text x={node._x + 12} y={node._y + 38} style={{ fontSize: 9, fontFamily: "'DM Mono',monospace", fill: C.muted, userSelect: "none" }}>{sales > 0 ? fmt(sales) : "未入力"}</text>
                      <text x={node._x + 12} y={node._y + 56} style={{ fontSize: 10, fontFamily: "'DM Mono',monospace", fill: col, fontWeight: 500, userSelect: "none" }}>受取 {fmt(comm)}</text>
                    </g>
                  );
                })}
              </g>
            </svg>
            {editingEdge && (() => {
              const [pId, cId] = editingEdge.split("-").map(Number);
              const pN = nodes.find((n) => n.id === pId), cN = nodes.find((n) => n.id === cId);
              if (!pN || !cN) return null;
              const col = tc(getDepth(cId, memberMap));
              const mx = ((pN._x + NW / 2 + cN._x + NW / 2) / 2) * scale + offset.x;
              const my = ((pN._y + NH + cN._y) / 2) * scale + offset.y;
              return (
                <div data-ui="1" style={{ position: "absolute", left: mx - 36, top: my - 16, zIndex: 50, display: "flex", alignItems: "center", background: C.surface, border: `1.5px solid ${col}`, borderRadius: 8, overflow: "hidden", height: 32, width: 72, boxShadow: "0 4px 16px rgba(0,0,0,0.08)" }}>
                  <input autoFocus type="number" min={0} max={100} step={0.5} value={editVal}
                    onChange={(e) => setEditVal(e.target.value)}
                    onBlur={commitEdit}
                    onKeyDown={(e) => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setEditingEdge(null); }}
                    style={{ background: "transparent", border: "none", color: col, fontSize: 12, fontWeight: 600, width: 44, textAlign: "center", fontFamily: "'DM Mono',monospace", outline: "none", padding: "0 6px" }} />
                  <span style={{ color: C.faint, fontSize: 11, paddingRight: 6 }}>%</span>
                </div>
              );
            })()}
          </div>

          {/* 詳細パネル */}
          <div style={{ width: 264, background: C.surface, borderLeft: `1px solid ${C.border}`, overflow: "auto", flexShrink: 0 }}>
            <div style={{ padding: "20px 20px 0", fontSize: 10, color: C.muted, letterSpacing: 1, textTransform: "uppercase", fontWeight: 500 }}>会員詳細</div>
            {!selectedMember ? (
              <div style={{ padding: 40, textAlign: "center", color: C.faint, fontSize: 12, lineHeight: 2 }}>ノードを選択すると<br />詳細が表示されます</div>
            ) : (() => {
              const depth = getDepth(selectedMember.id, memberMap), col = tc(depth);
              const comm = commMap[selectedMember.id] ?? 0, sales = currentSales[selectedMember.id] || 0;
              const children = members.filter((m) => m.parentId === selectedMember.id);
              let cur = memberMap[selectedMember.id]; const upFlow = [];
              while (cur && cur.parentId !== null) {
                const par = memberMap[cur.parentId]; if (!par) break;
                const key = edgeKey(par.id, cur.id), rate = edgeRates[key] ?? defaultRate;
                upFlow.push({ name: par.name, rate, amount: sales * rate / 100, d: upFlow.length }); cur = par;
              }
              const histRows = allWeeks.map((w) => ({ week: w, sales: (salesHistory[w] || {})[selectedMember.id] || 0 }));
              return (
                <div style={{ padding: 20 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, paddingBottom: 20, borderBottom: `1px solid ${C.border}` }}>
                    <div style={{ width: 40, height: 40, borderRadius: 10, background: `${col}15`, border: `1.5px solid ${col}30`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, color: col, fontWeight: 700, flexShrink: 0 }}>{selectedMember.name[0]}</div>
                    <div><div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>{selectedMember.name}</div><Pill label={`第${depth}層`} color={col} /></div>
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ fontSize: 10, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 6 }}>今週の売上</div>
                    <div style={{ display: "flex", alignItems: "center", border: `1px solid ${C.border}`, borderRadius: 8, overflow: "hidden", background: C.bg }} className="nb">
                      <input type="number" min={0} value={sales || ""} placeholder="0" onChange={(e) => updateSales(selectedMember.id, e.target.value)}
                        style={{ background: "transparent", border: "none", color: C.text, fontSize: 14, fontWeight: 500, padding: "9px 12px", width: "100%", fontFamily: "'DM Mono',monospace" }} />
                      <span style={{ color: C.faint, paddingRight: 12, fontSize: 12 }}>円</span>
                    </div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 20 }}>
                    {[{ l: "今週売上", v: fmt(sales), c: C.text }, { l: "受取報酬", v: fmt(comm), c: col }, { l: "直下人数", v: `${children.length}名`, c: C.text }, { l: "上位層数", v: `${depth}段`, c: C.text }].map((x) => (
                      <div key={x.l} style={{ background: C.bg, borderRadius: 8, padding: "10px 12px", border: `1px solid ${C.border}` }}>
                        <div style={{ fontSize: 9, color: C.muted, marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>{x.l}</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: x.c, fontFamily: "'DM Mono',monospace" }}>{x.v}</div>
                      </div>
                    ))}
                  </div>
                  {upFlow.length > 0 && (
                    <div style={{ marginBottom: 20 }}>
                      <div style={{ fontSize: 10, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 8 }}>上位への分配</div>
                      {upFlow.map((f, i) => (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px", marginBottom: 4, borderRadius: 7, background: C.bg, borderLeft: `2px solid ${tc(i)}` }}>
                          <span style={{ fontSize: 11, color: C.ink }}>{f.name}</span>
                          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                            <span style={{ fontSize: 10, color: C.muted, fontFamily: "'DM Mono',monospace" }}>{f.rate}%</span>
                            <span style={{ fontSize: 11, color: tc(i), fontFamily: "'DM Mono',monospace", fontWeight: 500 }}>+{fmt(f.amount)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: 10, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 8 }}>過去の売上</div>
                    <div style={{ maxHeight: 160, overflow: "auto" }}>
                      {histRows.map((h) => (
                        <div key={h.week} onClick={() => setCurrentWeek(h.week)} style={{ display: "flex", justifyContent: "space-between", padding: "6px 8px", marginBottom: 2, borderRadius: 6, cursor: "pointer", background: h.week === currentWeek ? C.accentL : "transparent" }}>
                          <span style={{ fontSize: 10, color: h.week === currentWeek ? C.accent : C.muted, fontFamily: "'DM Mono',monospace" }}>{h.week}</span>
                          <span style={{ fontSize: 11, color: h.sales > 0 ? C.text : C.faint, fontFamily: "'DM Mono',monospace" }}>{h.sales > 0 ? fmt(h.sales) : "—"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ── 売上入力 ── */}
      {tab === "sales" && (
        <div style={{ flex: 1, overflow: "auto" }}>
          <div style={{ maxWidth: 820, margin: "0 auto", padding: "32px" }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 28 }}>
              <div>
                <div style={{ fontSize: 22, fontWeight: 600, color: C.text, fontFamily: "'DM Serif Display',serif", marginBottom: 4 }}>売上入力</div>
                <div style={{ fontSize: 13, color: C.muted }}>{weekLabel(currentWeek)} の売上を入力してください</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => { const pw = prevWeek(currentWeek); if (salesHistory[pw]) setSalesHistory((p) => ({ ...p, [currentWeek]: { ...salesHistory[pw] } })); }} style={btnBase}>前週からコピー</button>
                <button onClick={() => setSalesHistory((p) => ({ ...p, [currentWeek]: {} }))} style={{ ...btnBase, color: C.red, borderColor: `${C.red}30`, background: `${C.red}08` }}>クリア</button>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 28 }}>
              <StatCard label="週次売上合計" value={fmt(totalSales)} />
              <StatCard label="報酬支払合計" value={fmt(totalComm)} sub="全会員への分配総額" />
              <StatCard label="入力済み会員" value={`${Object.values(currentSales).filter((v) => v > 0).length} / ${members.length}名`} />
            </div>
            <div style={{ background: C.surface, borderRadius: 12, overflow: "hidden", border: `1px solid ${C.border}` }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 44px 200px 140px", padding: "10px 20px", borderBottom: `1px solid ${C.border}`, fontSize: 10, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase" }}>
                <span>会員名</span><span style={{ textAlign: "center" }}>層</span><span style={{ textAlign: "right" }}>売上（円）</span><span style={{ textAlign: "right" }}>受取報酬</span>
              </div>
              {members.map((m) => {
                const depth = getDepth(m.id, memberMap), col = tc(depth);
                const comm = commMap[m.id] ?? 0, sales = currentSales[m.id] || "";
                const parent = members.find((p) => p.id === m.parentId);
                return (
                  <div key={m.id} className="r" style={{ display: "grid", gridTemplateColumns: "1fr 44px 200px 140px", padding: "10px 20px", borderBottom: `1px solid ${C.border}`, alignItems: "center", transition: "background 0.12s" }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 500, color: C.text }}>{m.name}</div>
                      <div style={{ fontSize: 10, color: C.muted }}>{parent ? `↑ ${parent.name}` : "トップ"}</div>
                    </div>
                    <div style={{ textAlign: "center" }}><Pill label={`${depth}`} color={col} /></div>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <div style={{ display: "flex", alignItems: "center", border: `1px solid ${C.border}`, borderRadius: 8, overflow: "hidden", background: C.bg, width: 180 }} className="nb">
                        <input type="number" min={0} value={sales} placeholder="0" onChange={(e) => updateSales(m.id, e.target.value)}
                          style={{ background: "transparent", border: "none", color: C.text, fontSize: 13, fontWeight: 500, padding: "7px 10px", width: "100%", fontFamily: "'DM Mono',monospace", textAlign: "right" }} />
                        <span style={{ color: C.faint, paddingRight: 10, fontSize: 11, flexShrink: 0 }}>円</span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right", fontFamily: "'DM Mono',monospace", fontSize: 13, color: comm > 0 ? col : C.faint, fontWeight: 500 }}>{fmt(comm)}</div>
                  </div>
                );
              })}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 44px 200px 140px", padding: "12px 20px", background: C.bg, borderTop: `1px solid ${C.border}` }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>合計</span><span />
                <div style={{ textAlign: "right", fontFamily: "'DM Mono',monospace", fontSize: 14, fontWeight: 600, color: C.text }}>{fmt(totalSales)}</div>
                <div style={{ textAlign: "right", fontFamily: "'DM Mono',monospace", fontSize: 14, fontWeight: 600, color: C.accent }}>{fmt(totalComm)}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 週次履歴 ── */}
      {tab === "history" && (
        <div style={{ flex: 1, overflow: "auto" }}>
          <div style={{ maxWidth: 820, margin: "0 auto", padding: "32px" }}>
            <div style={{ fontSize: 22, fontWeight: 600, color: C.text, fontFamily: "'DM Serif Display',serif", marginBottom: 4 }}>週次履歴</div>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 28 }}>週をクリックして切り替え、過去のデータを確認できます</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 28 }}>
              {allWeeks.map((w) => (
                <button key={w} onClick={() => setCurrentWeek(w)} style={{ padding: "5px 14px", borderRadius: 7, border: "1px solid", cursor: "pointer", fontSize: 11, fontFamily: "'DM Mono',monospace", fontWeight: 500, transition: "all 0.12s", borderColor: w === currentWeek ? C.accent : C.border, background: w === currentWeek ? C.accentL : C.surface, color: w === currentWeek ? C.accent : C.muted }}>{w}</button>
              ))}
              {allWeeks.length === 0 && <div style={{ color: C.faint, fontSize: 13 }}>まだデータがありません</div>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
              <div style={{ fontSize: 16, fontWeight: 600, color: C.text }}>{weekLabel(currentWeek)}</div>
              {!salesHistory[currentWeek] && <Pill label="未入力" color={C.red} />}
            </div>
            <div style={{ background: C.surface, borderRadius: 12, overflow: "hidden", border: `1px solid ${C.border}` }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 120px", padding: "10px 20px", borderBottom: `1px solid ${C.border}`, fontSize: 10, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase" }}>
                <span>会員名</span><span style={{ textAlign: "right" }}>売上</span><span style={{ textAlign: "right" }}>受取報酬</span><span style={{ textAlign: "right" }}>前週比</span>
              </div>
              {[...members].sort((a, b) => (currentSales[b.id] || 0) - (currentSales[a.id] || 0)).map((m) => {
                const depth = getDepth(m.id, memberMap), col = tc(depth);
                const comm = commMap[m.id] ?? 0, sales = currentSales[m.id] || 0;
                const prev = (salesHistory[prevWeek(currentWeek)] || {})[m.id] || 0;
                const diff = sales - prev;
                return (
                  <div key={m.id} className="r" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 120px", padding: "11px 20px", borderBottom: `1px solid ${C.border}`, alignItems: "center", transition: "background 0.12s" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ width: 6, height: 6, borderRadius: "50%", background: col, flexShrink: 0 }} />
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: C.text }}>{m.name}</div>
                        <div style={{ fontSize: 10, color: C.muted }}>第{depth}層</div>
                      </div>
                    </div>
                    <div style={{ textAlign: "right", fontFamily: "'DM Mono',monospace", fontSize: 13, color: sales > 0 ? C.text : C.faint }}>{sales > 0 ? fmt(sales) : "—"}</div>
                    <div style={{ textAlign: "right", fontFamily: "'DM Mono',monospace", fontSize: 13, color: comm > 0 ? col : C.faint, fontWeight: 500 }}>{comm > 0 ? fmt(comm) : "—"}</div>
                    <div style={{ textAlign: "right" }}>
                      {(prev > 0 || sales > 0) && diff !== 0
                        ? <span style={{ fontSize: 11, fontFamily: "'DM Mono',monospace", color: diff > 0 ? C.green : C.red }}>{diff > 0 ? "▲" : "▼"} {fmt(Math.abs(diff))}</span>
                        : <span style={{ color: C.faint, fontSize: 11 }}>—</span>}
                    </div>
                  </div>
                );
              })}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 120px", padding: "12px 20px", background: C.bg, borderTop: `1px solid ${C.border}` }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>合計</span>
                <span style={{ textAlign: "right", fontFamily: "'DM Mono',monospace", fontSize: 13, fontWeight: 600, color: C.text }}>{fmt(totalSales)}</span>
                <span style={{ textAlign: "right", fontFamily: "'DM Mono',monospace", fontSize: 13, fontWeight: 600, color: C.accent }}>{fmt(totalComm)}</span>
                <span />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 会員管理 ── */}
      {tab === "members" && (
        <div style={{ flex: 1, overflow: "auto" }}>
          <div style={{ maxWidth: 560, margin: "0 auto", padding: "32px" }}>
            <div style={{ fontSize: 22, fontWeight: 600, color: C.text, fontFamily: "'DM Serif Display',serif", marginBottom: 4 }}>会員管理</div>
            <div style={{ fontSize: 13, color: C.muted, marginBottom: 28 }}>メンバーの追加・確認ができます</div>
            <div style={{ background: C.surface, borderRadius: 12, padding: 24, border: `1px solid ${C.border}`, marginBottom: 24 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 16 }}>新規メンバー追加</div>
              {[
                { label: "氏名", el: <input placeholder="例：山田 花子" value={newName} onChange={(e) => setNewName(e.target.value)} style={{ width: "100%", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, padding: "9px 14px", fontSize: 13 }} className="nb" /> },
                {
                  label: "紹介者（上位メンバー）", el:
                    <select value={newParent} onChange={(e) => setNewParent(e.target.value)} style={{ width: "100%", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, padding: "9px 14px", fontSize: 13 }}>
                      {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                },
              ].map(({ label, el }) => (
                <div key={label} style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, color: C.muted, letterSpacing: 0.5, marginBottom: 6, textTransform: "uppercase" }}>{label}</div>
                  {el}
                </div>
              ))}
              <button onClick={addMember} style={{ width: "100%", padding: "11px", background: C.accent, border: "none", borderRadius: 9, color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "'DM Sans',sans-serif", marginTop: 4 }}>
                メンバーを追加
              </button>
            </div>
            <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, overflow: "hidden" }}>
              <div style={{ padding: "14px 20px", borderBottom: `1px solid ${C.border}`, fontSize: 10, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase" }}>
                登録済み会員 — {members.length}名
              </div>
              <div style={{ maxHeight: 420, overflow: "auto" }}>
                {members.map((m) => {
                  const parent = members.find((p) => p.id === m.parentId);
                  const depth = getDepth(m.id, memberMap), col = tc(depth);
                  const sales = currentSales[m.id] || 0;
                  return (
                    <div key={m.id} className="r" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px 20px", borderBottom: `1px solid ${C.border}`, transition: "background 0.12s" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={{ width: 8, height: 8, borderRadius: "50%", background: col, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500, color: C.text }}>{m.name}</div>
                          <div style={{ fontSize: 10, color: C.muted }}>{parent ? `紹介者: ${parent.name}` : "トップ"} · 第{depth}層</div>
                        </div>
                      </div>
                      <div style={{ fontSize: 12, fontFamily: "'DM Mono',monospace", color: sales > 0 ? C.text : C.faint }}>{sales > 0 ? fmt(sales) : "未入力"}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
