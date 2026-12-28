// noprotect  (solo hace falta en el editor web de p5.js)
/* ============================================================
   TRAZADAS · tipografía generativa con barras

   Cada barra es una columna de color. Ninguna contiene una letra
   por sí sola: el nombre aparece cuando todas se colocan.

   RATÓN / DEDO  empuja las barras        CLIC     siguiente nombre
   ESPACIO       pausa                    F        modo exposición
   ============================================================ */

// ---------- 1. LO QUE PUEDES CAMBIAR ----------
const BARRAS = 135;        // número de barras (los nombres incluidos están leídos a 135)
const CRUCE = 3;           // segundos que tarda una barra en cruzar
const COLORES = ['#692033', '#D23633', '#DA6354', '#F3EFDF'];   // con los que se abre: fondo, medio, claro, letra
const ORDEN = ['TRAZADAS', 'Marisa Gallén', 'Cristina Grau', 'Pilar de Insausti', 'Sandra Figuerola', 'Ana Juan'];
const AJUSTES = {                   // tamaño y posición con los que se abre cada nombre, en %
  // 'Ana Juan': { t: 120, x: 0, y: -10 },   // t: tamaño, x: - izquierda / + derecha, y: - arriba / + abajo
  // 'Marisa Gallén': { al: ['c', 'c'] },     // cada línea: i izquierda, c centro, d derecha
};
const PALETAS = {          // siempre en este orden: oscuro, medio, claro, luz
  'Coral':          ['#692033', '#D23633', '#DA6354', '#F3EFDF'],
  'Lila':           ['#691E19', '#D2353F', '#D5AECE', '#F3EFDF'],
  'Blanco y negro': ['#0F0F0F', '#616161', '#C7C7C7', '#FFFFFF'],
};

// ---------- 2. MEDIDAS INTERNAS ----------
const AN = 1360, AL = 1920;          // página de trabajo (17 x 24)
const MARGEN = 2300;                 // cuánto se prolonga cada barra fuera de la página
const LARGO = AL + MARGEN * 2;
let extra = 0;                       // cuánto se ve por encima y por debajo de la página

let palabras = [];                   // [{nombre, formas, columnas}] en el orden en que salen
let actual, siguiente, reloj = -0.6, vuelta = 0;
let pausa = false, saltar = false, cola = null, recien = true;
let empuje, veloc, antes;            // física del ratón, una por barra
let trama, tinta, lienzo, ui = {}, fuente = '"Instrument Serif", Georgia, serif', exportando = false, tiempo = 0;
let expo = false;                    // modo exposición: solo la pieza
const quieta = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);

// ---------- 3. ARRANQUE ----------
function setup() {
  lienzo = createCanvas(100, 100);
  lienzo.parent('pieza');
  lienzo.elt.setAttribute('role', 'img');
  empuje = new Float32Array(BARRAS);
  veloc = new Float32Array(BARRAS);
  palabras = [{ nombre: 'Barras', columnas: tramaInicial() }, ...ORDEN.filter(n => FORMAS[n]).map(n => palabraIncluida(n))];
  actual = palabras[0]; siguiente = palabras[1];
  crearControles();
  elegirPaleta();
  ajustar();
  $('pieza').classList.add('lista');
  recuperar();
}

// ---------- 4. CADA FOTOGRAMA ----------
function draw() {
  if (exportando) return;
  tiempo += min(deltaTime, 50) / 1000;
  const prisa = cola || saltar ? 2 : 1;             // si has elegido un nombre, no te hace esperar
  const dt = min(deltaTime, 50) / 1000 * ui.velocidad.value() * prisa;
  if (!pausa) avanzar(dt);
  moverConRaton();
  pintar();
  marcarIndice();
}

function avanzar(dt) {
  reloj = quieta && !exportando ? CRUCE + 1 : reloj + dt;
  const fin = final();
  if (editando && !exportando && siguiente === editando && !cola) { reloj = min(reloj, fin); return; }   // mientras ajustas un nombre, se queda quieto
  if (reloj > fin && (saltar || cola || ((!quieta || exportando) && reloj > fin + ui.quieto.value()))) {
    actual = siguiente;
    siguiente = cola || detras(actual);
    cola = null; saltar = false; reloj = 0; vuelta++; recien = true;
  }
}

// La que va después en la lista; tras la última, vuelve la trama de barras
const detras = p => palabras[(palabras.indexOf(p) + 1) % palabras.length];
// Momento en que la última barra ya se ha posado
const final = () => CRUCE + 0.9 * ui.ola.value();

// Dónde está cada barra: el texto viejo sale por un lado y el nuevo entra por el otro
function estado(i) {
  const lado = i % 2 ? 1 : -1;                          // impares suben, pares bajan
  const p = constrain((reloj - retraso(i)) / CRUCE, 0, 1);
  const k = curva(p), viaje = AL + 60 + 2 * max(0, extra);
  const vivo = lerp(0.6, 0.22, suave((reloj - 1.5) / 2.2));
  const onda = lerp(0.22, vivo, suave(p)) * ola(i, tiempo) * ui.onda.value();
  const deriva = actual === palabras[0] ? -lado * 26 * max(0, reloj) : 0;
  return { lado, k, entra: (1 - k) * viaje * lado + onda, sale: -lado * k * viaje + onda + deriva };
}

// Las oleadas: cada vuelta empiezan por un sitio distinto
function retraso(i) {
  const x = i / (BARRAS - 1), c = abs(x - 0.5) * 2;
  const origen = [c, 1 - x, x, 1 - c][vuelta % 4];
  return ui.ola.value() * (0.65 * suave(origen) + 0.25 * (0.5 + 0.5 * sin(i * 0.05 + vuelta * 1.9)));
}
const ola = (i, s) => 26 * Math.sin(i * 0.082 - s * 1.35) + 12 * Math.sin(i * 0.037 + s * 0.9);

// Cada barra es un muelle: el cursor la empuja y ella vuelve a su sitio
function moverConRaton() {
  const dentro = !editando && mouseX > 0 && mouseX < width && mouseY > 0 && mouseY < height;
  const fuerza = dentro ? constrain((mouseY - pmouseY) / height, -0.08, 0.08) * ui.raton.value() : 0;
  const roce = dentro ? min(abs(mouseX - pmouseX) / width, 0.08) * ui.raton.value() : 0;
  for (let i = 0; i < BARRAS; i++) {
    const d = (i + 0.5) / BARRAS - mouseX / width, cerca = Math.exp(-d * d * 160), lado = i % 2 ? 1 : -1;
    veloc[i] += cerca * (fuerza * 420 + lado * roce * 300);
    veloc[i] = (veloc[i] - empuje[i] * 0.035) * 0.9;
    empuje[i] += veloc[i];
  }
}

// ---------- 5. EL DIBUJO ----------
function pintar() {
  calcular();
  drawingContext.imageSmoothingEnabled = false;         // bordes de barra limpios
  image(trama, 0, 0, width, height);
}

function calcular() {
  const filas = trama.height, paso = (AL + 2 * extra) / filas, dif = ui.difuminado.value();
  const vieja = actual.columnas, nueva = siguiente.columnas;
  trama.loadPixels();
  const px = new Uint32Array(trama.pixels.buffer, trama.pixels.byteOffset, BARRAS * filas);
  for (let i = 0; i < BARRAS; i++) {
    const e = estado(i), k = e.k, h = empuje[i], entra = e.entra + h, sale = e.sale + h;
    // desenfoque de movimiento: cuánto ha viajado la barra desde el fotograma anterior
    const j = i * 2, m1 = recien ? 0 : min(abs(entra - antes[j]), 200) / 2, m0 = recien ? 0 : min(abs(sale - antes[j + 1]), 200) / 2;
    antes[j] = entra; antes[j + 1] = sale;
    const b1 = dif * pow(1 - k, 1.15) + m1 + abs(h) * 0.12, b0 = dif * pow(k, 0.8) + m0 + abs(h) * 0.12;
    const costura = e.lado < 0 ? AL + extra + entra : entra - extra, ancho = 30 + (dif + 20) * sin(PI * k);
    const N = nueva[i], V = vieja[i];
    for (let f = 0; f < filas; f++) {
      const y = f * paso - extra;
      const mz = k <= 0 ? 0 : k >= 1 ? 1 : suave(0.5 + (e.lado < 0 ? costura - y : y - costura) / (2 * ancho));
      const v1 = mz > 0 ? media(N, y - entra - b1, y - entra + paso + b1) : 0;
      const v0 = mz < 1 ? media(V, y - sale - b0, y - sale + paso + b0) : 0;
      px[f * BARRAS + i] = tinta[(v0 + (v1 - v0) * mz) * 341 | 0];
    }
  }
  recien = false;
  trama.updatePixels();
}

// Color medio de un trozo de barra. Las columnas guardan sumas acumuladas,
// así difuminar mucho cuesta lo mismo que difuminar poco.
function media(col, a, b) {
  a += MARGEN; b += MARGEN;
  if (a < 0) a = 0; if (b > LARGO - 1) b = LARGO - 1; if (b < a + 0.5) b = a + 0.5;
  const ia = a | 0, ib = b | 0;
  const sa = col[ia] + (col[ia + 1] - col[ia]) * (a - ia), sb = col[ib] + (col[ib + 1] - col[ib]) * (b - ib);
  return constrain((sb - sa) / (b - a), 0, 3);
}

