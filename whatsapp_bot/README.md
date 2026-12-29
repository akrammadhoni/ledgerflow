# LedgerFlow WhatsApp Bot

Connect WhatsApp text messages and voice notes directly to your live **LedgerFlow / Supabase** books with a **YES / NO confirm-before-post** preview.

## Free Setup (Render + Meta WhatsApp Cloud API)
1. **Deploy on [Render](https://render.com) (free):**
   - New **Web Service** → select `akrammadhoni/ledgerflow`.
   - Set **Root Directory** to `whatsapp_bot`.
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Add the environment variables from `.env.example`.
2. **Connect Meta WhatsApp Cloud API (free tier):**
   - Create an app at https://developers.facebook.com → add **WhatsApp**.
   - Set Webhook Callback URL to `https://<your-render-url>/webhook`.
   - Set Verify Token to `ledgerflow_verify` (or your custom `WHATSAPP_VERIFY_TOKEN`).
   - Subscribe to the **`messages`** webhook field.
3. **Test it:**
   - Send: `300 USD salary expense 3-way JV split`
   - Bot replies with the Journal Entry preview.
   - Reply **`YES`** to post directly to Supabase (or **`NO`** to cancel).
