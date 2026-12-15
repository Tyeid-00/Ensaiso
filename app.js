'use strict';

/* =====================================================================
   Ensaios: versão 100% no navegador (sem servidor).
   Aqui fica só a casca: rotas, fichas salvas e o formulário.
   Cada ensaio é um módulo (granulometria.js, compactacao.js, isc.js)
   que se registra em MODULOS; as funções comuns ficam em util.js.
   Para um ensaio novo: crie o arquivo, registre em MODULOS e inclua o
   <script> no index.html (antes do app.js).
   ===================================================================== */

const CHAVE = 'ensaios.fichas.v1';
const CHAVE_ID = 'ensaios.proximo_id';
const $app = document.getElementById('app');

if (typeof bootstrap === 'undefined') {
  $app.innerHTML = '<div class="alert alert-danger m-3">Não foi possível carregar o Bootstrap. Confira se a pasta <code>vendor</code> foi publicada junto com os outros arquivos.</div>';
  throw new Error('bootstrap não carregou');
}

const modulo = rota => MODULOS.find(m => m.rota === rota);

/* ---------- fichas salvas (localStorage) ---------- */

// fichas antigas (só granulometria) não têm "tipo"
function ler() {
  try {
    const lista = JSON.parse(localStorage.getItem(CHAVE) || '[]');
    return Array.isArray(lista) ? lista.map(f => ({ ...f, tipo: f.tipo || 'granulometria' })) : [];
  } catch { return []; }
}
function gravar(lista) {
  try { localStorage.setItem(CHAVE, JSON.stringify(lista)); return true; } catch { return false; }
}
// ids nunca se repetem, mesmo depois de excluir a última ficha
function novoId(lista) {
  let c = 0;
  try { c = Number(localStorage.getItem(CHAVE_ID)) || 0; } catch { /* segue sem o contador */ }
  const id = Math.max(c, ...lista.map(f => f.id)) + 1;
  try { localStorage.setItem(CHAVE_ID, String(id)); } catch { /* idem */ }
  return id;
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();  // pede ao navegador para não apagar

// resumo de uma ficha para as listas
function resumoFicha(f) {
  const m = modulo(f.tipo), d = f.dados;
  return { nome: m ? m.nome : f.tipo, detalhe: [d.Agregado || d.Material || d.Obra, d.Data].filter(Boolean).join(' · ') };
}

/* ---------- navegação ---------- */

let G = null;              // ficha aberta: {id, mod, dados, res, erro, campoErro, salvo, aba}
let avisoSalvo = false;    // mostra "Ficha salva!" uma vez

function irPara(hash) {
  if (location.hash === hash) rotear(); else location.hash = hash;
}

// links da barra: Início, um por ensaio, Salvas
document.querySelector('.barra').insertAdjacentHTML('beforeend',
  '<a href="#/" data-rota="inicio">Início</a>' +
  MODULOS.map(m => `<a href="#/${m.rota}" data-rota="${m.rota}">${esc(m.nome)}</a>`).join('') +
  '<a href="#/fichas" data-rota="fichas">Salvas</a>');

function marcarNav(rota) {
  document.querySelectorAll('.barra a').forEach(a => a.classList.toggle('ativo', a.dataset.rota === rota));
}

function rotear() {
  limparGraficos();
  const caminho = location.hash.replace(/^#/, '') || '/';
  let r;
  if (caminho === '/') { marcarNav('inicio'); telaInicio(); }
  else if (caminho === '/fichas') { marcarNav('fichas'); telaFichas(); }
  else if ((r = caminho.match(/^\/([\w-]+)(?:\/(\d+))?$/)) && modulo(r[1])) {
    marcarNav(r[1]);
    abrirFicha(modulo(r[1]), r[2] ? Number(r[2]) : null, avisoSalvo);
    avisoSalvo = false;
  } else { marcarNav(''); telaNaoEncontrada(); }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', rotear);
// clicar no link da página em que já está recarrega a tela (ex.: abre uma ficha nova)
document.querySelectorAll('.barra a').forEach(a =>
  a.addEventListener('click', () => { if (a.getAttribute('href') === location.hash) rotear(); }));

function telaNaoEncontrada() {
  $app.innerHTML = `<div class="painel"><p class="mb-3">Ficha não encontrada. Ela pode ter sido excluída ou salva em outro aparelho.</p>
    <a class="btn btn-primary" href="#/">Voltar ao início</a></div>`;
}

/* ---------- início ---------- */

function telaInicio() {
  const recentes = ler().sort((a, b) => b.id - a.id).slice(0, 3);
  $app.innerHTML = `
    <div class="topo">
      <h1>Ensaios</h1>
      <p>Abra uma ficha nova ou continue uma que já está salva.</p>
    </div>
    ${MODULOS.map(m => `
      <div class="ensaio d-flex flex-wrap align-items-center gap-3">
        <div class="flex-grow-1">
          <h2 class="h5 mb-1">${esc(m.nome)} <small class="text-secondary fw-normal">${esc(m.norma)}</small></h2>
          <p class="text-secondary">${esc(m.texto)}</p>
        </div>
        <a class="btn btn-primary" href="#/${m.rota}">Nova ficha</a>
      </div>`).join('')}
    <h2 class="h6 mt-4 mb-2">Últimas fichas</h2>
    <div class="list-group mb-3">
      ${recentes.length ? recentes.map(f => {
        const s = resumoFicha(f);
        return `<a class="list-group-item list-group-item-action" href="#/${esc(f.tipo)}/${f.id}">
          <strong>${esc(f.dados.Interessado) || 'Sem nome'}</strong> <span class="text-secondary">${esc(s.nome)}${s.detalhe ? ' · ' + esc(s.detalhe) : ''}</span><br>
          <small class="text-secondary">Salva em ${esc(f.salvo_em)}</small>
        </a>`;
      }).join('') : '<div class="list-group-item text-secondary">Nenhuma ficha salva ainda.</div>'}
    </div>
    <a href="#/fichas">Ver todas as fichas</a>`;
}

/* ---------- fichas salvas ---------- */

let excluirId = null;
const modalExcluir = new bootstrap.Modal(document.getElementById('modalExcluir'));

function telaFichas(mensagem) {
  const lista = ler().sort((a, b) => b.id - a.id);
  $app.innerHTML = `
    <h1 class="h3 mb-3">Fichas salvas</h1>
    ${mensagem ? `<div class="alert alert-${mensagem.tipo}">${esc(mensagem.texto)}</div>` : ''}

    <div class="painel mb-3">
      <p class="text-secondary small mb-2">As fichas ficam guardadas só neste navegador, neste aparelho.
        Exporte um backup de vez em quando, principalmente antes de limpar os dados do navegador.</p>
      <div class="d-flex gap-2 flex-wrap">
        <button type="button" class="btn btn-dark btn-sm" id="exportar">Exportar backup</button>
        <label class="btn btn-outline-dark btn-sm mb-0">Importar backup
          <input type="file" id="importar" accept=".json,application/json" hidden></label>
      </div>
    </div>

    ${lista.length ? lista.map(f => {
      const s = resumoFicha(f);
      return `<div class="ficha d-flex flex-wrap align-items-center gap-2">
        <div class="flex-grow-1">
          <strong>${esc(f.dados.Interessado) || 'Sem nome'}</strong>
          <div class="text-secondary">${esc(s.nome)}${s.detalhe ? ' · ' + esc(s.detalhe) : ''}</div>
          <small class="text-secondary">Salva em ${esc(f.salvo_em)}</small>
        </div>
        <div class="d-flex gap-2">
          <a class="btn btn-primary btn-sm" href="#/${esc(f.tipo)}/${f.id}">Abrir</a>
          <button type="button" class="btn btn-outline-danger btn-sm" data-excluir="${f.id}">Excluir</button>
        </div>
      </div>`;
    }).join('') : `<div class="painel"><p class="mb-0">Nenhuma ficha salva ainda.</p></div>`}`;

  $app.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', () => {
    excluirId = Number(b.dataset.excluir);
    const f = ler().find(x => x.id === excluirId);
    document.getElementById('modalTexto').textContent =
      `Excluir a ficha de ${f && f.dados.Interessado ? f.dados.Interessado : 'sem nome'}, salva em ${f ? f.salvo_em : ''}?`;
    modalExcluir.show();
  }));
  document.getElementById('exportar').addEventListener('click', exportar);
  document.getElementById('importar').addEventListener('change', importar);
}

