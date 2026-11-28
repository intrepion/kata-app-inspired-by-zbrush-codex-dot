import { Viewport, History, download, exportOBJ, clamp } from './core.js';
import { starter, meshFor, adjacency, sculpt, validate } from './model.js';
const $ = (id) => document.getElementById(id), canvas = $('viewport'), storage = 'kata-claywell-v1';
let doc = starter(), dirty = false, brush = 'inflate', wire = false, space = false, drag = null, cursor = null;
const history = new History(20);
const testing = new URLSearchParams(location.search).has('test');
try {
    const text = testing ? null : localStorage.getItem(storage);
    if (text) {
        doc = validate(JSON.parse(text));
        dirty = true;
    }
}
catch {
    $('status').textContent = 'Browser autosave unavailable. Download a project for a backup.';
}
let mesh = meshFor(doc), neighbors = adjacency(mesh);
const viewport = new Viewport(canvas, { grid: false, light: '#424a37', dark: '#252a22' });
viewport.camera = { yaw: -.25, pitch: .12, zoom: 1.75, pan: [0, 25] };
viewport.onResize = render;
const shape = () => ({ id: 'clay', name: doc.name, mesh, color: doc.color, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
function status(t) { $('status').textContent = t; }
function render() { viewport.render([shape()], null, wire); if (cursor && brush !== 'orbit' && !space) {
    let c = viewport.ctx;
    c.strokeStyle = '#e7d2b7b0';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(cursor.x, cursor.y, +$('radius').value / 2, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#e7d2b7a0';
    c.beginPath();
    c.arc(cursor.x, cursor.y, 2, 0, Math.PI * 2);
    c.fill();
} }
function saveLocal() { dirty = true; doc.vertices = mesh.vertices; try {
    !testing && localStorage.setItem(storage, JSON.stringify(doc));
    status('Saved in this browser · Download for a backup');
}
catch {
    status('Browser storage unavailable. Use Save project.');
} }
function ui() { mesh.vertices = doc.vertices; $('project-name').textContent = doc.name; document.querySelector('.canvas-label h2').textContent = doc.name; $('vertex-count').textContent = doc.vertices.length.toLocaleString() + ' vertices'; $('undo').disabled = !history.past.length; $('redo').disabled = !history.future.length; document.querySelectorAll('[data-color]').forEach(b => { b.classList.toggle('active', b.dataset.color === doc.color); b.setAttribute('aria-pressed', String(b.dataset.color === doc.color)); }); render(); }
function chooseBrush(name) { brush = name; document.querySelectorAll('[data-brush]').forEach(b => { b.classList.toggle('active', b.dataset.brush === name); b.setAttribute('aria-pressed', String(b.dataset.brush === name)); }); $('brush-caption').textContent = { inflate: 'BUILD BRUSH', carve: 'CARVE BRUSH', smooth: 'SMOOTH BRUSH', orbit: 'ORBIT VIEW' }[name]; $('mode-label').textContent = name === 'orbit' ? 'ORBIT MODE' : 'SCULPT MODE'; canvas.style.cursor = name === 'orbit' ? 'grab' : 'crosshair'; render(); }
for (const b of document.querySelectorAll('[data-brush]'))
    b.onclick = () => chooseBrush(b.dataset.brush);
$('radius').oninput = () => { $('radius-value').textContent = $('radius').value + ' px'; render(); };
$('strength').oninput = () => $('strength-value').textContent = $('strength').value + '%';
for (const b of document.querySelectorAll('[data-color]'))
    b.onclick = () => { history.push(doc); doc.color = b.dataset.color; saveLocal(); ui(); };
function apply(x, y, alt = false) { let hit = viewport.hit(x, y); if (!hit)
    return 0; let count = sculpt(mesh, hit.point, alt ? 'carve' : brush, (+$('radius').value / 2) / viewport.scale, +$('strength').value / 100, $('symmetry').checked, neighbors); doc.vertices = mesh.vertices; return count; }
const point = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
canvas.oncontextmenu = e => e.preventDefault();
canvas.onpointerdown = e => { if (e.button !== 0 && e.button !== 2)
    return; canvas.focus(); canvas.setPointerCapture(e.pointerId); let p = point(e), orbit = space || brush === 'orbit' || e.button === 2; cursor = p; drag = { ...p, orbit, edited: false }; if (!orbit && viewport.hit(p.x, p.y)) {
    history.push(doc);
    drag.edited = true;
    apply(p.x, p.y, e.altKey);
    render();
} };
canvas.onpointermove = e => { let p = point(e); cursor = p; if (!drag) {
    render();
    return;
} let dx = p.x - drag.x, dy = p.y - drag.y; if (drag.orbit) {
    viewport.camera.yaw += dx * .008;
    viewport.camera.pitch = clamp(viewport.camera.pitch + dy * .008, -1.5, 1.5);
}
else {
    let steps = Math.min(16, Math.max(1, Math.ceil(Math.hypot(dx, dy) / (+$('radius').value * .13))));
    for (let i = 1; i <= steps; i++) {
        let x = drag.x + dx * i / steps, y = drag.y + dy * i / steps;
        if (viewport.hit(x, y)) {
            if (!drag.edited) {
                history.push(doc);
                drag.edited = true;
            }
            apply(x, y, e.altKey);
        }
    }
} drag.x = p.x; drag.y = p.y; render(); };
function finish() { if (drag?.edited) {
    saveLocal();
    ui();
} drag = null; }
canvas.onpointerup = finish;
canvas.onpointercancel = finish;
canvas.onlostpointercapture = finish;
canvas.onpointerleave = () => { if (!drag) {
    cursor = null;
    render();
} };
canvas.onwheel = e => { e.preventDefault(); viewport.camera.zoom = clamp(viewport.camera.zoom * Math.exp(-e.deltaY * .001), .5, 4); render(); };
$('undo').onclick = () => { let d = history.undo(doc); if (d) {
    doc = d;
    saveLocalRestore();
    status('Undone.');
} };
$('redo').onclick = () => { let d = history.redo(doc); if (d) {
    doc = d;
    saveLocalRestore();
    status('Redone.');
} };
function saveLocalRestore() { mesh.vertices = doc.vertices; saveLocal(); ui(); }
$('wire').onclick = () => { wire = !wire; $('wire').classList.toggle('active', wire); $('wire').setAttribute('aria-pressed', String(wire)); render(); };
$('front').onclick = () => { viewport.camera.yaw = 0; viewport.camera.pitch = 0; render(); };
$('reset-view').onclick = () => { viewport.camera = { yaw: -.25, pitch: .12, zoom: 1.75, pan: [0, 25] }; render(); };
for (let b of document.querySelectorAll('[data-form]'))
    b.onclick = () => { if (dirty && !confirm('Replace the current sculpture? You can undo this.'))
        return; history.push(doc); doc = starter(b.dataset.form); saveLocalRestore(); $('reset-view').click(); status('Fresh clay. Your previous sculpt is one undo away.'); };
$('save').onclick = () => { download('my-sculpt.claywell', JSON.stringify(doc)); dirty = false; status('Editable project downloaded. Keep it somewhere safe.'); };
$('export').onclick = () => { download('claywell-sculpt.obj', exportOBJ([shape()]), 'text/plain'); status('OBJ mesh downloaded · geometry only, no material.'); };
$('open').onclick = () => $('file').click();
$('file').onchange = async () => { let file = $('file').files[0]; $('file').value = ''; if (!file)
    return; try {
    if (file.size > 1024 * 1024)
        throw Error('Project files must be under 1 MB.');
    let d = validate(JSON.parse(await file.text()));
    if (dirty && !confirm('Replace the current sculpture? You can undo this.'))
        return;
    history.push(doc);
    doc = d;
    saveLocalRestore();
    status('Project opened.');
}
catch (e) {
    status('Could not open: ' + e.message);
} };
document.addEventListener('keydown', e => {
    if (/INPUT|TEXTAREA/.test(document.activeElement.tagName))
        return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        $(e.shiftKey ? 'redo' : 'undo').click();
        return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        $('save').click();
        return;
    }
    if (e.ctrlKey || e.metaKey)
        return;
    if ({ b: 'inflate', c: 'carve', s: 'smooth', o: 'orbit' }[key])
        chooseBrush({ b: 'inflate', c: 'carve', s: 'smooth', o: 'orbit' }[key]);
    if (key === 'x')
        $('symmetry').checked = !$('symmetry').checked;
    if (document.activeElement === canvas) {
        if (e.code === 'Space') {
            e.preventDefault();
            space = true;
            render();
        }
        if (e.key.startsWith('Arrow')) {
            e.preventDefault();
            cursor ??= { x: viewport.width / 2, y: viewport.height / 2 };
            let step = e.shiftKey ? 20 : 5;
            if (e.key === 'ArrowLeft')
                cursor.x -= step;
            if (e.key === 'ArrowRight')
                cursor.x += step;
            if (e.key === 'ArrowUp')
                cursor.y -= step;
            if (e.key === 'ArrowDown')
                cursor.y += step;
            cursor.x = clamp(cursor.x, 0, viewport.width);
            cursor.y = clamp(cursor.y, 0, viewport.height);
            render();
        }
        if (e.key === 'Enter' && brush !== 'orbit') {
            e.preventDefault();
            cursor ??= { x: viewport.width / 2, y: viewport.height / 2 };
            if (viewport.hit(cursor.x, cursor.y)) {
                history.push(doc);
                apply(cursor.x, cursor.y, e.altKey);
                saveLocal();
                ui();
            }
        }
    }
});
document.addEventListener('keyup', e => { if (e.code === 'Space') {
    space = false;
    render();
} });
window.addEventListener('blur', () => { space = false; finish(); });
ui();
