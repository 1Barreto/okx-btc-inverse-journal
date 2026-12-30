# Inverse Desk — OKX BTC-USD-SWAP Trading Journal

Dashboard de portfólio e jornal de trading desenvolvido para contratos perpétuos **Inverse (`BTC-USD-SWAP`) na OKX**, com suporte a **múltiplas contas (Principal + Subcontas)**, **Mark-to-Market (MTM)** para posições de longo prazo e **decomposição patrimonial em 3 camadas**:

1. **Trade Realizado (Alpha):** fechamentos + taxas reais + *funding fees* (8h) convertidos em BTC e USD.
2. **Posições Abertas (MTM):** variação diária/mensal do PnL flutuante (`ΔUPL`), atribuindo ganhos ao mês em que ocorrem sem dupla contagem no fechamento.
3. **Colateral (Preço BTC / Beta):** efeito puro da oscilação do BTC sobre o colateral inicial (`Eq_BTC₀ × (P₁ - P₀)`).

## Stack & Arquitetura

- **Front-end (GitHub Pages):** Vite + React + TypeScript + Tailwind CSS v4 + Recharts + navegação por hash (`#/calendar`, `#/analytics`, `#/trades`, `#/transfers`, `#/settings`).
- **Backend & Auth (Supabase):** Supabase Auth (acesso privado com cadastro público desabilitado), PostgreSQL com **Row Level Security (RLS)** em todas as 7 tabelas e Edge Function `sync-okx` (Deno/TypeScript com assinatura HMAC-SHA256 padrão OKX v5).
- **Deploy Automático:** GitHub Actions (`.github/workflows/deploy.yml`) a cada `git push` na branch `main`.

## Segurança

- **Nenhuma chave da OKX** nem `SUPABASE_SERVICE_ROLE_KEY` / secret key entra no front-end ou neste repositório.
- Chaves **Read-Only** da OKX ficam exclusivamente em **Supabase → Edge Functions → Secrets** (`OKX_MAIN_API_KEY`, `OKX_MAIN_SECRET_KEY`, `OKX_MAIN_PASSPHRASE` e opcionais `OKX_SUB1_*` ... `OKX_SUB5_*`, ou `OKX_ACCOUNTS_JSON`).
- Apenas variáveis públicas (`VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, protegidas por RLS) são utilizadas no build do front-end via GitHub Actions Secrets.

## Desenvolvimento Local

```bash
npm install
cp .env.example .env.local
# Preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em .env.local
npm run dev
```

## Cron Diário Opcional (`pg_cron` + `pg_net`)

Consulte `supabase/cron/daily_sync_cron.sql` para agendar snapshots diários automáticos às 23:55 UTC no Supabase e preservar histórico permanente no PostgreSQL.