// ---------- 6. DE LETRA A DEGRADADO ----------
// Una barra es una lista de paradas [altura, tono]: 0 oscuro, 1 medio, 2 claro, 3 luz
function acumular(paradas) {
  const s = new Float32Array(LARGO + 1); let n = 0;
  for (let z = 0; z < LARGO; z++) {
    const y = z + 0.5 - MARGEN;
    while (n < paradas.length && paradas[n][0] <= y) n++;
    let v;
    if (n === 0) v = paradas[0][1];
    else if (n === paradas.length) v = paradas[n - 1][1];
    else { const [a, va] = paradas[n - 1], [b, vb] = paradas[n]; v = va + (vb - va) * (y - a) / (b - a); }
    s[z + 1] = s[z] + v;
  }
  return s;
}

// formas[i] = tramos [arriba, abajo] que la letra ocupa en la barra i
function tejer(formas, fundir) {
  const techo = [0, 1].map(imp => Math.min(700, ...formas.filter(f => f.length).map(f => imp ? AL - f[f.length - 1][1] : f[0][0])));
  return formas.map((f, i) => {
    const imp = i % 2;                                  // las impares van boca abajo: por eso se entrelazan
    const tr = imp ? f.map(([a, b]) => [AL - b, AL - a]).reverse() : f;
    const g = tr.length ? tr[0][0] : 700;
    const h = Math.min(g, techo[imp] + 50) * (0.52 + 0.24 * Math.sin(i * 0.12 + (imp ? 2.2 : 0.4)) + 0.08 * Math.sin(i * 0.31));
    const p = [[-1500, 0], [-850, 1], [-380, 2], [-40, 3], [h * 0.45, 2], [h, 1]];
    if (!tr.length) {
      // sin letra: si la palabra es pequeña o está a un lado, el fondo se funde poco a poco con el de las barras vecinas
      let n = 0, v = null;
      if (fundir) for (let d = 2; d < 60 && !v; d += 2) for (const j of [i - d, i + d]) if (!v && formas[j] && formas[j].length) { v = formas[j]; n = 1 - suave((d - 2) / 58); }
      const g0 = v ? (imp ? AL - v[v.length - 1][1] : v[0][0]) : 700, b0 = v ? (imp ? AL - v[0][0] : v[v.length - 1][1]) + 50 : 0, m = (a, b) => a + (b - a) * n;
      const alto = m(h, Math.min(g0, techo[imp] + 50) * h / Math.min(700, techo[imp] + 50));
      if (v) { p[4][0] = alto * 0.45; p[5][0] = alto; p.push([m(700, g0), 0]); }
      p.push([m(AL * 0.6, b0), n], [m(AL, AL + 100), 1 - n], [AL + 700 + 100 * n, n]);
    }
    else {
      p.push([g, 0]);
      tr.forEach(([a, b], k) => {
        const sig = tr[k + 1] ? tr[k + 1][0] : null, hueco = (sig ?? AL + 300) - b;
        const c = Math.min(70, hueco * 0.35, (b - a) * 0.6 + 14);
        p.push([a, 3], [Math.max(a + (b - a) * 0.7, b - 16), 2.62], [b + c * 0.45, 2], [b + c, 1]);
        p.push(sig !== null ? [sig, 0] : [Math.max(b + c + 60, AL + 100), 0]);
      });
      p.push([AL + 800, 1]);
    }
    return acumular(imp ? p.map(([y, t]) => [AL - y, t]).reverse() : p);
  });
}

// La trama del principio: cada barra con sus propios cortes
function tramaInicial() {
  const r = x => x - Math.floor(x);
  return Array.from({ length: BARRAS }, (_, i) => {
    const largo = AL * (0.62 + 0.5 * r(i * 0.7548776662 + 0.37)), p = [];
    let y = -largo * r(i * 0.6180339887 + 0.13) - largo;
    while (y < AL + largo) { p.push([y, 3], [y + largo, 0]); y += largo; }
    return acumular(i % 2 ? p.map(([q, t]) => [AL - q, t]).reverse() : p);
  });
}

// Escribe un texto en un lienzo oculto y mira qué alturas pisa en cada barra
function leerTexto(txt, a, m) {
  const c = document.createElement('canvas'); c.width = AN; c.height = AL;
  const g = c.getContext('2d', { willReadFrequently: true });
  const lineas = repartir(txt, (a && a.l) || 2), n = lineas.length;
  g.font = '100px ' + fuente;
  const cuerpo = Math.min(620, 100 * (AN - 90) / Math.max(...lineas.map(l => g.measureText(l).width)), n > 2 ? (AL - 120) / (n * 1.05) : 1e9);
  g.font = cuerpo + 'px ' + fuente;
  const alto = n > 2 ? cuerpo * 1.05 : Math.max(cuerpo * 1.05, 420), y0 = AL / 2 + cuerpo * 0.3 - (n - 1) * alto / 2;
  if (m) g.setTransform(m.s, 0, 0, m.s, m.tx, m.ty);
  lineas.forEach((l, k) => {
    const lado = ladoDe({ ajuste: a || { al: [] } }, k, n);
    g.textAlign = { i: 'left', c: 'center', d: 'right' }[lado];
    g.fillText(l, { i: 45, c: AN / 2, d: AN - 45 }[lado], y0 + k * alto);
  });
  const d = g.getImageData(0, 0, AN, AL).data;
  return Array.from({ length: BARRAS }, (_, i) => {
    const x0 = Math.round(i * AN / BARRAS), x1 = Math.round((i + 1) * AN / BARRAS), o = [];
    let ini = -1;
    for (let y = 0; y <= AL; y++) {
      let s = 0; if (y < AL) for (let x = x0; x < x1; x++) s += d[(y * AN + x) * 4 + 3];
      const hay = s / (x1 - x0) > 108;
      if (hay && ini < 0) ini = y;
      if (!hay && ini >= 0) { if (y - ini > 4) { if (o.length && ini - o[o.length - 1][1] < 7) o[o.length - 1][1] = y; else o.push([ini, y]); } ini = -1; }
    }
    return o;
  });
}

// ---------- 7. AYUDAS ----------
const suave = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
// curva de movimiento: salida ágil y frenada muy larga
const CURVA = (() => {
  const f = (a, b, s) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s, t = [];
  for (let i = 0; i <= 1000; i++) { let lo = 0, hi = 1; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; f(0.45, 0.15, m) < i / 1000 ? lo = m : hi = m; } t.push(f(0, 1, lo)); }
  return t;
})();
const curva = p => { const x = p * 1000, i = Math.min(999, x | 0); return CURVA[i] + (CURVA[i + 1] - CURVA[i]) * (x - i); };

let colores = [...COLORES];
const PARTES = ['Fondo', 'Medio', 'Claro', 'Letra'];
function elegirPaleta() {
  document.documentElement.style.setProperty('--tinta', oscuridad(colores[0]) < 0.12 ? colores[0] : '#3A1A22');
  colores.forEach((c, i) => { $('color' + i).value = c; });
  document.querySelectorAll('#paletas button').forEach(b => b.setAttribute('aria-pressed', PALETAS[b.dataset.p].join() === colores.join().toUpperCase()));
  const t = colores.map(h => [1, 3, 5].map(q => parseInt(h.slice(q, q + 2), 16)));
  tinta = new Uint32Array(1025);
  for (let i = 0; i <= 1024; i++) {
    const v = Math.min(3, i / 341), n = Math.min(2, v | 0), q = v - n, c = [0, 1, 2].map(k => Math.round(t[n][k] + (t[n + 1][k] - t[n][k]) * q));
    tinta[i] = (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0;
  }
}

// Luminancia de un color, para que el texto de la página siempre se lea
const oscuridad = h => [1, 3, 5].reduce((s, q, k) => s + [0.2126, 0.7152, 0.0722][k] * (parseInt(h.slice(q, q + 2), 16) / 255) ** 2.2, 0);

// Cada barra ocupa siempre un número entero de píxeles, para que todas midan lo mismo
function ajustar() {
  const d = pixelDensity(), aw = document.documentElement.clientWidth, ah = innerHeight;
  const estrecho = aw < 640 && !expo;
  const ideal = expo ? min(aw, ah * 17 / 24) : estrecho ? min(aw, ah * 0.5 * 17 / 24) : min(aw * 0.62, ah / 0.78 * 17 / 24);  // puede recortar un poco arriba y abajo para verse más grande
  let barra = max(1, estrecho ? floor(ideal * d / BARRAS) : round(ideal * d / BARRAS));
  if (!estrecho && (barra * BARRAS / d > aw * (expo ? 1 : 0.64) || barra * BARRAS / d * 24 / 17 > ah * (expo ? 1.08 : 1.34))) barra = max(1, barra - 1);
  const w = barra * BARRAS / d, pagina = w * 24 / 17, alto = estrecho ? round(pagina) : ah;
  extra = (alto / pagina - 1) * AL / 2;                 // si la pantalla es más alta, las barras siguen hasta el borde
  resizeCanvas(w, alto);
  const z = estrecho ? ideal / w : 1;
  lienzo.elt.style.width = w * z + 'px'; lienzo.elt.style.height = alto * z + 'px';
  trama = createImage(BARRAS, min(1920, round(height * d)));
  antes = new Float32Array(BARRAS * 2); recien = true;
}

function windowResized() { if (!exportando) ajustar(); }

// ---------- 8. LA PÁGINA ----------
const MANDOS = {                     // [texto, mínimo, máximo, paso, valor inicial, unidad]
  velocidad:  ['Velocidad', 0.2, 2.5, 0.05, 1, ' ×'],
  quieto:     ['Tiempo de lectura', 0, 5, 0.1, 1, ' s'],
  difuminado: ['Difuminado', 0, 320, 5, 170, ''],
  onda:       ['Ondulación', 0, 4, 0.1, 1, ''],
  ola:        ['Desfase entre barras', 0, 3, 0.1, 1, ''],
  raton:      ['Fuerza del ratón', 0, 4, 0.1, 1.5, ''],
};
function crearControles() {
  $('mandos').innerHTML = Object.entries(MANDOS).map(([id, [t, a, b, p, v]]) => '<label for="' + id + '"><span>' + t + '<output id="v-' + id + '"></output></span><input type="range" id="' + id + '" min="' + a + '" max="' + b + '" step="' + p + '" value="' + v + '"></label>').join('');
  for (const id in MANDOS) { ui[id] = { value: () => Number($(id).value) }; $(id).oninput = () => { verMando(id); guardarEstado(); }; verMando(id); }
  $('colores').innerHTML = PARTES.map((p, i) => '<label><input type="color" id="color' + i + '"><span>' + p + '</span></label>').join('');
  PARTES.forEach((p, i) => { $('color' + i).oninput = e => { colores[i] = e.target.value.toUpperCase(); elegirPaleta(); guardarEstado(); }; });
  $('paletas').innerHTML = Object.keys(PALETAS).map(p => '<button type="button" data-p="' + p + '"><b>' + PALETAS[p].map(c => '<i style="background:' + c + '"></i>').join('') + '</b>' + p + '</button>').join('');
  $('paletas').onclick = e => { const b = e.target.closest('button'); if (b) { colores = [...PALETAS[b.dataset.p]]; elegirPaleta(); guardarEstado(); } };
  $('pausa').onclick = pausar;
  $('ver').onclick = () => exponer(true);
  $('salir').onclick = () => exponer(false);
  $('inicio').onclick = restablecer;
  $('otro').onsubmit = e => { e.preventDefault(); tejerNombre(); };
  $('fuente').onchange = e => { if (e.target.files[0]) cargarFuente(e.target.files[0]); };
  $('video').onclick = () => exportarVideo(8);
  $('videoalto').onclick = () => exportarVideo(16);
  $('imagen').onclick = exportarImagen;
  prepararDescargas();
  prepararArrastre();
  pintarLista();
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) exponer(false); });
}
function verMando(id) { $('v-' + id).textContent = Number($(id).value).toLocaleString('es') + MANDOS[id][5]; }
function avisar(t, accion, hacer) {
  $('aviso').textContent = t;
  if (accion) { const b = document.createElement('button'); b.type = 'button'; b.textContent = accion; b.onclick = hacer; $('aviso').append(' ', b); }
}

