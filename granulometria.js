'use strict';

/* Granulometria de agregados - DNIT 412 */
(function () {
  // peneiras da ficha, da maior para a menor: [número, abertura em mm]
  const PENEIRAS = [['1 1/2"', '38,1'], ['1"', '25,4'], ['3/4"', '19,0'], ['1/2"', '12,7'],
                    ['3/8"', '9,5'], ['1/4"', '6,3'], ['4', '4,8'], ['8', '2,36'],
                    ['16', '1,2'], ['30', '0,6'], ['50', '0,3'], ['100', '0,15'], ['200', '0,075']];
  const MATERIAIS = ['Pó de pedra', 'Pedrisco', 'Brita 0', 'Brita 1', 'Brita 5/8', 'Areia'];
  // massa mínima da amostra (g) conforme o diâmetro máximo
  const MINIMOS = { '4,8': 300, '6,3': 1000, '9,5': 1000, '12,7': 2000, '19,0': 5000, '25,4': 10000 };
  const mm = s => parseFloat(s.replace(',', '.'));

  const temDados = (d, n) => tem(d, 'total' + n) || tem(d, 'fundo' + n) ||
    PENEIRAS.some((_, i) => tem(d, `r${n}_${i}`));

  // cálculo de uma amostra (n = 1 ou 2); devolve null se não houver o total
  function calcularAmostra(d, n) {
    const total = val(d, 'total' + n);   // amostra total seca (g)
    if (total <= 0) return null;

    // retido em cada peneira; o cálculo para na última peneira preenchida
    const retidos = PENEIRAS.map((_, i) => (tem(d, `r${n}_${i}`) ? val(d, `r${n}_${i}`) : 0));
    let ultima = -1;
    PENEIRAS.forEach((_, i) => { if (tem(d, `r${n}_${i}`)) ultima = i; });

    let acumulado = 0, dmax = null;
    const linhas = [], curva = [];
    for (let i = 0; i <= ultima; i++) {
      acumulado += retidos[i];
      const passado = total - acumulado;
      const pct = passado / total * 100;
      linhas[i] = { passado, pct };
      curva.push({ x: mm(PENEIRAS[i][1]), y: Math.round(pct * 100) / 100 });
      if (acumulado === 0) dmax = PENEIRAS[i][1];   // DNIT 412: menor peneira que passa 100%
    }

    const fundo = val(d, 'fundo' + n);
    const lavada = val(d, 'lavada' + n);             // peso seco depois de lavar (vazio = a seco)
    const saiu = lavada ? total - lavada : 0;        // fino que foi embora na água
    const soma = acumulado + fundo + saiu;
    const diferenca = total - soma;
    const erroPct = Math.abs(diferenca) / total * 100;
    const excede = acumulado > total;

    let minimo = null;
    if (dmax) minimo = mm(dmax) < 4.8 ? 300 : (MINIMOS[dmax] || null);
    const semTabela = linhas.length > 0 && (dmax === null || dmax === '38,1');

    return {
      total, linhas, curva, dmax, lavada, saiu, saiuPct: saiu / total * 100,
      soma, diferenca, erroPct, excede, lavadaErrada: lavada > total,
      minimo, pouca: minimo !== null && total < minimo, semTabela,
      temFundo: tem(d, 'fundo' + n),
      ok: erroPct <= 0.3 && lavada <= total && !excede,   // limite da DNIT 412: 0,3%
    };
  }

  function htmlAmostra(d, res, n, calculou) {
    const v = k => esc(d[k]);
    let h = `<div class="form-floating mb-2">
        <input class="form-control" id="total${n}" name="total${n}" inputmode="decimal" placeholder="Amostra total seca (g)" value="${v('total' + n)}">
        <label for="total${n}">Amostra total seca (g)</label></div>`;

    if (n === 2) {   // só a amostra 02 tem lavagem
      h += `<div class="form-floating mb-1">
          <input class="form-control" id="lavada2" name="lavada2" inputmode="decimal" placeholder="Peso seco depois de lavar (g)" value="${v('lavada2')}">
          <label for="lavada2">Peso seco depois de lavar (g)</label></div>
        <div class="form-text mb-2">Preencha apenas se a amostra foi lavada.</div>`;
    }
    if (calculou && !res && temDados(d, n)) {
      h += '<div class="alert alert-warning">Digite a amostra total seca (maior que zero) para calcular.</div>';
    }
    if (res && res.lavadaErrada) h += '<div class="alert alert-danger">O peso depois de lavar não pode ser maior que o total.</div>';
    else if (res && res.lavada > 0) h += `<p class="text-secondary mb-2">Saiu na lavagem: ${f(res.saiu)} g (${f(res.saiuPct)}%)</p>`;
    if (res && res.excede) h += '<div class="alert alert-danger">A soma dos retidos é maior que a amostra total. Confira os valores digitados.</div>';

    h += `<div class="tabela mb-3 mt-3"><table class="table table-sm text-center align-middle">
        <tr><th>Peneira</th><th>Retido (g)</th><th>Passado (g)</th><th>% &lt; φ</th></tr>
        ${PENEIRAS.map(([num, abertura], i) => {
          const nome = `r${n}_${i}`, l = res && res.linhas[i];
          return `<tr>
            <td>${esc(num)}<br><small>${abertura} mm</small></td>
            <td><input class="form-control" name="${nome}" inputmode="decimal" aria-label="Retido na peneira ${esc(num)}" value="${v(nome)}"></td>
            <td>${l ? f(l.passado) : ''}</td><td>${l ? f(l.pct) : ''}</td></tr>`;
        }).join('')}
        <tr><td>Fundo</td>
          <td><input class="form-control" name="fundo${n}" inputmode="decimal" aria-label="Retido no fundo" value="${v('fundo' + n)}"></td>
          <td></td><td></td></tr>
      </table></div>`;

    if (res && res.temFundo) {   // conferência do peso: só aparece com o fundo preenchido
      h += `<div class="alert ${res.ok ? 'alert-success' : 'alert-danger'}">
          <strong class="d-block mb-1">${res.ok ? 'Peso deu certo' : 'Peso não bateu: confira os valores ou refaça o ensaio'}</strong>
          Total da amostra: ${f(res.total)} g<br>
          Retidos + fundo${res.lavada > 0 ? ' + lavagem' : ''}: ${f(res.soma)} g<br>
          Diferença: ${f(res.diferenca)} g (${f(res.erroPct)}%)</div>`;
    } else if (res) h += '<div class="alert alert-warning">Digite o peso do fundo para conferir o total.</div>';

    if (res && res.pouca) h += `<div class="alert alert-warning">Amostra pequena: o mínimo para este diâmetro é ${res.minimo} g.</div>`;
    if (res && res.semTabela) h += '<div class="alert alert-info">Diâmetro máximo igual ou maior que 38,1 mm (ou não identificado): confira a massa mínima da amostra na norma.</div>';

    return h + `<p class="dmax">Diâmetro máximo <strong>${res && res.dmax ? res.dmax + ' mm' : '—'}</strong></p>`;
  }

  MODULOS.push({
    rota: 'granulometria',
    nome: 'Granulometria',
    norma: 'DNIT 412',
    texto: 'Peneiramento de agregados (DNIT 412)',
    campos: [['Interessado', 12], ['Obra', 12], ['Município', 6], ['Data', 6], ['Procedência', 6], ['Operador', 6],
             ['Agregado', 12, { lista: MATERIAIS, rotulo: 'Material' }]],

    calcular(d) {
      return { 1: calcularAmostra(d, 1), 2: calcularAmostra(d, 2) };
    },

    corpo(G) {
      const d = G.dados, r = G.res, calculou = r !== null;
      const comTipo = (d.Agregado || '').includes('Pó') || tem(d, 'lavada2');   // rotula seco/lavado
      let h = abas(G, [1, 2].map(n => [String(n),
        `Amostra 0${n}${comTipo ? [' (seco)', ' (lavado)'][n - 1] : ''}`,
        htmlAmostra(d, r && r[n], n, calculou)]));
      if (r && (r[1] || r[2])) h += caixaGrafico('curva', 'Curva granulométrica');
      return h;
    },

    graficos(G) {
      const r = G.res;
      if (!r || !(r[1] || r[2])) return;
      const series = [
        { label: 'Amostra 01', data: r[1] ? r[1].curva : [], borderColor: COR1, backgroundColor: COR1 },
        { label: 'Amostra 02' + (tem(G.dados, 'lavada2') ? ' (lavado)' : ''), data: r[2] ? r[2].curva : [], borderColor: COR2, backgroundColor: COR2 },
      ].filter(s => s.data.length);
      const aberturas = PENEIRAS.map(p => mm(p[1]));
      novoGrafico('curva', {
        type: 'scatter',
        data: { datasets: series.map(s => ({ ...s, showLine: true, tension: 0, borderWidth: 2.5, pointRadius: 3.5 })) },
        options: {
          plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } } },
          scales: {
            x: eixo('Abertura (mm)', {
              type: 'logarithmic', min: 0.075, max: 38.1, reverse: true,   // maior peneira à esquerda
              afterBuildTicks: axis => { axis.ticks = aberturas.map(v => ({ value: v })); },
              ticks: { callback: v => String(v).replace('.', ',') },
            }),
            y: eixo('% passante', { min: 0, max: 100 }),
          },
        },
      });
    },
  });
})();
