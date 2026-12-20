// Styles for everything OpenGrammar draws in the page. They live inside a shadow root,
// so the page's CSS cannot reach them and ours cannot leak out.

const wave = (color) =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='3' viewBox='0 0 6 3'%3E%3Cpath d='M0 2.5 Q1.5 0 3 2.5 T6 2.5' fill='none' stroke='${encodeURIComponent(color)}' stroke-width='1.2'/%3E%3C/svg%3E")`;

export const COLORS = {
  correctness: '#e5484d',
  clarity: '#2f7ae5',
  style: '#9b5de5',
  brand: '#4f46e5',
};

export const CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483646; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #1f2330; }
.clip { position: fixed; overflow: hidden; pointer-events: none; }
.ul { position: absolute; height: 3px; background-repeat: repeat-x; background-size: 6px 3px; pointer-events: none; }
.ul.correctness { background-image: ${wave(COLORS.correctness)}; }
.ul.clarity { background-image: ${wave(COLORS.clarity)}; }
.ul.style { background-image: ${wave(COLORS.style)}; }
.ul.active { background-color: rgba(79, 70, 229, 0.10); height: 100%; top: auto; background-position: bottom; }

.badge { position: fixed; pointer-events: auto; width: 24px; height: 24px; border-radius: 7px; border: 0; padding: 0; cursor: pointer;
  background: ${COLORS.brand}; color: #fff; font: 600 11px/24px system-ui, sans-serif; text-align: center; box-shadow: 0 1px 4px rgba(0,0,0,.25); transition: transform .12s; }
.badge:hover { transform: scale(1.08); }
.badge.clean { background: #1f9d63; }
.badge.offline { background: #8a8f98; }
.badge.busy::after { content: ""; position: absolute; inset: -3px; border-radius: 9px; border: 2px solid rgba(79,70,229,.35); border-top-color: ${COLORS.brand}; animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

.selbtn { position: fixed; pointer-events: auto; border: 0; border-radius: 8px; padding: 4px 9px; background: #1f2330; color: #fff; font: 500 12px system-ui, sans-serif; cursor: pointer; box-shadow: 0 2px 8px rgba(0,0,0,.25); }

.card, .panel { position: fixed; pointer-events: auto; background: #fff; border: 1px solid #e3e5ea; border-radius: 12px; box-shadow: 0 8px 28px rgba(20, 24, 40, .18); }
.card { width: 320px; padding: 12px 14px; }
.head { display: flex; align-items: center; gap: 8px; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.dot.correctness { background: ${COLORS.correctness}; } .dot.clarity { background: ${COLORS.clarity}; } .dot.style { background: ${COLORS.style}; }
.title { font-weight: 600; flex: 1; }
.x { border: 0; background: none; cursor: pointer; font-size: 16px; color: #8a8f98; padding: 0 2px; }
.fix { margin: 8px 0 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.old { text-decoration: line-through; color: #8a8f98; }
.rep { border: 0; border-radius: 6px; padding: 3px 9px; background: ${COLORS.brand}; color: #fff; font: 600 13px system-ui, sans-serif; cursor: pointer; }
.rep.remove { background: #e5484d; }
.msg { color: #4a4f5c; margin: 6px 0; }
.foot { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 8px; border-top: 1px solid #f0f1f4; padding-top: 8px; }
.link { border: 0; background: none; padding: 0; color: #4a4f5c; cursor: pointer; font: 12px system-ui, sans-serif; }
.link:hover { color: ${COLORS.brand}; text-decoration: underline; }
.btn { border: 1px solid #d7dae1; border-radius: 8px; padding: 5px 10px; background: #fff; color: #1f2330; cursor: pointer; font: 500 12px system-ui, sans-serif; }
.btn:hover { border-color: ${COLORS.brand}; color: ${COLORS.brand}; }
.btn.primary { background: ${COLORS.brand}; border-color: ${COLORS.brand}; color: #fff; }
.btn:disabled { opacity: .55; cursor: default; }
.ai { margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: #f5f4ff; white-space: pre-wrap; }
.err { color: #b42318; font-size: 12px; margin-top: 6px; white-space: pre-wrap; }
.muted { color: #8a8f98; font-size: 12px; }

.panel { width: 360px; max-height: min(620px, 80vh); display: flex; flex-direction: column; overflow: hidden; }
.ph { display: flex; align-items: center; gap: 8px; padding: 10px 12px 0; }
.logo { width: 20px; height: 20px; border-radius: 6px; background: ${COLORS.brand}; color: #fff; font: 700 11px/20px system-ui, sans-serif; text-align: center; }
.brand { font-weight: 700; flex: 1; }
.tabs { display: flex; gap: 2px; padding: 8px 10px 0; border-bottom: 1px solid #eef0f3; }
.tab { border: 0; background: none; padding: 6px 10px; cursor: pointer; font: 500 13px system-ui, sans-serif; color: #5b616e; border-bottom: 2px solid transparent; }
.tab.on { color: ${COLORS.brand}; border-bottom-color: ${COLORS.brand}; }
.pb { padding: 12px; overflow: auto; flex: 1; }
.pf { padding: 8px 12px; border-top: 1px solid #eef0f3; font-size: 11.5px; color: #6b7180; display: flex; gap: 10px; flex-wrap: wrap; }
.ok { color: #1f9d63; } .bad { color: #b42318; }
.score { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
.ring { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; font: 700 16px system-ui, sans-serif; }
.counts { display: flex; gap: 10px; font-size: 12px; color: #4a4f5c; }
.item { border: 1px solid #eef0f3; border-radius: 10px; padding: 8px 10px; margin-bottom: 8px; }
.item:hover { border-color: #d7dae1; }
.row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin-top: 6px; }
.chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0; }
.chip { border: 1px solid #d7dae1; border-radius: 999px; padding: 4px 10px; background: #fff; cursor: pointer; font: 500 12px system-ui, sans-serif; color: #1f2330; }
.chip:hover, .chip.on { border-color: ${COLORS.brand}; color: ${COLORS.brand}; background: #f5f4ff; }
.bar { height: 8px; border-radius: 4px; background: linear-gradient(90deg, #f59e0b, #e5e7eb 50%, ${COLORS.brand}); position: relative; margin: 6px 0 2px; }
.bar i { position: absolute; top: -3px; width: 4px; height: 14px; border-radius: 2px; background: #1f2330; }
.scale { display: flex; justify-content: space-between; font-size: 11px; color: #8a8f98; }
textarea.in, select.in { width: 100%; border: 1px solid #d7dae1; border-radius: 8px; padding: 7px 9px; font: 13px system-ui, sans-serif; color: #1f2330; background: #fff; }
textarea.in { min-height: 70px; resize: vertical; }
h4 { margin: 12px 0 4px; font: 600 12px system-ui, sans-serif; color: #5b616e; text-transform: uppercase; letter-spacing: .04em; }
ul.tips { margin: 4px 0; padding-left: 18px; }
`;