document.getElementById('confirmarExcluir').addEventListener('click', () => {
  gravar(ler().filter(f => f.id !== excluirId));
  modalExcluir.hide();
  telaFichas();
});

// baixa todas as fichas num arquivo .json
function exportar() {
  const d = new Date();
  const blob = new Blob([JSON.stringify(ler(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `fichas-ensaios-${d.getFullYear()}${dois(d.getMonth() + 1)}${dois(d.getDate())}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// lê um backup e junta com as fichas que já existem (sem duplicar)
function importar(e) {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  arquivo.text().then(texto => {
    const novas = JSON.parse(texto);
    if (!Array.isArray(novas) || novas.some(f => !f || typeof f.dados !== 'object' || f.dados === null))
      throw new Error('formato');
    const lista = ler();
    let adicionadas = 0;
    for (const f of novas) {
      const tipo = typeof f.tipo === 'string' && f.tipo ? f.tipo : 'granulometria';
      const repetida = lista.some(x => x.tipo === tipo && x.salvo_em === f.salvo_em &&
                                       JSON.stringify(x.dados) === JSON.stringify(f.dados));
      if (repetida) continue;
      lista.push({ id: novoId(lista), tipo, salvo_em: String(f.salvo_em ?? ''), dados: f.dados });
      adicionadas++;
    }
    if (!gravar(lista)) throw new Error('gravar');
    telaFichas({ tipo: 'success', texto: `${adicionadas} ficha(s) importada(s); ${novas.length - adicionadas} já existiam.` });
  }).catch(() => telaFichas({ tipo: 'danger', texto: 'Não foi possível importar: o arquivo não é um backup válido.' }));
}

/* ---------- ficha de um ensaio ---------- */

function abrirFicha(m, id, salvo) {
  let dados = {};
  if (id) {
    const f = ler().find(x => x.id === id && x.tipo === m.rota);
    if (!f) return telaNaoEncontrada();
    dados = f.dados;
  }
  G = { id, mod: m, dados, res: null, erro: null, campoErro: null, salvo, aba: null };
  if (Object.keys(dados).length) computar();
  desenhar();
}

// nome do campo como aparece na tela (para a mensagem de erro)
function rotuloCampo(nome) {
  const form = document.getElementById('ficha');
  const el = form && nome ? form.elements[nome] : null;
  if (!el || !el.getAttribute) return '';
  const rot = el.id ? form.querySelector(`label[for="${el.id}"]`) : null;
  return rot ? rot.textContent.trim() : (el.getAttribute('aria-label') || '');
}

// calcula; texto inválido vira aviso com o campo marcado em vermelho
function computar() {
  G.erro = null; G.campoErro = null;
  try { G.res = G.mod.calcular(G.dados); }
  catch (e) {
    G.res = null;
    if (e.message === 'numero' || e.message === 'ambiguo') {
      G.campoErro = e.campo || null;
      const nome = rotuloCampo(e.campo), em = nome ? ` em “${nome}”` : ' (campo marcado em vermelho)';
      G.erro = e.message === 'ambiguo'
        ? `Número ambíguo${em}: use vírgula para os decimais (ex.: 1,500) ou escreva sem ponto (1500).`
        : `Valor inválido${em}: digite apenas números positivos.`;
    } else {
      console.error(e);
      G.erro = `Erro inesperado no cálculo (${e.message}). Avise quem mantém o app.`;
    }
  }
}

function salvar() {
  const lista = ler();
  const agora = dataHora(new Date());
  let id = G.id;
  if (id) {  // atualiza a mesma ficha
    const f = lista.find(x => x.id === id && x.tipo === G.mod.rota);
    if (!f) { G.erro = 'Esta ficha não existe mais (foi excluída). Crie uma nova.'; return desenhar(); }
    f.salvo_em = agora; f.dados = G.dados;
  } else {   // cria uma nova
    id = novoId(lista);
    lista.push({ id, tipo: G.mod.rota, salvo_em: agora, dados: G.dados });
  }
  if (!gravar(lista)) { G.erro = 'Não foi possível salvar: o navegador bloqueou o armazenamento.'; return desenhar(); }
  avisoSalvo = true;
  irPara(`#/${G.mod.rota}/${id}`);
}

function desenhar() {
  limparGraficos();
  const m = G.mod;

  $app.innerHTML = `
  <form id="ficha" novalidate>
    <h1 class="h4 mb-0">${esc(m.nome)}</h1>
    <p class="text-secondary small mb-3">${esc(m.norma)}</p>
    ${G.erro ? `<div class="alert alert-danger">${esc(G.erro)}</div>` : ''}
    ${G.salvo ? '<div class="alert alert-success">Ficha salva!</div>' : ''}
    ${identificacao(m, G.dados)}
    ${m.corpo(G)}
    <div class="acoes d-flex gap-2">
      <button class="btn btn-primary flex-fill" name="acao" value="calcular">Calcular</button>
      <button class="btn btn-dark flex-fill" name="acao" value="salvar">Salvar ficha</button>
    </div>
  </form>`;

  const form = document.getElementById('ficha');

  form.addEventListener('submit', e => {
    e.preventDefault();
    const acao = (e.submitter && e.submitter.value) || 'calcular';
    G.dados = Object.fromEntries(new FormData(form));
    G.salvo = false;
    computar();
    if (acao === 'salvar' && !G.erro) return salvar();
    const y = window.scrollY;
    desenhar();
    if (!G.campoErro) window.scrollTo(0, y);
  });

  // guarda a aba aberta, para não voltar à primeira depois de calcular
  form.addEventListener('shown.bs.tab', e => { if (e.target.dataset.aba) G.aba = e.target.dataset.aba; });

  // campo com erro: marca em vermelho, abre a aba dele e rola até ele
  const el = G.campoErro && form.elements[G.campoErro];
  if (el && el.classList) {
    el.classList.add('is-invalid');
    el.addEventListener('input', () => el.classList.remove('is-invalid'));
    const painel = el.closest('.tab-pane');
    const botao = painel && form.querySelector(`[data-bs-target="#${painel.id}"]`);
    if (botao) bootstrap.Tab.getOrCreateInstance(botao).show();
    el.scrollIntoView({ block: 'center' });
  }

  if (m.graficos) m.graficos(G);
}

rotear();
