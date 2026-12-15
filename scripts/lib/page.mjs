// Inchstone board page. One self-contained HTML document (no external URLs).
// Static mode: read-only snapshot. Live mode (served by server.mjs): polls the
// state, opens files, runs Inchstone commands and accepts PRDs/uploads.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderPage(data, { live = null } = {}) {
  const payload = { ...data, live };
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self';${live ? ' frame-src http://localhost:* http://127.0.0.1:* https://localhost:*;' : ''} form-action 'none'; base-uri 'none'">
<title>Inchstone — ${esc(data.project)}</title>
<style>${CSS}</style>
</head>
<body>
<div class="shell">
  <aside class="side" id="side"></aside>
  <div class="main">
    <div class="topbar" id="topbar"></div>
    <div id="banner"></div>
    <main id="app"></main>
  </div>
</div>
<div id="jobs" class="hidden"></div>
<div id="toasts"></div>
<aside id="chat" class="hidden"></aside><button id="chatFab" class="hidden" title="Chat with Claude about this project">💬 Chat</button>
<div id="modal" class="hidden"><div class="modal-box"><div class="modal-head"><b id="modalTitle"></b><button class="icon-btn" id="modalClose" title="Close (Esc)">✕</button></div><div id="modalBody"></div></div></div>
<script id="data" type="application/json">${JSON.stringify(payload).replace(/</g, '\\u003c')}</script>
<script>${CLIENT}</script>
</body>
</html>
`;
}

const CSS = `
:root{--bg:#f4f6fa;--panel:#fff;--panel2:#f8fafc;--ink:#0f172a;--ink2:#334155;--muted:#64748b;--line:#e2e8f0;--edge:#94a3b8;--accent:#4f46e5;--accent2:#eef2ff;
--done:#16a34a;--ready:#2563eb;--next:#7c3aed;--progress:#0891b2;--you:#d97706;--waiting:#94a3b8;--blocked:#dc2626;--human:#ea580c;--other:#64748b;
--l0:#6366f1;--l1:#0891b2;--l2:#16a34a;--l3:#d97706;--l4:#64748b;--shadow:0 1px 2px rgba(15,23,42,.06),0 4px 16px rgba(15,23,42,.06);--r:14px}
@media (prefers-color-scheme:dark){:root{--bg:#0b1020;--panel:#121829;--panel2:#0f1424;--ink:#e2e8f0;--ink2:#cbd5e1;--muted:#94a3b8;--line:#1f2a44;--edge:#475569;--accent:#818cf8;--accent2:#1e1b4b;--shadow:0 1px 2px rgba(0,0,0,.4),0 6px 20px rgba(0,0,0,.35)}}
*{box-sizing:border-box}html,body{margin:0}body{font:14px/1.5 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
code{font:12px ui-monospace,Consolas,monospace;background:var(--panel2);border:1px solid var(--line);padding:1px 5px;border-radius:5px}
h1{font-size:22px;margin:0;letter-spacing:-.01em}h2{font-size:15px;margin:0 0 12px;letter-spacing:-.005em}h3{font-size:13px;margin:16px 0 8px;color:var(--ink2)}
.muted{color:var(--muted)}.small{font-size:12px}.hidden{display:none!important}
.shell{display:grid;grid-template-columns:240px minmax(0,1fr);min-height:100vh}
.side{background:var(--panel);border-right:1px solid var(--line);position:sticky;top:0;height:100vh;display:flex;flex-direction:column;padding:18px 12px;overflow:auto}
.brand{display:flex;align-items:center;gap:10px;padding:0 8px 16px}.brand .logo{width:34px;height:34px;flex:none}.brand .logo svg{width:100%;height:100%;display:block}
.brand b{display:block;font-size:15px}.brand span{font-size:12px;color:var(--muted);display:block;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nav{display:flex;flex-direction:column;gap:2px}.nav .sec{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding:14px 10px 6px}
.nav a{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:9px;color:var(--ink2);font-weight:500}.nav a:hover{background:var(--panel2);text-decoration:none}
.nav a.on{background:var(--accent2);color:var(--accent)}.nav a svg{width:17px;height:17px;flex:none}.nav a .cnt{margin-left:auto;font-size:11px;font-weight:700;background:var(--panel2);border:1px solid var(--line);border-radius:999px;padding:0 7px;color:var(--muted)}
.nav a .cnt.hot{background:var(--you);border-color:var(--you);color:#fff}
.side-foot{margin-top:auto;padding:12px 10px 0;border-top:1px solid var(--line);font-size:12px;color:var(--muted);display:grid;gap:4px}
.main{min-width:0;display:flex;flex-direction:column}
.topbar{position:sticky;top:0;z-index:6;background:color-mix(in srgb,var(--bg) 85%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line);padding:14px 28px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.topbar .t{display:flex;flex-direction:column}.topbar .crumb{font-size:12px;color:var(--muted)}.topbar .act{margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
main{padding:22px 28px 140px;display:grid;gap:18px}main>*{min-width:0}#view{display:grid;gap:18px;min-width:0}
#banner>div{margin:14px 28px 0;padding:10px 14px;border-radius:10px;background:#fffbeb;border:1px solid #fcd34d;color:#78350f;font-size:13px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:18px 20px;box-shadow:var(--shadow);min-width:0}
.card.flat{box-shadow:none}.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:18px}.grid3{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}
.btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--panel);color:var(--ink);padding:7px 13px;border-radius:9px;cursor:pointer;font:inherit;font-weight:500;transition:.15s;text-decoration:none!important}
.btn:hover{border-color:var(--edge)}.btn svg{width:15px;height:15px}.btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}.btn.primary:hover{filter:brightness(1.08)}
.btn.warn{color:var(--blocked);border-color:color-mix(in srgb,var(--blocked) 40%,var(--line))}.btn:disabled{opacity:.5;cursor:not-allowed}.btn.sm{padding:4px 9px;font-size:12px}
.icon-btn{border:0;background:transparent;color:var(--muted);font-size:16px;cursor:pointer;padding:4px 8px;border-radius:8px}.icon-btn:hover{background:var(--panel2)}
input[type=search],input[type=text],textarea,select{padding:8px 11px;border:1px solid var(--line);border-radius:9px;background:var(--panel);color:var(--ink);font:inherit;outline:none}
input:focus,textarea:focus,select:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 20%,transparent)}
textarea{width:100%;min-height:120px;font:13px/1.5 ui-monospace,Consolas,monospace}
.chip{display:inline-flex;align-items:center;gap:5px;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;background:color-mix(in srgb,var(--c) 14%,transparent);color:var(--c)}
.chip::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--c)}
.s-done{--c:var(--done)}.s-ready{--c:var(--ready)}.s-next{--c:var(--next)}.s-in_progress{--c:var(--progress)}.s-awaiting_you{--c:var(--you)}.s-waiting{--c:var(--waiting)}.s-blocked{--c:var(--blocked)}.s-needs_human{--c:var(--human)}.s-claimed_other{--c:var(--other)}
.badge{display:inline-block;padding:1px 8px;border-radius:6px;font-size:11px;font-weight:600;background:var(--panel2);border:1px solid var(--line);color:var(--ink2);margin:2px 4px 2px 0;white-space:nowrap}
.badge.ok{color:var(--done);border-color:color-mix(in srgb,var(--done) 35%,var(--line))}.badge.warn{color:var(--you);border-color:color-mix(in srgb,var(--you) 35%,var(--line))}.badge.bad{color:var(--blocked);border-color:color-mix(in srgb,var(--blocked) 35%,var(--line))}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px}
.kpi{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:14px 16px;box-shadow:var(--shadow);cursor:pointer;transition:.15s;position:relative;overflow:hidden}
.kpi:hover{transform:translateY(-1px)}.kpi b{font-size:26px;display:block;line-height:1.1;margin-top:6px}.kpi span{font-size:12px;color:var(--muted);font-weight:500}.kpi::after{content:"";position:absolute;left:0;top:0;bottom:0;width:4px;background:var(--c)}
.hero{display:grid;grid-template-columns:auto 1fr auto;gap:22px;align-items:center;background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 12%,var(--panel)),var(--panel))}
.ring{width:96px;height:96px}.ring text{font-weight:800;fill:var(--ink)}
.attn{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 14px;border:1px solid var(--line);border-left:4px solid var(--you);border-radius:10px;background:var(--panel2);margin-bottom:8px}
.attn.human{border-left-color:var(--human)}.attn .grow{flex:1;min-width:220px}
.stepper{display:flex;align-items:flex-start;overflow:auto;padding:6px 2px}.step{flex:1;min-width:96px;text-align:center;position:relative}
.step .dot{width:30px;height:30px;border-radius:50%;margin:0 auto 6px;display:grid;place-items:center;font-size:12px;font-weight:800;background:var(--panel2);border:2px solid var(--line);color:var(--muted);position:relative;z-index:1}
.step.done .dot{background:var(--done);border-color:var(--done);color:#fff}.step.wait .dot{background:var(--you);border-color:var(--you);color:#fff}.step.active .dot{background:var(--accent);border-color:var(--accent);color:#fff}.step.human .dot{background:var(--human);border-color:var(--human);color:#fff}
.step::before{content:"";position:absolute;top:15px;left:-50%;width:100%;height:2px;background:var(--line)}.step:first-child::before{display:none}.step.done::before,.step.active::before,.step.wait::before,.step.human::before{background:var(--done)}
.step b{font-size:12px;display:block}.step span{font-size:11px;color:var(--muted);display:block;padding:0 4px}
.toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.between{justify-content:space-between}
.layout{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:18px;align-items:start}@media(max-width:1180px){.layout{grid-template-columns:1fr}}
#detail{position:sticky;top:84px;max-height:calc(100vh - 100px);overflow:auto}
.scroll{overflow:auto;max-height:72vh;border:1px solid var(--line);border-radius:12px;background:var(--panel2)}
svg text{fill:var(--ink);font:12px Inter,system-ui,sans-serif}.lane{fill:var(--panel)}.laneLabel{font-weight:700;font-size:12px}
.node{cursor:pointer}.node.dim,.comp.dim{opacity:.16}.edge{fill:none;stroke:var(--edge);stroke-width:1.6}.edge.dim{opacity:.08}
.edge.open{stroke:var(--blocked);stroke-dasharray:5 4}.edge.hot{stroke:var(--accent);stroke-width:2.6;opacity:1}
.blk{border-left:3px solid var(--blocked);padding:7px 11px;margin:6px 0;background:var(--panel2);border-radius:0 8px 8px 0}
.blk.you,.blk.push{border-color:var(--you)}.blk.human{border-color:var(--human)}.blk.dep,.blk.module{border-color:var(--waiting)}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}th{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;font-weight:600}tr:last-child td{border-bottom:0}
.kanban{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.col{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:10px}
.col h3{margin:2px 4px 10px;display:flex;justify-content:space-between;align-items:center}.kcard{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px;margin-bottom:8px;cursor:pointer;box-shadow:var(--shadow)}.kcard:hover{border-color:var(--accent)}
.legend{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden}.bar>i{display:block;height:100%;background:linear-gradient(90deg,var(--done),#22c55e)}
.mod{padding:12px 0;border-bottom:1px solid var(--line)}.mod:last-child{border-bottom:0}
#chat{position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);background:var(--panel);border-left:1px solid var(--line);box-shadow:-12px 0 32px rgba(15,23,42,.16);z-index:30;display:flex;flex-direction:column}
#chat .ch{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--line)}#chat .ch b{font-size:15px}
#chat .msgs{flex:1;overflow:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
.msg{max-width:92%;padding:9px 12px;border-radius:12px;font-size:13.5px;line-height:1.5;word-break:break-word}.msg.u{align-self:flex-end;background:var(--accent);color:#fff;border-bottom-right-radius:4px;white-space:pre-wrap}.msg.a{align-self:flex-start;background:var(--panel2);border:1px solid var(--line);border-bottom-left-radius:4px}.msg.a p{margin:.3em 0}.msg.a pre{white-space:pre-wrap;font-size:12px}.msg .meta{font-size:11px;opacity:.7;margin-top:4px}.msg.fail{border-color:var(--blocked)}
.msg .steps{font:11.5px/1.5 ui-monospace,Consolas,monospace;color:var(--progress);margin-top:4px;max-height:120px;overflow:auto}
#chat .cin{border-top:1px solid var(--line);padding:10px 12px;display:flex;flex-direction:column;gap:8px}#chat textarea{min-height:64px;max-height:200px;resize:vertical;width:100%}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden}.seg button{border:0;background:transparent;padding:4px 10px;font-size:12px;cursor:pointer;color:var(--ink2)}.seg button.on{background:var(--accent);color:#fff}
.ctx{display:inline-flex;gap:6px;align-items:center;font-size:12px;background:var(--accent2);color:var(--accent);border-radius:6px;padding:2px 8px}.ctx a{cursor:pointer}
#chatFab{position:fixed;right:22px;bottom:22px;z-index:25;border:0;border-radius:999px;padding:11px 18px;font-weight:700;font-size:14px;background:var(--accent);color:#fff;box-shadow:0 8px 24px rgba(79,70,229,.35);cursor:pointer}
.typing i{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:var(--muted);animation:p 1s infinite}.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
.console{background:#0b1020;color:#cbd5e1;border-radius:10px;padding:10px 14px;font:12px/1.55 ui-monospace,Consolas,monospace;white-space:pre-wrap;word-break:break-word;height:300px;overflow:auto}.console .e{color:#fca5a5}.console .i{color:#94a3b8}
.preview{width:100%;height:640px;border:1px solid var(--line);border-radius:10px;background:#fff}.preview-empty{height:240px;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;border:1px dashed var(--line);border-radius:10px;color:var(--muted)}
.pill.run i{background:var(--progress);animation:p 1s infinite}
.avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;width:40px;height:40px;border-radius:50%;color:#fff;font-weight:700;font-size:14px;letter-spacing:.3px}.avatar.sm{width:20px;height:20px;font-size:9px;vertical-align:middle}
.member{display:flex;flex-direction:column;gap:8px}.member.off{opacity:.55}.member .who{display:flex;gap:12px;align-items:center}.member .who b{font-size:15px}.me{font-size:10px;font-weight:700;color:var(--accent);background:var(--accent2);border-radius:6px;padding:1px 6px;margin-left:6px}
.pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid var(--line);background:var(--panel2);color:var(--ink2);white-space:nowrap}.pill i{width:7px;height:7px;border-radius:50%;background:var(--done)}.pill.bad i{background:var(--blocked)}.pill.local i{background:var(--waiting)}
.skills label{display:inline-flex;gap:4px;align-items:center;margin:2px 10px 2px 0}.form-row{display:grid;grid-template-columns:120px 1fr;gap:8px 12px;align-items:center;margin:8px 0}
.opt{border:1px solid var(--line);border-radius:12px;padding:14px;background:var(--panel2)}.opt.rec{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}
.prd{display:grid;grid-template-columns:240px minmax(0,1fr);gap:18px;align-items:start}@media(max-width:1000px){.prd{grid-template-columns:1fr}}
.toc{position:sticky;top:84px;padding:12px}.toc a{display:block;padding:5px 10px;border-radius:7px;color:var(--ink2);font-size:13px}.toc a:hover{background:var(--panel2);text-decoration:none}.toc a.h3{padding-left:22px;font-size:12px;color:var(--muted)}
.doc{max-width:900px;padding:26px 34px}.md{font-size:15px;line-height:1.7}.md h1{font-size:26px;margin:0 0 12px}.md h2{font-size:19px;margin:28px 0 10px;padding-top:14px;border-top:1px solid var(--line)}.md h3{font-size:15px;color:var(--ink);margin:18px 0 6px}
.md pre{background:var(--panel2);border:1px solid var(--line);padding:12px;border-radius:10px;overflow:auto;font-size:13px}.md table{margin:10px 0;font-size:14px}.md ul,.md ol{padding-left:22px}.md li{margin:3px 0}
.arch-comp{cursor:pointer}.arch-comp rect.box{fill:var(--panel);stroke-width:1.5}.arch-comp:hover rect.box{stroke-width:2.5}
.flow{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;cursor:pointer;background:var(--panel)}.flow:hover,.flow.on{border-color:var(--accent);background:var(--accent2)}
.path{display:flex;gap:4px;align-items:center;flex-wrap:wrap}.path i{font-style:normal;color:var(--muted)}
.ent{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--panel)}.ent h4{margin:0;padding:8px 12px;background:var(--panel2);border-bottom:1px solid var(--line);font-size:13px;display:flex;justify-content:space-between;gap:8px}.ent ul{margin:0;padding:8px 12px 10px 28px;font:12px/1.7 ui-monospace,Consolas,monospace}
#modal{position:fixed;inset:0;background:rgba(15,23,42,.5);backdrop-filter:blur(2px);z-index:30;display:flex;align-items:flex-start;justify-content:center;padding:48px 16px;overflow:auto}
.modal-box{background:var(--panel);border-radius:16px;max-width:980px;width:100%;padding:18px 22px;box-shadow:0 20px 60px rgba(0,0,0,.35)}.modal-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;font-size:16px}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
#jobs{position:fixed;left:240px;right:0;bottom:0;background:var(--panel);border-top:1px solid var(--line);box-shadow:0 -8px 24px rgba(15,23,42,.12);z-index:20;max-height:46vh;display:flex;flex-direction:column}
#jobs .jh{display:flex;gap:10px;align-items:center;padding:10px 18px;border-bottom:1px solid var(--line)}#jobs .jb{overflow:auto;padding:10px 18px;font:12px/1.6 ui-monospace,Consolas,monospace;white-space:pre-wrap}#jobs.min .jb{display:none}
.l-tool{color:var(--progress)}.l-err{color:var(--blocked)}.l-result{color:var(--done);font-weight:600}.l-info{color:var(--muted)}
.live{width:9px;height:9px;border-radius:50%;display:inline-block;background:var(--waiting)}.live.run{background:var(--progress);animation:p 1s infinite}.live.ok{background:var(--done)}.live.fail{background:var(--blocked)}@keyframes p{50%{opacity:.3}}
#toasts{position:fixed;right:20px;top:20px;z-index:40;display:grid;gap:8px}.toast{background:var(--ink);color:var(--panel);padding:10px 14px;border-radius:10px;box-shadow:var(--shadow);font-size:13px;max-width:360px;animation:in .2s ease-out}@keyframes in{from{transform:translateY(-6px);opacity:0}}
.tabs{display:flex;gap:4px;margin-bottom:12px;background:var(--panel2);padding:4px;border-radius:10px;width:max-content}.tabs button{border:0;background:transparent;padding:6px 14px;border-radius:8px;cursor:pointer;font:inherit;color:var(--muted);font-weight:500}.tabs button.on{background:var(--panel);color:var(--ink);box-shadow:var(--shadow)}
.drop{border:2px dashed var(--line);border-radius:14px;padding:30px;text-align:center;transition:.15s;background:var(--panel2)}.drop.over{border-color:var(--accent);background:var(--accent2)}
.empty{text-align:center;padding:44px 24px}.empty h1{font-size:26px;margin-bottom:8px}.empty p{color:var(--muted);max-width:640px;margin:0 auto 18px}
.how{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-top:26px;text-align:left}.how div{background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:12px}.how b{display:block;font-size:13px}.how span{font-size:12px;color:var(--muted)}
.how i{font-style:normal;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--accent);color:#fff;font-size:11px;font-weight:800;margin-bottom:6px}
.diff{font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre;overflow:auto;background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:10px;max-height:60vh}
.diff .a{color:#15803d;background:rgba(34,197,94,.12)}.diff .d{color:#b91c1c;background:rgba(239,68,68,.12)}.diff .hh{color:#4f46e5}.diff .f{font-weight:700;color:var(--ink);border-top:1px solid var(--line);display:block;margin-top:6px;padding-top:4px}
.ctable td{padding:0 10px;height:30px;vertical-align:middle;white-space:nowrap}.ctable td.subj{white-space:normal}.ctable tr{cursor:pointer}.ctable tr:hover td{background:var(--panel)}
.ref{display:inline-block;font-size:11px;padding:0 7px;border-radius:6px;border:1px solid var(--line);margin-right:4px;background:var(--panel)}.ref.r{color:var(--muted)}.ref.h{border-color:var(--accent);color:var(--accent)}
@media(max-width:860px){.shell{grid-template-columns:1fr}.side{position:static;height:auto}#jobs{left:0}.hero{grid-template-columns:1fr}}
`;

// The client script is plain JS inside String.raw: no backticks and no dollar-brace sequences in it.
const CLIENT = String.raw`
const D0 = JSON.parse(document.getElementById('data').textContent);
let D = D0; const LIVE = D0.live;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const h = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cut = (s, n) => (s = String(s || '')).length > n ? s.slice(0, n - 1) + '…' : s;
let T = {};
const LABEL = {done:'Done',next:'Next up',ready:'Ready',in_progress:'In build',awaiting_you:'Waiting for you',waiting:'Waiting on dependencies',blocked:'Blocked',needs_human:'Needs a human',claimed_other:'Claimed by others'};
const SHORT = {done:'Done',next:'Next up',ready:'Ready',in_progress:'In build',awaiting_you:'Your review',waiting:'Waiting',blocked:'Blocked',needs_human:'Needs human',claimed_other:'Claimed'};
const CV = {done:'done',ready:'ready',next:'next',in_progress:'progress',awaiting_you:'you',waiting:'waiting',blocked:'blocked',needs_human:'human',claimed_other:'other'};
const COLOR = (s) => getComputedStyle(document.documentElement).getPropertyValue('--' + CV[s]).trim();
const st = (t) => t.isNext ? 'next' : t.status;
const chip = (s, text) => '<span class="chip s-' + s + '">' + h(text || LABEL[s]) + '</span>';

const I = {
  home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  doc:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h6"/>',
  arch:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="8.5" y="14" width="7" height="7" rx="1.5"/><path d="M6.5 10v2h11v-2M12 12v2"/>',
  stack:'<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  graph:'<circle cx="5" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="12" r="2.5"/><path d="M7.5 6h4a3 3 0 0 1 3 3v1.5M7.5 18h4a3 3 0 0 0 3-3v-1.5"/>',
  alert:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  board:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
  modules:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  git:'<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="9" r="2.5"/><path d="M6 7.5v9M18 11.5c0 4-6 3-12 5"/>',
  activity:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  team:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.3 5 2.6 5 5.8"/>',
  proto:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/><path d="M11 8.5l4 2.2-1.8.5-.9 1.8z"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', play:'<path d="M7 4l13 8-13 8z"/>', upload:'<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>',
  spark:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>'
};
const icon = (n, size) => '<svg viewBox="0 0 24 24"' + (size ? ' style="width:' + size + 'px;height:' + size + 'px;color:var(--accent)"' : '') + ' fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + I[n] + '</svg>';

const VIEWS = [
  ['sec', 'Project'], ['overview', 'Overview', 'home'], ['prd', 'PRD', 'doc'], ['prototype', 'Prototype', 'proto'], ['architecture', 'Architecture', 'arch'], ['stack', 'Tech stack', 'stack'], ['app', 'Run app', 'play'],
  ['sec', 'Delivery'], ['graph', 'Dependency graph', 'graph'], ['blockers', 'Blockers', 'alert'], ['board', 'Task board', 'board'], ['team', 'Team', 'team'], ['modules', 'Modules', 'modules'],
  ['sec', 'History'], ['git', 'Git history', 'git'], ['activity', 'Activity', 'activity']
];
const VIEW_IDS = VIEWS.filter((v) => v[0] !== 'sec').map((v) => v[0]);
const TITLES = {}; VIEWS.forEach((v) => { if (v[0] !== 'sec') TITLES[v[0]] = v[1]; });
let filter = null, query = '', selected = null, flowSel = null, compSel = null, memberF = null, SYNC = null;
let APP = null, appSeq = 0, appLogs = [], appStarted = null, appReload = false;
let G = D0.git || null, gitQuery = '';
let view = location.hash.slice(1) || localStorage.getItem('inch-view') || 'overview';
if (VIEW_IDS.indexOf(view) < 0) view = 'overview';
function go(v) { view = v; localStorage.setItem('inch-view', v); history.replaceState(null, '', '#' + v); render(); window.scrollTo(0, 0); }

// ---------- live API ----------
async function api(path, body) {
  const opts = { headers: { 'X-Inchstone-Token': LIVE.token } };
  if (body !== undefined) { opts.method = 'POST'; opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const r = await fetch(path, opts);
  const j = await r.json().catch(() => ({ error: 'Bad response' }));
  if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
  return j;
}
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#toasts').appendChild(t); setTimeout(() => t.remove(), 4500); }

// ---------- markdown (safe: escape first, then a small subset) ----------
function inline(s) {
  return s.replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 <span class="muted">($2)</span>');
}
const slugify = (s) => 'h-' + String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function md(src) {
  const lines = h(src || '').replace(/&lt;!--[\s\S]*?--&gt;/g, '').split(/\r?\n/);
  let out = '', i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\x60\x60\x60/.test(l)) { let b = ''; i++; while (i < lines.length && !/^\x60\x60\x60/.test(lines[i])) b += lines[i++] + '\n'; i++; out += '<pre>' + b + '</pre>'; continue; }
    const m = l.match(/^(#{1,4})\s+(.*)$/); if (m) { out += '<h' + m[1].length + ' id="' + slugify(m[2]) + '">' + inline(m[2]) + '</h' + m[1].length + '>'; i++; continue; }
    if (/^\s*\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
      out += '<table><tr>' + cells(rows[0]).map((c) => '<th>' + c + '</th>').join('') + '</tr>' + rows.slice(1).filter((r) => !/^\s*\|\s*:?-{2,}/.test(r)).map((r) => '<tr>' + cells(r).map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</table>';
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) { const ol = /^\s*\d+\./.test(l); out += ol ? '<ol>' : '<ul>'; while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) out += '<li>' + inline(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, '')) + '</li>'; out += ol ? '</ol>' : '</ul>'; continue; }
    if (!l.trim()) { i++; continue; }
    let p = ''; while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*([-*]|\d+\.)\s|\x60\x60\x60)/.test(lines[i])) p += lines[i++] + ' ';
    out += '<p>' + inline(p) + '</p>';
  }
  return '<div class="md">' + out + '</div>';
}

// ---------- modal ----------
function openModal(title, html, mount) { $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').classList.remove('hidden'); if (mount) mount($('#modalBody')); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modalBody').innerHTML = ''; }
$('#modalClose').onclick = closeModal;
$('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
async function viewFile(rel, title) {
  if (!LIVE) { window.open(rel, '_blank'); return; }
  openModal(title || rel, '<div class="muted">Loading…</div>');
  try { const j = await api('/api/file?path=' + encodeURIComponent(rel)); $('#modalBody').innerHTML = md(j.text); }
  catch (e) { $('#modalBody').innerHTML = '<div class="blk">' + h(e.message) + '</div>'; }
}

// ---------- team helpers ----------
const ROLES = ['lead', 'developer', 'frontend', 'backend', 'fullstack', 'qa', 'devops'];
const SKILLS = ['frontend', 'backend', 'fullstack', 'data', 'devops', 'qa', 'mobile', 'design'];
const TEAM = () => (D.team && D.team.members) || [];
const member = (id) => TEAM().find((m) => m.id === id);
function hue(id) { let n = 0; for (const c of String(id)) n = (n * 31 + c.charCodeAt(0)) % 360; return n; }
function avatar(id, sm) { const m = member(id); return '<span class="avatar' + (sm ? ' sm' : '') + '" style="background:hsl(' + hue(id) + ',55%,46%)" title="' + h(m ? m.name + ' (' + id + ')' : id) + '">' + h(String(id).slice(0, 2).toUpperCase()) + '</span>'; }
function syncPill() {
  if (!D.team || !D.team.exists) return '';
  if (!SYNC || SYNC.mode !== 'team') return '<span class="pill local" title="team.md exists but the team state is not shared yet"><i></i>Team · local only</span>';
  const bad = SYNC.ok === false;
  return '<span class="pill' + (bad ? ' bad' : '') + '" title="' + h(bad ? SYNC.reason : 'Shared on branch inchstone/state' + (SYNC.lastSync ? ' · last sync ' + SYNC.lastSync : '')) + '"><i></i>' + (bad ? 'Sync problem' : 'Team synced') + (SYNC.ahead ? ' · ↑' + SYNC.ahead : '') + (SYNC.behind ? ' · ↓' + SYNC.behind : '') + (SYNC.lastSync ? ' · ' + h(rel(SYNC.lastSync)) : '') + '</span>';
}

// ---------- shell ----------
function counts() { const c = {}; for (const t of D.tasks) c[st(t)] = (c[st(t)] || 0) + 1; return c; }
function sidebar() {
  const c = counts();
  const badge = { overview: (c.awaiting_you || 0) + (c.needs_human || 0) + (/PENDING_APPROVAL/.test(D.stack.status || '') ? 1 : 0), blockers: (c.blocked || 0) + (c.needs_human || 0), board: D.tasks.length, git: G && G.available && !G.empty ? (G.commits || []).length : 0, architecture: D.architecture.components.length, prototype: (D.prototype && D.prototype.screens.length) || 0, team: (D.team && D.team.members.filter((m) => m.status === 'ACTIVE').length) || 0 };
  let s = '<div class="brand"><div class="logo"><svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#0891b2"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#lg)"/><rect x="9" y="38" width="14" height="14" rx="4" fill="#fff" fill-opacity=".55"/><rect x="25" y="25" width="14" height="14" rx="4" fill="#fff" fill-opacity=".85"/><rect x="41" y="10" width="15" height="15" rx="4.5" fill="#22c55e"/><path d="M44.9 17.6l3 3 5.1-5.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div><b>Inchstone</b><span title="' + h(D.project) + '">' + h(D.prd.exists ? D.prd.title : D.project) + '</span></div></div><nav class="nav">';
  for (const v of VIEWS) {
    if (v[0] === 'sec') { s += '<div class="sec">' + h(v[1]) + '</div>'; continue; }
    const n = badge[v[0]]; const hot = v[0] === 'overview' && n > 0;
    s += '<a href="#' + v[0] + '" data-nav="' + v[0] + '" class="' + (view === v[0] ? 'on' : '') + '">' + icon(v[2]) + h(v[1]) + (n ? '<span class="cnt' + (hot ? ' hot' : '') + '">' + n + '</span>' : '') + '</a>';
  }
  s += '</nav><div class="side-foot"><div>Developer <b>' + h(D.dev) + '</b></div><div>' + (LIVE ? '<span class="live ok"></span> Live · mode ' + h(LIVE.mode || 'auto') : 'Read-only snapshot') + '</div><div>Updated ' + h(rel(D.generated)) + '</div></div>';
  $('#side').innerHTML = s;
  $$('[data-nav]').forEach((a) => a.onclick = (e) => { e.preventDefault(); go(a.dataset.nav); });
}
function topbar() {
  let a = '';
  if (LIVE) {
    a += '<button class="btn primary" data-act="newprd">' + icon('upload') + (D.prd.exists ? 'Add / replace PRD' : 'Add PRD') + '</button>';
    if (D.prd.exists && !D.hasPlan) a += '<button class="btn" data-act="plan">' + icon('play') + 'Plan it</button>';
    if (D.hasPlan) a += '<button class="btn" data-act="next">' + icon('play') + 'Prepare next proposal</button>';
    if (SYNC && SYNC.mode === 'team') a = syncPill() + '<button class="btn" data-act="tsync" title="Pull and push the shared team state">Sync</button>' + a;
    else a = syncPill() + a;
    if (APP && APP.status.running) a = '<a href="#app" data-nav-app="1" class="pill run" title="' + h(APP.status.command) + '"><i></i>App running</a>' + a;
  } else a += syncPill();
  if (!LIVE) a += '<label class="small muted"><input type="checkbox" id="auto"> auto-refresh</label>';
  const done = D.tasks.filter((t) => t.done).length, total = D.tasks.length;
  $('#topbar').innerHTML = '<div class="t"><span class="crumb">' + h(D.project) + (total ? ' · ' + done + '/' + total + ' tasks done' : '') + '</span><h1>' + h(TITLES[view]) + '</h1></div><div class="act">' + a + '</div>';
  bindActs($('#topbar'));
  $$('[data-nav-app]', $('#topbar')).forEach((x) => x.onclick = (e) => { e.preventDefault(); go('app'); });
  const auto = $('#auto');
  if (auto) { auto.checked = localStorage.getItem('inch-auto') === '1'; auto.onchange = () => { localStorage.setItem('inch-auto', auto.checked ? '1' : '0'); schedule(); }; }
  $('#banner').innerHTML = LIVE ? '' : '<div>Read-only snapshot. Run <code>/inchstone:board</code> in Claude Code for the live board, where you can add PRDs, review proposals and run tasks.</div>';
}
let timer; function schedule() { clearTimeout(timer); const a = $('#auto'); if (!LIVE && a && a.checked) timer = setTimeout(() => location.reload(), 15000); }

function visible(t) {
  if (filter && st(t) !== filter) return false;
  if (query && (t.id + ' ' + t.title + ' ' + t.module).toLowerCase().indexOf(query) < 0) return false;
  if (memberF === '_none' && (t.assignee || t.claimDev || t.done)) return false;
  if (memberF && memberF !== '_none' && t.assignee !== memberF && t.claimDev !== memberF) return false;
  return true;
}
const TASK_VIEWS = ['graph', 'blockers', 'board', 'modules', 'git'];
function render() {
  T = {}; D.tasks.forEach((t) => { T[t.id] = t; });
  sidebar(); topbar();
  let html = '';
  if (TASK_VIEWS.indexOf(view) >= 0 && view !== 'git' && D.hasPlan) {
    html += '<div class="toolbar"><input type="search" id="q" placeholder="Filter tasks by id, title or module" value="' + h(query) + '" style="min-width:300px">' + (filter ? '<button class="btn sm" id="clr">✕ ' + h(LABEL[filter]) + '</button>' : '') + (TEAM().length ? '<select id="mf" title="Show one member\'s tasks"><option value="">Everyone</option>' + TEAM().map((m) => '<option value="' + h(m.id) + '"' + (memberF === m.id ? ' selected' : '') + '>' + h(m.name) + (m.me ? ' (you)' : '') + '</option>').join('') + '<option value="_none"' + (memberF === '_none' ? ' selected' : '') + '>Unassigned</option></select>' : '') + '<span class="legend small">' + Object.keys(LABEL).map((k) => '<a href="#" data-f="' + k + '">' + chip(k) + '</a>').join('') + '</span></div>';
  }
  html += TASK_VIEWS.indexOf(view) >= 0 ? '<div class="layout"><div id="view"></div><aside class="card" id="detail"></aside></div>' : '<div id="view"></div>';
  $('#app').innerHTML = html;
  const q = $('#q'); if (q) q.oninput = () => { query = q.value.toLowerCase(); drawView(); };
  const mf = $('#mf'); if (mf) mf.onchange = () => { memberF = mf.value || null; drawView(); };
  if ($('#clr')) $('#clr').onclick = () => { filter = null; render(); };
  $$('[data-f]').forEach((el) => el.onclick = (e) => { e.preventDefault(); filter = filter === el.dataset.f ? null : el.dataset.f; render(); });
  drawView(); detail();
}
const DRAW = { app: appView, team: teamView, overview: overview, prd: prdView, prototype: protoView, architecture: archPage, stack: stackPage, graph: graph, blockers: blockers, board: board, modules: modules, git: gitView, activity: activity };
function drawView() {
  const v = $('#view');
  const needPlan = ['graph', 'blockers', 'board', 'modules'].indexOf(view) >= 0 && !D.hasPlan;
  if (needPlan) v.innerHTML = emptyCard('No plan yet', D.prd.exists ? 'The PRD is loaded. Plan it to break it into modules and small tasks with dependencies.' : 'Add a PRD first; Inchstone plans it into modules and tasks.', D.prd.exists ? 'plan' : 'newprd');
  else DRAW[view](v);
  bindCommon(v);
}
function bindCommon(v) {
  $$('[data-sel]', v).forEach((el) => el.onclick = (e) => { e.preventDefault(); e.stopPropagation(); selected = el.dataset.sel; if (TASK_VIEWS.indexOf(view) < 0) go('graph'); else { detail(); trace(); } });
  $$('[data-go-view]', v).forEach((el) => el.onclick = (e) => { e.preventDefault(); go(el.dataset.goView); });
  $$('[data-file]', v).forEach((el) => el.onclick = (e) => { e.preventDefault(); viewFile(el.dataset.file, el.dataset.title || el.textContent); });
  $$('[data-comp]', v).forEach((g) => g.onclick = () => { if (view !== 'architecture') { compSel = g.dataset.comp; flowSel = null; go('architecture'); return; } compSel = compSel === g.dataset.comp ? null : g.dataset.comp; flowSel = null; drawView(); });
  bindActs(v);
}
function emptyCard(title, text, act) {
  const lbl = { newprd: 'Add a PRD', plan: 'Plan it', architect: 'Draft the architecture', prototype: 'Build the prototype' }[act];
  const cmd = { architect: '/inchstone:architect', prototype: '/inchstone:prototype' }[act] || '/inchstone:start &lt;PRD&gt;';
  return '<div class="card empty"><h1>' + h(title) + '</h1><p>' + h(text) + '</p>' + (LIVE && act ? '<button class="btn primary" data-act="' + act + '">' + icon(act === 'newprd' ? 'upload' : act === 'architect' ? 'spark' : act === 'prototype' ? 'proto' : 'play') + lbl + '</button>' : (act ? '<p class="small">Run <code>' + cmd + '</code>, or open the live board with <code>/inchstone:board</code>.</p>' : '')) + '</div>';
}

// ---------- overview ----------
function ring(pct) {
  const r = 40, c = 2 * Math.PI * r;
  return '<svg class="ring" viewBox="0 0 96 96"><circle cx="48" cy="48" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="48" cy="48" r="' + r + '" fill="none" stroke="var(--done)" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + (c * pct / 100) + ' ' + c + '" transform="rotate(-90 48 48)"/><text x="48" y="55" text-anchor="middle" font-size="20">' + pct + '%</text></svg>';
}
function head(title, link, label) { return '<div class="toolbar between" style="margin-bottom:10px"><h2 style="margin:0">' + title + '</h2>' + (link ? '<a href="#' + link + '" data-go-view="' + link + '" class="small">' + label + ' →</a>' : '') + '</div>'; }
function overview(v) {
  if (!D.prd.exists && !D.hasPlan) { v.innerHTML = welcome(); mountDrop(v); return; }
  const done = D.tasks.filter((t) => t.done).length, total = D.tasks.length, pct = total ? Math.round(100 * done / total) : 0;
  let s = '<div class="card hero">' + ring(pct) + '<div><div class="small muted">Product</div><h1>' + h(D.prd.exists ? D.prd.title : D.project) + '</h1><div class="small" style="margin-top:6px">'
    + (D.stack.status ? '<span class="badge ' + (/APPROVED|DETECTED/.test(D.stack.status) ? 'ok' : 'warn') + '">Stack ' + h(D.stack.status) + '</span>' : '<span class="badge">No stack yet</span>')
    + (D.architecture.exists ? '<span class="badge ' + (/PLANNED/.test(D.architecture.status) ? 'ok' : 'warn') + '">Architecture ' + h(D.architecture.status || 'DRAFT') + '</span>' : '<span class="badge">No architecture yet</span>')
    + (total ? '<span class="badge">' + D.modules.length + ' modules · ' + total + ' tasks</span>' : '<span class="badge">Not planned yet</span>') + '</div>'
    + (D.prd.excerpt ? '<p class="small muted" style="margin:8px 0 0">' + h(cut(D.prd.excerpt, 280)) + '</p>' : '') + '</div>'
    + '<div style="display:grid;gap:8px"><a class="btn" href="#prd" data-go-view="prd">' + icon('doc') + 'Read the PRD</a><a class="btn" href="#architecture" data-go-view="architecture">' + icon('arch') + 'Architecture</a></div></div>';
  const c = counts();
  const order = ['next', 'awaiting_you', 'needs_human', 'blocked', 'in_progress', 'ready', 'waiting', 'claimed_other', 'done'];
  if (total) s += '<div class="kpis">' + order.filter((k) => c[k]).map((k) => '<div class="kpi" style="--c:' + COLOR(k) + '" data-kpi="' + k + '"><span>' + h(LABEL[k]) + '</span><b>' + c[k] + '</b></div>').join('') + '</div>';
  s += attention();
  s += '<div class="card">' + head('Delivery pipeline') + stepper() + '<div class="small muted" style="margin-top:10px">Every step has its own reviewer subagent: it approves or sends feedback, at most 3 times, then a human decides.</div></div>';
  s += '<div class="grid2"><div class="card">' + head('Architecture', 'architecture', 'Open') + (D.architecture.components.length ? archSvg(true) : archEmpty()) + '</div>'
    + '<div class="card">' + head('Modules', D.modules.length ? 'modules' : '', 'Open') + (D.modules.length ? moduleList(true) : '<div class="muted small">Modules appear after planning.</div>') + '</div></div>';
  if (D.log.length) s += '<div class="card">' + head('Recent activity', 'activity', 'All activity') + logTable(D.log.slice(0, 6)) + '</div>';
  v.innerHTML = s;
  $$('[data-kpi]', v).forEach((el) => el.onclick = () => { filter = el.dataset.kpi; go('board'); });
}
function welcome() {
  return '<div class="card empty"><h1>Start with your PRD</h1><p>Drop a product requirements document here (Markdown, text, PDF or Word) or write one in the browser. Inchstone drafts the architecture, settles the technology stack, plans small tasks and walks each one through review, your approval, build, code review and push.</p>'
    + (LIVE ? '<div class="drop" id="bigDrop">' + icon('upload', 34) + '<div style="margin:8px 0 12px"><b>Drag and drop your PRD</b><div class="small muted">.md · .txt · .pdf · .docx, up to 10 MB</div></div><button class="btn primary" data-act="newprd">' + icon('plus') + 'Write or upload a PRD</button></div>'
      : '<p class="small">Run <code>/inchstone:start &lt;PRD&gt;</code>, or <code>/inchstone:board</code> for the live board.</p>')
    + '<div class="how">' + [['PRD', 'you add the requirements'], ['Architecture', 'architect + reviewer'], ['Stack', 'detected, or you approve'], ['Plan', 'modules and small tasks'], ['Proposal', 'per task, reviewed'], ['You approve', 'Approve & build'], ['Build', 'feature + code review'], ['Push', 'feature branch only']].map((x, i) => '<div><i>' + (i + 1) + '</i><b>' + x[0] + '</b><span>' + x[1] + '</span></div>').join('') + '</div></div>';
}
function mountDrop(v) {
  const d = $('#bigDrop', v); if (!d) return;
  d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over');
  d.ondrop = (e) => { e.preventDefault(); d.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) prdModal(f); };
}
function stepper() {
  const P = D.pipeline, A = D.architecture;
  const steps = [
    ['PRD', D.prd.exists ? 'done' : 'active', D.prd.exists ? D.prd.words + ' words' : 'add one'],
    ['Architecture', A.exists ? (/NEEDS_HUMAN/.test(A.review) ? 'human' : 'done') : (D.prd.exists ? 'active' : ''), A.exists ? A.components.length + ' components' : 'not drafted'],
    ['Stack', P.stack === 'done' ? 'done' : P.stack === 'waiting' ? 'wait' : '', P.stack === 'waiting' ? 'needs your choice' : (D.stack.type || '—')],
    ['Plan', P.plan === 'done' ? 'done' : P.plan === 'waiting' ? 'human' : '', D.tasks.length ? D.tasks.length + ' tasks' : '—'],
    ['Check', P.checks ? 'done' : '', P.checks + ' checked'],
    ['Proposal', P.proposals ? 'done' : '', P.proposals + ' written'],
    ['Your review', P.awaitingHuman ? 'wait' : (P.proposals ? 'done' : ''), P.awaitingHuman + ' waiting'],
    ['Build', P.inBuild ? 'active' : (P.done ? 'done' : ''), P.inBuild + ' in build'],
    ['Requirement check', P.reqCheck ? 'active' : (P.done ? 'done' : ''), P.reqCheck ? P.reqCheck + ' checking' : 'code vs requirements'],
    ['Code review', P.codeReview ? 'active' : (P.done ? 'done' : ''), P.codeReview ? P.codeReview + ' in review' : 'fixes re-reviewed only'],
    ['Tests', P.needsHuman ? 'human' : P.testing ? 'active' : (P.done ? 'done' : ''), P.needsHuman ? P.needsHuman + ' need you' : P.testing ? P.testing + ' running' : (P.openComments ? P.openComments + ' open comments' : 'full suite')],
    ['Pushed', P.pushed ? 'done' : '', P.pushed + '/' + P.done + ' done']
  ];
  return '<div class="stepper">' + steps.map((x, i) => '<div class="step ' + x[1] + '"><div class="dot">' + (x[1] === 'done' ? '✓' : i + 1) + '</div><b>' + x[0] + '</b><span>' + h(x[2]) + '</span></div>').join('') + '</div>';
}
function attention() {
  const plan = D.header['Plan review'] || '';
  const items = [];
  if (/PENDING_APPROVAL/.test(D.stack.status || '')) items.push(['', '<b>Choose the technology stack.</b> The options are ready.', '<a class="btn sm primary" href="#stack" data-go-view="stack">Choose</a>']);
  if (/NEEDS_HUMAN/.test(D.architecture.review || '')) items.push(['human', '<b>Architecture review needs you:</b> ' + h(cut(D.architecture.review, 160)), '<a class="btn sm" href="#architecture" data-go-view="architecture">Open</a>']);
  if (/NEEDS_HUMAN/.test(plan)) items.push(['human', '<b>Plan review needs you:</b> ' + h(cut(plan, 160)), LIVE ? '<button class="btn sm" data-act="next">Accept and continue</button>' : '<code>/inchstone:start</code>']);
  for (const t of D.tasks.filter((t) => t.status === 'awaiting_you')) items.push(['', '<b>' + h(t.proposalId) + '</b> · ' + h(t.title) + ' <span class="muted small">is waiting for your review</span>', '<a class="btn sm" href="#" data-file="' + h(t.proposalFile) + '" data-title="' + h(t.proposalId) + '">Read</a>' + (LIVE ? taskButtons(t, true) : ' <code>/inchstone:run ' + h(t.proposalId) + '</code>')]);
  for (const t of D.tasks.filter((t) => t.status === 'needs_human')) items.push(['human', '<b>' + h(t.id) + '</b> · ' + h(t.title) + ' <span class="muted small">' + h(t.notes || 'review rejected 3 times') + '</span>', '<a class="btn sm" href="#" data-sel="' + h(t.id) + '">Details</a>']);
  if (!items.length) return '';
  return '<div class="card">' + head('Needs your attention') + items.map((x) => '<div class="attn ' + x[0] + '"><div class="grow">' + x[1] + '</div><div class="toolbar">' + x[2] + '</div></div>').join('') + '</div>';
}

// ---------- PRD ----------
function prdView(v) {
  const p = D.prd;
  if (!p.exists) { v.innerHTML = welcome(); mountDrop(v); return; }
  const heads = []; (p.text || '').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/).forEach((l) => { const m = l.match(/^(#{2,3})\s+(.*)$/); if (m) heads.push([m[1].length, m[2]]); });
  let s = '<div class="card"><div class="toolbar between"><div><div class="small muted">Product requirements</div><h2 style="margin:2px 0 6px;font-size:18px">' + h(p.title) + '</h2><span class="badge">' + h(p.words) + ' words</span>' + (p.source ? '<span class="badge">source ' + h(p.source) + '</span>' : '') + '<span class="badge">' + heads.length + ' sections</span>' + (p.features && p.features.length ? '<span class="badge">' + p.features.length + ' features</span>' : '') + '</div>'
    + '<div class="toolbar">' + (LIVE ? '<button class="btn" data-act="newprd">' + icon('upload') + 'Add / replace</button><button class="btn" data-act="architect">' + icon('spark') + (D.architecture.exists ? 'Re-draft architecture' : 'Draft architecture') + '</button><button class="btn" data-act="prototype">' + icon('proto') + (D.prototype && D.prototype.hasHtml ? 'Rebuild prototype' : 'Build prototype') + '</button>' + (!D.hasPlan ? '<button class="btn primary" data-act="plan">' + icon('play') + 'Plan it</button>' : '') : '') + '</div></div>'
    + (p.features && p.features.length ? '<div style="margin-top:10px"><span class="small muted" style="margin-right:6px">Features</span>' + p.features.map((f) => '<span class="badge">' + h(cut(f, 60)) + '</span>').join('') + '</div>' : '') + '</div>';
  s += '<div class="prd"><nav class="card toc"><div class="small muted" style="padding:0 10px 6px">Contents</div>' + (heads.length ? heads.map((x) => '<a href="#" class="h' + x[0] + '" data-toc="' + slugify(h(x[1])) + '">' + h(x[1]) + '</a>').join('') : '<span class="small muted">No sections</span>') + '</nav><article class="card doc">' + md(p.text) + '</article></div>';
  v.innerHTML = s;
  $$('[data-toc]', v).forEach((a) => a.onclick = (e) => { e.preventDefault(); const t = document.getElementById(a.dataset.toc); if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 90, behavior: 'smooth' }); });
}

// ---------- prototype ----------
let protoDevice = 'desktop';
const protoSig = (d) => { const p = (d && d.prototype) || {}; return [p.updated, p.size, p.status, p.review, (p.feedback || []).length].join('|'); };
const protoUrl = (route, download) => '/prototype?p=' + encodeURIComponent(LIVE.proto) + (download ? '&download=1' : '') + (route ? (route.charAt(0) === '#' ? route : '#' + route) : '');
function protoView(v) {
  const p = D.prototype || { exists: false };
  if (!p.hasHtml) {
    v.innerHTML = emptyCard('No prototype yet', D.prd.exists ? 'Build a clickable demo from the PRD to show your client what they will get, before anything is planned or built. It has every main screen, sample data and working navigation, and no backend.' : 'Add a PRD first; Inchstone turns it into a clickable prototype you can demo to your client.', D.prd.exists ? 'prototype' : 'newprd');
    return;
  }
  const approved = p.status === 'APPROVED';
  const rv = p.review || 'PENDING';
  let s = '<div class="card"><div class="toolbar between"><div><div class="small muted">Clickable prototype · demo for your client</div><h2 style="margin:2px 0 6px;font-size:18px">' + h(D.prd.exists ? D.prd.title : D.project) + '</h2>'
    + '<span class="badge ' + (approved ? 'ok' : 'warn') + '">' + (approved ? '✓ Client approved' : 'Draft · waiting for the client') + '</span>'
    + '<span class="badge ' + (/^APPROVED/.test(rv) ? 'ok' : /NEEDS_HUMAN/.test(rv) ? 'bad' : '') + '" title="' + h(rv) + '">Review: ' + h(cut(rv, 40)) + '</span>'
    + '<span class="badge">' + p.screens.length + ' screens</span>' + (p.updated ? '<span class="badge">updated ' + h(rel(p.updated)) + '</span>' : '') + '</div><div class="toolbar">';
  if (LIVE) {
    s += '<button class="btn" data-act="prototype">' + icon('proto') + 'Rebuild</button><button class="btn" data-act="protofeedback">Client feedback</button>'
      + (approved ? '' : '<button class="btn primary" data-act="protoapprove">✓ Mark client-approved</button>')
      + '<a class="btn" href="' + h(protoUrl('', true)) + '" title="One self-contained HTML file you can email to the client">Download</a><a class="btn" target="_blank" rel="noopener" href="' + h(protoUrl('')) + '">Open full screen</a>';
  } else s += '<a class="btn primary" target="_blank" href="prototype/index.html">Open the prototype</a>';
  s += '</div></div>' + (p.overview ? '<p class="small" style="margin:10px 0 0">' + h(p.overview) + '</p>' : '')
    + (approved ? '<p class="small muted" style="margin:8px 0 0">The planner and proposer use this prototype as the agreed UI.</p>' : '') + '</div>';
  if (LIVE) {
    s += '<div class="card"><div class="toolbar between" style="margin-bottom:10px"><span class="seg" id="protoDev"><button data-dev="desktop" class="' + (protoDevice === 'desktop' ? 'on' : '') + '">Desktop</button><button data-dev="phone" class="' + (protoDevice === 'phone' ? 'on' : '') + '">Phone</button></span>'
      + (p.screens.length ? '<select id="protoJump"><option value="">Jump to a screen…</option>' + p.screens.map((x) => '<option value="' + h(x.route) + '">' + h(x.id + ' · ' + x.name) + '</option>').join('') + '</select>' : '') + '</div>'
      + '<div style="display:flex;justify-content:center"><iframe class="preview" id="protoFrame" title="Prototype" sandbox="allow-scripts allow-forms allow-modals" referrerpolicy="no-referrer" style="' + (protoDevice === 'phone' ? 'width:390px;height:780px' : '') + '" src="' + h(protoUrl('')) + '"></iframe></div></div>';
  } else s += '<div class="card small muted">The live board (<code>/inchstone:board</code>) shows the prototype here. In this snapshot, use <b>Open the prototype</b>.</div>';
  const flowName = (ids) => ids.map((id) => { const x = p.screens.find((y) => y.id === id); return x ? x.name : id; }).join(' → ');
  s += '<div class="grid2"><div class="card"><h2>Screens</h2>' + (p.screens.length ? '<table><tr><th>ID</th><th>Screen</th><th>PRD features</th><th>What to click</th></tr>' + p.screens.map((x) => '<tr><td>' + (LIVE ? '<a href="#" data-proto-go="' + h(x.route) + '">' + h(x.id) + '</a>' : h(x.id)) + '</td><td><b>' + h(x.name) + '</b><div class="small muted">' + h(x.route) + '</div></td><td class="small">' + h(x.features) + '</td><td class="small">' + h(x.notes) + '</td></tr>').join('') + '</table>' : '<div class="small muted">prototype.md lists no screens.</div>') + '</div>'
    + '<div class="card"><h2>Demo flows</h2>' + (p.flows.length ? p.flows.map((f) => '<div style="margin-bottom:10px"><b>' + h(f.name) + '</b><div class="small muted">' + h(flowName(f.steps)) + '</div></div>').join('') : '<div class="small muted">None listed.</div>')
    + (p.assumptions.length ? '<h3>Assumptions</h3><ul class="small">' + p.assumptions.map((x) => '<li>' + h(x) + '</li>').join('') + '</ul>' : '')
    + (p.notShown.length ? '<h3>Not shown in the demo</h3><ul class="small">' + p.notShown.map((x) => '<li>' + h(x) + '</li>').join('') + '</ul>' : '') + '</div></div>';
  if (p.feedback.length) s += '<div class="card"><h2>Client feedback</h2><table><tr><th>Date</th><th>From</th><th>Feedback</th><th>Status</th></tr>' + p.feedback.map((f) => '<tr><td class="small">' + h(f.date) + '</td><td class="small">' + h(f.from) + '</td><td>' + h(f.text) + '</td><td><span class="badge ' + (/APPLIED|APPROVED/.test(f.status) ? 'ok' : 'warn') + '">' + h(f.status || 'OPEN') + '</span></td></tr>').join('') + '</table></div>';
  s += '<div class="toolbar"><button class="btn sm" data-file="prototype/prototype.md" data-title="prototype.md">View prototype.md</button></div>';
  v.innerHTML = s;
  const frame = $('#protoFrame', v);
  const jump = (route) => { if (frame && route) frame.src = protoUrl(route); };
  $$('[data-dev]', v).forEach((b) => b.onclick = () => { protoDevice = b.dataset.dev; $$('[data-dev]', v).forEach((x) => x.classList.toggle('on', x === b)); if (frame) frame.style.cssText = protoDevice === 'phone' ? 'width:390px;height:780px' : ''; });
  const sel = $('#protoJump', v); if (sel) sel.onchange = () => { jump(sel.value); sel.value = ''; };
  $$('[data-proto-go]', v).forEach((a) => a.onclick = (e) => { e.preventDefault(); jump(a.dataset.protoGo); if (frame) frame.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
}
function protoApprove() {
  openModal('Mark the prototype client-approved', '<p class="small">Records that your client approved this prototype. From now on the planner and proposer treat its screens and flows as the agreed UI. It does not start planning; use <b>Plan it</b> or <b>Prepare next proposal</b> when you are ready.</p><label class="small">Note (optional), e.g. who approved and when</label><input type="text" id="note" style="width:100%"><div class="actions"><button class="btn primary" id="go">✓ Mark approved</button><button class="btn" id="cancel">Cancel</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal;
    $('#go', m).onclick = async () => {
      try { await api('/api/prototype', { op: 'approve', note: $('#note', m).value }); closeModal(); toast('Prototype marked client-approved'); refresh(); }
      catch (e) { $('#modalBody').insertAdjacentHTML('beforeend', '<div class="blk">' + h(e.message) + '</div>'); }
    };
  });
}

// ---------- architecture ----------
const LAYERS = ['Client / UI', 'API / Services', 'Data', 'External', 'Infrastructure'];
function layerCol(layer) {
  const l = (layer || '').toLowerCase();
  if (/client|front|ui|web|mobile/.test(l)) return 0;
  if (/api|back|server|service|worker|function|auth/.test(l)) return 1;
  if (/data|db|database|storage|cache|queue|search/.test(l)) return 2;
  if (/external|third|integration|provider/.test(l)) return 3;
  return 4;
}
function archEmpty() {
  return '<div class="muted small">' + (D.prd.exists ? 'No architecture yet. ' + (LIVE ? '<button class="btn sm" data-act="architect">Draft it from the PRD</button>' : 'Run <code>/inchstone:architect</code>.') : 'Add a PRD; the architect drafts the architecture from it.') + '</div>';
}
function archSvg(mini) {
  const a = D.architecture; const flow = !mini && flowSel != null ? a.flows[flowSel] : null; const csel = mini ? null : compSel;
  const used = [0, 1, 2, 3, 4].filter((i) => a.components.some((c) => layerCol(c.layer) === i));
  const W = mini ? 160 : 220, H = mini ? 54 : 92, GX = mini ? 44 : 80, GY = mini ? 12 : 22, TOP = 40, PAD = 14;
  const pos = {}; let maxRows = 1;
  used.forEach((col, ci) => { const cs = a.components.filter((c) => layerCol(c.layer) === col); maxRows = Math.max(maxRows, cs.length); cs.forEach((c, r) => { pos[c.id] = { x: PAD + ci * (W + GX), y: TOP + r * (H + GY), col: ci }; }); });
  const width = PAD * 2 + used.length * (W + GX) - GX, bottom = TOP + maxRows * (H + GY) + 18, height = bottom + 12;
  let s = '<div class="scroll" style="max-height:none;background:var(--panel)"><svg ' + (mini ? 'width="100%" viewBox="0 0 ' + width + ' ' + height + '"' : 'width="' + width + '" height="' + height + '"') + ' style="display:block"><defs><marker id="aa' + (mini ? 'm' : '') + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="var(--edge)"/></marker><marker id="ab' + (mini ? 'm' : '') + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="var(--accent)"/></marker></defs>';
  used.forEach((col, ci) => { const x = PAD + ci * (W + GX) - 8; s += '<rect x="' + x + '" y="8" width="' + (W + 16) + '" height="' + (bottom - 8) + '" rx="12" style="fill:var(--l' + col + ')" opacity=".07"/><text x="' + (x + 12) + '" y="28" class="laneLabel" style="fill:var(--l' + col + ')">' + h(LAYERS[col].toUpperCase()) + '</text>'; });
  const hotPairs = new Set(); if (flow) for (let i = 0; i < flow.path.length - 1; i++) hotPairs.add(flow.path[i] + '>' + flow.path[i + 1]);
  const selC = csel ? a.components.find((c) => c.id === csel) : null;
  const onPath = new Set(flow ? flow.path : selC ? [csel].concat(selC.talksTo, a.components.filter((c) => c.talksTo.indexOf(csel) >= 0).map((c) => c.id)) : []);
  const edges = [];
  for (const c of a.components) for (const t of c.talksTo) edges.push([c.id, t]);
  if (flow) for (let i = 0; i < flow.path.length - 1; i++) { const p = [flow.path[i], flow.path[i + 1]]; if (!edges.some((e) => (e[0] === p[0] && e[1] === p[1]))) edges.push(p); }
  for (const e of edges) {
    const p1 = pos[e[0]], p2 = pos[e[1]]; if (!p1 || !p2 || e[0] === e[1]) continue;
    const hot = hotPairs.has(e[0] + '>' + e[1]) || (csel && (e[0] === csel || e[1] === csel));
    let d;
    if (p2.col === p1.col) { const x = p1.x + W, y1 = p1.y + H / 2, y2 = p2.y + H / 2; d = 'M' + x + ',' + y1 + ' C' + (x + 40) + ',' + y1 + ' ' + (x + 40) + ',' + y2 + ' ' + (x + 2) + ',' + y2; }
    else {
      const fwd = p2.x > p1.x; const x1 = fwd ? p1.x + W : p1.x, x2 = fwd ? p2.x - 2 : p2.x + W + 2, y1 = p1.y + H / 2, y2 = p2.y + H / 2;
      if (Math.abs(p2.col - p1.col) > 1) { const yb = bottom - 4; d = 'M' + x1 + ',' + y1 + ' C' + (x1 + (fwd ? 40 : -40)) + ',' + yb + ' ' + (x2 + (fwd ? -40 : 40)) + ',' + yb + ' ' + x2 + ',' + y2; }
      else { const mx = (x1 + x2) / 2; d = 'M' + x1 + ',' + y1 + ' C' + mx + ',' + y1 + ' ' + mx + ',' + y2 + ' ' + x2 + ',' + y2; }
    }
    s += '<path class="edge' + (hot ? ' hot' : (onPath.size ? ' dim' : '')) + '" marker-end="url(#' + (hot ? 'ab' : 'aa') + (mini ? 'm' : '') + ')" d="' + d + '"/>';
  }
  for (const c of a.components) {
    const p = pos[c.id]; if (!p) continue; const col = layerCol(c.layer); const dim = onPath.size && !onPath.has(c.id);
    const nums = flow ? flow.path.map((x, i) => x === c.id ? i + 1 : 0).filter(Boolean) : [];
    s += '<g class="arch-comp comp' + (dim ? ' dim' : '') + '" data-comp="' + h(c.id) + '"><title>' + h(c.id + ' · ' + c.name + ' — ' + c.responsibility) + '</title>'
      + '<rect class="box" x="' + p.x + '" y="' + p.y + '" width="' + W + '" height="' + H + '" rx="12" style="stroke:var(--l' + col + ')' + (csel === c.id ? ';stroke-width:3' : '') + '"/>'
      + '<rect x="' + (p.x + 1) + '" y="' + p.y + '" width="' + (W - 2) + '" height="5" rx="2" style="fill:var(--l' + col + ')"/>'
      + '<text x="' + (p.x + 12) + '" y="' + (p.y + 25) + '" style="font-weight:700">' + h(cut(c.name, mini ? 18 : 24)) + '</text>'
      + '<text x="' + (p.x + W - 10) + '" y="' + (p.y + 25) + '" text-anchor="end" font-size="11" style="fill:var(--muted)">' + h(c.id) + '</text>'
      + '<text x="' + (p.x + 12) + '" y="' + (p.y + 42) + '" font-size="11" style="fill:var(--l' + col + ')">' + h(cut(c.tech, mini ? 24 : 34)) + '</text>'
      + (mini ? '' : '<text x="' + (p.x + 12) + '" y="' + (p.y + 61) + '" font-size="11" style="fill:var(--muted)">' + h(cut(c.responsibility, 36)) + '</text><text x="' + (p.x + 12) + '" y="' + (p.y + 79) + '" font-size="11" style="fill:var(--ink2)">' + h(cut(c.modules.length ? 'Modules: ' + c.modules.join(', ') : 'not planned yet', 36)) + '</text>')
      + (nums.length ? '<circle cx="' + (p.x + W - 2) + '" cy="' + (p.y + 2) + '" r="12" style="fill:var(--accent)"/><text x="' + (p.x + W - 2) + '" y="' + (p.y + 6) + '" text-anchor="middle" font-size="11" font-weight="800" style="fill:#fff">' + nums.join(',') + '</text>' : '')
      + '</g>';
  }
  return s + '</svg></div>';
}
function archPage(v) {
  const a = D.architecture;
  if (!a.exists || !a.components.length) { v.innerHTML = emptyCard('No architecture yet', D.prd.exists ? 'The architect drafts it from your PRD: components by layer, how they talk, data, integrations and key flows. A dedicated reviewer checks it.' : 'Add a PRD first; the architecture is drafted from it.', D.prd.exists ? 'architect' : 'newprd'); return; }
  const C = {}; a.components.forEach((c) => { C[c.id] = c; });
  const nm = (id) => C[id] ? C[id].name : id;
  let s = '<div class="card"><div class="toolbar between"><div><span class="badge ' + (/PLANNED/.test(a.status) ? 'ok' : 'warn') + '">' + h(a.status || 'DRAFT') + '</span><span class="badge ' + (/APPROVED|DETECTED/.test(a.basis) ? 'ok' : 'warn') + '">Stack basis: ' + h(a.basis || '—') + '</span><span class="badge ' + (/APPROVED/.test(a.review) ? 'ok' : /NEEDS_HUMAN/.test(a.review) ? 'bad' : '') + '">Review: ' + h(a.review || 'PENDING') + '</span>' + (a.updated ? '<span class="badge">Updated ' + h(rel(a.updated)) + '</span>' : '') + '<span class="badge">' + a.components.length + ' components · ' + a.entities.length + ' entities · ' + a.flows.length + ' flows</span></div>'
    + '<div class="toolbar"><button class="btn" data-file="architecture.md" data-title="architecture.md">View file</button>' + (LIVE ? '<button class="btn" data-act="architect">' + icon('spark') + 'Re-draft from PRD</button>' : '') + '</div></div>'
    + (a.overview ? '<p style="margin:12px 0 0;max-width:980px">' + h(a.overview) + '</p>' : '') + '</div>';
  s += '<div class="card"><div class="toolbar between" style="margin-bottom:10px"><h2 style="margin:0">System diagram</h2><span class="small muted">' + (flowSel != null ? 'Tracing <b>' + h(a.flows[flowSel].name) + '</b> · ' : compSel ? 'Showing what <b>' + h(nm(compSel)) + '</b> talks to · ' : 'Click a component, or pick a key flow below to trace it') + (flowSel != null || compSel ? '<a href="#" id="clrArch">clear</a>' : '') + '</span></div>' + archSvg(false) + '</div>';
  const comp = compSel && C[compSel];
  s += '<div class="grid2">';
  s += '<div class="card"><h2>Key flows</h2>' + (a.flows.length ? a.flows.map((f, i) => '<div class="flow' + (flowSel === i ? ' on' : '') + '" data-flow="' + i + '"><div style="min-width:150px"><b>' + h(f.name) + '</b>' + (f.notes ? '<div class="small muted">' + h(f.notes) + '</div>' : '') + '</div><span class="path">' + f.path.map((p) => '<span class="badge">' + h(nm(p)) + '</span>').join('<i>→</i>') + '</span></div>').join('') : '<div class="muted small">No flows listed.</div>') + '</div>';
  s += '<div class="card">' + (comp ? '<div class="toolbar between"><h2 style="margin:0">' + h(comp.id + ' · ' + comp.name) + '</h2><a href="#" id="clrComp" class="small">All components</a></div><div class="small" style="margin:8px 0"><span class="badge">' + h(comp.layer) + '</span><span class="badge">' + h(comp.tech) + '</span></div><p>' + h(comp.responsibility) + '</p>'
      + '<table><tr><td class="small muted">Talks to</td><td class="small">' + (comp.talksTo.map((x) => h(nm(x))).join(', ') || '—') + '</td></tr><tr><td class="small muted">Called by</td><td class="small">' + (a.components.filter((c) => c.talksTo.indexOf(comp.id) >= 0).map((c) => h(c.name)).join(', ') || '—') + '</td></tr>'
      + '<tr><td class="small muted">Owns data</td><td class="small">' + (a.entities.filter((e) => e.owner === comp.id).map((e) => h(e.name)).join(', ') || '—') + '</td></tr><tr><td class="small muted">Built in</td><td class="small">' + (comp.modules.map((m) => '<a href="#" data-mod="' + h(m) + '">' + h(m) + '</a>').join(', ') || 'not planned yet') + '</td></tr></table>'
    : '<h2>Components</h2><table><tr><th>ID</th><th>Component</th><th>Responsibility</th></tr>' + a.components.map((c) => '<tr data-comp="' + h(c.id) + '" style="cursor:pointer"><td>' + h(c.id) + '</td><td><b>' + h(c.name) + '</b><div class="small muted">' + h(c.layer) + ' · ' + h(c.tech) + '</div></td><td class="small">' + h(c.responsibility) + '</td></tr>').join('') + '</table>') + '</div>';
  s += '</div>';
  if (a.entities.length) s += '<div class="card"><h2>Data model</h2><div class="grid3">' + a.entities.map((e) => '<div class="ent"><h4><span>' + h(e.name) + '</span><span class="muted small">' + h(nm(e.owner)) + (e.modules.length ? ' · ' + h(e.modules.join(', ')) : '') + '</span></h4><ul>' + e.fields.split(/,\s*/).filter(Boolean).map((f) => '<li>' + h(f) + '</li>').join('') + '</ul></div>').join('') + '</div></div>';
  s += '<div class="grid2">';
  s += '<div class="card"><h2>Integrations</h2>' + (a.integrations.length ? '<table><tr><th>Service</th><th>Purpose</th><th>Used by</th></tr>' + a.integrations.map((e) => '<tr><td><b>' + h(e.name) + '</b></td><td class="small">' + h(e.purpose) + '</td><td class="small">' + h(e.usedBy) + '</td></tr>').join('') + '</table>' : '<div class="muted small">None.</div>') + '</div>';
  s += '<div class="card"><h2>Decisions &amp; risks</h2>' + (a.decisions.length ? '<ul style="margin:0;padding-left:18px">' + a.decisions.map((d) => '<li style="margin:6px 0">' + h(d) + '</li>').join('') + '</ul>' : '<div class="muted small">None recorded.</div>') + '</div>';
  s += '</div>';
  v.innerHTML = s;
  $$('[data-flow]', v).forEach((el) => el.onclick = () => { const i = Number(el.dataset.flow); flowSel = flowSel === i ? null : i; compSel = null; drawView(); });
  $$('[data-mod]', v).forEach((el) => el.onclick = (e) => { e.preventDefault(); query = el.dataset.mod.toLowerCase(); go('board'); });
  const clr = (e) => { e.preventDefault(); flowSel = null; compSel = null; drawView(); };
  if ($('#clrArch', v)) $('#clrArch', v).onclick = clr;
  if ($('#clrComp', v)) $('#clrComp', v).onclick = clr;
}

// ---------- stack ----------
function stackPage(v) {
  const k = D.stack;
  if (!k.exists) { v.innerHTML = emptyCard('No technology stack yet', 'Inchstone detects the stack from existing code, or recommends options for a new project for you to approve, when planning starts.', D.prd.exists ? 'plan' : 'newprd'); return; }
  let s = '<div class="card"><div class="toolbar between"><div><span class="badge ' + (/APPROVED|DETECTED/.test(k.status) ? 'ok' : 'warn') + '">' + h(k.status) + '</span>' + (k.type ? '<span class="badge">' + h(k.type) + ' project</span>' : '') + (k.decision ? '<span class="badge">Decision: ' + h(k.decision) + '</span>' : '') + (k.review ? '<span class="badge">Review: ' + h(k.review) + '</span>' : '') + '</div><button class="btn" data-file="stack.md" data-title="stack.md">View file</button></div></div>';
  if (/PENDING_APPROVAL/.test(k.status)) {
    s += '<div class="card"><h2>Choose your stack</h2><p class="small muted">The architecture uses Option A provisionally until you choose. Existing layers (if any) stay as they are.</p><div class="grid3">' + k.options.map((o) => '<div class="opt' + (o.letter === 'A' ? ' rec' : '') + '"><b>' + h(o.title) + '</b><table style="margin-top:8px">' + o.layers.map((l) => '<tr><td class="small muted">' + h(l.layer) + '</td><td class="small"><b>' + h(l.tech) + '</b> ' + h(l.version) + '</td></tr>').join('') + '</table><div class="small muted">' + h(o.notes) + '</div>'
      + (LIVE && o.letter ? '<div class="actions"><button class="btn ' + (o.letter === 'A' ? 'primary' : '') + '" data-act="stack" data-opt="' + h(o.letter) + '">Approve option ' + h(o.letter) + '</button></div>' : '') + '</div>').join('') + '</div>';
    s += LIVE ? '<h3>Or name your own</h3><div class="toolbar"><input type="text" id="stackCustom" style="flex:1" placeholder="e.g. Vue 3, Vite, Tailwind, Pinia, Laravel, MySQL"><button class="btn" data-act="stackcustom">Use my stack</button></div>' : '<p class="small">Run <code>/inchstone:start approve [B|C]</code> or <code>/inchstone:start stack: …</code>.</p>';
    s += '</div>';
  }
  if (k.layers.length) s += '<div class="card"><h2>' + (/PENDING/.test(k.status) ? 'Current / locked layers' : 'Stack') + '</h2><table><tr><th>Layer</th><th>Technology</th><th>Version</th><th>Lock</th><th>Evidence</th></tr>' + k.layers.map((l) => '<tr><td>' + h(l.layer) + '</td><td><b>' + h(l.tech) + '</b></td><td>' + h(l.version) + '</td><td><span class="badge">' + h(l.lock) + '</span></td><td class="small muted">' + h(l.evidence) + '</td></tr>').join('') + '</table></div>';
  if (k.conflicts) s += '<div class="card"><h2>PRD technology conflicts</h2>' + md(k.conflicts) + '</div>';
  if (k.compatibility) s += '<div class="card"><h2>Compatibility notes</h2>' + md(k.compatibility) + '</div>';
  v.innerHTML = s;
}

// ---------- task graph ----------
function graph(v) {
  const W = 196, H = 52, GX = 64, GY = 14, LANE_PAD = 34, LEFT = 156;
  const lanes = D.modules.map((m) => ({ m: m, cols: {} }));
  const pos = {}; let y = 10; let maxDepth = 0;
  for (const L of lanes) {
    for (const id of L.m.tasks) { const t = T[id]; (L.cols[t.depth] = L.cols[t.depth] || []).push(t); maxDepth = Math.max(maxDepth, t.depth); }
    const rows = Math.max.apply(null, [1].concat(Object.values(L.cols).map((a) => a.length)));
    L.y = y; L.h = Math.max(rows * (H + GY) + LANE_PAD, 70);
    for (const d in L.cols) L.cols[d].forEach((t, i) => { pos[t.id] = { x: LEFT + d * (W + GX), y: y + 24 + i * (H + GY) }; });
    y += L.h + 10;
  }
  const width = LEFT + (maxDepth + 1) * (W + GX), height = y + 10;
  let s = '<svg id="g" width="' + width + '" height="' + height + '"><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="var(--edge)"/></marker></defs>';
  for (const L of lanes) {
    const pct = L.m.total ? L.m.done / L.m.total : 0;
    s += '<rect class="lane" x="0" y="' + L.y + '" width="' + width + '" height="' + L.h + '" rx="12"/>';
    s += '<text class="laneLabel" x="14" y="' + (L.y + 22) + '">' + h(cut(L.m.id + ' · ' + L.m.name, 19)) + '</text>';
    s += '<text x="14" y="' + (L.y + 40) + '" font-size="11" style="fill:var(--muted)">' + L.m.done + '/' + L.m.total + ' · ' + h(L.m.status) + '</text>';
    s += '<rect x="14" y="' + (L.y + 48) + '" width="120" height="5" rx="2.5" style="fill:var(--line)"/><rect x="14" y="' + (L.y + 48) + '" width="' + (120 * pct) + '" height="5" rx="2.5" style="fill:var(--done)"/>';
  }
  for (const t of D.tasks) for (const d of t.deps) {
    const a = pos[d], b = pos[t.id]; if (!a || !b) continue;
    const x1 = a.x + W, y1 = a.y + H / 2, x2 = b.x - 2, y2 = b.y + H / 2, mx = (x1 + x2) / 2;
    s += '<path class="edge' + (T[d].done ? '' : ' open') + '" data-from="' + d + '" data-to="' + t.id + '" marker-end="url(#arr)" d="M' + x1 + ',' + y1 + ' C' + mx + ',' + y1 + ' ' + mx + ',' + y2 + ' ' + x2 + ',' + y2 + '"/>';
  }
  for (const t of D.tasks) {
    const p = pos[t.id]; if (!p) continue; const c = COLOR(st(t));
    s += '<g class="node' + (visible(t) ? '' : ' dim') + '" data-id="' + t.id + '"><title>' + h(t.id + ' — ' + t.title + ' (' + LABEL[st(t)] + ')') + '</title>'
      + '<rect x="' + p.x + '" y="' + p.y + '" width="' + W + '" height="' + H + '" rx="10" style="fill:var(--panel);stroke:' + (t.isNext ? c : 'var(--line)') + '" stroke-width="' + (t.isNext ? 2.5 : 1.2) + '"/>'
      + '<rect x="' + p.x + '" y="' + (p.y + 8) + '" width="4" height="' + (H - 16) + '" rx="2" fill="' + c + '"/>'
      + '<text x="' + (p.x + 14) + '" y="' + (p.y + 20) + '" font-weight="700">' + h(t.id) + (t.priority === 'URGENT' ? ' ⚡' : '') + (t.done ? ' ✓' : '') + '</text>'
      + '<text x="' + (p.x + W - 10) + '" y="' + (p.y + 20) + '" text-anchor="end" font-size="11" font-weight="600" style="fill:' + c + '">' + h(SHORT[st(t)]) + '</text>'
      + '<text x="' + (p.x + 14) + '" y="' + (p.y + 39) + '" style="fill:var(--ink2)">' + h(cut(t.title, t.assignee ? 22 : 27)) + '</text>'
      + (t.assignee ? '<text x="' + (p.x + W - 10) + '" y="' + (p.y + 39) + '" text-anchor="end" font-size="11" font-weight="700" style="fill:hsl(' + hue(t.assignee) + ',55%,46%)">@' + h(t.assignee) + '</text>' : '') + '</g>';
  }
  s += '</svg>';
  v.innerHTML = '<div class="card" style="padding:12px"><div class="small muted" style="margin:0 0 8px 4px">Arrows point from a dependency to the task that needs it · red dashed = not finished yet · click a task to trace its chain</div><div class="scroll">' + s + '</div></div>';
  $$('.node', v).forEach((n) => n.onclick = () => { selected = selected === n.dataset.id ? null : n.dataset.id; detail(); trace(); });
  trace();
}
function chain(id) {
  const up = new Set(), down = new Set();
  const goUp = (x) => T[x].deps.forEach((d) => { if (T[d] && !up.has(d)) { up.add(d); goUp(d); } });
  const goDown = (x) => T[x].dependents.forEach((d) => { if (T[d] && !down.has(d)) { down.add(d); goDown(d); } });
  goUp(id); goDown(id); return { up: up, down: down };
}
function trace() {
  const svg = $('#g'); if (!svg) return;
  if (!selected || !T[selected]) { $$('.node', svg).forEach((n) => n.classList.toggle('dim', !visible(T[n.dataset.id]))); $$('.edge', svg).forEach((e) => e.classList.remove('dim', 'hot')); return; }
  const c = chain(selected); const on = new Set([selected].concat(Array.from(c.up), Array.from(c.down)));
  $$('.node', svg).forEach((n) => n.classList.toggle('dim', !on.has(n.dataset.id)));
  $$('.edge', svg).forEach((e) => { const hot = on.has(e.dataset.from) && on.has(e.dataset.to); e.classList.toggle('hot', hot); e.classList.toggle('dim', !hot); });
}

// ---------- other views ----------
function blockers(v) {
  const open = D.tasks.filter((t) => !t.done && t.blockers.length && visible(t));
  const crit = D.tasks.filter((t) => !t.done && t.holdsUp > 0).sort((a, b) => b.holdsUp - a.holdsUp).slice(0, 8);
  let s = '<div class="card"><h2>Critical path — what holds up the most work</h2>';
  s += crit.length ? '<table><tr><th>Task</th><th>Status</th><th>Holds up</th><th>Its own blockers</th></tr>' + crit.map((t) => '<tr data-sel="' + t.id + '" style="cursor:pointer"><td><b>' + h(t.id) + '</b> ' + h(t.title) + '</td><td>' + chip(st(t)) + '</td><td><b>' + t.holdsUp + '</b> task' + (t.holdsUp === 1 ? '' : 's') + '</td><td class="small">' + (t.blockers.map((b) => h(b.text)).join('<br>') || '<span class="muted">none — can start</span>') + '</td></tr>').join('') + '</table>' : '<div class="muted">Nothing is holding up other tasks.</div>';
  s += '</div><div class="card"><h2>Blocked or waiting (' + open.length + ')</h2>';
  s += open.length ? open.map((t) => '<div class="mod"><a href="#" data-sel="' + t.id + '"><b>' + h(t.id) + '</b></a> ' + h(t.title) + ' ' + chip(st(t)) + (t.roots.length ? ' <span class="small muted">root cause: ' + t.roots.map(h).join(', ') + '</span>' : '') + (LIVE ? ' <button class="btn sm" data-act="askchat" data-id="' + h(t.id) + '">💬 Ask</button>' : '') + t.blockers.map((b) => '<div class="blk ' + b.kind + ' small">' + h(b.text) + '</div>').join('') + '</div>').join('') : '<div class="muted">No blockers.</div>';
  v.innerHTML = s + '</div>';
}
function board(v) {
  const cols = ['awaiting_you', 'next', 'ready', 'in_progress', 'needs_human', 'blocked', 'waiting', 'claimed_other', 'done'];
  v.innerHTML = '<div class="kanban">' + cols.map((c) => { const ts = D.tasks.filter((t) => st(t) === c && visible(t)); return ts.length ? '<div class="col"><h3>' + chip(c) + '<span class="small muted">' + ts.length + '</span></h3>' + ts.map((t) => '<div class="kcard" data-sel="' + t.id + '"><div class="toolbar between"><b>' + h(t.id) + '</b>' + (t.priority === 'URGENT' ? '<span class="badge bad">URGENT</span>' : '<span class="small muted">' + (t.size ? '<span class="badge">' + h(t.size) + '</span>' : '') + h(t.module) + '</span>') + '</div><div style="margin:4px 0">' + h(t.title) + '</div><div class="small muted">' + (t.assignee ? avatar(t.assignee, true) + ' ' : '') + (t.claimedBy && !t.done ? h(t.claimDev) + ' working · ' : '') + (t.blockers[0] ? h(cut(t.blockers[0].text, 70)) : '') + '</div></div>').join('') + '</div>' : ''; }).join('') + '</div>';
}
function moduleList(compact) {
  return D.modules.map((m) => { const pct = m.total ? Math.round(100 * m.done / m.total) : 0;
    return '<div class="mod"><div class="toolbar between"><b>' + h(m.id + ' · ' + m.name) + '</b><span class="small muted">' + m.done + '/' + m.total + ' · ' + h(m.status) + '</span></div><div class="bar" style="margin:6px 0"><i style="width:' + pct + '%"></i></div>'
      + (compact ? '' : '<div class="small muted">' + h(m.scope) + (m.dependsOn.length ? ' · depends on ' + m.dependsOn.map(h).join(', ') : '') + '</div><div style="margin-top:6px">' + m.tasks.map((id) => '<a href="#" data-sel="' + id + '" title="' + h(T[id].title) + '" style="margin:2px;display:inline-block">' + chip(st(T[id]), id) + '</a>').join('') + '</div>') + '</div>'; }).join('');
}
function modules(v) {
  v.innerHTML = '<div class="card">' + moduleList(false) + '</div>' + (D.assumptions.length ? '<div class="card"><h2>Assumptions &amp; open questions</h2><ul class="small" style="margin:0;padding-left:18px">' + D.assumptions.map((a) => '<li>' + h(a) + '</li>').join('') + '</ul></div>' : '');
}
function logTable(rows) {
  return '<table><tr><th>When</th><th>Actor</th><th>Event</th><th>Ref</th><th>Message</th></tr>' + rows.map((l) => '<tr><td class="small muted" title="' + h(l.ts) + '" style="white-space:nowrap">' + h(rel(l.ts)) + '</td><td class="small"><b>' + h(l.actor) + '</b></td><td><code>' + h(l.event) + '</code></td><td class="small">' + h(l.ref) + '</td><td class="small">' + h(l.msg) + '</td></tr>').join('') + '</table>';
}
function activity(v) { v.innerHTML = '<div class="card">' + (D.log.length ? logTable(D.log) : '<div class="muted">No activity yet.</div>') + '</div>'; }

// ---------- chat ----------
let CHAT = null, chatCtx = null, chatLive = null, chatES = null;
let chatMode = localStorage.getItem('inch-chat-mode') || 'ask';
function chatInit() {
  if (!LIVE) return;
  const fab = $('#chatFab'); fab.classList.remove('hidden'); fab.onclick = () => openChat();
  if (localStorage.getItem('inch-chat-open') === '1' || /[?&]chat=1(&|$)/.test(location.search)) openChat();
}
async function openChat(ctx, text) {
  localStorage.setItem('inch-chat-open', '1');
  $('#chatFab').classList.add('hidden');
  if (ctx) chatCtx = ctx;
  const box = $('#chat'); box.classList.remove('hidden');
  box.innerHTML = '<div class="ch"><b>💬 Chat</b><span class="small muted">about this project</span><span style="margin-left:auto"></span><button class="btn sm" id="chatNew" title="Start a new conversation">New</button><button class="icon-btn" id="chatClose" title="Close">✕</button></div>'
    + '<div class="msgs" id="chatMsgs"><div class="muted small">Loading…</div></div>'
    + '<div class="cin"><div class="toolbar between"><span class="seg" title="Ask: Claude only reads and explains. Fix: Claude may change files and run commands to fix it."><button data-m="ask">Ask (read-only)</button><button data-m="fix">Fix it</button></span><span id="chatCtx"></span></div>'
    + '<textarea id="chatIn" placeholder="Describe the issue, or ask what is blocking a task…  (Ctrl+Enter to send)"></textarea>'
    + '<div class="toolbar between"><span class="small muted" id="chatHint"></span><span class="toolbar"><button class="btn warn sm hidden" id="chatStop">Stop</button><button class="btn primary" id="chatSend">Send</button></span></div></div>';
  $('#chatClose').onclick = closeChat;
  $('#chatNew').onclick = newChat;
  $$('.seg button', box).forEach((b) => b.onclick = () => { chatMode = b.dataset.m; localStorage.setItem('inch-chat-mode', chatMode); drawMode(); });
  $('#chatSend').onclick = sendChat;
  $('#chatStop').onclick = async () => { if (chatLive) { try { await api('/api/jobs/' + chatLive.id + '/stop', {}); } catch (e) {} } };
  $('#chatIn').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendChat(); } };
  if (text) $('#chatIn').value = text;
  drawMode(); drawCtx();
  $('#chatIn').focus();
  await loadChat();
}
function closeChat() { localStorage.setItem('inch-chat-open', '0'); $('#chat').classList.add('hidden'); $('#chatFab').classList.remove('hidden'); }
function drawMode() {
  $$('#chat .seg button').forEach((b) => b.classList.toggle('on', b.dataset.m === chatMode));
  const hint = $('#chatHint'); if (hint) hint.textContent = chatMode === 'fix' ? 'Fix mode: Claude may edit files and run commands (never pushes to main).' : 'Ask mode: Claude reads and explains; nothing is changed.';
}
function drawCtx() { const el = $('#chatCtx'); if (!el) return; el.innerHTML = chatCtx ? '<span class="ctx" title="Sent with your next message">📎 ' + h(chatCtx.label) + ' <a id="ctxX">✕</a></span>' : ''; if (chatCtx) $('#ctxX').onclick = () => { chatCtx = null; drawCtx(); }; }
async function loadChat() {
  try { const r = await api('/api/chat'); CHAT = r; drawChat(); if (r.running && (!chatLive || chatLive.id !== r.running.id)) followChat(r.running); }
  catch (e) { $('#chatMsgs').innerHTML = '<div class="blk">' + h(e.message) + '</div>'; }
}
function bubble(m) {
  if (m.role === 'user') return '<div class="msg u">' + h(m.text) + '<div class="meta">' + (m.context ? '📎 ' + h(m.context) + ' · ' : '') + (m.mode === 'fix' ? 'Fix' : 'Ask') + ' · ' + h(rel(m.ts)) + '</div></div>';
  return '<div class="msg a' + (m.ok === false ? ' fail' : '') + '">' + md(m.text) + '<div class="meta">' + (m.tools ? m.tools + ' step' + (m.tools === 1 ? '' : 's') + ' · ' : '') + (m.usage ? fmtK(m.usage.input) + ' in / ' + fmtK(m.usage.output) + ' out · ' : '') + h(rel(m.ts)) + '</div></div>';
}
function fmtK(n) { return n >= 1000 ? Math.round(n / 1000) + 'k' : String(n || 0); }
function drawChat() {
  const el = $('#chatMsgs'); if (!el || !CHAT) return;
  let s = CHAT.messages.length ? CHAT.messages.map(bubble).join('') : '<div class="muted small" style="line-height:1.6"><b>Ask anything about this project.</b><br>For example:<br>• Why is M2-T02 blocked and how do I unblock it?<br>• The review left an open comment on M0-T04 — fix it.<br>• The app crashes on start — what is wrong?<br>• Team sync failed — what should I do?<br><br>Tip: use <b>Ask in chat</b> on a task, or on the app output, to send its details with your question.</div>';
  if (chatLive) s += '<div class="msg a" id="liveMsg"><div id="liveText"></div><div class="steps" id="liveSteps"></div><div class="typing"><i></i><i></i><i></i></div></div>';
  el.innerHTML = s;
  if (chatLive) { $('#liveText').innerHTML = md(chatLive.texts.join('\n\n')); $('#liveSteps').innerHTML = chatLive.steps.map((x) => '<div>' + h(x) + '</div>').join(''); }
  el.scrollTop = el.scrollHeight;
  const busy = !!chatLive; $('#chatSend').disabled = busy; $('#chatStop').classList.toggle('hidden', !busy);
}
function followChat(job) {
  chatLive = { id: job.id, texts: [], steps: [] };
  if (chatES) chatES.close();
  chatES = new EventSource('/api/jobs/' + job.id + '/events?t=' + encodeURIComponent(LIVE.token));
  chatES.onmessage = (m) => {
    const ev = JSON.parse(m.data);
    if (ev.kind === 'text') chatLive.texts.push(ev.text);
    else if (ev.kind === 'tool') chatLive.steps.push(ev.text);
    else if (ev.kind === 'error' || ev.kind === 'stderr') chatLive.steps.push(ev.text);
    if (ev.kind === 'end') { chatES.close(); chatES = null; chatLive = null; loadChat(); refresh(); return; }
    drawChat();
  };
  drawChat();
}
async function sendChat() {
  const inp = $('#chatIn'); const text = inp.value.trim(); if (!text || chatLive) return;
  $('#chatSend').disabled = true;
  try {
    const r = await api('/api/chat', { text: text, mode: chatMode, context: chatCtx ? chatCtx.text : '', contextLabel: chatCtx ? chatCtx.label : '' });
    inp.value = ''; chatCtx = null; drawCtx(); CHAT = r.chat; followChat(r.job);
  } catch (e) { toast(e.message); $('#chatSend').disabled = false; }
}
async function newChat() {
  if (chatLive) { toast('Wait for the current answer first.'); return; }
  try { CHAT = await api('/api/chat/new', {}); drawChat(); toast('New conversation'); } catch (e) { toast(e.message); }
}
function taskContext(t) {
  const L = ['Task ' + t.id + ' — ' + t.title, 'Module: ' + t.module + ' · State: ' + t.state + ' · Board status: ' + (LABEL[st(t)] || st(t)) + ' · Priority: ' + t.priority + (t.size ? ' · Size: ' + t.size : '')];
  if (t.assignee || t.claimedBy) L.push('Owner: ' + (t.assignee || '—') + (t.claimedBy ? ' · Claimed by: ' + t.claimedBy : ''));
  if (t.deps.length) L.push('Depends on: ' + t.deps.map((d) => d + (T[d] ? ' (' + T[d].state + ')' : '')).join(', '));
  if (t.blockers.length) L.push('Blockers:\n' + t.blockers.map((b) => '- ' + b.text).join('\n'));
  if (t.proposalId) L.push('Proposal: .inchstone/' + (t.proposalFile || ('proposals/' + t.proposalId + '.md')));
  if (t.check) L.push('Check report: .inchstone/checks/CHECK-' + t.id + '.md');
  if (t.review) {
    L.push('Build review: .inchstone/' + t.reviewFile + ' (stage ' + t.review.stage + ')');
    const open = t.review.comments.filter((c) => c.status === 'OPEN' || c.status === 'NOT_FIXED');
    if (open.length) L.push('Open review comments:\n' + open.map((c) => '- ' + c.id + ' [' + c.ref + '] ' + c.where + ': ' + c.comment).join('\n'));
  }
  if (t.notes) L.push('Notes: ' + t.notes);
  return { label: t.id, text: L.join('\n') };
}
function askTask(id) {
  const t = T[id]; if (!t) return;
  const q = t.status === 'blocked' || t.status === 'waiting' ? 'Why is ' + id + ' blocked, and how do I unblock it?' : t.status === 'needs_human' ? id + ' needs a human. What went wrong, and what should I decide or fix?' : t.review && t.review.counts.open ? 'How do I resolve the open review comments on ' + id + '?' : 'Help me with ' + id + '.';
  openChat(taskContext(t), q);
}
function askApp() {
  const tail = appLogs.slice(-60).map((l) => l.t).join('\n');
  const st = APP ? APP.status : {};
  openChat({ label: 'app output', text: 'The app (' + (APP ? APP.config.command : '?') + (APP && APP.config.cwd ? ' in ' + APP.config.cwd : '') + ') is ' + (st.state || 'unknown') + (st.exitCode != null ? ' (exit code ' + st.exitCode + ')' : '') + '. Last output lines:\n' + tail }, st.state === 'crashed' ? 'The app crashed. What is wrong and how do I fix it?' : 'Look at the app output. Is anything wrong?');
}

// ---------- run the project's app ----------
const APP_STATE = { stopped: ['waiting', 'Stopped'], starting: ['in_progress', 'Starting…'], running: ['done', 'Running'], exited: ['waiting', 'Exited'], crashed: ['blocked', 'Crashed'] };
function appView(v) {
  if (!LIVE) { v.innerHTML = '<div class="card empty"><h1>Run your app</h1><p>Start your project (for example its dev server) and see each new feature right after it is built.</p><p class="small">This needs the live board: run <code>/inchstone:board</code> in Claude Code.</p></div>'; return; }
  if (!APP) { v.innerHTML = '<div class="card muted">Loading…</div>'; pollApp(); return; }
  const c = APP.config, sug = APP.suggestions || [];
  v.innerHTML = '<div class="card"><div class="toolbar between"><div><h2 style="margin:0">Your app</h2><div class="small muted" id="appCmd"></div></div><div class="toolbar"><span id="appState"></span><span id="appBtns" class="toolbar"></span></div></div>'
    + '<details' + (c.command ? '' : ' open') + ' style="margin-top:10px"><summary class="small"><b>How to run it</b></summary>'
    + (sug.length ? '<div class="form-row"><label class="small">Detected</label><select id="aSug"><option value="">Pick a detected command…</option>' + sug.map((x) => '<option value="' + h(x.command) + '">' + h(x.label) + '</option>').join('') + '</select></div>' : '<div class="small muted" style="margin:8px 0">No start command detected; type the one you use.</div>')
    + '<div class="form-row"><label class="small">Command</label><input type="text" id="aCmd" placeholder="e.g. npm run dev" value="' + h(c.command) + '"></div>'
    + '<div class="form-row"><label class="small">Folder</label><input type="text" id="aCwd" placeholder="project root; or a sub-folder like apps/web" value="' + h(c.cwd) + '"></div>'
    + '<div class="form-row"><label class="small">Address</label><input type="text" id="aUrl" placeholder="found in the output; or e.g. localhost:3000" value="' + h(c.url) + '"></div>'
    + '<div class="form-row"><span></span><label class="small"><input type="checkbox" id="aRestart"' + (c.restartAfterBuild ? ' checked' : '') + '> Restart the app after each build, so a reload shows the new feature</label></div>'
    + '<div class="actions"><button class="btn" data-act="appsave">Save</button><span class="small muted">The command runs on this computer only, in your project folder. A command saved by a teammate asks for your approval first.</span></div></details></div>'
    + '<div class="card"><div class="toolbar between"><h2 style="margin:0">Preview</h2><div class="toolbar"><code class="small" id="appUrl"></code><button class="btn sm" data-act="appreload">↻ Reload</button><a class="btn sm" id="appOpen" target="_blank" rel="noopener">Open in new tab</a></div></div><div id="appPrev" style="margin-top:10px"></div><div class="small muted" style="margin-top:6px">If the page stays blank, the app may refuse to be shown inside another page; use <b>Open in new tab</b>.</div></div>'
    + '<div class="card"><div class="toolbar between"><h2 style="margin:0">Output</h2><span class="toolbar"><button class="btn sm" data-act="askapp">💬 Ask in chat</button><button class="btn sm" id="appClear">Clear</button></span></div><div class="console" id="appLog" style="margin-top:10px"></div></div>';
  const sel = $('#aSug', v); if (sel) sel.onchange = () => { if (sel.value) $('#aCmd', v).value = sel.value; };
  $('#appClear', v).onclick = () => { appLogs = []; drawLogs(); };
  updateApp(true);
}
function appButtons() {
  const st = APP.status, on = st.running;
  if (!APP.config.command) return '';
  return on ? '<button class="btn" data-act="apprestart">↻ Restart</button><button class="btn warn" data-act="appstop">■ Stop</button>'
    : '<button class="btn primary" data-act="appstart">' + icon('play') + 'Start app</button>';
}
function drawLogs() {
  const el = $('#appLog'); if (!el) return;
  const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  el.innerHTML = appLogs.length ? appLogs.map((l) => '<div' + (l.s === 'err' ? ' class="e"' : l.s === 'info' ? ' class="i"' : '') + '>' + h(l.t) + '</div>').join('') : '<span class="i">No output yet.</span>';
  if (atEnd) el.scrollTop = el.scrollHeight;
}
function reloadFrame() { const f = $('#appFrame'); if (f) f.src = f.dataset.url; }
function updateApp(full) {
  if (!APP || view !== 'app' || !$('#appState')) return;
  const st = APP.status, s = APP_STATE[st.state] || APP_STATE.stopped, url = st.running ? st.url : (APP.config.url || st.url);
  $('#appCmd').innerHTML = APP.config.command ? '<code>' + h(APP.config.command) + '</code>' + (APP.config.cwd ? ' in <code>' + h(APP.config.cwd) + '</code>' : '') + (st.startedAt && st.running ? ' · started ' + h(rel(st.startedAt)) : '') + (st.state === 'crashed' ? ' · exit code ' + h(st.exitCode) : '') : 'Not set up yet: pick or type the command that starts your app.';
  $('#appState').innerHTML = chip(s[0], s[1]);
  $('#appBtns').innerHTML = appButtons(); bindActs($('#appBtns'));
  $('#appUrl').textContent = url || '';
  const open = $('#appOpen'); if (url) { open.href = url; open.classList.remove('hidden'); } else open.classList.add('hidden');
  const prev = $('#appPrev'), frame = $('#appFrame');
  if (st.running && url) { if (!frame || frame.dataset.url !== url) prev.innerHTML = '<iframe class="preview" id="appFrame" data-url="' + h(url) + '" src="' + h(url) + '"></iframe>'; }
  else if (full || frame) prev.innerHTML = '<div class="preview-empty">' + icon('play', 30) + '<div>' + (st.running ? 'Waiting for the app to print its address… (or set the address above)' : APP.config.command ? 'Start the app to see it here.' : 'Set the command that starts your app above.') + '</div></div>';
  drawLogs();
}
let appBusy = false;
async function pollApp() {
  if (!LIVE || document.hidden || appBusy) return;
  appBusy = true;
  try {
    const r = await api('/api/app?since=' + appSeq);
    const wasRunning = APP && APP.status.running, first = !APP;
    if (r.status.seq < appSeq) { appLogs = []; appSeq = 0; } // the board server was restarted
    appLogs = appLogs.concat(r.status.logs.filter((l) => l.n > appSeq)).slice(-1000); appSeq = r.status.seq;
    APP = r;
    if (r.status.startedAt !== appStarted) { if (appStarted) appReload = true; appStarted = r.status.startedAt; }
    if (appReload && r.status.state === 'running') { appReload = false; setTimeout(reloadFrame, 1200); }
    if (first && view === 'app') drawView(); else updateApp(false);
    if (!!wasRunning !== r.status.running) topbar();
  } catch (e) {} finally { appBusy = false; }
}
async function appCall(body, msg) {
  try { APP = await api('/api/app', body); closeModal(); if (msg) toast(msg); await pollApp(); updateApp(true); topbar(); return true; }
  catch (e) {
    if (/Approve this command/.test(e.message)) { approveAppModal(body); return false; }
    toast(e.message); return false;
  }
}
function approveAppModal(body) {
  openModal('Run this command?', '<p>This command was saved by someone else (for example a teammate through the shared team state). It will run on <b>this computer</b> in your project folder:</p><pre class="console" style="height:auto">' + h(APP.config.command) + (APP.config.cwd ? '\n(in ' + h(APP.config.cwd) + ')' : '') + '</pre><p class="small muted">Run it only if you recognise it.</p><div class="actions"><button class="btn primary" id="go">Approve and run</button><button class="btn" id="cancel">Cancel</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal; $('#go', m).onclick = () => appCall(Object.assign({}, body, { approve: true }), 'App starting');
  });
}
function appAct(a) {
  if (a === 'appsave') return appCall({ op: 'save', command: $('#aCmd').value, cwd: $('#aCwd').value, url: $('#aUrl').value, restartAfterBuild: $('#aRestart').checked }, 'Saved');
  if (a === 'appstart') return appCall({ op: 'start' }, 'App starting');
  if (a === 'apprestart') return appCall({ op: 'restart' }, 'App restarting');
  if (a === 'appstop') return appCall({ op: 'stop' }, 'App stopped');
  if (a === 'appreload') return reloadFrame();
}

// ---------- team ----------
function teamView(v) {
  const ms = TEAM();
  if (!ms.length) {
    v.innerHTML = '<div class="card empty"><h1>Work as a team</h1><p>Add 2–4 members. Inchstone splits the tasks between them by size, skills and dependencies, each member claims and builds their own tasks on their own branches and pushes them, and everyone sees the same board.</p>'
      + (LIVE ? '<button class="btn primary" data-act="addmember">' + icon('plus') + 'Add a member</button>' : '<p class="small">Run <code>/inchstone:team add</code> in Claude Code.</p>') + '</div>';
    return;
  }
  const active = ms.filter((m) => m.status === 'ACTIVE'), un = (D.team.unassigned || []).filter((id) => T[id]);
  const maxLoad = Math.max.apply(null, [1].concat(active.map((m) => m.load / (m.capacity || 1))));
  let s = '<div class="card"><div class="toolbar between"><div><h2 style="margin:0">Team</h2><div class="small muted">' + active.length + ' active member' + (active.length === 1 ? '' : 's') + ' · ' + un.length + ' open task' + (un.length === 1 ? '' : 's') + ' unassigned · ' + (SYNC && SYNC.mode === 'team' ? 'shared on <code>inchstone/state</code>' : 'not shared yet') + '</div></div>'
    + (LIVE ? '<div class="toolbar"><button class="btn" data-act="addmember">' + icon('plus') + 'Add member</button>' + (D.hasPlan ? '<button class="btn primary" data-act="assign">Auto-assign</button><button class="btn" data-act="rebalance">Rebalance</button>' : '') + (SYNC && SYNC.mode === 'team' ? '<button class="btn" data-act="tsync">Sync now</button>' : '<button class="btn" data-act="share">Share with the team</button>') + '</div>' : '<code class="small">/inchstone:team</code>') + '</div></div>';
  s += '<div class="grid3">' + ms.map((m) => {
    const pct = Math.round(100 * (m.load / (m.capacity || 1)) / maxLoad);
    const chips = (ids) => ids.length ? ids.map((id) => '<a href="#" data-sel="' + id + '" title="' + h(T[id] ? T[id].title : id) + '" style="margin:2px;display:inline-block">' + chip(T[id] ? st(T[id]) : 'waiting', id) + '</a>').join('') : '<span class="muted">—</span>';
    return '<div class="card member' + (m.status === 'ACTIVE' ? '' : ' off') + '"><div class="who">' + avatar(m.id) + '<div><b>' + h(m.name) + '</b>' + (m.me ? '<span class="me">YOU</span>' : '') + '<div class="small muted">' + h(m.role) + ' · id <code>' + h(m.id) + '</code>' + (m.status === 'ACTIVE' ? '' : ' · inactive') + '</div></div></div>'
      + '<div>' + (m.skills.length ? m.skills.map((k) => '<span class="badge">' + h(k) + '</span>').join('') : '<span class="small muted">no skills set</span>') + '</div>'
      + '<div class="small"><div class="toolbar between"><span>Workload <b>' + m.load + '</b> pts · capacity ' + m.capacity + '</span><span class="muted">' + m.done + ' done</span></div><div class="bar" style="margin-top:4px"><i style="width:' + pct + '%"></i></div></div>'
      + '<div class="small"><b>Working on</b><div>' + chips(m.working) + '</div></div>'
      + '<div class="small"><b>Assigned (' + m.assigned.length + ')</b><div>' + chips(m.assigned) + '</div></div>'
      + (LIVE && m.status === 'ACTIVE' ? '<div class="actions"><button class="btn sm warn" data-act="rmmember" data-id="' + h(m.id) + '" data-name="' + h(m.name) + '">Remove</button></div>' : '') + '</div>';
  }).join('') + '</div>';
  if (D.hasPlan) s += '<div class="card"><h2>Unassigned (' + un.length + ')</h2>' + (un.length ? un.map((id) => '<a href="#" data-sel="' + id + '" title="' + h(T[id].title) + '" style="margin:2px;display:inline-block">' + chip(st(T[id]), id) + '</a>').join('') + (LIVE ? '<div class="small muted" style="margin-top:8px">Use <b>Auto-assign</b> to split them, or pick a member in a task\'s details.</div>' : '') : '<div class="muted small">Every open task has an owner.</div>') + '</div>';
  v.innerHTML = s;
}
function assigneeRow(t) {
  if (!TEAM().length) return '';
  const locked = t.done || !!t.claimedBy;
  let s = '<h3>Owner</h3><div class="small">' + (t.assignee ? avatar(t.assignee, true) + ' <b>' + h((member(t.assignee) || {}).name || t.assignee) + '</b>' : '<span class="muted">Unassigned</span>') + (t.claimedBy && !t.done ? ' · <span class="muted">' + h(t.claimDev) + ' is working on it</span>' : '') + '</div>';
  if (LIVE && !locked) s += '<div class="toolbar" style="margin-top:6px"><select id="give"><option value="">Unassigned</option>' + TEAM().filter((m) => m.status === 'ACTIVE').map((m) => '<option value="' + h(m.id) + '"' + (t.assignee === m.id ? ' selected' : '') + '>' + h(m.name) + '</option>').join('') + '</select><button class="btn sm" data-act="give" data-id="' + h(t.id) + '">Reassign</button></div>';
  return s;
}
async function teamCall(body, ok) {
  try {
    const r = await api('/api/team', body);
    if (r.sync) SYNC = r.sync;
    if (r.sync && r.sync.ok === false) toast('Saved locally; team sync failed: ' + r.sync.reason); else if (ok) toast(ok(r));
    closeModal(); lastJson = ''; await refresh(); if (!LIVE) render();
    return r;
  } catch (e) { toast(e.message); return null; }
}
function addMemberModal() {
  openModal('Add a team member', '<p class="small">Each member works in their own clone. Their <b>Git name</b> must match <code>git config user.name</code> on their computer, so Inchstone knows who is who.</p>'
    + '<div class="form-row"><label class="small">Name</label><input type="text" id="mName" placeholder="e.g. Sam Lee"></div>'
    + '<div class="form-row"><label class="small">Git name</label><input type="text" id="mGit" placeholder="same as Name if empty"></div>'
    + '<div class="form-row"><label class="small">Role</label><select id="mRole">' + ROLES.map((r) => '<option' + (r === 'developer' ? ' selected' : '') + '>' + r + '</option>').join('') + '</select></div>'
    + '<div class="form-row"><label class="small">Skills</label><div class="skills small">' + SKILLS.map((k) => '<label><input type="checkbox" value="' + k + '">' + k + '</label>').join('') + '</div></div>'
    + '<div class="form-row"><label class="small">Capacity</label><select id="mCap">' + [1, 2, 3, 4, 5].map((n) => '<option' + (n === 2 ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>'
    + '<div class="actions"><button class="btn primary" id="go">' + icon('plus') + 'Add member</button><button class="btn" id="cancel">Cancel</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal; $('#mName', m).focus();
    $('#go', m).onclick = () => {
      const name = $('#mName', m).value.trim(); if (!name) { $('#mName', m).focus(); return; }
      teamCall({ op: 'add', name: name, gitName: $('#mGit', m).value.trim() || name, role: $('#mRole', m).value, skills: $$('.skills input:checked', m).map((c) => c.value), capacity: Number($('#mCap', m).value) }, (r) => 'Added ' + r.member.name + ' (' + r.member.id + ')');
    };
  });
}
async function assignModal(rebalance) {
  let r; try { r = await api('/api/team', { op: 'assign', rebalance: rebalance, dryRun: true }); } catch (e) { toast(e.message); return; }
  const rows = r.changes.map((c) => '<tr><td><b>' + h(c.task) + '</b> ' + h(T[c.task] ? T[c.task].title : '') + '</td><td>' + (c.from ? avatar(c.from, true) + ' ' + h(c.from) : '<span class="muted">—</span>') + '</td><td>' + avatar(c.to, true) + ' <b>' + h(c.to) + '</b></td></tr>').join('');
  openModal(rebalance ? 'Rebalance the team' : 'Auto-assign tasks', '<p class="small">' + (rebalance ? 'Moves tasks nobody has started so the workload matches each member\'s capacity.' : 'Gives every unassigned open task an owner.') + ' It balances by task size and capacity, keeps a task with the member who owns its dependency, and prefers matching skills. Tasks being worked on never move.</p>'
    + (r.changes.length ? '<table><tr><th>Task</th><th>From</th><th>To</th></tr>' + rows + '</table><p class="small muted">Workload after: ' + Object.keys(r.load).map((k) => h(k) + ' ' + r.load[k] + ' pts').join(' · ') + '</p>' : '<p><b>Nothing to change.</b></p>')
    + '<div class="actions">' + (r.changes.length ? '<button class="btn primary" id="go">Apply ' + r.changes.length + ' change' + (r.changes.length === 1 ? '' : 's') + '</button>' : '') + '<button class="btn" id="cancel">Close</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal;
    if ($('#go', m)) $('#go', m).onclick = () => teamCall({ op: 'assign', rebalance: rebalance }, (x) => 'Assigned ' + x.changes.length + ' task' + (x.changes.length === 1 ? '' : 's'));
  });
}
function teamAct(a, ds) {
  if (a === 'addmember') return addMemberModal();
  if (a === 'assign') return assignModal(false);
  if (a === 'rebalance') return assignModal(true);
  if (a === 'give') { const sel = $('#give'); return teamCall({ op: 'give', task: ds.id, member: sel ? sel.value : '' }, () => ds.id + (sel && sel.value ? ' → ' + sel.value : ' unassigned')); }
  if (a === 'tsync') return teamCall({ op: 'sync' }, (r) => r.ok === false ? r.reason : 'Team state synced');
  if (a === 'rmmember') return openModal('Remove ' + ds.name, '<p>' + h(ds.name) + ' is marked inactive (kept in the history). Their tasks that nobody has started become unassigned; tasks they are working on stay with them until released.</p><div class="actions"><button class="btn warn" id="go">Remove</button><button class="btn" id="cancel">Cancel</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal; $('#go', m).onclick = () => teamCall({ op: 'remove', id: ds.id }, (r) => 'Removed; unassigned ' + (r.released.length || 'no') + ' task' + (r.released.length === 1 ? '' : 's'));
  });
  if (a === 'share') return openModal('Share Inchstone with your team', '<p>This pushes the plan, proposals, reviews, team list and activity log (<code>.inchstone/</code>) to the branch <code>inchstone/state</code> on your <code>origin</code> remote, so teammates can join with <code>/inchstone:team join</code>. Your code branches are not touched and nothing goes to <code>main</code>.</p><p class="small muted">If the team already shares state there, your local copy is kept in <code>.inchstone.backup-&lt;time&gt;/</code> and the team\'s state is used.</p><div class="actions"><button class="btn primary" id="go">Share</button><button class="btn" id="cancel">Cancel</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal; $('#go', m).onclick = () => teamCall({ op: 'share', adopt: true }, (r) => r.created ? 'Shared on inchstone/state' : 'Joined the team state');
  });
}

// ---------- detail + actions ----------
function taskButtons(t, compact) {
  if (!LIVE) return '';
  const b = [], sm = compact ? ' sm' : '';
  if (t.status === 'awaiting_you') { b.push('<button class="btn primary' + sm + '" data-act="run" data-id="' + h(t.proposalId) + '">' + icon('play') + 'Approve &amp; build</button>'); b.push('<button class="btn' + sm + '" data-act="revise" data-id="' + h(t.proposalId) + '">Request changes</button>'); b.push('<button class="btn warn' + sm + '" data-act="drop" data-id="' + h(t.proposalId) + '">Drop</button>'); }
  if (t.status === 'needs_human' && t.proposalId) { b.push('<button class="btn' + sm + '" data-act="revise" data-id="' + h(t.proposalId) + '">Give feedback</button>'); b.push('<button class="btn warn' + sm + '" data-act="run" data-id="' + h(t.proposalId) + '">Build anyway</button>'); }
  if (t.status === 'needs_human' && !t.proposalId) b.push('<button class="btn' + sm + '" data-act="next">Retry the check</button>');
  if (t.done && t.proposal && /^no/i.test(t.proposal.pushed)) b.push('<button class="btn' + sm + '" data-act="run" data-id="' + h(t.proposalId) + '">Retry push</button>');
  if (t.isNext) b.push('<button class="btn primary' + sm + '" data-act="next">Prepare its proposal</button>');
  if (!t.done && (t.status === 'ready' || t.status === 'waiting' || t.status === 'blocked') && t.priority !== 'URGENT') b.push('<button class="btn' + sm + '" data-act="urgent" data-id="' + h(t.id) + '">Make urgent</button>');
  return b.length ? (compact ? b.join('') : '<div class="actions">' + b.join('') + '</div>') : '';
}
const STAGES = [['REQUIREMENTS', 'requirements', 'Requirements'], ['CODE', 'code', 'Code'], ['TESTS', 'tests', 'Tests']];
const CSTATUS = { OPEN: 'blocked', NOT_FIXED: 'needs_human', FIXED: 'in_progress', VERIFIED: 'done', INFO: 'waiting' };
function reviewDetail(t) {
  const r = t.review; if (!r) return '';
  const cur = STAGES.map((x) => x[0]).indexOf(r.stage);
  const stageChip = (x, i) => { const last = r.rounds.filter((o) => o.stage === x[1]).pop();
    const state = r.stage === 'APPROVED' || (cur >= 0 && i < cur) ? 'done' : r.stage === 'NEEDS_HUMAN' && last && !/PASS/i.test(last.result) ? 'needs_human' : i === cur ? 'in_progress' : 'waiting';
    return '<span class="chip s-' + state + '" title="' + h(last ? 'Round ' + last.round + ' (' + last.mode + '): ' + last.result : 'not started') + '">' + x[2] + (last ? ' · r' + h(last.round) : '') + '</span> '; };
  let s = '<h3>Build review <a href="#" class="small" data-file="' + h(t.reviewFile) + '" style="font-weight:400">open record</a></h3><div style="display:flex;gap:4px;flex-wrap:wrap">' + STAGES.map(stageChip).join('') + '</div>';
  if (r.requirements.length) { const met = r.requirements.filter((q) => q.result === 'MET').length;
    s += '<div class="small" style="margin-top:6px"><b>Requirements ' + met + '/' + r.requirements.length + ' met</b> ' + r.requirements.map((q) => '<span class="badge ' + (q.result === 'MET' ? 'ok' : 'bad') + '" title="' + h(q.text + ' — ' + q.evidence) + '">' + h(q.req) + '</span>').join('') + '</div>'; }
  const order = { OPEN: 0, NOT_FIXED: 0, FIXED: 1, VERIFIED: 2, INFO: 3 };
  const cs = r.comments.slice().sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4));
  if (cs.length) s += '<div class="small muted" style="margin-top:6px">' + r.counts.total + ' comments · ' + r.counts.open + ' open · ' + r.counts.fixed + ' fixed, awaiting re-check · ' + r.counts.verified + ' verified</div>'
    + cs.map((c) => '<div class="blk ' + (c.status === 'VERIFIED' || c.status === 'INFO' ? 'dep' : c.status === 'FIXED' ? 'you' : '') + ' small"><b>' + h(c.id) + '</b> <span class="badge">' + h(c.ref) + '</span> ' + chip(CSTATUS[c.status] || 'waiting', c.status) + ' <code>' + h(c.where) + '</code><div>' + h(c.comment) + '</div>' + (c.resolution ? '<div class="muted">fixed at ' + h(c.resolution) + '</div>' : '') + '</div>').join('');
  if (r.tests.length) s += '<div class="small" style="margin-top:6px"><b>Test runs</b>' + r.tests.map((x) => '<div><code>' + h(x.command) + '</code> → ' + h(x.result) + ' <span class="muted">(round ' + h(x.round) + ')</span></div>').join('') + '</div>';
  return s;
}
function link(id) { return '<a href="#" data-go="' + h(id) + '">' + h(id) + '</a>'; }
function detail() {
  const el = $('#detail'); if (!el) return;
  const t = selected && T[selected];
  if (!t) { el.innerHTML = '<h2>Task details</h2><div class="muted small">Select a task to see its dependencies, what it blocks, its proposal, check report, reviews and commits' + (LIVE ? ', and to act on it' : '') + '.</div>'; return; }
  const p = t.proposal, c = t.check;
  let s = '<div class="toolbar between"><h2 style="margin:0">' + h(t.id) + '</h2>' + chip(st(t)) + '</div><div style="margin:6px 0 2px;font-weight:600">' + h(t.title) + '</div><div class="small muted">' + h(t.module) + ' · ' + h(t.priority) + ' · ' + h(t.state) + (t.size ? ' · size ' + h(t.size) : '') + '</div>';
  s += t.blockers.map((b) => '<div class="blk ' + b.kind + ' small">' + h(b.text) + '</div>').join('');
  s += taskButtons(t);
  if (LIVE) s += '<div class="actions" style="margin-top:6px"><button class="btn sm" data-act="askchat" data-id="' + h(t.id) + '">💬 Ask in chat</button></div>';
  s += assigneeRow(t);
  s += '<h3>Dependencies</h3><div class="small">Needs: ' + (t.deps.length ? t.deps.map((d) => link(d) + (T[d] && T[d].done ? ' ✓' : '')).join(', ') : '—') + '</div><div class="small">Unblocks: ' + (t.dependents.length ? t.dependents.map(link).join(', ') : '—') + (t.holdsUp ? ' <span class="muted">(' + t.holdsUp + ' waiting downstream)</span>' : '') + '</div>' + (t.roots.length ? '<div class="small">Root cause: ' + t.roots.map(link).join(', ') + '</div>' : '');
  const comps = D.architecture.components.filter((x) => x.modules.indexOf(t.module) >= 0);
  if (comps.length) s += '<div class="small">Architecture: ' + comps.map((x) => '<a href="#" data-comp="' + h(x.id) + '">' + h(x.name) + '</a>').join(', ') + '</div>';
  if (t.acceptance || t.files) s += '<h3>Scope</h3>' + (t.acceptance ? '<div class="small">' + h(t.acceptance) + '</div>' : '') + (t.files ? '<div class="small" style="margin-top:4px"><code>' + h(t.files) + '</code></div>' : '');
  if (c || p) s += '<h3>Reviews</h3>';
  if (c) s += '<div class="small"><a href="#" data-file="' + h(t.checkFile) + '">CHECK-' + h(t.id) + '</a> · ' + h(c.verdict) + ' · ' + h(c.done) + (c.reason ? ' — ' + h(c.reason) : '') + (c.lastReview ? '<div class="muted">check review: ' + h(c.lastReview) + '</div>' : '') + '</div>';
  if (p) s += '<div class="small" style="margin-top:6px"><a href="#" data-file="' + h(t.proposalFile) + '">' + h(t.proposalId) + '</a> · ' + h(p.status) + ' · human ' + h(p.human) + ' · agent ' + h(p.attempts) + (p.lastReview ? '<div class="muted">proposal review: ' + h(p.lastReview) + '</div>' : '') + (p.lastBuildReview ? '<div class="muted">build review: ' + h(p.lastBuildReview) + '</div>' : '') + (p.pushed ? '<div>Pushed: ' + h(p.pushed) + '</div>' : '') + '</div>';
  s += reviewDetail(t);
  if (t.claimedBy || t.branch || t.notes) s += '<h3>Work</h3>' + (t.claimedBy ? '<div class="small">Claimed by ' + h(t.claimedBy) + '</div>' : '') + (t.branch ? '<div class="small"><code>' + h(t.branch) + '</code></div>' : '') + (t.notes ? '<div class="small muted">' + h(t.notes) + '</div>' : '');
  s += taskGit(t);
  if (!LIVE) { const cmd = t.status === 'awaiting_you' ? '/inchstone:run ' + t.proposalId : t.isNext ? '/inchstone:start' : ''; if (cmd) s += '<div class="small" style="margin-top:10px">Command: <code>' + h(cmd) + '</code></div>'; }
  el.innerHTML = s;
  $$('[data-go]', el).forEach((a) => a.onclick = (e) => { e.preventDefault(); selected = a.dataset.go; detail(); trace(); });
  $$('[data-file]', el).forEach((a) => a.onclick = (e) => { e.preventDefault(); viewFile(a.dataset.file, a.textContent); });
  $$('[data-sha]', el).forEach((a) => a.onclick = (e) => { e.preventDefault(); showCommit(a.dataset.sha); });
  $$('[data-comp]', el).forEach((a) => a.onclick = (e) => { e.preventDefault(); compSel = a.dataset.comp; flowSel = null; go('architecture'); });
  bindActs(el);
}
function bindActs(root) { $$('[data-act]', root).forEach((b) => b.onclick = (e) => { e.preventDefault(); act(b.dataset.act, b.dataset); }); }

