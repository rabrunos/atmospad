# AtmosPad

Player web leve para pads contínuos com importação de pacotes ZIP/pasta, variações por nota, loop com fade e configurações por pad.

## Estrutura

```text
atmospad/
  index.html
  styles.css
  app.js
  manifest.webmanifest
  assets/
    icon.svg
```

## Como rodar localmente

Abra `index.html` no navegador para testar rapidamente.

Para um teste mais próximo do GitHub Pages, rode um servidor local:

```bash
python -m http.server 8000
```

Depois acesse:

```text
http://localhost:8000
```

## GitHub Pages

Suba estes arquivos para o repositório e publique a branch/pasta escolhida no GitHub Pages.

## Formato do pacote de pad

O ZIP deve conter uma pasta com:

```text
Nome do Pad/
  pad.json
  A-1-Grave.mp3
  A-2-Suave.mp3
  Bb-1-Grave.mp3
```

Exemplo de `pad.json`:

```json
{
  "name": "Pad Fantasia",
  "creator": "Rafael Bruno",
  "version": "1.0.0",
  "updatedAt": "2026-05-03",
  "updateUrl": "https://exemplo.com/pad-fantasia.zip"
}
```

`updateUrl` é opcional.

## Padrão de nome dos áudios

```text
Nota-Posição-Nome opcional.mp3
```

Exemplos:

```text
A-1-Grave.mp3
A#-2-Cristal.mp3
Bb-1-Suave.mp3
La#-3-Fantasia.mp3
Si♭-4-Cheio.mp3
```


## Licença

Este projeto usa a **AtmosPad Personal Use Source License v1.0**.

Resumo prático:

- você pode ver, estudar e editar o código;
- você pode usar modificações para uso pessoal;
- você pode abrir issues, commits e pull requests no projeto original;
- você **não pode** hospedar uma versão própria em site público, GitHub Pages, app store, Play Store, Vercel, Netlify etc.;
- você **não pode** redistribuir, vender ou lançar uma versão própria do app sem autorização.

Esta licença é **source-available**, não uma licença open source OSI, porque restringe redistribuição pública.

Veja o arquivo [`LICENSE`](./LICENSE).
