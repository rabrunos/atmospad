# AGENTS.md

## Projeto

AtmosPad e um player web leve para pads continuos/atmosfericos. O foco principal e reproducao de audio estavel, leve e responsiva em celulares.

O app deve continuar como site estatico simples, compativel com GitHub Pages, sem backend obrigatorio e sem processo de build obrigatorio.

## Estrutura

- `index.html`: estrutura da interface.
- `styles/main.css`: aparencia, layout responsivo e animacoes.
- `src/main.js`: audio, importacao, IndexedDB, gestos, estado e APIs do navegador.
- `src/`: modulos ES extraidos gradualmente de `src/main.js`.
- `manifest.webmanifest` e `assets/icons/icon.svg`: PWA/icone.

## Regras Importantes

- Nunca adicionar arquivos de audio ao repositorio.
- O usuario importa os proprios pads via ZIP, pasta local ou link direto para ZIP.
- Pads importados ficam salvos localmente no navegador, em IndexedDB ou equivalente.
- Preferir HTML, CSS e JavaScript puro.
- Evitar frameworks, bundlers e dependencias pesadas.
- Se usar biblioteca, ela precisa ser leve e ter motivo claro.
- Usar CSS para aparencia, layout e animacoes sempre que possivel.
- Usar JavaScript para logica real: audio, importacao, IndexedDB, gestos, estado e APIs do navegador.
- Preservar a aparencia atual, salvo quando a mudanca melhorar clareza, performance ou usabilidade.
- Manter boa experiencia em celular vertical e horizontal.
- Swipe de variacao deve funcionar apenas na grade dos pads.
- Volume, progresso, menus e cabecalho nao devem acionar swipe.
- O loop de audio deve ser continuo.
- O fade do loop acontece somente na virada do loop, nunca no inicio do audio.
- Nao trocar a licenca sem autorizacao explicita.
- Nunca fazer commit sem autorizacao explicita.

## Testes Manuais Essenciais

- Abrir no Live Preview ou servidor estatico local.
- Importar pad por ZIP e por pasta local.
- Tocar uma nota.
- Pausar e retomar com clique curto.
- Parar com clique longo.
- Trocar variacao por swipe na grade.
- Testar volume.
- Testar barra de progresso e busca.
- Testar fade do loop.
- Testar layout em celular vertical e horizontal.
