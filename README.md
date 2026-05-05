# AtmosPad

Player web leve para pads contínuos com importação de pacotes ZIP/pasta, variações por nota, loop com fade e configurações por pad.

## Estrutura

```text
atmospad/
  index.html
  styles/
    main.css
  src/
    main.js
    cloud/
      cloud-sync.js
  manifest.webmanifest
  assets/
    icons/
      icon.svg
    data/
      app-info.json
      cloud-config.json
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

## Backup no Google Drive

O backup em nuvem e opcional. O app continua funcionando localmente sem login.

Para ativar Google Drive:

1. Crie um OAuth Client ID do tipo Web application no Google Cloud Console.
2. Adicione a origem do GitHub Pages em Authorized JavaScript origins.
3. Copie o Client ID publico para `assets/data/cloud-config.json`.
4. Mantenha o escopo padrao `https://www.googleapis.com/auth/drive.appdata`.

O AtmosPad usa a pasta privada `appDataFolder` do Drive. Cada pad e salvo como um arquivo `atmospad-pad-<pad-id>.atmospad.zip` contendo `pad.json`, `config.json` e os arquivos de audio do pad.

`googleProfileScopes` pode ficar vazio para pedir apenas acesso a appData. Se quiser mostrar nome/foto do perfil Google, configure um escopo de perfil apropriado no mesmo arquivo.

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
