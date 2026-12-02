# Treino

App de treino para iPhone (PWA): segue o plano da planilha, sugere a carga de cada exercício pelas regras do ciclo,
cronometra o descanso (mínimo e máximo), registra o esforço de cada série, permite pular ou trocar aparelho,
grava a hora de início e fim do treino, acompanha o peso e sincroniza tudo com a planilha do Google.

Nenhum dado pessoal fica neste repositório: o plano, o histórico e o peso vêm da planilha pela sincronização
e ficam salvos no próprio iPhone.

## Instalar no iPhone
1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar** → **Adicionar à Tela de Início**.
3. Abra pelo ícone. Em **Ajustes**, configure a sincronização (abaixo) e toque em **Importar planilha**.

## Sincronização com a planilha
1. No app, em Ajustes, toque em **Gerar** (token) e depois em **Copiar**.
2. Na planilha: **Extensões → Apps Script**. Apague o conteúdo e cole `apps-script/Code.gs`.
   Cole o token no lugar de `COLE_AQUI_O_TOKEN_DO_APP` e salve.
3. **Implantar → Nova implantação → App da Web**. Executar como: *Eu*. Quem pode acessar: *Qualquer pessoa*.
   Autorize o acesso à planilha.
4. Copie a URL que termina em `/exec`, cole no app em Ajustes, toque em **Salvar** e depois em **Importar planilha**.

O app grava em três lugares da planilha: `App_Treinos` (um treino por linha, com início, fim e duração),
`App_Series` (uma série por linha: carga, reps, esforço, troca de aparelho) e `Peso` (mesmo formato de antes).

## Regras aplicadas
- Semanas leves do ciclo (ex.: 1 = 70%, 2 = 90%, 6 = 90%) lidas do texto da aba do ciclo.
- Progressão dupla: sobe um incremento só quando fecha o máximo de reps em todas as séries.
- Ficou abaixo da faixa: volta para a última carga com reps coerentes ou reduz ~5%.
- Queda de mais de 3 reps entre séries: alerta na hora, descanso vai para o máximo e oferece −5%.
- Dor no joelho > 3/10 no Hack: sugere trocar por Leg Press.
- Lower B pendente no sábado: passa na frente do treino de Pontos fracos.

Imagens de execução: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense, domínio público).
