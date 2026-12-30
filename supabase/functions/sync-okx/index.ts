import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Offset padrao: Brasilia (UTC-3 = -180 min). Pode sobrescrever via secret TZ_OFFSET_MINUTES.
const DEFAULT_TZ_OFFSET_MIN = -180;

interface OkxAccountSecret {
  key: string;
  name: string;
  label?: string;
  type?: 'MAIN' | 'SUB';
  apiKey: string;
  secretKey: string;
  passphrase: string;
  simulated?: boolean;
}

interface OkxApiResponse<T> {
  code: string;
  msg: string;
  data: T[];
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function msToIso(msStr: string | undefined): string {
  const ms = Number(msStr);
  if (!Number.isFinite(ms) || ms <= 0) return new Date().toISOString();
  return new Date(ms).toISOString();
}

/**
 * Converte timestamp UTC (ms ou Date) para data local YYYY-MM-DD no fuso configurado (padrao Brasilia UTC-3).
 */
function toLocalDateStr(msOrDate: number | Date, tzOffsetMin = DEFAULT_TZ_OFFSET_MIN): string {
  const ms = typeof msOrDate === 'number' ? msOrDate : msOrDate.getTime();
  const shifted = new Date(ms + tzOffsetMin * 60_000);
  return shifted.toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function signOkxRequest(
  secretKey: string,
  timestamp: string,
  method: string,
  requestPath: string,
  body = ''
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secretKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const prehash = `${timestamp}${method.toUpperCase()}${requestPath}${body}`;
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(prehash));
  const bytes = new Uint8Array(sigBuf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function okxPublicGet<T>(baseUrl: string, requestPath: string): Promise<T[]> {
  const res = await fetch(`${baseUrl}${requestPath}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`OKX public HTTP ${res.status} em ${requestPath}`);
  }
  const json = (await res.json()) as OkxApiResponse<T>;
  if (json.code !== '0') {
    throw new Error(`OKX public erro ${json.code}: ${json.msg}`);
  }
  return json.data ?? [];
}

async function okxPrivateGet<T>(
  baseUrl: string,
  account: OkxAccountSecret,
  requestPath: string
): Promise<T[]> {
  const timestamp = new Date().toISOString();
  const sign = await signOkxRequest(account.secretKey, timestamp, 'GET', requestPath, '');

  const headers: Record<string, string> = {
    'OK-ACCESS-KEY': account.apiKey,
    'OK-ACCESS-SIGN': sign,
    'OK-ACCESS-TIMESTAMP': timestamp,
    'OK-ACCESS-PASSPHRASE': account.passphrase,
    'Content-Type': 'application/json',
  };
  if (account.simulated) {
    headers['x-simulated-trading'] = '1';
  }

  const res = await fetch(`${baseUrl}${requestPath}`, {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`OKX HTTP ${res.status} (${account.name} ${requestPath}): ${txt.slice(0, 180)}`);
  }
  const json = (await res.json()) as OkxApiResponse<T>;
  if (json.code !== '0') {
    throw new Error(`OKX erro ${json.code} (${account.name} ${requestPath}): ${json.msg}`);
  }
  return json.data ?? [];
}

/**
 * Busca bills paginados da OKX (ultimos 7d em /bills + ultimos 90d em /bills-archive),
 * deduplicados por billId.
 */
async function fetchAllOkxBills(
  baseUrl: string,
  account: OkxAccountSecret,
  maxPagesPerEndpoint = 4
): Promise<Array<Record<string, string>>> {
  const byId = new Map<string, Record<string, string>>();

  const endpoints = [
    '/api/v5/account/bills?ccy=BTC&limit=100',
    '/api/v5/account/bills-archive?ccy=BTC&limit=100',
  ];

  for (const ep of endpoints) {
    let afterBillId = '';
    for (let page = 0; page < maxPagesPerEndpoint; page++) {
      const path = afterBillId ? `${ep}&after=${afterBillId}` : ep;
      const batch = await okxPrivateGet<Record<string, string>>(baseUrl, account, path);
      if (batch.length === 0) break;
      for (const b of batch) {
        if (b.billId) byId.set(String(b.billId), b);
      }
      if (batch.length < 100) break;
      afterBillId = String(batch[batch.length - 1].billId ?? '');
      if (!afterBillId) break;
    }
  }

  return Array.from(byId.values()).sort((a, b) => Number(b.ts) - Number(a.ts));
}

function getSupabaseAdminClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  let secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const secretKeysJson = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (secretKeysJson) {
    try {
      const parsed = JSON.parse(secretKeysJson) as Record<string, string>;
      if (parsed.default) secretKey = parsed.default;
    } catch {
      // fallback
    }
  }
  if (!url || !secretKey) {
    throw new Error('Variaveis internas do Supabase nao encontradas.');
  }
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Use POST para acionar sync-okx.' }, 405);
  }

  try {
    const supabaseAdmin = getSupabaseAdminClient();
    const tzOffsetMin = num(Deno.env.get('TZ_OFFSET_MINUTES'), DEFAULT_TZ_OFFSET_MIN);

    // 1) Autenticacao: valida JWT da sessao do usuario OU x-cron-secret do pg_cron diario
    let targetUserId = '';
    const authHeader = req.headers.get('Authorization') ?? '';
    const cronSecretHeader = req.headers.get('x-cron-secret') ?? '';
    const configuredCronSecret = Deno.env.get('CRON_SYNC_SECRET') ?? '';

    let bodyJson: Record<string, unknown> = {};
    try {
      bodyJson = (await req.json()) as Record<string, unknown>;
    } catch {
      bodyJson = {};
    }

    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
      if (userErr || !userData?.user) {
        return jsonResponse(
          { ok: false, error: 'Sessao invalida ou expirada. Faca login novamente.' },
          401
        );
      }
      targetUserId = userData.user.id;
    } else if (
      configuredCronSecret &&
      cronSecretHeader &&
      timingSafeEqual(cronSecretHeader, configuredCronSecret)
    ) {
      const requestedUid =
        (typeof bodyJson.userId === 'string' && bodyJson.userId.trim()) ||
        (Deno.env.get('SYNC_OWNER_USER_ID') ?? '').trim();
      if (!requestedUid) {
        return jsonResponse(
          { ok: false, error: 'Cron sem userId definido (configure SYNC_OWNER_USER_ID).' },
          400
        );
      }
      targetUserId = requestedUid;
    } else {
      return jsonResponse({ ok: false, error: 'Nao autorizado.' }, 401);
    }

    // 2) Ler credenciais OKX (secrets individuais simples OU OKX_ACCOUNTS_JSON)
    let okxAccounts: OkxAccountSecret[] = [];
    const mainApi = (Deno.env.get('OKX_MAIN_API_KEY') ?? '').trim();
    const mainSec = (Deno.env.get('OKX_MAIN_SECRET_KEY') ?? '').trim();
    const mainPass = (Deno.env.get('OKX_MAIN_PASSPHRASE') ?? '').trim();
    if (mainApi && mainSec && mainPass) {
      okxAccounts.push({
        key: 'main',
        name: (Deno.env.get('OKX_MAIN_NAME') ?? 'Principal').trim() || 'Principal',
        type: 'MAIN',
        apiKey: mainApi,
        secretKey: mainSec,
        passphrase: mainPass,
      });
    }
    for (let i = 1; i <= 5; i++) {
      const subApi = (Deno.env.get(`OKX_SUB${i}_API_KEY`) ?? '').trim();
      const subSec = (Deno.env.get(`OKX_SUB${i}_SECRET_KEY`) ?? '').trim();
      const subPass = (Deno.env.get(`OKX_SUB${i}_PASSPHRASE`) ?? '').trim();
      if (subApi && subSec && subPass) {
        okxAccounts.push({
          key: `sub${i}`,
          name: (Deno.env.get(`OKX_SUB${i}_NAME`) ?? `Subconta 0${i}`).trim() || `Subconta 0${i}`,
          type: 'SUB',
          apiKey: subApi,
          secretKey: subSec,
          passphrase: subPass,
        });
      }
    }

    if (okxAccounts.length === 0) {
      const rawAccountsSecret = (Deno.env.get('OKX_ACCOUNTS_JSON') ?? '').trim();
      if (!rawAccountsSecret) {
        return jsonResponse(
          {
            ok: false,
            code: 'MISSING_OKX_SECRET',
            error:
              'Configure OKX_MAIN_API_KEY / OKX_MAIN_SECRET_KEY / OKX_MAIN_PASSPHRASE em Edge Functions > Secrets.',
          },
          400
        );
      }
      try {
        let normalized = rawAccountsSecret;
        if (
          (normalized.startsWith("'") && normalized.endsWith("'")) ||
          (normalized.startsWith('"') && normalized.endsWith('"'))
        ) {
          normalized = normalized.slice(1, -1).trim();
        }
        const parsed = JSON.parse(normalized);
        okxAccounts = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return jsonResponse(
          {
            ok: false,
            code: 'INVALID_OKX_SECRET',
            error:
              'Secret OKX_ACCOUNTS_JSON invalido. Cadastre OKX_MAIN_API_KEY, OKX_MAIN_SECRET_KEY e OKX_MAIN_PASSPHRASE separadamente.',
          },
          400
        );
      }
    }

    const validAccounts = okxAccounts.filter(
      (a) => a && a.apiKey && a.secretKey && a.passphrase && a.key && a.name
    );
    if (validAccounts.length === 0) {
      return jsonResponse({ ok: false, error: 'Nenhuma conta OKX valida configurada.' }, 400);
    }

    const okxBaseUrl = (Deno.env.get('OKX_BASE_URL') ?? 'https://www.okx.com').replace(/\/$/, '');
    const nowDateObj = new Date();
    const nowIso = nowDateObj.toISOString();
    const todayDate = toLocalDateStr(nowDateObj, tzOffsetMin);

    // 3) Candles diarios em UTC puro (`bar=1Dutc`) + Ticker atual de BTC-USD-SWAP
    const [candlesRaw, tickerRaw] = await Promise.all([
      okxPublicGet<string[]>(
        okxBaseUrl,
        '/api/v5/market/candles?instId=BTC-USD-SWAP&bar=1Dutc&limit=100'
      ),
      okxPublicGet<Record<string, string>>(
        okxBaseUrl,
        '/api/v5/market/ticker?instId=BTC-USD-SWAP'
      ),
    ]);

    const btcCloseByDate = new Map<string, number>();
    for (const c of candlesRaw) {
      // Candle 1Dutc abre em 00:00 UTC do dia c[0] -> usamos a data UTC exata do candle
      const dStr = msToIso(c[0]).slice(0, 10);
      const closePx = num(c[4]);
      if (closePx > 0) btcCloseByDate.set(dStr, closePx);
    }
    const liveBtcPrice =
      num(tickerRaw[0]?.last) ||
      btcCloseByDate.get(todayDate) ||
      Array.from(btcCloseByDate.values())[0] ||
      0;
    if (liveBtcPrice > 0) {
      btcCloseByDate.set(todayDate, liveBtcPrice);
    }

    const getPriceForDate = (dStr: string): number => {
      if (btcCloseByDate.has(dStr)) return btcCloseByDate.get(dStr)!;
      // Busca dia anterior mais proximo disponivel nos candles
      for (let back = 1; back <= 5; back++) {
        const prev = addDays(dStr, -back);
        if (btcCloseByDate.has(prev)) return btcCloseByDate.get(prev)!;
      }
      return liveBtcPrice;
    };

    let totalTradesSynced = 0;
    let totalBillsInserted = 0;
    let totalOpenPositions = 0;
    const warnings: string[] = [];

    // 4) Loop em todas as contas configuradas
    for (const accCfg of validAccounts) {
      const accType: 'MAIN' | 'SUB' =
        accCfg.type === 'SUB' || accCfg.key.toLowerCase().includes('sub') ? 'SUB' : 'MAIN';

      const { data: accRow, error: accErr } = await supabaseAdmin
        .from('accounts')
        .upsert(
          {
            user_id: targetUserId,
            okx_account_key: accCfg.key,
            name: accCfg.name,
            label: accCfg.label ?? (accType === 'MAIN' ? 'OKX Main • Inverse' : `OKX Sub • ${accCfg.name}`),
            type: accType,
            exchange: 'OKX',
            is_active: true,
            last_synced_at: nowIso,
          },
          { onConflict: 'user_id,okx_account_key' }
        )
        .select('id, initial_btc_balance')
        .single();

      if (accErr || !accRow) {
        warnings.push(`Conta ${accCfg.name}: ${accErr?.message ?? 'erro'}`);
        continue;
      }

      const accountId = String(accRow.id);

      const [openPosRes, billsRes, balanceRes, posHistRes] = await Promise.allSettled([
        okxPrivateGet<Record<string, string>>(
          okxBaseUrl,
          accCfg,
          '/api/v5/account/positions?instType=SWAP&instId=BTC-USD-SWAP'
        ),
        fetchAllOkxBills(okxBaseUrl, accCfg, 4),
        okxPrivateGet<Record<string, unknown>>(
          okxBaseUrl,
          accCfg,
          '/api/v5/account/balance?ccy=BTC'
        ),
        okxPrivateGet<Record<string, string>>(
          okxBaseUrl,
          accCfg,
          '/api/v5/account/positions-history?instType=SWAP&instId=BTC-USD-SWAP&limit=50'
        ),
      ]);

      // Mapa auxiliar de alavancagem por instId a partir do positions-history/open_positions
      let defaultLever = 3;
      if (posHistRes.status === 'fulfilled' && posHistRes.value.length > 0) {
        defaultLever = Math.max(1, num(posHistRes.value[0].lever, 3));
      }

      // --- 4.1 Posicoes Abertas ---
      let sumOpenUplFromPositions = 0;
      if (openPosRes.status === 'fulfilled') {
        const activeRows = openPosRes.value
          .filter((p) => Math.abs(num(p.pos)) > 0)
          .map((p) => {
            const rawPos = num(p.pos);
            const posSide = (p.posSide || 'net').toLowerCase();
            const side: 'LONG' | 'SHORT' =
              posSide === 'short' || (posSide === 'net' && rawPos < 0) ? 'SHORT' : 'LONG';
            const markPx = num(p.markPx) || liveBtcPrice;
            const uplBtc = num(p.upl);
            sumOpenUplFromPositions += uplBtc;
            defaultLever = Math.max(1, num(p.lever, defaultLever));

            return {
              user_id: targetUserId,
              account_id: accountId,
              okx_pos_id: String(p.posId || `${p.instId}_${side}`),
              inst_id: p.instId || 'BTC-USD-SWAP',
              side,
              contracts: Math.abs(rawPos),
              avg_px: num(p.avgPx),
              mark_px: markPx,
              upl_btc: uplBtc,
              upl_usd: uplBtc * markPx,
              leverage: Math.max(1, num(p.lever, 1)),
              margin_btc: num(p.margin || p.imr),
              liq_px: num(p.liqPx),
              mgn_mode: p.mgnMode === 'isolated' ? 'isolated' : 'cross',
              opened_at: msToIso(p.cTime),
              cum_funding_btc: 0,
            };
          });

        await supabaseAdmin
          .from('open_positions')
          .delete()
          .eq('user_id', targetUserId)
          .eq('account_id', accountId);

        if (activeRows.length > 0) {
          const { error: posErr } = await supabaseAdmin
            .from('open_positions')
            .upsert(activeRows, { onConflict: 'account_id,okx_pos_id' });
          if (posErr) warnings.push(`open_positions (${accCfg.name}): ${posErr.message}`);
          else totalOpenPositions += activeRows.length;
        }
      } else {
        warnings.push(`positions (${accCfg.name}): ${openPosRes.reason?.message ?? openPosRes.reason}`);
      }

      // --- 4.2 Bills + Trades Exatos por Ordem de Fechamento (sem acumular parciais de varios dias!) ---
      const dailyNetCashChange = new Map<string, number>(); // balChg operacional (trades + funding + fees)
      const dailyTransferChange = new Map<string, number>(); // balChg de transferencias/depositos/saques
      const dailyFunding = new Map<string, number>();
      const dailyFees = new Map<string, number>();
      const detectedTransfers: Array<Record<string, unknown>> = [];
      let earliestBillDate = todayDate;

      if (billsRes.status === 'fulfilled') {
        const allBills = billsRes.value;
        const billRows: Array<Record<string, unknown>> = [];

        // Agrupa fills de fechamento (type=2 com pnl != 0 ou subType=5/6/100/101) por ordId
        interface CloseOrderAgg {
          ordId: string;
          instId: string;
          side: 'LONG' | 'SHORT';
          contracts: number;
          notionalExitWeighted: number;
          grossPnlBtc: number;
          feeBtc: number;
          firstTs: number;
          lastTs: number;
        }
        const closeOrders = new Map<string, CloseOrderAgg>();

        for (const b of allBills) {
          const tsMs = Number(b.ts);
          if (!Number.isFinite(tsMs) || tsMs <= 0) continue;
          const tsIso = new Date(tsMs).toISOString();
          const localDate = toLocalDateStr(tsMs, tzOffsetMin);
          if (localDate < earliestBillDate) earliestBillDate = localDate;

          const typeCode = String(b.type ?? '');
          const subType = String(b.subType ?? '');
          const instId = String(b.instId || 'BTC-USD-SWAP');
          const balChg = num(b.balChg);
          const pnl = num(b.pnl);
          const fee = num(b.fee);
          const sz = Math.abs(num(b.sz));
          const px = num(b.px);

          // Transferencias / depositos / saques (type 1 = Transfer, 22 = Deposit/Withdrawal etc)
          if (typeCode === '1' || typeCode === '22' || typeCode === '13') {
            dailyTransferChange.set(localDate, (dailyTransferChange.get(localDate) ?? 0) + balChg);
            if (Math.abs(balChg) > 1e-8 && b.billId) {
              const isInflow = balChg > 0;
              detectedTransfers.push({
                user_id: targetUserId,
                okx_bill_id: `${accountId}_${b.billId}`,
                date: localDate,
                timestamp: tsIso,
                type: isInflow ? 'DEPOSIT' : 'WITHDRAWAL',
                amount_btc: Number(Math.abs(balChg).toFixed(8)),
                from_account_id: isInflow ? null : accountId,
                to_account_id: isInflow ? accountId : null,
                btc_price_at_transfer: getPriceForDate(localDate),
                notes: `Sincronizado automaticamente da OKX (${accCfg.name}, tipo ${typeCode}).`,
              });
            }
            continue;
          }

          // Filtra apenas eventos BTC-USD-SWAP (ou SWAP em BTC)
          const isSwapBtc =
            b.instType === 'SWAP' ||
            instId === 'BTC-USD-SWAP' ||
            typeCode === '8';
          if (!isSwapBtc) {
            // Outros eventos em BTC (ex: spot) tratados como ajuste de caixa fora de SWAP
            dailyTransferChange.set(localDate, (dailyTransferChange.get(localDate) ?? 0) + balChg);
            if (Math.abs(balChg) > 1e-8 && b.billId) {
              const isInflow = balChg > 0;
              detectedTransfers.push({
                user_id: targetUserId,
                okx_bill_id: `${accountId}_${b.billId}`,
                date: localDate,
                timestamp: tsIso,
                type: isInflow ? 'DEPOSIT' : 'WITHDRAWAL',
                amount_btc: Number(Math.abs(balChg).toFixed(8)),
                from_account_id: isInflow ? null : accountId,
                to_account_id: isInflow ? accountId : null,
                btc_price_at_transfer: getPriceForDate(localDate),
                notes: `Movimentação BTC fora de SWAP (${accCfg.name}, ${instId || 'spot'}).`,
              });
            }
            continue;
          }

          if (typeCode === '8') {
            // Funding Fee (a cada 8h: 00:00, 08:00, 16:00 UTC)
            const amt = balChg !== 0 ? balChg : pnl;
            if (amt !== 0) {
              dailyFunding.set(localDate, (dailyFunding.get(localDate) ?? 0) + amt);
              dailyNetCashChange.set(localDate, (dailyNetCashChange.get(localDate) ?? 0) + amt);
              billRows.push({
                user_id: targetUserId,
                account_id: accountId,
                okx_bill_id: String(b.billId),
                inst_id: instId || 'BTC-USD-SWAP',
                type: 'FUNDING',
                amount_btc: amt,
                timestamp: tsIso,
                date: localDate,
                pos_id: b.ordId || null,
              });
            }
            continue;
          }

          // Trade fill (type === '2') ou Liquidacao (type === '3'/'4')
          if (typeCode === '2' || typeCode === '3' || typeCode === '4') {
            const eventCashDelta = balChg !== 0 ? balChg : pnl + fee;
            dailyNetCashChange.set(
              localDate,
              (dailyNetCashChange.get(localDate) ?? 0) + eventCashDelta
            );
            if (fee !== 0) {
              dailyFees.set(localDate, (dailyFees.get(localDate) ?? 0) + fee);
              billRows.push({
                user_id: targetUserId,
                account_id: accountId,
                okx_bill_id: `${b.billId}_fee`,
                inst_id: instId || 'BTC-USD-SWAP',
                type: typeCode === '2' ? 'TRADE_FEE' : 'LIQUIDATION_FEE',
                amount_btc: fee,
                timestamp: tsIso,
                date: localDate,
                pos_id: b.ordId || null,
              });
            }

            // Detecta se este bill e um fechamento (parcial ou total) de posicao:
            // subType 5 = Close Long, 6 = Close Short, 100/101 = Partial Liq, ou qualquer fill com pnl != 0
            const isClosingFill =
              subType === '5' ||
              subType === '6' ||
              subType === '100' ||
              subType === '101' ||
              Math.abs(pnl) > 1e-10;

            if (isClosingFill && sz > 0 && px > 0) {
              const ordKey = b.ordId ? String(b.ordId) : String(b.billId);
              let side: 'LONG' | 'SHORT' = 'LONG';
              if (subType === '5' || subType === '100' || subType === '2') {
                side = 'LONG'; // Close Long / Sell to close Long
              } else if (subType === '6' || subType === '101' || subType === '1') {
                side = 'SHORT'; // Close Short / Buy to close Short
              }

              const existing = closeOrders.get(ordKey);
              if (existing) {
                existing.contracts += sz;
                existing.notionalExitWeighted += sz * px;
                existing.grossPnlBtc += pnl;
                existing.feeBtc += fee;
                existing.firstTs = Math.min(existing.firstTs, tsMs);
                existing.lastTs = Math.max(existing.lastTs, tsMs);
              } else {
                closeOrders.set(ordKey, {
                  ordId: ordKey,
                  instId: instId || 'BTC-USD-SWAP',
                  side,
                  contracts: sz,
                  notionalExitWeighted: sz * px,
                  grossPnlBtc: pnl,
                  feeBtc: fee,
                  firstTs: tsMs,
                  lastTs: tsMs,
                });
              }
            }
          }
        }

        // Salva movimentacoes (depositos/saques/transferencias) detectadas nos bills sem duplicar
        if (detectedTransfers.length > 0) {
          const { error: txErr } = await supabaseAdmin
            .from('transfers')
            .upsert(detectedTransfers, { onConflict: 'user_id,okx_bill_id', ignoreDuplicates: true });
          if (txErr) warnings.push(`transfers (${accCfg.name}): ${txErr.message}`);
        }

        // Salva bills deduplicados
        if (billRows.length > 0) {
          const { data: insBills, error: bErr } = await supabaseAdmin
            .from('bills')
            .upsert(billRows, { onConflict: 'account_id,okx_bill_id', ignoreDuplicates: true })
            .select('id');
          if (bErr) warnings.push(`bills (${accCfg.name}): ${bErr.message}`);
          else totalBillsInserted += insBills?.length ?? 0;
        }

        // Remove antigos registros cumulativos de positions-history (sem prefixo "ord_")
        // para eliminar o bug de acumular 8 dias de parciais em um unico dia!
        await supabaseAdmin
          .from('trades')
          .delete()
          .eq('user_id', targetUserId)
          .eq('account_id', accountId)
          .eq('source', 'OKX_API')
          .not('okx_pos_id', 'like', 'ord_%');

        // Monta trades individuais exatos (1 trade por ordem de fechamento, na data real UTC-3!)
        const tradeRows = Array.from(closeOrders.values()).map((o) => {
          const avgExitPx = o.contracts > 0 ? o.notionalExitWeighted / o.contracts : liveBtcPrice;
          const notionalUsd = o.contracts * 100;
          // Formula exata do contrato Inverse para recuperar o preco medio de entrada:
          // LONG:  1/entry = 1/exit + grossPnl/notional
          // SHORT: 1/entry = 1/exit - grossPnl/notional
          let invEntry =
            o.side === 'LONG'
              ? 1 / avgExitPx + o.grossPnlBtc / notionalUsd
              : 1 / avgExitPx - o.grossPnlBtc / notionalUsd;
          if (!Number.isFinite(invEntry) || invEntry <= 0) invEntry = 1 / avgExitPx;
          const avgEntryPx = 1 / invEntry;

          const closedAtIso = new Date(o.lastTs).toISOString();
          const openedAtIso = new Date(o.firstTs).toISOString();
          const closedDate = toLocalDateStr(o.lastTs, tzOffsetMin);

          return {
            user_id: targetUserId,
            account_id: accountId,
            okx_pos_id: `ord_${o.ordId}`,
            inst_id: o.instId,
            side: o.side,
            contracts: Number(o.contracts.toFixed(4)),
            avg_entry_px: Number(avgEntryPx.toFixed(2)),
            avg_exit_px: Number(avgExitPx.toFixed(2)),
            leverage: defaultLever,
            gross_pnl_btc: Number(o.grossPnlBtc.toFixed(8)),
            fee_btc: Number(o.feeBtc.toFixed(8)),
            funding_btc: 0,
            net_pnl_btc: Number((o.grossPnlBtc + o.feeBtc).toFixed(8)),
            exit_btc_price: Number(avgExitPx.toFixed(2)),
            opened_at: openedAtIso,
            closed_at: closedAtIso,
            closed_date: closedDate,
            source: 'OKX_API',
          };
        });

        if (tradeRows.length > 0) {
          const { data: insTrades, error: trErr } = await supabaseAdmin
            .from('trades')
            .upsert(tradeRows, { onConflict: 'account_id,okx_pos_id', ignoreDuplicates: true })
            .select('id');
          if (trErr) warnings.push(`trades (${accCfg.name}): ${trErr.message}`);
          else totalTradesSynced += insTrades?.length ?? 0;
        }
      } else {
        warnings.push(`bills (${accCfg.name}): ${billsRes.reason?.message ?? billsRes.reason}`);
      }

      // --- 4.3 Saldo Atual + Reconstrucao Diaria Real de Snapshots (com precos 1Dutc!) ---
      if (balanceRes.status === 'fulfilled') {
        const balRoot = balanceRes.value[0] as { details?: Array<Record<string, string>> } | undefined;
        const btcDetail = balRoot?.details?.find((d) => d.ccy === 'BTC');

        const cashBalToday = num(btcDetail?.cashBal);
        const uplToday =
          btcDetail?.upl !== undefined && btcDetail?.upl !== ''
            ? num(btcDetail.upl)
            : sumOpenUplFromPositions;

        // Gera serie diaria desde 1 dia antes do bill mais antigo (ou 14 dias atras) ate hoje
        const minStart = addDays(todayDate, -30);
        const anchorStart =
          earliestBillDate < todayDate
            ? addDays(earliestBillDate, -1)
            : addDays(todayDate, -1);
        const startDate = anchorStart < minStart ? minStart : anchorStart;

        const dates: string[] = [];
        let cur = startDate;
        while (cur <= todayDate) {
          dates.push(cur);
          cur = addDays(cur, 1);
        }

        // Busca snapshots existentes para preservar UPL historico ja gravado em dias anteriores
        const { data: existingSnaps } = await supabaseAdmin
          .from('daily_snapshots')
          .select('date, upl_btc')
          .eq('account_id', accountId)
          .gte('date', startDate)
          .lt('date', todayDate);

        const existingUplByDate = new Map<string, number>();
        for (const s of existingSnaps ?? []) {
          existingUplByDate.set(String(s.date), num(s.upl_btc));
        }

        // Caminha de tras para frente a partir do cashBalToday exato da OKX
        const cashByDate = new Map<string, number>();
        let runningCash = cashBalToday;
        for (let i = dates.length - 1; i >= 0; i--) {
          const d = dates[i];
          cashByDate.set(d, Math.max(0, runningCash));
          const deltaOps = dailyNetCashChange.get(d) ?? 0;
          const deltaTx = dailyTransferChange.get(d) ?? 0;
          runningCash = runningCash - deltaOps - deltaTx;
        }

        const firstCash = cashByDate.get(dates[0]) ?? cashBalToday;
        if (firstCash > 0) {
          await supabaseAdmin
            .from('accounts')
            .update({ initial_btc_balance: firstCash })
            .eq('id', accountId);
        }

        const snapRows = dates.map((d, idx) => {
          const isToday = d === todayDate;
          const isAnchor = idx === 0;
          const cash = cashByDate.get(d) ?? 0;
          const upl = isToday ? uplToday : (existingUplByDate.get(d) ?? 0);
          return {
            user_id: targetUserId,
            account_id: accountId,
            date: d,
            btc_close_price: getPriceForDate(d),
            cash_bal_btc: Number(cash.toFixed(8)),
            upl_btc: Number(upl.toFixed(8)),
            total_eq_btc: Number((cash + upl).toFixed(8)),
            realized_delta_btc: isAnchor ? 0 : Number((dailyNetCashChange.get(d) ?? 0).toFixed(8)),
            funding_delta_btc: isAnchor ? 0 : Number((dailyFunding.get(d) ?? 0).toFixed(8)),
            fees_delta_btc: isAnchor ? 0 : Number((dailyFees.get(d) ?? 0).toFixed(8)),
          };
        });

        // Remove snapshots antigos fora da janela se vieram do bug anterior (somente se necessario — upsert ja sobrescreve!)
        const { error: snapErr } = await supabaseAdmin
          .from('daily_snapshots')
          .upsert(snapRows, { onConflict: 'account_id,date' });
        if (snapErr) warnings.push(`daily_snapshots (${accCfg.name}): ${snapErr.message}`);
      } else {
        warnings.push(`balance (${accCfg.name}): ${balanceRes.reason?.message ?? balanceRes.reason}`);
      }
    }

    await supabaseAdmin
      .from('settings')
      .upsert({ user_id: targetUserId, last_sync_at: nowIso }, { onConflict: 'user_id' });

    return jsonResponse({
      ok: true,
      syncedAt: nowIso,
      btcPrice: liveBtcPrice,
      accountsSynced: validAccounts.length,
      tradesInserted: totalTradesSynced,
      billsInserted: totalBillsInserted,
      openPositions: totalOpenPositions,
      warnings,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno inesperado em sync-okx.';
    return jsonResponse({ ok: false, error: msg }, 500);
  }
});
