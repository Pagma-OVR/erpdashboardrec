# Refatoração: Central de Controle Fiscal e Recebimento

## Objetivo
Transformar o sistema numa central do coordenador de recebimento: controle fiscal das notas, gestão de cargas no pátio (por fornecedor/veículo), devoluções no ato com evidências, canhotos e um painel de indicadores. O módulo Troca e Avaria / Paletes sai do produto.

## Princípios
- A **Carga** é a unidade de trabalho: um veículo de um fornecedor, com várias notas.
- Cada etapa grava um horário automaticamente com um clique; os tempos do painel saem desses horários, sem digitação extra.
- Uso rápido na doca: teclado, leitor de código e celular.
- Nada do que já funciona é perdido: notas, OCR por foto, validação Consinco, pendências, canhotos e catálogo continuam.

## Fluxo da carga
```text
Chegada (portaria)  ->  Triagem fiscal  ->  Doca liberada  ->  Conferência  ->  Finalizada / Saída
   placa, motorista      notas vinculadas,    nº da doca        início e fim      canhoto, devolução
   fornecedor            validação Consinco                     divergências      total/parcial
```
Tempos medidos: espera até triagem, tempo de tratativa fiscal (chegada → liberação da doca), tempo de conferência, tempo total de pátio.
