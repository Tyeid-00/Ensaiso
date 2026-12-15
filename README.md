# Ensaios (versão estática)

Fichas de ensaios de laboratório que rodam só no navegador, sem Python nem servidor.
Funciona no GitHub Pages.

- **Granulometria** de agregados (DNIT 412)
- **Compactação** / Proctor (NBR 7182:2016)
- **ISC (CBR)** (NBR 9895:2016)

As fichas ficam no **localStorage**, neste aparelho e neste navegador.
Use **Salvas > Exportar backup** de vez em quando. Para levar as fichas a outro
aparelho, exporte lá e use **Importar backup** no outro.

## Arquivos

```
index.html         estrutura e barra do topo
app.js             casca: rotas, fichas salvas, formulário e botões
util.js            funções comuns (números, campos, cápsulas de umidade, gráficos)
granulometria.js   ensaio de granulometria
compactacao.js     ensaio de compactação
isc.js             ensaio de ISC
estilo.css         visual
vendor/            Bootstrap e Chart.js (cópia local, para funcionar sem internet)
.nojekyll          pede ao GitHub Pages para servir os arquivos como estão
```

## Ensaio novo

1. Crie `meuensaio.js` com um bloco `MODULOS.push({ rota, nome, norma, texto, campos, calcular(d), corpo(G), graficos(G) })`
   (use `isc.js` como modelo).
2. Inclua `<script src="meuensaio.js"></script>` no `index.html`, **antes** do `app.js`.

O link na barra, o cartão do início e as fichas salvas aparecem sozinhos.

## Publicar no GitHub Pages

1. No repositório, apague os arquivos antigos e coloque estes **na raiz**, incluindo a pasta `vendor` e o `.nojekyll`.
2. `git add .` / `git commit -m "ensaios"` / `git push`
3. Em Settings > Pages, confira: Source = "Deploy from a branch", Branch = `main`, pasta `/ (root)`.
4. Espere 1 a 2 minutos e abra `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.

## Testar no computador

Abra o `index.html` direto no navegador, ou rode `python -m http.server` na pasta
e acesse http://localhost:8000.

## Observações

- Bootstrap e Chart.js estão na pasta `vendor`, então o app abre sem internet.
  Só as fontes (Google Fonts) vêm da internet; sem elas o app usa as fontes do sistema.
- Números: use vírgula para decimais (1,5). Um valor como `1.500` é recusado como
  ambíguo (1,5 ou 1500?): escreva `1,500` ou `1500`.
- Fichas antigas de granulometria (sem tipo) continuam abrindo normalmente.
- Se o repositório for público, o código é público. As fichas **não**: elas ficam só no seu navegador.
