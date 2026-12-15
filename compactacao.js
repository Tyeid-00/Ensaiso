'use strict';

/* Ensaio de compactação (Proctor) - NBR 7182:2016 */
(function () {
  const NPONTOS = 6;

  function calcular(d) {
    const av = [];  // avisos

    // umidade higroscópica do material e água que ele já tem
    const hg = mediaCapsulas(d, ['hg_a', 'hg_b'], av, 'Umidade higroscópica');
    const pm = tem(d, 'pm') ? val(d, 'pm') : null;      // peso do material (g)
    const inc = tem(d, 'inc') ? val(d, 'inc') : null;   // % de água adicionada por ponto
    let pms = null, pagua = null;
    if (pm != null && hg.w != null) { pms = pm / (1 + hg.w / 100); pagua = pm - pms; }

    const pontos = [];
    for (let k = 1; k <= NPONTOS; k++) {
      const p = 'p' + k;
      const mc = mediaCapsulas(d, [p + 'a', p + 'b'], av, 'Ponto ' + k);
      const pt = { k, caps: mc.caps, w: mc.w };

      // material deste ponto (se em branco, usa o peso geral) e a água que ele já tem
      const pmk = tem(d, p + '_pm') ? val(d, p + '_pm') : pm;
      let pmsk = null, paguak = null;
      if (pmk != null && hg.w != null) { pmsk = pmk / (1 + hg.w / 100); paguak = pmk - pmsk; }
      pt.pms = pmsk;
      if (pmsk != null && inc != null) pt.aguaPrev = pmsk * (k - 1) * inc / 100;   // água a colocar (g)
      if (tem(d, p + '_agua')) {                                                  // água realmente colocada (g)
        pt.aguaReal = val(d, p + '_agua');
        if (pmsk != null) pt.wEsperada = (paguak + pt.aguaReal) / pmsk * 100;     // umidade esperada (%)
      }

      // cilindro: peso e volume vazios repetem os do ponto 1
      const pc = tem(d, p + '_pc') ? val(d, p + '_pc') : (tem(d, 'p1_pc') ? val(d, 'p1_pc') : null);
      const vol = tem(d, p + '_vol') ? val(d, p + '_vol') : (tem(d, 'p1_vol') ? val(d, 'p1_vol') : null);

      if (tem(d, p + '_pbu') && pc != null) {
        pt.solo = val(d, p + '_pbu') - pc;  // peso do solo úmido (g)
        if (pt.solo <= 0) { av.push(`Ponto ${k}: o peso bruto úmido é menor ou igual ao peso do cilindro.`); pt.solo = null; }
      }
      if (pt.solo != null && vol > 0) {
        pt.gu = pt.solo / vol;                                    // massa específica úmida (g/cm³)
        if (pt.w != null) pt.gd = pt.gu * 100 / (100 + pt.w);     // massa específica seca (g/cm³)
      }
      if (pmsk != null && pt.w != null) {
        pt.aguaTotal = pmsk * pt.w / 100;          // água que o solo tem na moldagem
        pt.aguaAdic = pt.aguaTotal - paguak;       // parte que foi acrescentada (pela umidade medida)
        pt.pctAdic = pt.aguaAdic / pmsk * 100;
      }
      if (pmsk != null && inc != null) pt.prev = (k - 1) * inc;
      pontos.push(pt);
    }

    // curva: melhor ponto medido e ajuste por parábola
    const validos = pontos.filter(p => p.gd != null && p.w != null);
    const melhor = validos.reduce((m, p) => (!m || p.gd > m.gd ? p : m), null);
    let ajuste = null;
    if (validos.length >= 3) {
      const q = regQuadratica(validos.map(p => p.w), validos.map(p => p.gd));
      if (q && q.A < 0) {
        const x = q.xm - q.B / (2 * q.A);                  // umidade ótima
        const gmax = q.C - q.B * q.B / (4 * q.A);           // massa específica máxima
        const ws = validos.map(p => p.w);
        ajuste = { q, wot: x, gmax, fora: x < Math.min(...ws) || x > Math.max(...ws) };
        if (ajuste.fora) av.push('O pico da curva ajustada ficou fora dos pontos ensaiados. Faça pontos dos dois lados do pico.');
      } else if (q) av.push('Os pontos não formam uma curva com pico. Confira os valores ou refaça pontos.');
    } else if (validos.length > 0) av.push('Preencha pelo menos 3 pontos completos para estimar a umidade ótima.');

    return { hg, pm, pms, pagua, pontos, validos, melhor, ajuste, avisos: av };
  }

  function htmlPonto(d, r, k) {
    const p = 'p' + k, pt = r && r.pontos[k - 1];
    const caps = pt ? pt.caps : {};
    return `<div class="painel mb-3">
      <h2 class="h6 mb-3">Ponto ${k}</h2>
      ${blocoCapsula(d, p + 'a', 'Cápsula 1', caps[p + 'a'])}
      ${blocoCapsula(d, p + 'b', 'Cápsula 2 (opcional)', caps[p + 'b'])}
      <div class="row g-2 mb-2">${calc('Umidade média (%)', pt ? f(pt.w) : '', 12)}</div>
      <div class="row g-2 mb-2">
        ${inp(p + '_pm', 'Peso do material (g)', d)}
        ${calc('Água a colocar (g)', pt ? f(pt.aguaPrev) : '')}
        ${inp(p + '_agua', 'Água colocada (g)', d)}
        ${calc('Umidade esperada (%)', pt ? f(pt.wEsperada) : '')}
      </div>
      <div class="row g-2">
        ${inp(p + '_cil', 'Cilindro nº', d, 6, 'txt')}${inp(p + '_pbu', 'Peso bruto úmido (g)', d)}
        ${inp(p + '_pc', 'Peso do cilindro (g)', d)}${inp(p + '_vol', 'Volume (cm³)', d)}
        ${calc('Solo úmido (g)', pt ? f(pt.solo) : '')}
        ${calc('M. solo úmido (g/cm³)', pt ? f(pt.gu, 3) : '')}
        ${calc('M. solo seco (g/cm³)', pt ? f(pt.gd, 3) : '')}
        ${calc('Água total (g)', pt ? f(pt.aguaTotal) : '')}
        ${calc('Água adic. medida (g)', pt ? f(pt.aguaAdic) : '')}
        ${calc('% adic. medida', pt ? f(pt.pctAdic) : '')}
        ${pt && pt.prev != null ? calc('% prevista (p/ ponto)', f(pt.prev), 12) : ''}
      </div>
      <div class="form-text mt-2">Peso do material em branco usa o peso geral lá de cima. "Água a colocar" vem da % de água por ponto;
        "Água colocada" é o que você realmente pôs. "Água adic. medida" é deduzida da umidade das cápsulas.</div>
      ${k === 1 ? '<div class="form-text mt-1">Nos pontos 2 a 6, peso e volume do cilindro em branco repetem os do ponto 1.</div>' : ''}
    </div>`;
  }

  MODULOS.push({
    rota: 'compactacao',
    nome: 'Compactação',
    norma: 'NBR 7182:2016',
    texto: 'Ensaio de compactação (Proctor): umidade ótima e massa específica seca máxima',
    campos: [['Interessado', 12], ['Obra', 12], ['Município', 6], ['Data', 6], ['Amostra', 6], ['Procedência', 6],
             ['Material', 12], ['Proctor/Energia', 6, { opcoes: ['Normal', 'Intermediária', 'Modificada'] }],
             ['Soquete', 6, { opcoes: ['Pequeno', 'Grande'] }], ['Nº de camadas', 6], ['Nº de golpes', 6],
             ['Laboratorista', 12]],

    calcular,

    corpo(G) {
      const d = G.dados, r = G.res;
      let h = r ? alertas(r.avisos) : '';

      h += `<div class="painel mb-3"><h2 class="h6 mb-3">Umidade higroscópica e material</h2>
        ${blocoCapsula(d, 'hg_a', 'Cápsula 1', r && r.hg.caps.hg_a)}
        ${blocoCapsula(d, 'hg_b', 'Cápsula 2 (opcional)', r && r.hg.caps.hg_b)}
        <div class="row g-2 mt-1">
          ${inp('pm', 'Peso do material (g)', d)}${inp('inc', '% de água por ponto', d)}
          ${calc('Umid. higrosc. (%)', r ? f(r.hg.w) : '')}
          ${calc('Material seco (g)', r ? f(r.pms) : '')}
          ${calc('Água no material (g)', r ? f(r.pagua) : '')}
        </div></div>`;

      for (let k = 1; k <= NPONTOS; k++) h += htmlPonto(d, r, k);

      // resultados
      h += `<div class="painel mb-3"><h2 class="h6 mb-3">Resultados</h2>`;
      if (r && r.validos.length) {
        h += `<div class="tabela mb-3"><table class="table table-sm text-center align-middle">
          <tr><th>Ponto</th><th>Umidade (%)</th><th>M. esp. seca (g/cm³)</th></tr>
          ${r.validos.map(p => `<tr><td>${p.k}</td><td>${f(p.w)}</td><td>${f(p.gd, 3)}</td></tr>`).join('')}
        </table></div>`;
        h += '<div class="row g-2 mb-2">';
        if (r.ajuste) {
          h += calc('Umidade ótima (%)', f(r.ajuste.wot), 6) + calc('M. esp. seca máx. (g/cm³)', f(r.ajuste.gmax, 3), 6);
        }
        if (r.melhor) h += calc('Melhor ponto medido: umidade (%)', f(r.melhor.w), 6) + calc('Melhor ponto medido: M. esp. (g/cm³)', f(r.melhor.gd, 3), 6);
        h += '</div>';
        if (r.ajuste) h += '<div class="form-text mb-3">Valores estimados por ajuste de uma parábola aos pontos. Confira com a curva desenhada à mão.</div>';
      } else {
        h += '<p class="text-secondary mb-3">Preencha os pontos e toque em Calcular.</p>';
      }
      h += `<div class="row g-2">${inp('r_isc', 'Índice de suporte Califórnia (%)', d)}${inp('r_exp', 'Expansão (%)', d)}</div></div>`;

      if (r && r.validos.length) h += caixaGrafico('curva', 'Curva de compactação');
      return h;
    },

    graficos(G) {
      const r = G.res;
      if (!r || !r.validos.length) return;
      const pts = r.validos.map(p => ({ x: p.w, y: p.gd }));
      const datasets = [{ label: 'Pontos ensaiados', data: pts, backgroundColor: COR1, borderColor: COR1, pointRadius: 5 }];
      if (r.ajuste) {
        const { q, wot, gmax } = r.ajuste, ws = pts.map(p => p.x);
        const a = Math.min(...ws, wot), b = Math.max(...ws, wot), curva = [];
        for (let i = 0; i <= 40; i++) {
          const x = a + (b - a) * i / 40, t = x - q.xm;
          curva.push({ x, y: q.A * t * t + q.B * t + q.C });
        }
        datasets.push({ label: 'Curva ajustada', data: curva, showLine: true, pointRadius: 0, borderColor: COR2, borderWidth: 2.5, tension: 0.3 });
        datasets.push({ label: 'Ótima', data: [{ x: wot, y: gmax }], backgroundColor: COR2, borderColor: COR2, pointStyle: 'triangle', pointRadius: 8 });
      }
      novoGrafico('curva', {
        type: 'scatter', data: { datasets },
        options: {
          plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } } },
          scales: {
            x: eixo('Umidade (%)'),
            y: eixo('Massa específica seca (g/cm³)', { ticks: { callback: v => String(v).replace('.', ',') } }),
          },
        },
      });
    },
  });
})();