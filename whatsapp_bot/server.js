const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN || 'ledgerflow_verify';
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || '';
const PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://iqohxtkdflankjgrdgpo.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';

const supabase = SUPABASE_SERVICE_KEY ? createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY) : null;
const pendingBySender = new Map();

function parseAccountingText(text) {
  const clean = text.replace(/,/g, '');
  const lower = clean.toLowerCase();
  const nums = (clean.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const amount = nums[0] || 0;
  if (amount <= 0) return null;

  const currency = lower.includes('lyd') || lower.includes('دينار') ? 'LYD'
    : lower.includes('eur') ? 'EUR' : 'USD';
  const fxMatch = clean.match(/fx\s*[:=]?\s*(\d+(?:\.\d+)?)/i) || clean.match(/rate\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const fxRate = fxMatch ? parseFloat(fxMatch[1]) : 6.7;
  const date = new Date().toISOString().slice(0, 10);

  if (lower.includes('almanara') || lower.includes('المنارة')) {
    const usdMatch = clean.match(/(\d+(?:\.\d+)?)\s*%\s*usd/i);
    const lydMatch = clean.match(/(\d+(?:\.\d+)?)\s*%\s*lyd/i);
    const cutMatch = clean.match(/(\d+(?:\.\d+)?)\s*%\s*cut/i);
    const collUSD = usdMatch ? parseFloat(usdMatch[1]) : 70;
    const collLYD = lydMatch ? parseFloat(lydMatch[1]) : (100 - collUSD);
    const cutPct = cutMatch ? parseFloat(cutMatch[1]) : 30;
    const ourUsd = amount * (collUSD / 100) * (cutPct / 100);
    const ourLydInUsd = amount * (collLYD / 100) * (cutPct / 100);
    const ourLyd = ourLydInUsd * fxRate;
    const totalSales = ourUsd + ourLydInUsd;
    return {
      date,
      currency: 'USD',
      fxRate,
      description: `WhatsApp Almanara invoice ${amount} ${currency} (${collUSD}% USD / ${collLYD}% LYD, ${cutPct}% cut, fx ${fxRate})`,
      lines: [
        { account_code: '101060', debit: ourUsd, credit: 0, note: `${ourUsd.toFixed(2)} USD` },
        { account_code: '101060', debit: ourLydInUsd, credit: 0, note: `${ourLyd.toFixed(2)} LYD @ fx ${fxRate}` },
        { account_code: '401000', debit: 0, credit: totalSales, note: `${totalSales.toFixed(2)} USD` }
      ]
    };
  }

  if (lower.includes('jv') || lower.includes('3-way') || lower.includes('3 way') || lower.includes('split') || lower.includes('مشترك')) {
    const share = amount * 0.3333;
    const isSalary = lower.includes('salary') || lower.includes('salaries') || lower.includes('مرتب');
    const isRent = lower.includes('rent') || lower.includes('ايجار');
    const accCode = isSalary ? '601000' : isRent ? '602000' : '600000';
    return {
      date,
      currency,
      fxRate: currency === 'LYD' ? fxRate : 1,
      description: `WhatsApp 3-Way JV (33.33% of ${amount} ${currency}) — ${text}`,
      lines: [
        { account_code: accCode, debit: share, credit: 0, note: `${share.toFixed(2)} ${currency}` },
        { account_code: '101085', debit: 0, credit: share, note: 'Prepaid JV Cash' }
      ]
    };
  }

  return {
    date,
    currency,
    fxRate: currency === 'LYD' ? fxRate : 1,
    description: `WhatsApp Entry — ${text}`,
    lines: [
      { account_code: '600000', debit: amount, credit: 0, note: `${amount.toFixed(2)} ${currency}` },
      { account_code: '101085', debit: 0, credit: amount, note: `${amount.toFixed(2)} ${currency}` }
    ]
  };
}

async function sendWhatsAppReply(to, body) {
  if (!WHATSAPP_TOKEN || !PHONE_NUMBER_ID) {
    console.log(`[WhatsApp Mock -> ${to}] ${body}`);
    return;
  }
  await fetch(`https://graph.facebook.com/v20.0/${PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      text: { body }
    })
  });
}

async function transcribeVoice(mediaId) {
  if (!OPENAI_API_KEY || !WHATSAPP_TOKEN) return null;
  const metaRes = await fetch(`https://graph.facebook.com/v20.0/${mediaId}`, {
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` }
  });
  const meta = await metaRes.json();
  if (!meta.url) return null;
  const audioRes = await fetch(meta.url, { headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` } });
  const blob = await audioRes.blob();
  const form = new FormData();
  form.append('file', blob, 'voice.ogg');
  form.append('model', 'whisper-1');
  const txRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}` },
    body: form
  });
  const tx = await txRes.json();
  return tx.text || null;
}

// Meta Webhook Verification
app.get('/webhook', (req, res) => {
  if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === VERIFY_TOKEN) {
    return res.status(200).send(req.query['hub.challenge']);
  }
  return res.sendStatus(403);
});

// Incoming WhatsApp Messages
app.post('/webhook', async (req, res) => {
  res.sendStatus(200);
  const msg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (!msg) return;

  const from = msg.from;
  let text = '';
  if (msg.type === 'text') text = msg.text?.body || '';
  else if (msg.type === 'audio' && msg.audio?.id) {
    text = (await transcribeVoice(msg.audio.id)) || '';
    if (!text) return sendWhatsAppReply(from, 'Voice note received. Add OPENAI_API_KEY to enable voice transcription.');
  } else return;

  const upper = text.trim().toUpperCase();
  if (upper === 'YES' || upper === 'OK' || upper === 'نعم') {
    const entry = pendingBySender.get(from);
    if (!entry) return sendWhatsAppReply(from, 'No pending entry to post.');
    pendingBySender.delete(from);
    const id = 'JE-WA-' + Date.now().toString().slice(-5);
    if (supabase) {
      await supabase.from('journal_entries').insert({
        id,
        entry_date: entry.date,
        description: entry.description,
        currency: entry.currency,
        fx_rate: entry.fxRate,
        status: 'Posted'
      });
      await supabase.from('journal_lines').insert(
        entry.lines.map(l => ({ journal_entry_id: id, ...l }))
      );
      await supabase.from('audit_log').insert({ user_role: 'WhatsAppBot', action: `Posted ${id}: ${entry.description}` });
    }
    return sendWhatsAppReply(from, `Posted ${id} to LedgerFlow!`);
  }

  if (upper === 'NO' || upper === 'CANCEL' || upper === 'لا') {
    pendingBySender.delete(from);
    return sendWhatsAppReply(from, 'Cancelled pending entry.');
  }

  const parsed = parseAccountingText(text);
  if (!parsed) return sendWhatsAppReply(from, 'Send an amount with description, e.g. "300 USD salary expense 3-way JV split".');

  pendingBySender.set(from, parsed);
  const preview = parsed.lines
    .map(l => `${l.debit > 0 ? 'Dr.' : 'Cr.'} ${l.account_code}: ${(l.debit || l.credit).toFixed(2)} ${parsed.currency} (${l.note})`)
    .join('\n');
  await sendWhatsAppReply(from, `Preview:\n${preview}\n\nReply YES to post or NO to cancel.`);
});

app.get('/', (_req, res) => res.send('LedgerFlow WhatsApp Bot is running.'));
app.listen(PORT, () => console.log(`LedgerFlow WhatsApp Bot listening on port ${PORT}`));