const PRD_TEMPLATE = '# <Product or feature name>\n\n## Overview\nWhat are we building and why?\n\n## Users\nWho uses it and what do they need?\n\n## Features\n- Feature 1: ...\n- Feature 2: ...\n\n## User flows\n1. ...\n\n## Data\nMain entities and fields.\n\n## Integrations\nExternal services, APIs.\n\n## Non-functional requirements\nSecurity, performance, accessibility, i18n.\n\n## UI notes\nScreens, layout, branding.\n\n## Out of scope\n- ...\n';

function act(a, ds) {
  if (!LIVE) return;
  if (['addmember', 'assign', 'rebalance', 'give', 'tsync', 'rmmember', 'share'].indexOf(a) >= 0) return teamAct(a, ds);
  if (a === 'askchat') return askTask(ds.id);
  if (a === 'askapp') return askApp();
  if (/^app/.test(a)) return appAct(a);
  if (a === 'newprd') return prdModal();
  if (a === 'plan') return confirmRun({ action: 'next' }, 'Plan the PRD', 'Runs <code>/inchstone:start</code> on the saved PRD: settles the stack (you choose it here if the project is new), drafts and reviews the architecture, plans modules and tasks, and prepares the first proposal for your review. Nothing is built.');
  if (a === 'architect') return confirmRun({ action: 'architect' }, 'Draft the architecture', 'Runs <code>/inchstone:architect</code>: the architect reads the PRD (and your code, if any) and writes the components, data, integrations and key flows; the architecture reviewer checks it. Nothing is planned or built.');
  if (a === 'prototype') return confirmRun({ action: 'prototype' }, D.prototype && D.prototype.hasHtml ? 'Rebuild the prototype' : 'Build the prototype', 'Runs <code>/inchstone:prototype</code>: the prototyper turns the PRD into a clickable HTML demo (every main screen, sample data, working navigation, no backend) and the prototype reviewer checks it. Show it to your client before anything is planned or built. Nothing in your code changes.');
  if (a === 'protofeedback') return askText({ action: 'prototype' }, 'Client feedback on the prototype', 'What did the client ask to change?', true, 'The prototyper applies every point, the reviewer checks it again, and the feedback is recorded in <code>prototype/prototype.md</code>. The prototype goes back to draft until the client approves it.');
  if (a === 'protoapprove') return protoApprove();
  if (a === 'next') return confirmRun({ action: 'next' }, 'Prepare the next proposal', 'Runs <code>/inchstone:start</code>: picks the next ready task, pre-checks it, writes the proposal and has it reviewed. Nothing is built.');
  if (a === 'run') return confirmRun({ action: 'run', id: ds.id }, 'Approve and build ' + ds.id, 'This is your <b>approval</b> of the proposal. Inchstone builds this one task on its feature branch, then runs the requirement check, the code review and the tests; a fixer agent fixes each review comment and only the fixed code is re-checked (max 3 rounds per stage). Then it commits and pushes <b>only the feature branch</b>. It never pushes to main and never merges.');
  if (a === 'urgent') return askText({ action: 'urgent', id: ds.id }, 'Make ' + ds.id + ' urgent', 'Reason (optional)', false, 'Fast-tracks this task: checks dependencies and conflicts, claims it, and prepares its proposal for your review.');
  if (a === 'revise') return askText({ action: 'revise', id: ds.id }, 'Request changes to ' + ds.id, 'What should change?', true, 'Your feedback is recorded; the proposal is revised and reviewed again, then waits for you.');
  if (a === 'drop') return askText({ action: 'drop', id: ds.id }, 'Drop ' + ds.id, 'Reason', false, 'Withdraws the proposal and releases the task.');
  if (a === 'stack') return confirmRun({ action: 'stack', option: ds.opt }, 'Approve stack option ' + ds.opt, 'Records your choice in <code>stack.md</code>, updates the architecture to it and continues planning.');
  if (a === 'stackcustom') { const v = ($('#stackCustom') || {}).value || ''; if (!v.trim()) { toast('Name your technologies first.'); return; } return confirmRun({ action: 'stackcustom', text: v }, 'Use your own stack', 'Records: <b>' + h(v) + '</b> (missing layers are filled with compatible choices) and continues planning.'); }
}
function confirmRun(body, title, explain) {
  openModal(title, '<p>' + explain + '</p><div class="actions"><button class="btn primary" id="go">' + icon('play') + 'Run</button><button class="btn" id="cancel">Cancel</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal;
    $('#go', m).onclick = () => startJob(body);
  });
}
function askText(body, title, label, required, explain) {
  openModal(title, '<p class="small">' + explain + '</p><label class="small">' + h(label) + '</label><textarea id="txt" style="min-height:100px"></textarea><div class="actions"><button class="btn primary" id="go">Run</button><button class="btn" id="cancel">Cancel</button></div>', (m) => {
    $('#cancel', m).onclick = closeModal; $('#txt', m).focus();
    $('#go', m).onclick = () => { const v = $('#txt', m).value.trim(); if (required && !v) { $('#txt', m).focus(); return; } body.text = v; startJob(body); };
  });
}
function prdModal(preFile) {
  const modeSel = D.hasPlan ? '<label class="small">A plan exists: <select id="mode"><option value="extend">Extend the plan with this PRD</option><option value="replace">Replace the plan (the old plan is archived)</option></select></label>' : '<input type="hidden" id="mode" value="new">';
  openModal(D.prd.exists ? 'Add or replace a PRD' : 'Add your PRD', '<div class="tabs"><button class="on" data-tab="upload">Upload a document</button><button data-tab="write">Write in the browser</button></div>'
    + '<div id="tab-upload"><div class="drop" id="drop">' + icon('upload', 30) + '<div style="margin:8px 0"><b>Drop a file here</b> or <input type="file" id="file" accept=".md,.markdown,.txt,.pdf,.docx"></div><div class="small muted">Markdown, text, PDF or Word (.docx), up to 10 MB. Word files are converted to Markdown.</div><div id="fileInfo" class="small" style="margin-top:8px;font-weight:600"></div></div></div>'
    + '<div id="tab-write" class="hidden"><input type="text" id="prdName" placeholder="Name, e.g. booking-app" style="width:100%;margin-bottom:8px"><textarea id="prdText" style="min-height:340px"></textarea></div>'
    + '<div class="card flat" style="margin-top:12px;padding:12px 14px"><div class="small" style="margin-bottom:6px"><b>After saving</b></div>'
    + '<label class="small" style="display:block;margin:3px 0"><input type="radio" name="after" value="plan" checked> Plan it: stack, architecture, plan and the first proposal (<code>/inchstone:start</code>)</label>'
    + '<label class="small" style="display:block;margin:3px 0"><input type="radio" name="after" value="prototype"> Build a clickable prototype to demo to the client first (<code>/inchstone:prototype</code>)</label>'
    + '<label class="small" style="display:block;margin:3px 0"><input type="radio" name="after" value="architect"> Draft the architecture only (<code>/inchstone:architect</code>)</label>'
    + '<label class="small" style="display:block;margin:3px 0"><input type="radio" name="after" value="none"> Just save it</label><div style="margin-top:8px">' + modeSel + '</div></div>'
    + '<div class="actions"><button class="btn primary" id="save">' + icon('upload') + 'Save PRD</button><button class="btn" id="cancel">Cancel</button><span id="msg" class="small"></span></div>', (m) => {
    $('#prdText', m).value = PRD_TEMPLATE;
    let tab = 'upload', file = null;
    $$('[data-tab]', m).forEach((b) => b.onclick = () => { tab = b.dataset.tab; $$('[data-tab]', m).forEach((x) => x.classList.toggle('on', x === b)); $('#tab-write', m).classList.toggle('hidden', tab !== 'write'); $('#tab-upload', m).classList.toggle('hidden', tab !== 'upload'); });
    const pick = (f) => { if (!f) return; if (f.size > 10 * 1024 * 1024) { $('#fileInfo', m).textContent = 'The file is larger than 10 MB.'; return; } file = f; $('#fileInfo', m).textContent = '✓ ' + f.name + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' KB)'; };
    $('#file', m).onchange = (e) => pick(e.target.files[0]);
    const drop = $('#drop', m); drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); pick(e.dataTransfer.files[0]); };
    if (preFile) pick(preFile);
    $('#cancel', m).onclick = closeModal;
    $('#save', m).onclick = async () => {
      const body = { mode: $('#mode', m).value, after: ($('input[name=after]:checked', m) || {}).value || 'none' };
      if (tab === 'write') { body.name = $('#prdName', m).value || 'prd'; body.text = $('#prdText', m).value; if (body.text.trim().length < 40) { $('#msg', m).textContent = 'Write a bit more first.'; return; } }
      else { if (!file) { $('#msg', m).textContent = 'Choose a file.'; return; } body.file = { name: file.name, base64: await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(file); }) }; }
      $('#save', m).disabled = true; $('#msg', m).textContent = 'Saving…';
      try { const j = await api('/api/prd', body); closeModal(); toast('PRD saved: ' + j.path); if (j.job) showJob(j.job); go('prd'); refresh(); }
      catch (e) { $('#msg', m).textContent = e.message; $('#save', m).disabled = false; }
    };
  });
}

