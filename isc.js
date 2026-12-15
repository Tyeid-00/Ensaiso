'use strict';

/* Índice de Suporte Califórnia (ISC / CBR) - NBR 9895:2016 */
(function () {
  // [tempo (min), penetração (mm)] impressos na ficha
  const PEN = [[0.5, 0.63], [1.0, 1.27], [1.5, 1.90], [2.0, 2.54], [2.5, 3.17], [3.0, 3.81], [3.5, 4.44],
               [4.0, 5.08], [5.0, 6.35], [6.0, 7.62], [7.0, 8.89], [8.0, 10.16], [9.0, 11.43], [10.0, 12.70]];
  const AREA = 1935;                              // área do pistão: 19,35 cm² = 1935 mm² (N / mm² = MPa)
  const PADRAO = { '2.54': 6.9, '5.08': 10.3 };   // pressões padrão (MPa) a 2,54 e 5,08 mm
  const NEXP = 5;                                 // linhas do ensaio de expansão

  // pressão na penetração x, por interpolação entre os pontos medidos (0,0) incluído
  function interpolar(pontos, x) {
    if (x < 0) return null;
    if (x === 0) return 0;
    for (let i = 1; i < pontos.length; i++) {
      const [x0, y0] = pontos[i - 1], [x1, y1] = pontos[i];
      if (x <= x1 + 1e-9) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
    return null;  // além do último ponto medido
  }

  function calcular(d) {
    const av = [];

    // umidade e corpo de prova
    const mc = mediaCapsulas(d, ['cap_a', 'cap_b'], av, 'Umidade');
    const w = mc.w;
    const fator = w != null ? 100 / (100 + w) : null;
    const pcil = tem(d, 'pcil') ? val(d, 'pcil') : null;   // cilindro + solo + água (g)
    const tcil = tem(d, 'tcil') ? val(d, 'tcil') : null;   // tara do cilindro (g)
    const vol = tem(d, 'vol') ? val(d, 'vol') : null;
    let soloAgua = null, gu = null, gd = null, absorcao = null;
    if (pcil != null && tcil != null) {
      soloAgua = pcil - tcil;
      if (soloAgua <= 0) { av.push('O peso do cilindro com solo é menor ou igual à tara do cilindro.'); soloAgua = null; }
    }
    if (soloAgua != null && vol > 0) {
      gu = soloAgua / vol;
      if (fator != null) gd = gu * fator;
    }
    if (tem(d, 'p96') && soloAgua != null && fator != null) {
      absorcao = (val(d, 'p96') - pcil) / (soloAgua * fator) * 100;   // água absorvida / solo seco
    }

    // penetração
    const K = tem(d, 'constante') ? val(d, 'constante') : null;     // constante do anel
    const corr = tem(d, 'corr') ? val(d, 'corr') : 0;               // correção da origem (mm)
    const linhas = PEN.map(([t, pen], i) => {
      const leit = tem(d, 'l' + i) ? val(d, 'l' + i) : null;
      const carga = K != null ? (leit != null ? leit * K : null) : (tem(d, 'c' + i) ? val(d, 'c' + i) : null);
      return { t, pen, leit, carga, pcalc: carga != null ? carga / AREA : null };
    });
    const medidos = [[0, 0]].concat(linhas.filter(l => l.pcalc != null).map(l => [l.pen, l.pcalc]));
    linhas.forEach(l => {
      l.pcorr = l.pcalc == null ? null : (corr === 0 ? l.pcalc : interpolar(medidos, l.pen + corr));
      const padrao = PADRAO[l.pen.toFixed(2)];
      if (padrao) { l.padrao = padrao; l.isc = l.pcorr != null ? l.pcorr / padrao * 100 : null; }
    });
    const iscs = linhas.filter(l => l.isc != null).map(l => l.isc);
    const isc = iscs.length ? Math.max(...iscs) : null;
    const isc254 = (linhas.find(l => l.pen === 2.54) || {}).isc;
    const isc508 = (linhas.find(l => l.pen === 5.08) || {}).isc;
    if (isc254 != null && isc508 != null && isc508 > isc254) {
      av.push('O ISC a 5,08 mm deu maior que a 2,54 mm. Confira na norma o procedimento (repetição do ensaio) antes de adotar o valor.');
    }

    // expansão
    const altura = tem(d, 'altura') ? val(d, 'altura') : null;
    const exps = [];
    let leit0 = null;
    for (let i = 0; i < NEXP; i++) {
      const leit = tem(d, `e${i}_leit`) ? val(d, `e${i}_leit`) : null;
      if (i === 0) leit0 = leit;
      exps.push(leit != null && leit0 != null && altura > 0 ? (leit - leit0) / altura * 100 : null);
    }
    const ultimaExp = exps.reduce((u, e, i) => (e != null && i > 0 ? i : u), -1);
    const expansao = ultimaExp >= 0 ? exps[ultimaExp] : null;

    return { w, fator, soloAgua, gu, gd, absorcao, caps: mc.caps, linhas, exps, expansao, isc, K, corr, avisos: av };
  }

  MODULOS.push({
    rota: 'isc',
    nome: 'ISC (CBR)',
    norma: 'NBR 9895:2016',
    texto: 'Índice de suporte Califórnia: penetração, expansão e absorção',
    campos: [['Interessado', 12], ['Obra', 12], ['Estaca/Furo', 6], ['Posição', 6],
             ['Data inicial', 6], ['Data final', 6], ['Laboratorista', 12]],

    calcular,

    corpo(G) {
      const d = G.dados, r = G.res, v = k => esc(d[k]);
      let h = r ? alertas(r.avisos) : '';

      h += `<div class="painel mb-3"><h2 class="h6 mb-3">Umidade e corpo de prova</h2>
        ${blocoCapsula(d, 'cap_a', 'Cápsula 1', r && r.caps.cap_a)}
        ${blocoCapsula(d, 'cap_b', 'Cápsula 2 (opcional)', r && r.caps.cap_b)}
        <div class="row g-2 mb-3">
          ${calc('Umidade média (%)', r ? f(r.w) : '')}${calc('Fator de correção', r ? f(r.fator, 4) : '')}
        </div>
        <div class="row g-2">
          ${inp('cil', 'Cilindro nº', d, 6, 'txt')}${inp('pcil', 'Cil. + solo + água (g)', d)}
          ${inp('tcil', 'Tara do cilindro (g)', d)}${inp('vol', 'Volume (cm³)', d)}
          ${inp('altura', 'Altura inicial (mm)', d)}${sel('enc', 'Energia (Proctor)', d, ['Normal', 'Intermediária', 'Modificada'])}
          ${inp('camadas', 'Camadas nº', d)}${inp('golpes', 'Golpes/camada nº', d)}
          ${inp('soquete', 'Soquete: peso (kg)', d)}${inp('disco', 'Disco espaçador (pol)', d)}
          ${calc('Solo + água (g)', r ? f(r.soloAgua) : '')}
          ${calc('M. esp. úmida (g/cm³)', r ? f(r.gu, 3) : '')}
          ${calc('M. esp. seca (g/cm³)', r ? f(r.gd, 3) : '')}
        </div>
        <div class="row g-2 mt-1">
          ${inp('p96', 'Após 96 h: cil. + solo + água (g)', d, 12)}
          ${calc('Absorção (%)', r ? f(r.absorcao) : '', 12)}
        </div></div>`;

      // tabela de penetração (rola para o lado no celular)
      h += `<div class="painel mb-3"><h2 class="h6 mb-3">Ensaio de penetração</h2>
        <div class="row g-2 mb-3">
          ${inp('constante', 'Constante do anel (N por leitura)', d, 6)}${inp('corr', 'Correção da origem (mm)', d, 6)}
        </div>
        <div class="form-text mb-3">Sem a constante do anel, digite a carga (N) direto na tabela. A correção da origem é lida na curva
          (use 0 se a curva não tiver trecho côncavo para cima); a pressão corrigida é lida na penetração + correção.</div>
        <div class="tabela tabela-rolavel"><table class="table table-sm text-center align-middle">
          <tr><th>Penet. (mm)</th><th>Leitura</th><th>Carga (N)</th><th>P. calc. (MPa)</th><th>P. corr. (MPa)</th><th>ISC (%)</th></tr>
          ${PEN.map(([t, pen], i) => {
            const l = r && r.linhas[i];
            const carga = r && r.K != null
              ? `<td>${l && l.carga != null ? f(l.carga, 1) : ''}</td>`
              : `<td><input class="form-control" name="c${i}" inputmode="decimal" aria-label="Carga em N, penetração ${f(pen)}" value="${v('c' + i)}"></td>`;
            return `<tr><td>${f(pen)}<br><small>${f(t, 1)} min</small></td>
              <td><input class="form-control" name="l${i}" inputmode="decimal" aria-label="Leitura, penetração ${f(pen)}" value="${v('l' + i)}"></td>
              ${carga}
              <td>${l && l.pcalc != null ? f(l.pcalc, 3) : ''}</td>
              <td>${l && l.pcorr != null ? f(l.pcorr, 3) : ''}</td>
              <td>${l && l.padrao ? (l.isc != null ? `<strong>${f(l.isc)}</strong><br>` : '') + `<small>padrão ${f(l.padrao, 1)}</small>` : ''}</td></tr>`;
          }).join('')}
        </table></div></div>`;

      // expansão
      h += `<div class="painel mb-3"><h2 class="h6 mb-3">Ensaio de expansão</h2>
        ${Array.from({ length: NEXP }, (_, i) => `<div class="row g-2 mb-2">
          ${inp(`e${i}_data`, 'Data', d, 4, 'txt')}${inp(`e${i}_hora`, 'Hora', d, 3, 'txt')}${inp(`e${i}_leit`, 'Leitura (mm)', d, 3)}
          ${calc('Exp. (%)', r && r.exps[i] != null ? f(r.exps[i]) : '', 2)}</div>`).join('')}
        <div class="form-text">A primeira linha é a leitura inicial. A expansão usa a altura inicial do corpo de prova.</div></div>`;

      // resumo
      h += `<div class="painel mb-3"><h2 class="h6 mb-3">Resumo do ensaio</h2><div class="row g-2">
        ${calc('Expansão (%)', r ? f(r.expansao) : '', 6)}${calc('Absorção (%)', r ? f(r.absorcao) : '', 6)}
        ${calc('M. esp. solo seco (g/cm³)', r ? f(r.gd, 3) : '', 6)}${calc('I.S.C. (%)', r ? f(r.isc) : '', 6)}
      </div></div>`;

      if (r && r.linhas.some(l => l.pcalc != null)) h += caixaGrafico('curva', 'ISC: curva pressão/penetração');
      return h;
    },

    graficos(G) {
      const r = G.res;
      if (!r || !r.linhas.some(l => l.pcalc != null)) return;
      const calcPts = [{ x: 0, y: 0 }].concat(r.linhas.filter(l => l.pcalc != null).map(l => ({ x: l.pen, y: l.pcalc })));
      const datasets = [{ label: 'Pressão calculada', data: calcPts, showLine: true, tension: 0.2, borderColor: COR1, backgroundColor: COR1, borderWidth: 2.5, pointRadius: 3.5 }];
      if (r.corr !== 0) {
        const corrPts = r.linhas.filter(l => l.pcorr != null).map(l => ({ x: l.pen, y: l.pcorr }));
        datasets.push({ label: 'Pressão corrigida', data: corrPts, showLine: true, tension: 0.2, borderColor: COR2, backgroundColor: COR2, borderDash: [6, 4], borderWidth: 2.5, pointRadius: 3 });
      }
      novoGrafico('curva', {
        type: 'scatter', data: { datasets },
        options: {
          plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } } },
          scales: {
            x: eixo('Penetração (mm)', { min: 0, suggestedMax: 13.97 }),
            y: eixo('Pressão (MPa)', { min: 0, ticks: { callback: v => String(v).replace('.', ',') } }),
          },
        },
      });
    },
  });
})();