function restablecer() {
  for (const id in MANDOS) { $(id).value = MANDOS[id][4]; verMando(id); }
  colores = [...COLORES]; elegirPaleta(); guardarEstado();
}

// ----- la lista de nombres -----
const palabraIncluida = (nombre, a) => colocar({ nombre, base: descifrar(FORMAS[nombre]), ajuste: leerAjuste(a || AJUSTES[nombre]) });
const palabraPropia = (nombre, formas, letra, a) => colocar({ nombre, formas, base: formas, letra, ajuste: leerAjuste(a) });

// ----- tamaño y posición de cada nombre -----
const AJUSTE = {                     // [texto, mínimo, máximo, valor inicial]
  t: ['Tamaño', 30, 250, 100],
  x: ['Izquierda o derecha', -60, 60, 0],
  y: ['Arriba o abajo', -60, 60, 0],
};
let editando = null;                 // el nombre que se está ajustando
function leerAjuste(a) {
  const o = {};
  for (const k in AJUSTE) { const [, lo, hi, v] = AJUSTE[k], n = a && a[k]; o[k] = Number.isFinite(n) ? constrain(n, lo, hi) : v; }
  o.l = a && a.l >= 1 && a.l <= 6 ? Math.round(a.l) : null;                                    // en cuántas líneas va (null: automático)
  o.al = a && Array.isArray(a.al) ? a.al.slice(0, 6).map(v => 'icd'.includes(v) ? v : null) : [];   // cada línea: i izquierda, c centro, d derecha
  return o;
}
const sinAjuste = a => a.t === 100 && !a.x && !a.y;

// ----- líneas y alineación -----
let fuenteLista = false;
const sePuedeLeer = p => fuenteLista && !!p.letra && p.letra === fuente;
const cuantas = p => p.formas ? Math.min(p.ajuste.l || 2, p.nombre.trim().split(/\s+/).length) : 2;
// Reparte las palabras en n líneas lo más iguales posible
function repartir(txt, n) {
  const pal = txt.trim().split(/\s+/), memo = {};
  const mejor = (i, k) => {                              // [coste, líneas] de colocar pal[i...] en k líneas
    const id = i + '-' + k; if (memo[id]) return memo[id];
    if (k === 1) { const l = pal.slice(i).join(' '); return memo[id] = [l.length ** 2, [l]]; }
    let m = null;
    for (let j = i + 1; j <= pal.length - k + 1; j++) { const l = pal.slice(i, j).join(' '), q = mejor(j, k - 1), c = l.length ** 2 + q[0]; if (!m || c < m[0]) m = [c, [l, ...q[1]]]; }
    return memo[id] = m;
  };
  return mejor(0, constrain(n, 1, pal.length))[1];
}
// De serie van escalonadas: la primera a la izquierda, la última a la derecha
const ladoDe = (p, k, n) => p.ajuste.al[k] || (n < 2 ? 'c' : k === 0 ? 'i' : k === n - 1 ? 'd' : 'c');
function componer(p) {
  const clave = JSON.stringify([p.ajuste.l, p.ajuste.al, sePuedeLeer(p) && fuente]);
  if (p.clave === clave) return;
  p.clave = clave;
  if (!p.original) p.original = p.base;
  if (sePuedeLeer(p)) { p.base = p.formas = p.original = leerTexto(p.nombre, p.ajuste); return; }
  p.base = p.ajuste.al.some(Boolean) ? alinear(p.original, p.ajuste.al, cuantas(p)) : p.original;
}
// Sin la fuente a mano: separa las líneas por los huecos vacíos y desliza cada una
function alinear(formas, al, n) {
  const lleno = new Uint8Array(AL + 1), huecos = [];
  formas.forEach(f => f.forEach(([a, b]) => lleno.fill(1, Math.max(0, Math.floor(a)), Math.ceil(b))));
  let ini = -1, visto = false;
  for (let y = 0; y < AL; y++) {
    if (lleno[y]) { if (visto && ini >= 0) huecos.push([ini, y]); visto = true; ini = -1; } else if (ini < 0) ini = y;
  }
  const cortes = huecos.sort((a, b) => b[1] - b[0] - a[1] + a[0]).slice(0, n - 1).map(([a, b]) => (a + b) / 2).sort((a, b) => a - b);
  const linea = t => cortes.filter(c => t[0] > c).length, lim = [];
  formas.forEach((f, i) => f.forEach(t => { const k = linea(t), l = lim[k] = lim[k] || [i, i]; l[0] = Math.min(l[0], i); l[1] = Math.max(l[1], i); }));
  const vivas = lim.filter(Boolean), x0 = Math.min(...vivas.map(l => l[0])), x1 = Math.max(...vivas.map(l => l[1]));
  const o = formas.map(() => []);
  formas.forEach((f, i) => f.forEach(t => {
    const k = linea(t), [a, b] = lim[k], d = { i: x0 - a, d: x1 - b, c: Math.round((x0 + x1 - a - b) / 2) }[al[k]] || 0;
    o[i + d].push(t);
  }));
  return o;
}