// ---------- jobs ----------
let current = null, es = null;
async function startJob(body) {
  try { const j = await api('/api/jobs', body); closeModal(); toast('Started: ' + j.job.title); showJob(j.job); }
  catch (e) { $('#modalBody').insertAdjacentHTML('beforeend', '<div class="blk">' + h(e.message) + '</div>'); }
}
function showJob(job) {
  current = job; const box = $('#jobs'); box.classList.remove('hidden', 'min');
  box.innerHTML = '<div class="jh"><span class="live run" id="jdot"></span><b>' + h(job.title) + '</b><code class="small">' + h(job.prompt) + '</code><span class="small muted" id="jstat">running…</span><span style="margin-left:auto"></span><button class="btn sm warn" id="jstop">Stop</button><button class="btn sm" id="jmin">Hide</button><button class="btn sm hidden" id="jclose">Close</button></div><div class="jb" id="jout"></div>';
  $('#jmin').onclick = () => box.classList.toggle('min');
  $('#jclose').onclick = () => box.classList.add('hidden');
  $('#jstop').onclick = async () => { if (!confirm('Stop this run? Work done so far stays as it is.')) return; try { await api('/api/jobs/' + job.id + '/stop', {}); } catch (x) {} };
  if (es) es.close();
  es = new EventSource('/api/jobs/' + job.id + '/events?t=' + encodeURIComponent(LIVE.token));
  es.onmessage = (m) => { const ev = JSON.parse(m.data); line(ev); if (ev.kind === 'end') { es.close(); finish(ev); } };
}
function line(ev) {
  if (ev.kind === 'end') return;
  const out = $('#jout'); if (!out) return;
  const cls = { tool: 'l-tool', error: 'l-err', stderr: 'l-err', result: 'l-result', info: 'l-info' }[ev.kind] || '';
  out.insertAdjacentHTML('beforeend', '<div class="' + cls + '">' + h(ev.text) + '</div>');
  out.scrollTop = out.scrollHeight;
}
function finish(ev) {
  $('#jdot').className = 'live ' + (ev.ok ? 'ok' : 'fail'); $('#jstat').textContent = ev.ok ? 'finished' : ('ended: ' + (ev.text || 'failed'));
  $('#jstop').classList.add('hidden'); $('#jclose').classList.remove('hidden'); toast((ev.ok ? '✓ Finished: ' : '✕ Ended: ') + (current ? current.title : '')); current = null; refresh(); loadGit();
  if (ev.ok && view === 'app') setTimeout(reloadFrame, 2500);
}

