-- ============================================================================
-- OPCIONAL: Cron Diario Automatico no Supabase (pg_cron + pg_net)
-- Dispara a Edge Function `sync-okx` todos os dias as 23:55 UTC para gravar
-- snapshots diarios definitivos (contornando a janela historica da API OKX).
--
-- ANTES DE EXECUTAR:
-- 1. Cadastre o secret `CRON_SYNC_SECRET` (uma senha longa aleatoria) e
--    `SYNC_OWNER_USER_ID` (o UUID do seu usuario em Authentication > Users)
--    em: Edge Functions > Secrets.
-- 2. Substitua `<SEU_CRON_SYNC_SECRET>` abaixo pelo mesmo valor salvo nos Secrets.
-- ============================================================================

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

-- Armazene o segredo no Supabase Vault (nunca deixe em texto puro no cron)
select vault.create_secret('<SEU_CRON_SYNC_SECRET>', 'okx_cron_sync_secret');

-- Remove agendamento anterior com o mesmo nome, se existir
select cron.unschedule('daily-okx-inverse-sync')
where exists (
  select 1 from cron.job where jobname = 'daily-okx-inverse-sync'
);

-- Agenda execucao diaria as 23:55 UTC (fechamento diario do candle 1D da OKX)
select cron.schedule(
  'daily-okx-inverse-sync',
  '55 23 * * *',
  $$
  select
    net.http_post(
      url := 'https://bpydxligncxqqayvfseo.supabase.co/functions/v1/sync-okx',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'okx_cron_sync_secret' limit 1)
      ),
      body := '{}'::jsonb
    ) as request_id;
  $$
);

-- Para conferir agendamentos ativos:
-- select jobid, jobname, schedule, active from cron.job;
