'use strict';

/* =====================================================================
   Funções compartilhadas por todos os ensaios.
   Cada ensaio fica em seu próprio arquivo e se registra em MODULOS.
   ===================================================================== */

const MODULOS = [];   // ensaios disponíveis (cada arquivo acrescenta o seu)
const GRAFICOS = [];  // gráficos na tela (destruídos antes de redesenhar)

/* ---------- texto e números ---------- */

// protege o texto digitado antes de colocar na página (evita código injetado)
const esc = s => String(s ?? '').replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// transforma o texto digitado em número (aceita 518,45 ou 518.45)
// erros: 'numero' (não é número ou é negativo) e 'ambiguo' (ex.: 1.500 pode ser 1,5 ou 1500)
function numero(texto) {
  texto = String(texto ?? '').trim();
  if (texto.includes(',')) texto = texto.replace(/\./g, '').replace(',', '.');  // formato brasileiro
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(texto)) throw new Error('ambiguo');  // ponto de milhar ou decimal?
  if (texto === '') return 0;                                                   // vazio vale zero
  if (!/^(\d+\.?\d*|\.\d+)$/.test(texto)) throw new Error('numero');
  return Number(texto);
}

// mostra com vírgula e N casas (ex.: 1561,55); vazio se não houver número
function f(valor, casas = 2) {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return '';
  if (Math.abs(valor) < 0.5 * Math.pow(10, -casas)) valor = 0;  // evita "-0,00"
  return valor.toFixed(casas).replace('.', ',');
}
const br = v => f(v, 2);

const dois = n => String(n).padStart(2, '0');
const dataHora = d => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;

const tem = (d, k) => String(d[k] ?? '').trim() !== '';   // campo preenchido?
// valor numérico do campo; se o texto for inválido, o erro leva o nome do campo (e.campo)
function val(d, k) {
  try { return numero(d[k]); } catch (e) { e.campo = k; throw e; }
}
const media = lista => lista.length ? lista.reduce((a, b) => a + b, 0) / lista.length : null;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

/* ---------- regressões ---------- */

// reta y = a + b·x por mínimos quadrados
function regLinear(xs, ys) {
  const n = xs.length, mx = media(xs), my = media(ys);
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); syy += (ys[i] - my) ** 2;
  }
  if (sxx === 0) return null;
  const b = sxy / sxx, a = my - b * mx;
  return { a, b, r2: syy === 0 ? 1 : (sxy * sxy) / (sxx * syy) };
}

const det3 = m =>
  m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
  m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
  m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);

// parábola y = A(x-xm)² + B(x-xm) + C por mínimos quadrados (precisa de 3 pontos ou mais)
function regQuadratica(xs, ys) {
  const n = xs.length, xm = media(xs), x = xs.map(v => v - xm);
  const S = k => x.reduce((a, v) => a + Math.pow(v, k), 0);
  const T = k => x.reduce((a, v, i) => a + Math.pow(v, k) * ys[i], 0);
  const M = [[S(4), S(3), S(2)], [S(3), S(2), S(1)], [S(2), S(1), n]], R = [T(2), T(1), T(0)];
  const D = det3(M);
  if (Math.abs(D) < 1e-9) return null;
  const troca = j => M.map((linha, i) => linha.map((v, c) => c === j ? R[i] : v));
  return { A: det3(troca(0)) / D, B: det3(troca(1)) / D, C: det3(troca(2)) / D, xm };
}

/* ---------- campos do formulário ---------- */

// campo com rótulo flutuante; tipo 'num' abre o teclado numérico no celular
function inp(nome, rotulo, d, col = 6, tipo = 'num') {
  const modo = tipo === 'num' ? 'inputmode="decimal"' : '';
  return `<div class="col-${col}"><div class="form-floating">
    <input class="form-control" id="${nome}" name="${nome}" ${modo} placeholder="${esc(rotulo)}" value="${esc(d[nome])}">
    <label for="${nome}">${esc(rotulo)}</label></div></div>`;
}