// ---------- git ----------
function rel(iso) {
  const d = (Date.now() - Date.parse(iso)) / 1000; if (!(d >= 0)) return iso || '';
  if (d < 60) return 'just now'; if (d < 3600) return Math.round(d / 60) + ' min ago'; if (d < 86400) return Math.round(d / 3600) + ' h ago'; if (d < 86400 * 30) return Math.round(d / 86400) + ' days ago';
  return String(iso).slice(0, 10);
}
async function loadGit() {
  if (!LIVE || document.hidden) return;
  try { G = await api('/api/git?limit=200'); if (view === 'git' && !(document.activeElement && document.activeElement.id === 'gq')) drawView(); else detail(); sidebar(); } catch (e) {}
}
function taskGit(t) {
  if (!G || !G.available || G.empty) return '';
  const br = (G.branches || []).filter((b) => b.task === t.id);
  const cs = (G.commits || []).filter((c) => c.task === t.id).slice(0, 8);
  if (!br.length && !cs.length) return '';
  let s = '<h3>Git</h3>';
  s += br.map((b) => '<div class="small">' + (b.remote ? '☁ ' : '⎇ ') + '<code>' + h(b.name) + '</code> ' + (b.ahead != null ? '<span class="muted">+' + b.ahead + ' / −' + b.behind + ' vs ' + h(G.base) + '</span> ' : '') + (b.merged ? '<span class="badge ok">merged</span>' : '') + (b.track ? '<span class="badge">' + h(b.track) + '</span>' : '') + '</div>').join('');
  s += cs.map((c) => '<div class="small"><a href="#" data-sha="' + h(c.sha) + '"><code>' + h(c.short) + '</code></a> ' + h(cut(c.subject, 60)) + ' <span class="muted">' + h(rel(c.date)) + '</span></div>').join('');
  return s;
}
const LANE_COLORS = ['#6366f1', '#16a34a', '#d97706', '#7c3aed', '#dc2626', '#0891b2', '#ea580c', '#64748b'];
function gitLanes(commits) {
  let lanes = []; const rows = [];
  for (const c of commits) {
    let col = lanes.indexOf(c.sha);
    if (col < 0) { col = lanes.indexOf(null); if (col < 0) { col = lanes.length; lanes.push(null); } }
    const before = lanes.slice();
    const incoming = lanes.map((x, i) => x === c.sha ? i : -1).filter((i) => i >= 0);
    lanes = lanes.map((x) => x === c.sha ? null : x);
    lanes[col] = c.parents[0] || null;
    const parentCols = [col];
    for (const p of c.parents.slice(1)) { let k = lanes.indexOf(p); if (k < 0) { k = lanes.indexOf(null); if (k < 0) { k = lanes.length; lanes.push(p); } else lanes[k] = p; } parentCols.push(k); }
    while (lanes.length && lanes[lanes.length - 1] == null) lanes.pop();
    rows.push({ col: col, before: before, incoming: incoming, after: lanes.slice(), parentCols: parentCols });
  }
  return rows;
}
function laneSvg(r, width) {
  const X = (i) => 10 + i * 14, H = 30, M = 15; let s = '<svg width="' + width + '" height="' + H + '" style="display:block">';
  const col = (i) => LANE_COLORS[i % LANE_COLORS.length];
  r.before.forEach((x, i) => { if (x == null) return; const to = r.incoming.indexOf(i) >= 0 ? r.col : i; s += '<path d="M' + X(i) + ',0 C' + X(i) + ',' + (M / 2) + ' ' + X(to) + ',' + (M / 2) + ' ' + X(to) + ',' + M + '" stroke="' + col(i) + '" stroke-width="2" fill="none"/>'; });
  r.after.forEach((x, i) => { if (x == null) return; const from = r.parentCols.indexOf(i) >= 0 ? r.col : i; s += '<path d="M' + X(from) + ',' + M + ' C' + X(from) + ',' + (M + 7) + ' ' + X(i) + ',' + (M + 7) + ' ' + X(i) + ',' + H + '" stroke="' + col(i) + '" stroke-width="2" fill="none"/>'; });
  return s + '<circle cx="' + X(r.col) + '" cy="' + M + '" r="5" fill="' + col(r.col) + '" style="stroke:var(--panel)" stroke-width="2"/></svg>';
}
function gitView(v) {
  if (!G) { v.innerHTML = '<div class="card muted">Loading git history…</div>'; if (LIVE) loadGit(); return; }
  if (!G.available) { v.innerHTML = emptyCard('No git repository', (G.reason || 'Git is not available') + '. Git history appears once the project is a git repository.'); return; }
  if (G.empty) { v.innerHTML = emptyCard('No commits yet', 'The repository has no commits yet (branch ' + G.current + ').'); return; }
  let s = '<div class="kpis"><div class="kpi" style="--c:var(--accent)"><span>Current branch</span><b style="font-size:15px;margin-top:8px">' + h(G.current) + '</b></div><div class="kpi" style="--c:var(--done)"><span>Base branch</span><b style="font-size:15px;margin-top:8px">' + h(G.base) + '</b></div>'
    + '<div class="kpi" style="--c:var(--progress)"><span>Branches</span><b>' + G.branches.filter((b) => !b.remote).length + '</b></div><div class="kpi" style="--c:var(--you)"><span>Uncommitted changes</span><b>' + G.status.changed + '</b></div>'
    + '<div class="kpi" style="--c:var(--other)"><span>Remote</span><b style="font-size:13px;margin-top:8px">' + (G.remotes.length ? G.remotes.map((r) => h(r.name)).join(', ') : 'none') + '</b></div></div>';
  if (G.status.changed) s += '<div class="card flat small">' + G.status.files.map((f) => '<code>' + h(f.code) + '</code> ' + h(f.path)).join(' &nbsp; ') + '</div>';
  const local = G.branches.filter((b) => !b.remote);
  const remoteNames = new Set(G.branches.filter((b) => b.remote).map((b) => b.name.replace(/^[^/]+\//, '')));
  s += '<div class="card"><h2>Branches</h2><table><tr><th>Branch</th><th>Task</th><th>Last commit</th><th>vs ' + h(G.base) + '</th><th>Remote</th></tr>'
    + local.map((b) => '<tr><td>' + (b.isCurrent ? '● ' : '') + '<code>' + h(b.name) + '</code>' + (b.isBase ? ' <span class="badge">base</span>' : '') + (b.merged ? ' <span class="badge ok">merged</span>' : '') + '</td>'
      + '<td>' + (b.task ? (T[b.task] ? '<a href="#" data-sel="' + h(b.task) + '">' + chip(st(T[b.task]), b.task) + '</a>' : h(b.task)) : '') + '</td>'
      + '<td class="small"><a href="#" data-sha="' + h(b.sha) + '"><code>' + h(b.sha) + '</code></a> ' + h(cut(b.subject, 48)) + ' <span class="muted">' + h(rel(b.date)) + '</span></td>'
      + '<td class="small">' + (b.isBase ? '—' : b.ahead != null ? '+' + b.ahead + ' ahead · ' + b.behind + ' behind' : '') + '</td>'
      + '<td class="small">' + (b.upstream ? '<code>' + h(b.upstream) + '</code> ' + (b.track ? '<span class="badge warn">' + h(b.track) + '</span>' : '<span class="badge ok">in sync</span>') : remoteNames.has(b.name) ? '<span class="muted">on remote</span>' : '<span class="muted">not pushed</span>') + '</td></tr>').join('') + '</table></div>';
  const q = gitQuery.toLowerCase(); const all = G.commits; const rows = gitLanes(all);
  const maxLanes = Math.max.apply(null, [1].concat(rows.map((r) => Math.max(r.before.length, r.after.length, r.col + 1))));
  const width = 20 + maxLanes * 14;
  s += '<div class="card"><div class="toolbar between" style="margin-bottom:8px"><h2 style="margin:0">Commit history <span class="muted small">' + all.length + ' commits, all branches</span></h2><input type="search" id="gq" placeholder="Filter by message, author, hash or task" value="' + h(gitQuery) + '" style="min-width:300px"></div>'
    + '<div class="scroll" style="max-height:70vh"><table class="ctable"><tbody>'
    + all.map((c, i) => { const hit = !q || (c.subject + ' ' + c.author + ' ' + c.sha + ' ' + (c.task || '') + ' ' + c.refs.join(' ')).toLowerCase().indexOf(q) >= 0; if (!hit) return '';
      return '<tr data-sha="' + h(c.sha) + '"><td style="padding:0 0 0 4px">' + (q ? '' : laneSvg(rows[i], width)) + '</td><td><code>' + h(c.short) + '</code></td><td class="subj">'
        + c.refs.map((r) => '<span class="ref' + (/\//.test(r) && !/^tag: /.test(r) && !/^feat\//.test(r) ? ' r' : '') + (c.head && r === G.current ? ' h' : '') + '">' + h(r) + '</span>').join('')
        + h(c.subject) + (c.task ? ' ' + (T[c.task] ? chip(st(T[c.task]), c.task) : '<span class="badge">' + h(c.task) + '</span>') : '') + '</td>'
        + '<td class="small muted">' + h(c.author) + '</td><td class="small muted" title="' + h(c.date) + '">' + h(rel(c.date)) + '</td></tr>'; }).join('')
    + '</tbody></table></div><div class="small muted" style="margin-top:8px">Click a commit to see its changes' + (LIVE ? '' : ' (diffs need the live board)') + '.</div></div>';
  v.innerHTML = s;
  const gq = $('#gq'); gq.oninput = () => { gitQuery = gq.value; const pos = gq.selectionStart; gitView(v); bindCommon(v); const n = $('#gq'); n.focus(); n.setSelectionRange(pos, pos); };
  $$('[data-sha]', v).forEach((el) => el.onclick = (e) => { e.preventDefault(); showCommit(el.dataset.sha); });
}
function diffHtml(p) {
  return h(p).split('\n').map((l) => /^diff --git /.test(l) ? '<span class="f">' + l + '</span>' : /^@@/.test(l) ? '<span class="hh">' + l + '</span>' : /^\+(?!\+\+)/.test(l) ? '<span class="a">' + l + '</span>' : /^-(?!--)/.test(l) ? '<span class="d">' + l + '</span>' : l).join('\n');
}
async function showCommit(sha) {
  const c = (G && G.commits || []).find((x) => x.sha === sha || x.short === sha);
  if (!LIVE) { openModal('Commit ' + (c ? c.short : sha), c ? '<p><b>' + h(c.subject) + '</b></p><div class="small muted">' + h(c.author) + ' · ' + h(c.date) + '</div><p class="small">Open the live board (<code>/inchstone:board</code>) to see the changes.</p>' : 'Not in the snapshot.'); return; }
  openModal('Commit ' + sha.slice(0, 8), '<div class="muted">Loading…</div>');
  try {
    const d = await api('/api/git/show?sha=' + encodeURIComponent(sha));
    const subj = d.message.split('\n')[0], body = d.message.split('\n').slice(1).join('\n').trim();
    $('#modalBody').innerHTML = '<div style="font-size:15px"><b>' + h(subj) + '</b>' + (d.task && T[d.task] ? ' <a href="#" data-go="' + h(d.task) + '">' + chip(st(T[d.task]), d.task) + '</a>' : '') + '</div>'
      + '<div class="small muted" style="margin:4px 0 8px">' + h(d.author) + ' · ' + h(d.date) + ' · <code>' + h(d.sha) + '</code>' + (d.parents.length > 1 ? ' · merge of ' + d.parents.map((p) => '<a href="#" data-sha="' + h(p) + '"><code>' + h(p.slice(0, 7)) + '</code></a>').join(' + ') : d.parents.length ? ' · parent <a href="#" data-sha="' + h(d.parents[0]) + '"><code>' + h(d.parents[0].slice(0, 7)) + '</code></a>' : '') + '</div>'
      + (body ? '<pre class="small" style="white-space:pre-wrap;margin:0 0 8px">' + h(body) + '</pre>' : '')
      + '<h3>Files changed</h3><pre class="diff">' + h(d.stat) + '</pre>'
      + '<h3>Changes</h3><div class="diff">' + diffHtml(d.patch) + (d.truncated ? '\n<span class="muted">… diff truncated (over 400 KB)</span>' : '') + '</div>';
    $$('[data-sha]', $('#modalBody')).forEach((a) => a.onclick = (e) => { e.preventDefault(); showCommit(a.dataset.sha); });
    $$('[data-go]', $('#modalBody')).forEach((a) => a.onclick = (e) => { e.preventDefault(); closeModal(); selected = a.dataset.go; go('graph'); });
  } catch (e) { $('#modalBody').innerHTML = '<div class="blk">' + h(e.message) + '</div>'; }
}

// ---------- live refresh ----------
let lastJson = '';
async function refresh() {
  if (!LIVE) return;
  try {
    const j = await api('/api/state'); SYNC = j.sync || null; const s = JSON.stringify([j.state, j.sync]);
    if (j.job && j.job.action !== 'chat' && (!current || current.id !== j.job.id) && !$('#jout')) showJob(j.job);
    if (s === lastJson) return; lastJson = s; const before = protoSig(D); D = Object.assign(j.state, { live: LIVE });
    const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    // keep the running app and the prototype demo where they are unless they changed
    const keep = (view === 'app' && $('#appState')) || (view === 'prototype' && $('#protoFrame') && protoSig(D) === before);
    if (!typing && $('#modal').classList.contains('hidden')) { if (keep) { sidebar(); topbar(); } else render(); }
  } catch (e) {}
}

render(); schedule();
chatInit();
if (LIVE) { setInterval(refresh, 4000); refresh(); loadGit(); setInterval(loadGit, 20000); pollApp(); setInterval(pollApp, 2000); }
`;