// Agranda y mueve la palabra desde su propio centro, y vuelve a tejer las barras
function colocar(p) {
  componer(p);
  const { t, x, y } = p.ajuste, s = t / 100, paso = AN / BARRAS;
  if (sinAjuste(p.ajuste)) { p.columnas = tejer(p.base, p.ajuste.al.some(Boolean)); return p; }
  let x0 = BARRAS, x1 = 0, y0 = AL, y1 = 0;
  p.base.forEach((f, i) => { if (f.length) { x0 = Math.min(x0, i); x1 = Math.max(x1, i + 1); y0 = Math.min(y0, f[0][0]); y1 = Math.max(y1, f[f.length - 1][1]); } });
  const cx = (x0 + x1) / 2 * paso, cy = (y0 + y1) / 2;
  const tx = cx * (1 - s) + x / 100 * AN, ty = cy * (1 - s) + y / 100 * AL;
  let formas;
  if (sePuedeLeer(p)) formas = leerTexto(p.nombre, p.ajuste, { s, tx, ty });      // con la fuente a mano, se vuelve a leer: más nítido
  else formas = p.base.map((_, i) => {
    const u = ((i + 0.5) * paso - tx) / s / paso - 0.5, n = Math.floor(u), q = u - n, A = p.base[n] || [], B = p.base[n + 1] || [];
    const igual = A.length === B.length && A.every((a, k) => a[0] < B[k][1] && B[k][0] < a[1]);
    return (igual ? A.map((a, k) => a.map((v, j) => v + (B[k][j] - v) * q)) : q < 0.5 ? A : B).map(a => a.map(v => v * s + ty));
  });
  p.columnas = tejer(formas.map(f => f.map(([a, b]) => [Math.max(8, a), Math.min(AL - 8, b)]).filter(([a, b]) => b - a > 3)), true);
  return p;
}
let pendiente = 0;
function recolocar(p) {              // como mucho una vez por fotograma
  for (const k in AJUSTE) { const e = $('a-' + k); if (e && p === editando) { e.value = p.ajuste[k]; $('va-' + k).textContent = decir(k, p.ajuste[k]); } }
  if (!pendiente) pendiente = requestAnimationFrame(() => { pendiente = 0; colocar(p); guardarEstado(); });
}
const decir = (k, v) => k === 't' ? v.toLocaleString('es') + ' %' : !v ? 'centro' : Math.abs(v).toLocaleString('es') + ' % ' + (k === 'x' ? (v < 0 ? 'izquierda' : 'derecha') : v < 0 ? 'arriba' : 'abajo');
function abrirAjuste(p) {
  if (exportando) return;
  editando = editando === p ? null : p;
  $('pieza').classList.toggle('moviendo', !!editando);
  if (editando) ir(p);
  pintarLista();
  const li = [...$('nombres').children].find(l => l.palabra === p); if (li) { li.querySelector('.ajustar').focus({ preventScroll: true }); li.scrollIntoView({ block: innerWidth < 640 ? 'start' : 'nearest' }); }
}
function cerrarAjuste() { editando = null; $('pieza').classList.remove('moviendo'); }
const LADOS = { i: 'Izquierda', c: 'Centro', d: 'Derecha' };
const TRAZOS = { i: 'M2 4h12M2 8h7M2 12h10', c: 'M2 4h12M4.5 8h7M3 12h10', d: 'M2 4h12M7 8h7M4 12h10' };
function pintarLineas(p, caja) {
  const total = p.formas ? p.nombre.trim().split(/\s+/).length : 2, n = cuantas(p), l = p.formas ? repartir(p.nombre, n) : ['Primera línea', 'Segunda línea'];
  caja.textContent = '';
  const boton = (t, pulsado, hacer, icono) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', pulsado);
    if (icono) { b.innerHTML = '<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"><path d="' + icono + '" stroke="currentColor" stroke-width="1.5"/></svg>'; b.setAttribute('aria-label', t); b.title = t; } else b.textContent = t;
    b.onclick = () => { const i = [...caja.querySelectorAll('button')].indexOf(b); hacer(); recolocar(p); pintarLineas(p, caja); const q = caja.querySelectorAll('button')[i]; if (q) q.focus({ preventScroll: true }); };
    return b;
  };
  const fila = (t, bs) => { const f = document.createElement('div'), s = document.createElement('span'); f.className = 'renglon'; f.setAttribute('role', 'group'); f.setAttribute('aria-label', t); s.textContent = t; f.append(s, ...bs); caja.append(f); };
  if (total > 1 && sePuedeLeer(p)) fila('Líneas', Array.from({ length: Math.min(6, total) }, (_, i) => boton(String(i + 1), i + 1 === n, () => { p.ajuste.l = i + 1; p.ajuste.al = []; })));
  l.forEach((t, k) => fila(l.length > 1 && p.formas ? '«' + t + '»' : l.length > 1 ? t : 'Alineación', Object.keys(LADOS).map(c => boton(LADOS[c] + ': ' + t, ladoDe(p, k, l.length) === c, () => { p.ajuste.al = l.map((_, j) => j === k ? c : ladoDe(p, j, l.length)); }, TRAZOS[c]))));
}
function panelAjuste(p) {
  const d = document.createElement('div'); d.className = 'panel'; d.id = 'panel';
  d.innerHTML = '<div id="lineas"></div><p class="nota">También puedes arrastrar el nombre sobre la pieza.</p>' + Object.entries(AJUSTE).map(([k, [t, a, b]]) => '<label for="a-' + k + '"><span>' + t + '<output id="va-' + k + '">' + decir(k, p.ajuste[k]) + '</output></span><input type="range" id="a-' + k + '" min="' + a + '" max="' + b + '" step="1" value="' + p.ajuste[k] + '"></label>').join('')
    + '<div class="fila"><button type="button" id="a-cero">Restablecer</button><button type="button" id="a-todos">Mismo tamaño en todos</button></div>';
  pintarLineas(p, d.querySelector('#lineas'));
  d.oninput = e => { const k = e.target.id.slice(2); p.ajuste[k] = Number(e.target.value); recolocar(p); };
  d.onclick = e => {
    if (e.target.id === 'a-cero') { p.ajuste = leerAjuste(); if (p.formas && !sePuedeLeer(p)) { const n = cuantas(p); p.ajuste.al = Array.from({ length: n }, (_, k) => ladoDe(p, k, n)); } recolocar(p); pintarLineas(p, $('lineas')); }
    if (e.target.id === 'a-todos') {
      const antes = palabras.slice(1).map(q => [q, q.ajuste.t]);
      const poner = l => { l.forEach(([q, t]) => { q.ajuste.t = t; colocar(q); }); guardarEstado(); if (editando) recolocar(editando); };
      poner(antes.map(([q]) => [q, p.ajuste.t]));
      avisar('Todos los nombres están al ' + decir('t', p.ajuste.t) + '.', 'Deshacer', () => { poner(antes); avisar(''); });
    }
  };
  return d;
}
// Arrastrar el nombre directamente sobre la pieza
function prepararArrastre() {
  const c = lienzo.elt; let ini = null;
  c.addEventListener('pointerdown', e => {
    if (!editando || exportando || e.button || siguiente !== editando) return;
    ini = { p: editando, px: e.clientX, py: e.clientY, x: editando.ajuste.x, y: editando.ajuste.y }; c.setPointerCapture(e.pointerId);
  });
  c.addEventListener('pointermove', e => {
    if (!ini || ini.p !== editando) return;
    const w = c.getBoundingClientRect().width;
    ini.p.ajuste.x = constrain(Math.round(ini.x + (e.clientX - ini.px) / w * 100), AJUSTE.x[1], AJUSTE.x[2]);
    ini.p.ajuste.y = constrain(Math.round(ini.y + (e.clientY - ini.py) / (w * 24 / 17) * 100), AJUSTE.y[1], AJUSTE.y[2]);
    recolocar(ini.p);
  });
  ['pointerup', 'pointercancel'].forEach(t => c.addEventListener(t, () => { ini = null; }));
}
const ASA = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 2v12M8 2v12M13 2v12" stroke="currentColor" stroke-width="1.5"/></svg>';
const ASPA = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.5"/></svg>';
function pintarLista() {
  const ul = $('nombres'); ul.textContent = '';
  palabras.slice(1).forEach(p => {
    const li = document.createElement('li'), mover = document.createElement('button'), ver = document.createElement('button'), ajuste = document.createElement('button'), quitar = document.createElement('button');
    [mover, ver, ajuste, quitar].forEach(b => { b.type = 'button'; });
    mover.className = 'asa'; mover.innerHTML = ASA; mover.setAttribute('aria-label', 'Mover ' + p.nombre + ' con las flechas arriba y abajo');
    ver.className = 'nombre'; ver.textContent = p.nombre; ver.onclick = () => { if (editando && editando !== p) { cerrarAjuste(); pintarLista(); } ir(p); };
    ajuste.className = 'ajustar'; ajuste.textContent = editando === p ? 'Listo' : 'Ajustar'; ajuste.setAttribute('aria-expanded', editando === p); ajuste.setAttribute('aria-label', ajuste.textContent + ': tamaño y posición de ' + p.nombre); ajuste.onclick = () => abrirAjuste(p);
    quitar.className = 'quitar'; quitar.innerHTML = ASPA; quitar.setAttribute('aria-label', 'Quitar ' + p.nombre); quitar.disabled = palabras.length < 3;
    quitar.onclick = () => quitarNombre(p);
    li.palabra = p; li.append(mover, ver, ajuste, quitar); if (editando === p) li.append(panelAjuste(p)); ul.append(li);
    mover.onpointerdown = e => arrastrar(e, li, mover);
    mover.onkeydown = e => {
      const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (!d) return;
      e.preventDefault(); const i = palabras.indexOf(p), j = i + d;
      if (exportando || j < 1 || j >= palabras.length) return;
      palabras.splice(i, 1); palabras.splice(j, 0, p); pintarLista(); guardarEstado(); $('nombres').children[j - 1].firstChild.focus();
    };
  });
  marcado = null; marcarIndice();
}
function arrastrar(e, li, asa) {
  if (exportando || e.button) return;
  e.preventDefault(); asa.focus(); asa.setPointerCapture(e.pointerId); li.classList.add('cogido');
  asa.onpointermove = m => {
    const otros = [...li.parentNode.children].filter(x => x !== li);
    const antesDe = otros.find(x => { const c = x.getBoundingClientRect(); return m.clientY < c.top + c.height / 2; });
    if ((antesDe || null) !== li.nextElementSibling) { li.parentNode.insertBefore(li, antesDe || null); }
  };
  asa.onpointerup = asa.onpointercancel = () => {
    asa.onpointermove = asa.onpointerup = asa.onpointercancel = null; li.classList.remove('cogido');
    palabras = [palabras[0], ...[...li.parentNode.children].map(x => x.palabra)]; guardarEstado();
  };
}
function quitarNombre(p) {
  if (exportando || palabras.length < 3) return;
  const i = palabras.indexOf(p); palabras.splice(i, 1);
  if (cola === p) cola = null;
  if (editando === p) cerrarAjuste();
  if (siguiente === p && reloj < 0.2) siguiente = palabras[i] || palabras[0];
  pintarLista(); guardarEstado();
  avisar('Has quitado «' + p.nombre + '».', 'Deshacer', () => { palabras.splice(min(i, palabras.length), 0, p); pintarLista(); guardarEstado(); avisar(''); });
}
function ir(p) {
  if (exportando) return;
  if (pausa) pausar();
  if (p !== siguiente) cola = p;
}
let marcado = null;
function marcarIndice() {
  const p = cola || (reloj > 1.3 ? siguiente : actual);
  if (p === marcado) return;
  marcado = p;
  [...$('nombres').children].forEach(li => { if (li.palabra === p) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current'); });
  lienzo.elt.setAttribute('aria-label', p === palabras[0] ? 'Trama de 135 barras en degradado' : p.nombre + ', escrito con 135 barras en degradado');
}

// ----- lo que has cambiado se queda guardado en este navegador -----
function resumen() {
  const m = {}; for (const id in MANDOS) m[id] = Number($(id).value);
  return { v: 1, mandos: m, colores, nombres: palabras.slice(1).map(p => p.formas ? { nombre: p.nombre, formas: p.formas, letra: p.letra, ajuste: p.ajuste } : { nombre: p.nombre, ajuste: p.ajuste }) };
}
function guardarEstado() {
  try { localStorage.setItem('trazadas', JSON.stringify(resumen())); } catch (e) {}
}
function aplicar(d) {
  if (!d || d.v !== 1) return;
  for (const id in MANDOS) if (Number.isFinite(d.mandos && d.mandos[id])) { $(id).value = d.mandos[id]; verMando(id); }
  if (Array.isArray(d.colores) && d.colores.length === 4 && d.colores.every(c => /^#[0-9a-f]{6}$/i.test(c))) colores = d.colores;
  const l = (d.nombres || []).filter(n => FORMAS[n.nombre] && !n.formas || Array.isArray(n.formas) && n.formas.length === BARRAS);
  if (l.length) {
    palabras = [palabras[0], ...l.map(n => n.formas ? palabraPropia(String(n.nombre), n.formas, n.letra === 'FuentePropia' ? null : n.letra, n.ajuste) : palabraIncluida(n.nombre, n.ajuste))];
    actual = palabras[0]; siguiente = palabras[1]; reloj = -0.6; cola = null; cerrarAjuste();
  }
  elegirPaleta(); pintarLista();
}
function recuperar() {
  try { aplicar(JSON.parse(localStorage.getItem('trazadas'))); } catch (e) {}
  document.fonts.load('100px ' + fuente).catch(() => {}).then(() => { fuenteLista = true; palabras.slice(1).filter(p => p.letra).forEach(colocar); });   // cuando llega la fuente, se releen
}

function pausar() { pausa = !pausa; $('pausa').textContent = pausa ? 'Seguir' : 'Pausa'; }

function exponer(si) {
  if (expo === si || exportando) return;
  expo = si; document.body.classList.toggle('expo', si);
  if (si) { const r = document.documentElement.requestFullscreen; if (r) r.call(document.documentElement).catch(() => {}); }
  else if (document.fullscreenElement) document.exitFullscreen();
  ajustar();
}

function tejerNombre() {
  if (exportando) return;
  const t = $('texto').value.trim();
  if (!t) { avisar('Escribe antes un nombre.'); return; }
  document.fonts.load('100px ' + fuente).catch(() => {}).then(() => {
    fuenteLista = true;
    const formas = leerTexto(t), p = palabraPropia(t, formas, fuente);
    palabras.push(p); cerrarAjuste(); guardarEstado(); abrirAjuste(p); avisar('');
    $('texto').value = '';
  });
}

function cargarFuente(archivo) {
  archivo.arrayBuffer().then(b => new FontFace('FuentePropia', b).load())
    .then(f => { document.fonts.add(f); palabras.forEach(p => { if (p.letra === 'FuentePropia') p.letra = null; }); fuente = 'FuentePropia'; avisar('Fuente cargada. Los nombres que añadas saldrán con ella.'); })
    .catch(() => avisar('No he podido abrir esa fuente. Prueba con un .otf o un .ttf.'));
}

// ---------- EXPORTAR ----------
// No graba la pantalla: calcula cada fotograma aparte, así que siempre sale
// a 60 por segundo exactos, vaya como vaya el ordenador.
const FPS = 60;
function prepararDescargas() { $('guardar').hidden = false; }
async function descargar(nombre, blob) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
// La pieza que empaqueta el MP4 solo se carga la primera vez que exportas
function cargarEmpaquetador() {
  if (window.Mp4Muxer) return Promise.resolve();
  return new Promise((ok, mal) => {
    const e = document.createElement('script'); e.src = 'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.js';
    e.onload = ok; e.onerror = mal; document.head.append(e);
  });
}

// Prepara una lámina de 17 x 24 con cada barra de "ancho" píxeles
function lamina(ancho) {
  const c = document.createElement('canvas');
  c.width = BARRAS * ancho; c.height = Math.round(c.width * 24 / 17 / 2) * 2;
  const g = c.getContext('2d', { alpha: false });
  extra = 0; trama = createImage(BARRAS, c.height); antes = new Float32Array(BARRAS * 2); recien = true;
  return { c, dibujar() { calcular(); g.imageSmoothingEnabled = false; g.drawImage(trama.canvas, 0, 0, c.width, c.height); } };
}

async function exportarImagen() {
  if (exportando) return;
  exportando = true;
  const l = lamina(16); l.dibujar();
  const blob = await new Promise(ok => l.c.toBlob(ok, 'image/png'));
  exportando = false; ajustar();
  descargar('trazadas.png', blob).then(() => avisar('Imagen guardada.'), () => avisar('No se ha guardado la imagen.'));
}

let cancelar = false;
const respiro = () => new Promise(ok => { const m = new MessageChannel(); m.port1.onmessage = () => { m.port1.close(); ok(); }; m.port2.postMessage(0); });

async function exportarVideo(ancho) {
  if (exportando) { cancelar = true; return; }
  try { await cargarEmpaquetador(); } catch (e) { avisar('Para exportar necesitas conexión a internet.'); return; }
  const W = BARRAS * ancho, H = Math.round(W * 24 / 17 / 2) * 2;
  const ajustes = { width: W, height: H, framerate: FPS, bitrate: ancho > 8 ? 40e6 : 14e6, latencyMode: 'quality' };
  let config = null;
  if (typeof VideoEncoder !== 'undefined') for (const codec of ['avc1.640034', 'avc1.640033', 'avc1.4d0034', 'avc1.420034']) {
    try { if ((await VideoEncoder.isConfigSupported({ ...ajustes, codec })).supported) { config = { ...ajustes, codec }; break; } } catch (e) {}
  }
  if (!config) { avisar(ancho > 8 ? 'Este navegador no puede con la alta calidad. Prueba con el vídeo normal.' : 'Este navegador no puede exportar vídeo. Abre la página en Chrome.'); return; }

  const ultima = palabras[palabras.length - 1];
  const guardado = { actual, siguiente, reloj, vuelta, tiempo, pausa };
  const boton = $(ancho > 8 ? 'videoalto' : 'video'), texto = boton.textContent;
  exportando = true; cancelar = false;
  actual = palabras[0]; siguiente = palabras[1]; reloj = -0.6; vuelta = 0; tiempo = 0; cola = null; saltar = false;
  empuje.fill(0); veloc.fill(0);
  let fallo = null, blob = null;
  try {
    const l = lamina(ancho), v = ui.velocidad.value(), q = ui.quieto.value(), n = palabras.length - 1;
    const total = Math.ceil((0.6 + n * (final() + q) + 1) / v * FPS);
    const caja = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' });
    const enc = new VideoEncoder({ output: (t, m) => caja.addVideoChunk(t, m), error: e => { fallo = e; } });
    enc.configure(config);
    for (let f = 0; f < total && !fallo && !cancelar; f++) {
      if (f) { tiempo += 1 / FPS; if (siguiente === ultima) reloj = Math.min(reloj + v / FPS, final()); else avanzar(v / FPS); }
      l.dibujar();
      const marco = new VideoFrame(l.c, { timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(marco, { keyFrame: f % 120 === 0 }); marco.close();
      if (f % 3 === 0) { boton.textContent = 'Parar (' + Math.floor(f / total * 100) + ' %)'; await respiro(); }
      while (enc.encodeQueueSize > 6 && !fallo) await respiro();
    }
    if (!fallo && !cancelar) { await enc.flush(); caja.finalize(); blob = new Blob([caja.target.buffer], { type: 'video/mp4' }); }
    if (enc.state !== 'closed') enc.close();
  } catch (e) { fallo = e; }
  ({ actual, siguiente, reloj, vuelta, tiempo, pausa } = guardado);
  boton.textContent = texto; exportando = false; ajustar();
  if (cancelar) { avisar('Exportación cancelada.'); return; }
  if (fallo || !blob) { console.error(fallo); avisar('No se ha podido exportar. Cierra otras pestañas y prueba con el vídeo normal.'); return; }
  avisar('Vídeo listo: ' + W + ' × ' + H + ', ' + Math.round(blob.size / 1e6) + ' MB.');
  descargar('trazadas-' + W + 'x' + H + '.mp4', blob).catch(() => avisar('El vídeo estaba listo, pero no se ha descargado. Vuelve a exportarlo y acepta la descarga.'));
}

function mousePressed(e) { if (e && e.target === lienzo.elt && !exportando && !editando) saltar = true; }
function keyPressed(e) {
  if (keyCode === ESCAPE) { exponer(false); return; }
  if (e && e.target.closest && e.target.closest('input, button')) return;
  if (key === ' ') { pausar(); return false; }
  if (key === 'f' || key === 'F') exponer(!expo);
}

// ---------- 9. LAS LETRAS ----------
// Leídas de la tipografía de Trazadas. Cada punto separa una barra; cada
// cuatro signos son un tramo de letra (dónde empieza y dónde acaba).
function descifrar(s) {
  const A = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return s.split('.').map(b => {
    const o = [];
    for (let i = 0; i < b.length; i += 4) o.push([0, 2].map(j => (A.indexOf(b[i + j]) * 62 + A.indexOf(b[i + j + 1])) / 2));
    return o;
  });
}
const FORMAS = {
  'TRAZADAS': '....gfgHMqMI.d3gxMmMJ.d4fkMhMI.d7etM6MH.d9e0LGMG.dadPKMMF.dbdJsDsQJyMF.dcdGsAsWIlMF.dddEsysWH5JEM8MF.dddDswsVFRIjMgMG.dedCstsUEAGYMlMI.dedCsksTDkGhMnMJ.desTC0EdFOGg.desSAFCOFOGg.desSzpBtFOGg.desSy5A5FOGg.desSx1z4FOGg.desTwXAqFOGg.dddCs2sTwTBXFOGg.dddBspsUwODCFOGg.dddBsusVwLFgFNGg.dddBsxsVycGNMpMI.dddDsAsWzLIjMlMI.dcdFsCsWBgJPMiMH.dcdICLLpM9MG.dbdPEcMG.daeaFFMF.d8ftH3MF.d5gEIsMF.d6dKJLMF.L3MF.M1MF.d9dtsDsWMhMG.dadwsBsWMkMH.dadysxsVMnMI.dbdCsmsUwXxfMnMJ.dciumOsTwWxhMlMI.ddsTwXxkMiMH.ddsSwXxmMdMG.ddsSwZxyKzMF.dcsSwZMF.dbsTx0MF.dadHkFl2sisTx0MF.dadzkFl2susUwZMF.d9dxkEl3sxsWwYMG.d9dxkCl4sAsWwXz8LiMH.d9dAkxl6wXxoMfMI.dadFkqlbwWxkMjMJ.dbdOkglhwVxkMjMJ.dee2k0kBkVlswVxkMjMJ.dierjAkul0lMwWxmMgMH.dmfkiLkll8mywXxqMdMF.dukalhqOwYxvM8MC.dDjWltrYx0xCM0My.dRjElJssx4xMLRMt.e9jjm4sJx7y0LEMn.eCiOmxsTxcyhLnMg.fshZnjsZxiyEL1M7.qwt3xqz7KtLV.sft4xAzLJILI.szt4xMAKIzLs.sEt1y1CEGmL8.sCsXykKM.sAsWyHKl.swsWzaJO.snsUzMJ8.s0sTADI9.rbsTC4Gw.q1sSMtMG.oOsSMnMJ.nyqasisTMjMI.mkoOsssTMaMH.l2ntsxsVLPMG.jMmvsAsWL2MF.itkGm1muJPMF.hbjkm1muIEMF.fThXm1mtHpK1M4MF.eBgBm1mtGaIDMfMG.dgfjm1mtEUHjMkMH.dbgfm1mtDEGiMnMJ.d8hSm1mtClEzFOGgMrMD.d3jwm1muB0DaFOGg.cYl7m1muzKBPFOGg.e3mHsFsVyqArFOGg.fDocszsWx3z8FOGg.hbpJswsVwYA0FOGg.iDrgsqsUwUByFOGg.k8sTwQDcFOGg.lCsTwLEQFNGh.n0sSxLGpMsMH.oosSznHWMmMJ.pJsSATJqMjMH.r1sTCoKZMcMG.s7sTDQMG.stsTFlMF.sxsUGIMF.sAsWI7MF.sHsTJsMF.KLMF.sisWLRMF.rBsUMfMG.d5gHqTsTMjMH.d9fuqcsSMmMI.dbexpusSMtMG.dce7oMsS.dcdVo4sSIDMe.dddOnlrNsssSz2CvK1Mo.dddKmAr1sssSylDeL4Mx.dedHlQqgsssSxSDILAMF.dedFl6pwsssSxxE6LVMM.dedEknoLsssSxiyYAUErM9MR.dedEjDo1srsSx6y5BLEKMjMU.dedEiSnhsrsSwWxDChF3MqMX.dedEi8mwsrsSwQxmCEFlMuMY.dedEhmlJsrsSwLxcCXFDMvMY.dedEgBkXsqsSwIx6DfFWMuMX.dedEfPkaspsSwHx5DxGdMrMU.dedEf4jpsosSwIx6DPGvMkMQ.dedEeiiEsmsTwJxbE7GNM9MK.dehVsjsTwNxlEpH9LRMC.ddhasesTwTxBEHHHLmMr.ddgrs6sVx2y0EZIQKcMe.dcfJrOsWxfyHFhLY.dbf2rbsXxkAuFBLC.daelqisZwCzeG1La.pgrXGDKw.HOJd....',
  'Marisa Gallén': '....rKrU.igixrFrY.ihiArArX.iiiJoorW.ijrW.iikdrurW.ihlprDrX.iymzrHrY.jDnC.kDoJ.lDpQ.mFr0.nGrZ.oKrT.pqr5.orpX.nroN.mnnJ.lhmy.kclorFrY.j2kjrArX.ihrW.iirV.ijrV.iirW.ihiCrBrW.igiyrErY..pBre.m4n8pcrK.lHnfoZrY.ltncoPs5.lklKoFpcrds7.lflyouoVrts3.ldlwojoHrurU.ldlBo7ourjrG.lfm3nSojqOro.llrQ.lws3.lSs7.rys4.rsrUBuE5.qRrxAaFt.zrGb.lslJrHrYyXGD.lqm8rsrXyyBqDUGX.llrWyfzPFwHc.lirVy1z2GhHm.lgrWxRywGKHu.m4mTrArXxJydH2Hy.lAmdrGrYxFy1HdHB.lkm0rKrWxCxWHhHD.ldmtxBxVCUDbHhHC.lemzxDxZCVDbHdHz.lpmpxHy7CVDjGYHu.xOynCVHp.lrlIrIrXxZyUCVHj.lplIrErXy7AkCVHd.iAjGlmrWxIyKCUH5.iujKlkrVCUDe.iyjElhrWCWD7.lhrX.rFrYFeGz.BDCAEIH9.BfCLEwHq.AZCIElHy.mbnXpWrTAPBgEbEJGCHB.lIorrcs0AJB3E0ErGWHy.lrmemToKrxs4AHAZDPEdGZHq.ljlEnrp1rJs7AHB3DDE0GPHc.ldlwnJphrNs7AJBoDpDOGqGT.ldlwnYpyrLs4AOHf.lflGofpPrCrZAYHw.lnm3ouqyqRrPBhHz.lbnaoNrzGXHz.pcr9H0Hq.GnH7.x8xmHgHq.pPqZx6xnHaHs.mbn4pfrFx4xxG2GfGJHq.lLnfp2rWx2Hp.lvneoRs4wZHq.lmlOoGpgr7s7wXHr.lglzowoYrss4H7Hs.ldlwomoKrvrXHcHs.ldlzoaoxrnrK.lelSnWokqZrrx6xnHdHs.lkrLx5xoH6Hr.lus2x3Hq.lMs7x0Hp.rss5wYHq.rxrXx0E0FyHr.qTrEHaHs...DcFm.C6Gu.BvGZ.B9Hf.AVCjDADUFQHs.AMBnDADUGBHy.zjzVAHB2DADUGWHB.yEzyAHAZDzDUH6HB.y0z9AIBcDxDTH7Hx.xyyKAPCcDgDSH1Hs.xsyqB1DRGMHg.BmDOGhGW.C6DGFTGi..AZB9HeHr.AWBdH9Hr.AVCrFEHq.ASHp.AOHq.APHq.BpBSH6Hs.B7BvHcHs.AUBk.AMBi.AHBmHbHs.AHBJH3Hr.ALHq.AVHp.BhHq.H4Hr.HbHs.....',
  'Cristina Grau': '....m9oz.kIq5.jXqN.jrrg.j3lXoqrA.iLklpYrP.iwjxqHrZ.imj2r8s5.igiJros9.iciyrxsa.iaiurBs9.iaiurBs7.idizrxs1.iiiProrS.isjkr9rE.iDkuqIrk.igkOpVqP..lzlJrNs1.lslLrIs1.lrrZ.lnrZ.ljrZ.lxrZ.lVmErGs0.lwm7rKs1.ljm7.lfmz.ljmz.lzmj..lslJrKs1.iSjtlrlLrCs0.izjKlorZ.iwjLlorZ.iFjBlirZ.rys0.rKs1...pWrL.m1obqCrX.lEoArns3.lqlXncoSrFs8.ljlDnAp7rNs9.lflznQporPs9.lflBo6pFrLs5.lklNomq1rwrY.lsmmoDrN.lendoWrv.pqqY..lrlJ.lrlM.k1rJ.jOs0.jBs7.jtmIqCs9.lrlNrFs8.lrlLrGs3.lrlKrvrS.lrlJqYrz.qBr1B0EH.lslJrLs1zYFK.lrlKrFs0zkGm.iCjIlprZyRGM.iwjLlmrYyvAMECH5.iDjFljrZydzzFQHi.llnqpQs0y0yUGsHr.rJs1xRysGTHx.rMrYxKybH8HC.rNrZxHy1HgHD.ltlKrJs1xExYCWD9HlHE.lslTrtrZxExYCVDcHkHD.lrrZxHy2CWDfHcHA.lnrZxKydCXDrGPHv.llrZxSyyCXHp.m0mvrCs1y5zbCXHj.lIm6rKs1xXApCXHd.lulUxMxXCVDs.lllQCUDf.lflTrKs1.lfmcrDs0B0BdHgHu.ljrZAWBgHbHv.lrrYAVHt.lJrZARHt.rys0ANHt.rKs1BgHt.BnC6HbHu.AZBAHeHv.pvrqANBA.m1nfpbrPAJC3.lGnkp0s2ANC3.ltncoPpXqqs8B4BM.lllHoEp9rls9FcGG.lhlzouoUrws4BECFEKHe.lelzojoHrvrUBfCOExHt.lflGo6otrirFB1CKEmHB.ljmznKopqvrqARBhEcEKGGHD.lqrXAMB5E2EtGZHA.lCs7AJB2DREfH0Hs.m7s9AJB6DFE1GRHd.rCs5AMBuDpDQGpGU.rorTARHl.qUrqB2Hz.BlHD.H2HB.H1Hs.GqH7.AYB8.AUBb.AUGY.ATHq.AQHA.AOHD.H2HD.H7HA.H5Hs.GVHh.AUBaGCH1.ATBgG0GK.ASHD.ARHB.APHx.H7Hv.HdHu.....',
  'Pilar de Insausti': '....ipiBrNs1.imiDrKs2.imiHrDs1.ims1.ims1.ims1.ims1.imiErFs2.imiDnGnZrKs2.imiHnGo2rMs2.imiQnBo2.ipj6njnX.ivjXmnnQ.iFnD.iUnl.jkmT.kelX...ltlLrLs2.iNjDlslTrss1.iAjOlrs1.iAjNlns1xQy7HgHv.iMjzlks1xQycHaHv.rGs2xQHv.rMs2xQHv.xQHv.hHhXrOs2xQHv.hFhZrHs2xQycH9Hv.hEs1xQy6HfHv.hCs1HkHt.hzs1B3BgHiHv.hxs1B0BiHdHv.rKs2AYHv.AWHv.ASHv.q1qVB3Hv.mln6pnrGBpBPHdHw.lSnlp8rZB8BwHjHu.lCnkoXs8AWBo.lslVoMpor7sbAOBn.lllEoCp3rvs9ANBuHfHw.lilBosoQrys2ANC3GXHv.lhlCogoDrtrQARHv.ljlSo2opr7rxB3Hv.lnrKBvHv.lws6HbHw.lRsbHfHw.rssa.rDs3.r0rMBXDkFqHp.BmDUGBHw.lylNrMs2B4EfH4HC.lulRrHs2ASBhCWEvHgHE.lss1ANB6DeENHmHF.los1ALB5DuF2HlHD.lls1ANBbDKFkHdHz.mfnAras1ATBuE0FRGLHq.lNmsrKs2AXCjEhHd.ltm5rMs2AMBbCoCFEDGP.lkmp.limB.lomyFFGf.BTCxESH8.BoCOEDHs.B7COEsHC.AWBtEiEWGwHF.APB9E7EzGYHE.AMB5DWElH2Hx.ALB6DLE8GYHl.ANBkDxDUGEH3.nbqDARHb.mrrmAZHy.lZrKBgHE.lGnIptrZGPHE.lumoqSs8H7Hy.lmlTrmsbGxHi.ljlErzsa.lhlzrDs5AWBd.hJhYljlBrwrUAWBh.hFhYlplVrfrFAWHm.hDsbAUHB.hCsaAQHF.hzs8GYHF.hws4H9HD.rIs2H8Hy.rKs1H1Hn.AWBcGLH9.oIpeAWBeGiGQ.mSqUAVHE.mcruAUHE.lOrOASHB.lynlo9ovq8s0AVHy.lom6oaour3s8HfHw.ljlFoaourusaHhHt.ljlAoaotrFsb.ljlJo9otrGs9FrHf.lnmlo0osrDs4ByDHG8Hu.lzorrsrUBbE6GUHA.lRorr1rCAXBuCIEnHbHE.mtojqur4APB9D6EFHkHE.AMB5DnEVHmHE.AMB7DDFcHiHC.AQBkDTFxH2Hv.AYBOE9Hk.AJCKErH1.EXGu..AWBg.AWBj.zxHf.zlHw.z8HD.yYHF.AWBkHbHE.AWBiHdHz.AWBhH1Ho.AWBfGwH5.G7Gy.AZBgHhHw.AWBgHcHv.y7zfAVHv.y3zjATHv.y8zcAPHv.ASHv.HeHw.....',
  'Sandra Figuerola': '....qyrF.jwlSpyrPxNy4HdHv.iXmrr9rYxNy6HbHu.iDmPrvs4xPHt.iqj9lan9rHs8xPHt.iiiJlHnsrOsbxQHs.idixm1nKrPsbxQHt.ibitmko2rNs9xQyfCqCOH3Hu.ibivmBolrFs4xQybCsCNHbHv.ifiFmToGrorXxQybCsCNHdHv.imiZncpuqBrLxQybCrCO.ixjUntrvxQybCnCR.ickmnRr6xPycCdD1.ozqkxPyiBpE0.xOyy.xMzO.pSr2.mfn7pjrHAXBfHeHv.lOnip5rZymyYAVBhH7Hu.lznhoUs7y4zgASHt.lplRoKpkrasay2zhARHt.ljlCoAp1rvs7ybz7AMHt.lglyopoOrys0H3Hu.lglCodoArqrNHeHv.lilWnZomr2ru.lnrNIPJZ.lxs5FwH7IpKt.lPsaBREyF9FDGdHpIaKJ.rvs8BnFfGtHzHYIkK3KT.rAs0B4FjGxHDHTI6KlKZ.qWrHATBQEtFsGxHFKvL2.AMBdF7FwGxHFKBL2.lwlMrKs1AKB4FfFyGwHGKCL2.lvlOrEs0ALBaF9FvGwHFKCKZ.lsrZAPBGEAFpGvHFKyKT.lorYAXFeGvHGKrKM.lnrZAXEWGwHIKfKB.m3mLrus0AKBeBIEoGAHWJSKn.lOmdrJs1ACBgGLK4.lylXACBnH6JD.lolRAQBaHWIC.lhlTrNrZAUBb.lgm4rIs0AUBg.lhrZATHl.lprZASHy.lDrZAPHE.mhs0GUHF.rIs1H9HC.rOrZH7Hw.H0Hm.nTpTAWB8GKH8.mKr1AUBdGiGP.maryATHF.lNrRASHD.lBmOqps3ARHA.lom4r8s9ASHy.lilIrssaHdHv.lglzrAs6HgHr.lglyrzrZ.hFhXljlIrorMDdFv.hDi0lrmaqXrwC4GD.hAsbBvH4.hys6BaHk.hws5AXCdDDDXG1Hw.rAs2APBnDDDXGIHB.rHs0ALB4DDDXH1HE.rJrVAKB3DCDXH9HE.lxlLrNs0AMBiDADWH9HA.lvlNrIs0ATDVH3Ht.lrrZB6DTGMHh.lorZBtDRGdGW.ljrZCgDGFYGf.lJrZ.lVmDrHs0B1BfHiHs.lxm6rKs1AZBhHcHu.lkm8AVHt.lgmAASHt.ljmyANHt.lBmjAWHt.pLraBqC8HbHu.manbpgrKB1BBHeHv.lMnkp4s1AOBC.lynhoTs8AKC4.lolOoIphresaANC3.lilBoxoZrws7B4BO.lglyoooMryrZ.lglDocoyrorLClG8.lim0nXonqWrsBIGM.lorRBjH9.lzs6B4CRFjHn.lTs8ATByGJHx.rxs8ANBaHbHB.ryrZAKB2HkHE.qVrDAKB3HkHE.AMBgHbHA.ASBPGGHt.B5DJE4EgECHi.BiH2.BHGC.CqFS...xaxrHgHv.x8xsHaHu.x6Ht.x4Ht.x2Ht.x0E5FAHu.HdHv.HiHr..FqGt.BMCAEOHa.BkCOEAHs.B4CLEqHB.ATBmEeEPGBHE.ANB7E4EwGYHC.AKB2DUEiH2Hu.AKB5DIE5GUHi.ALBnDuDSGyGZ.ARHf.B1Hz.BiHE.GYHC.H5Hv.GrHe.....',
  'Ana Juan': '....rMs0.rGs0.rvrZ.qLrY.pxrY.omqarzrZ.n3oBrHs0.lIo4rLrZ.kum1nIo4.jbkEnIo4.imk3nIo4.iglvnIo4.idnanGo4.jboJrKs1.kKqfrFs0.marZ.nErY.p0rX.qlrY.rvrY.rHrZ.rKs1.ltlJrJs0.lslQryrZ.lqrY.lmrY.lkrY.m0mxrArZ.lIm6rJs1.lulU.lllQ.lflSrKs0.lem7rErZ.lhrY.lprY.lHrY.mCrZ.rIs1.rOrX..pyrm.m4nepcrO.lHnkp0s1.lundoQs8.lllIoFpargs9.lglzovoVrvs4.lelyokoHrvrV.lelEo7otrjrF.limfnOoqqFrp.lorV.lAs6.m0s9.rBs5.rqrU.qTrs.........IKJx.IDJC.ITJC.J5Jx.xQy4J1Jo.xNy7IzJb.xOIV.xPIx.xPHY.xOGR.xNy8.xLy3..ATBa.ATBg.ASHm.AQHy.ANHD.GYHD.H7HA.H5Hu.GXHj.ATB9GGH4.ATBcG9GL.ASHC.AQHB.AOHx.H0Hv.HcHu...EXGV.BuCJEEHk.B8CNEsHw.AWCEEiFjFZHC.AOBaE8ECGNHC.AKB3DYEnGZHx.AHB2DME9GYHn.AJBaDzDWGKH7.ANGT.ATHr.B6HB.BAHD.H6Hy.GPHm.GoGQ.HfHu.AWBeHcHt.AWHs.AUHs.AQHs.AQHt.BrBTH8Hs.B9BxHeHu.AWBm.ANBk.AIBoHdHv.AIBMH4Ht.ANHs.AXHs.BkHs.H6Ht.HeHu.....',
};

// ---------- 10. EL ASPECTO DE LA PÁGINA ----------
document.querySelectorAll('main').forEach(m => m.remove());
document.documentElement.lang = 'es';
document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Instrument+Serif&display=swap">
<style>
:root{color-scheme:light;--papel:#FAF8F2;--tinta:#692033;}
*{box-sizing:border-box;min-width:0}
html,body{height:100%}
body{margin:0;background:var(--papel);color:var(--tinta);font:16px/1.5 "Instrument Sans",system-ui,sans-serif;overflow-x:clip}
button,input{font:inherit;color:inherit}
button{background:none;border:0;padding:0;cursor:pointer}
:focus-visible{outline:2px solid var(--tinta);outline-offset:4px}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
.libro{display:grid;grid-template-columns:auto minmax(0,1fr);min-height:100%}
#pieza{align-self:start;position:sticky;top:0;min-height:100vh;min-height:100dvh;display:grid;align-items:center;opacity:0;transition:opacity .6s}
#pieza.lista{opacity:1}
#pieza canvas{display:block;cursor:grab;touch-action:pan-y}
@media(max-width:639px){.libro{grid-template-columns:minmax(0,1fr)}#pieza{min-height:0;justify-items:center;background:var(--papel);z-index:2}}
#salir{display:none}@media(hover:none){.expo #salir{display:block;position:fixed;right:16px;bottom:16px;min-height:44px;padding:0 16px;background:var(--papel);color:var(--tinta)}}
.expo{overflow:hidden}.expo .libro{grid-template-columns:minmax(0,1fr)}.expo main{display:none}.expo #pieza{justify-items:center;background:none;min-height:100vh;min-height:100dvh}
main{display:grid;align-content:start;gap:clamp(28px,4.5vh,44px);padding:clamp(24px,4.5vh,48px) clamp(20px,3.6vw,56px)}
section{display:grid;gap:18px;max-width:640px}
h1,h2{margin:0;font:400 clamp(30px,2.8vw,40px)/1.05 "Instrument Serif",Georgia,serif}
h2{font-size:28px}
.fila{display:flex;flex-wrap:wrap;gap:8px 24px}
.linea,.b{min-height:44px;border-bottom:1px solid var(--tinta);padding:0 2px}
.linea:hover,.b:hover{border-bottom-width:2px}
#colores{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
#colores label{display:grid;gap:6px;font-size:15px;cursor:pointer}
#colores input{-webkit-appearance:none;appearance:none;width:100%;height:clamp(72px,11vh,104px);padding:0;border:0;background:none;cursor:pointer;display:block}
#colores input::-webkit-color-swatch-wrapper{padding:0}#colores input::-webkit-color-swatch{border:0;border-radius:0}#colores input::-moz-color-swatch{border:0;border-radius:0}
#colores label:last-child input{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--tinta) 30%,transparent);padding:1px}
#paletas{display:flex;flex-wrap:wrap;gap:8px 20px}
#paletas button{display:inline-flex;align-items:center;gap:8px;min-height:44px;font-size:15px}
#paletas b{display:flex;width:32px;height:24px;outline:1px solid color-mix(in srgb,var(--tinta) 35%,transparent)}
#paletas button[aria-pressed=true] b{outline:2px solid var(--tinta);outline-offset:2px}
#paletas i{flex:1}
#mandos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:14px 32px}
#mandos label{display:grid;gap:4px}
#mandos span{display:flex;justify-content:space-between;gap:8px}
output{font-variant-numeric:tabular-nums}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:32px;background:linear-gradient(var(--tinta),var(--tinta)) center/100% 1px no-repeat;margin:0;cursor:pointer}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:32px;background:var(--tinta);border:0}
input[type=range]::-moz-range-thumb{width:10px;height:32px;background:var(--tinta);border:0;border-radius:0}
#nombres{list-style:none;margin:0;padding:0;border-top:1px solid color-mix(in srgb,var(--tinta) 25%,transparent)}
#nombres li{display:grid;grid-template-columns:44px minmax(0,1fr) auto 44px;align-items:center;border-bottom:1px solid color-mix(in srgb,var(--tinta) 25%,transparent);background:var(--papel)}
#nombres button{min-height:44px;display:grid;place-items:center}
#nombres .nombre{justify-items:start;text-align:left;font:22px/1.15 "Instrument Serif",Georgia,serif;overflow-wrap:anywhere;transition:transform .5s cubic-bezier(.45,0,.15,1)}
#nombres .asa{cursor:grab;touch-action:none}.asa,.quitar{opacity:.6}.asa:hover,.quitar:hover{opacity:1}
#nombres .ajustar{padding:0 10px;font-size:15px;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}#nombres .ajustar[aria-expanded=true]{text-decoration-thickness:2px}
.panel{grid-column:1/-1;display:grid;gap:12px;padding:4px 12px 16px 44px}
.panel label{display:grid;gap:2px}.panel span{display:flex;justify-content:space-between;gap:8px}
.panel .fila button{min-height:44px;border-bottom:1px solid var(--tinta);padding:0 2px}
#nombres li{scroll-margin:24px}@media(max-width:639px){#nombres li{scroll-margin-top:calc(50vh + 8px)}.panel{gap:4px;padding-left:12px}.panel .nota{display:none}}
#lineas{display:grid;gap:0}.renglon{display:flex;align-items:center;gap:4px}.panel .renglon span{display:block;flex:1;overflow-wrap:anywhere}.renglon button{flex:none;width:44px;border-bottom:2px solid transparent}.renglon button[aria-pressed=true]{border-bottom-color:var(--tinta)}.renglon button[aria-pressed=false]{opacity:.55}.renglon button:hover{opacity:1}
.moviendo canvas{cursor:move!important;touch-action:none!important}
#nombres .quitar:disabled{visibility:hidden}
#nombres li[aria-current] .nombre{transform:translateX(10px);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:5px}
#nombres .cogido{background:color-mix(in srgb,var(--tinta) 10%,var(--papel))}.cogido .asa{cursor:grabbing}
form{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:end}
form label{display:grid;gap:4px;flex:1 1 180px}
#texto{width:100%;height:44px;background:none;border:0;border-bottom:1px solid var(--tinta);border-radius:0;padding:0;font:24px/1 "Instrument Serif",Georgia,serif}
.b{display:inline-flex;align-items:center;cursor:pointer;position:relative}.b input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}.b:focus-within{outline:2px solid var(--tinta);outline-offset:4px}
.nota{margin:0;max-width:52ch}
#aviso{margin:0;min-height:24px}#aviso button{text-decoration:underline;text-underline-offset:3px;min-height:44px}
[hidden]{display:none!important}
</style>`);
document.body.insertAdjacentHTML('afterbegin', `<div class="libro">
<div id="pieza"></div>
<button type="button" id="salir">Salir</button>
<main>
<section aria-labelledby="t1">
<h1 id="t1">Modifica la pieza</h1>
<div id="colores" role="group" aria-label="Colores"></div>
<div id="paletas" role="group" aria-label="Paletas preparadas"></div>
<div id="mandos"></div>
<div class="fila"><button type="button" class="linea" id="pausa">Pausa</button><button type="button" class="linea" id="ver">Pantalla completa</button><button type="button" class="linea" id="inicio">Volver a los valores iniciales</button></div>
</section>
<section aria-labelledby="t2">
<h2 id="t2">Nombres</h2>
<p class="nota">Arrastra las tres líneas para cambiar el orden. Pulsa un nombre para verlo, o Ajustar para cambiar su tamaño, su posición y la alineación de cada línea.</p>
<ul id="nombres"></ul>
<form id="otro"><label for="texto">Añade un nombre<input id="texto" autocomplete="off" maxlength="80"></label><button type="submit" class="linea">Añadir</button><label class="b" style="flex:none;display:inline-flex">Cambiar tipografía<input type="file" id="fuente" accept=".otf,.ttf,.woff,.woff2"></label></form>
</section>
<section aria-labelledby="t3" id="guardar" hidden>
<h2 id="t3">Guardar</h2>
<div class="fila"><button type="button" class="linea" id="video">Exportar vídeo</button><button type="button" class="linea" id="videoalto">Exportar en alta calidad</button><button type="button" class="linea" id="imagen">Guardar imagen</button></div>
</section>
<p id="aviso" role="status"></p>
</main>
</div>`);