function sel(nome, rotulo, d, opcoes, col = 6) {
  return `<div class="col-${col}"><div class="form-floating">
    <select class="form-select" id="${nome}" name="${nome}">
      <option value=""></option>
      ${opcoes.map(o => `<option ${d[nome] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}
    </select><label for="${nome}">${esc(rotulo)}</label></div></div>`;
}

// quadradinho com um resultado calculado (valor já formatado; vazio mostra "—")
function calc(rotulo, valor, col = 4) {
  return `<div class="col-${col}"><div class="calc"><small>${esc(rotulo)}</small>
    <strong>${valor === '' || valor == null ? '—' : valor}</strong></div></div>`;
}

// painel "Identificação" a partir da lista m.campos = [[nome, colunas, {opcoes, lista, rotulo}]]
function identificacao(m, d) {
  const itens = m.campos.map(([nome, col, o = {}], i) => {
    const id = 'campo' + (i + 1), rotulo = o.rotulo || nome;
    if (o.opcoes) {
      return `<div class="col-${col}"><div class="form-floating">
        <select class="form-select" id="${id}" name="${nome}"><option value=""></option>
        ${o.opcoes.map(x => `<option ${d[nome] === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <label for="${id}">${esc(rotulo)}</label></div></div>`;
    }
    return `<div class="col-${col}"><div class="form-floating">
      <input class="form-control" id="${id}" name="${nome}" placeholder="${esc(rotulo)}" value="${esc(d[nome])}" ${o.lista ? `list="lista${i}"` : ''}>
      <label for="${id}">${esc(rotulo)}</label></div>
      ${o.lista ? `<datalist id="lista${i}">${o.lista.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}</div>`;
  });
  return `<div class="painel mb-3"><h2 class="h6 mb-3">Identificação</h2><div class="row g-2">${itens.join('')}</div></div>`;
}

// abas: itens = [[chave, rótulo, html]]; G.aba guarda a aba aberta
function abas(G, itens) {
  const ativa = itens.some(i => i[0] === G.aba) ? G.aba : itens[0][0];
  return `<ul class="nav nav-pills nav-fill mb-3">
    ${itens.map(([k, r]) => `<li class="nav-item"><button type="button" class="nav-link w-100 ${k === ativa ? 'active' : ''}" data-bs-toggle="pill" data-bs-target="#aba-${k}" data-aba="${k}">${esc(r)}</button></li>`).join('')}
  </ul>
  <div class="tab-content">
    ${itens.map(([k, , h]) => `<div class="tab-pane ${k === ativa ? 'show active' : ''}" id="aba-${k}">${h}</div>`).join('')}
  </div>`;
}

const alertas = (lista, tipo = 'warning') =>
  (lista || []).map(t => `<div class="alert alert-${tipo}">${esc(t)}</div>`).join('');

/* ---------- cápsulas de umidade ---------- */

// umidade de uma cápsula: w = água / solo seco × 100
// devolve null (vazia), {incompleta} ou {erro} ou {agua, seco, w}
function calcCapsula(d, p) {
  const u = tem(d, p + '_u'), s = tem(d, p + '_s'), t = tem(d, p + '_t');
  if (!u && !s && !t) return null;
  if (!u || !s || !t) return { incompleta: true };
  const bruU = val(d, p + '_u'), bruS = val(d, p + '_s'), tara = val(d, p + '_t');
  const agua = bruU - bruS, seco = bruS - tara;
  if (agua < 0) return { erro: 'o peso bruto seco é maior que o úmido' };
  if (seco <= 0) return { erro: 'o peso da cápsula é maior ou igual ao bruto seco' };
  return { agua, seco, w: agua / seco * 100 };
}

// calcula várias cápsulas e a média; erros vão para a lista de avisos
function mediaCapsulas(d, prefixos, avisos, nome) {
  const caps = {}, ws = [];
  prefixos.forEach((p, i) => {
    const c = calcCapsula(d, p);
    caps[p] = c;
    if (c && c.erro) avisos.push(`${nome}, cápsula ${i + 1}: ${c.erro}.`);
    else if (c && c.w != null) ws.push(c.w);
  });
  return { caps, w: media(ws), n: ws.length };
}

// bloco de uma cápsula: 4 campos e os resultados
function blocoCapsula(d, p, titulo, c) {
  let h = `<div class="capsula mb-2"><div class="small fw-semibold mb-2">${esc(titulo)}</div><div class="row g-2">
    ${inp(p + '_n', 'Cápsula nº', d, 6, 'txt')}${inp(p + '_u', 'Bruto úmido (g)', d)}
    ${inp(p + '_s', 'Bruto seco (g)', d)}${inp(p + '_t', 'Peso da cápsula (g)', d)}`;
  if (c && c.w != null) h += calc('Água (g)', f(c.agua)) + calc('Solo seco (g)', f(c.seco)) + calc('Umidade (%)', f(c.w));
  h += '</div>';
  if (c && c.incompleta) h += '<div class="small text-secondary mt-1">Preencha os três pesos para calcular a umidade.</div>';
  return h + '</div>';
}

/* ---------- gráficos ---------- */

const COR1 = '#14181f', COR2 = '#d99a00', COR3 = '#5b7fa6';

function limparGraficos() { while (GRAFICOS.length) GRAFICOS.pop().destroy(); }

const caixaGrafico = (id, titulo) => `<div class="painel mb-3">
  <h2 class="h6 mb-3">${esc(titulo)}</h2>
  <div style="position: relative; height: 320px;"><canvas id="${id}"></canvas></div></div>`;

const eixo = (titulo, extra = {}) => ({ grid: { color: '#e3e6ea' }, title: { display: true, text: titulo }, ...extra });

function novoGrafico(id, config) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  if (typeof Chart === 'undefined') {  // sem internet o Chart.js não carrega
    canvas.parentElement.innerHTML = '<p class="text-secondary">Gráfico indisponível: conecte-se à internet para carregar a biblioteca.</p>';
    return;
  }
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = '#5d6673';
  config.options = Object.assign({ maintainAspectRatio: false }, config.options);
  GRAFICOS.push(new Chart(canvas, config));
}
