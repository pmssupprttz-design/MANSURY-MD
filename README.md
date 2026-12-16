# 🌌 MANSURY-MD

WhatsApp bot (Baileys) + pairing website — 357 commands, customer care, multi-number, anti-ban pacing, ban/gban, group protections.
Sessions **and** settings are saved in a store you choose, so restarts and redeploys keep you logged in.

## ⚠️ Where it can run
The bot keeps a live WebSocket to WhatsApp, so it needs a **server that stays running**.

| Platform | Bot | Notes |
|---|---|---|
| Panel (Pterodactyl etc.) | ✅ | persistent disk → default `file` storage works |
| VPS (any) | ✅ | `file` storage + pm2/Docker |
| Railway | ✅ | add a Volume at `/app/storage` **or** a Postgres |
| Render | ✅ | free tier has no disk → use `DATABASE_URL` (Supabase/Neon) |
| Koyeb / Fly / Heroku | ✅ | no disk → use `DATABASE_URL` / `MONGODB_URI` |
| **Vercel / Netlify** | ❌ bot · ✅ website | serverless functions are killed after seconds and cannot hold a WhatsApp socket. Host only the `public/` website there and point it at your running bot (see below) |

## 💾 Keeping session + data (pick ONE store)
| Store | Set | Use when |
|---|---|---|
| File (default) | nothing (folder `./storage`, change with `STORAGE_DIR`) | VPS, panels, volumes |
| PostgreSQL | `DATABASE_URL=postgresql://…` | Supabase, Neon, Render/Railway/Heroku Postgres |
| MongoDB | `MONGODB_URI=mongodb+srv://…` | MongoDB Atlas free tier |

Auto-detect: `DATABASE_URL` → Postgres, else `MONGODB_URI` → MongoDB, else file. Force with `STORAGE=file|postgres|mongodb`.
Tables are created automatically (`mansury_kv`). Startup log shows `[STORE] using …`; `/health` shows it too.
On shutdown (SIGTERM) the bot saves everything and closes sockets *without logging out*, then resumes every paired number on boot.
Old versions: `data/<number>.json` settings are imported automatically; old WhatsApp sessions must be paired once again.

**Free Postgres (Supabase):** Project → Connect → copy the *connection string* (Session pooler) → put it in `DATABASE_URL`.

## 🚀 Deploy
**Windows (local):** Keep the project folder in its final location, then double-click `install.bat` once. It installs dependencies and adds a shortcut to your Windows Startup folder so the server launches at sign-in. Run `start.bat` to start it now. To disable automatic startup, remove **MANSURY-MD Server** from `shell:startup`. The scripts use Node.js 18+ from PATH, or this workspace's bundled Node runtime when available.

**Panel (Pterodactyl / similar):** Node.js 18+ egg → upload the folder → startup file `server.js` →
run `npm install --omit=dev` once → Start. The panel's `SERVER_PORT` is used automatically; keep the panel disk (default `file` store).

**VPS:** `npm install --omit=dev && npm i -g pm2 && pm2 start server.js --name mansury-md && pm2 save && pm2 startup`
(`apt-get install -y fonts-dejavu-core` for logo/brat/meme text).

**Docker (Koyeb, Railway, Render, any):** a `Dockerfile` is included (installs fonts, runs `node server.js`).

**Render:** New → Blueprint → this repo (`render.yaml`). Add `DATABASE_URL` and `PAIR_KEY` in the dashboard. Render sets `RENDER_EXTERNAL_URL`, so the bot pings itself every 4 min to avoid idle sleep (free tier may still sleep — use a paid instance for 24/7).

**Railway:** New project → deploy repo (`railway.json`) → Variables (`DATABASE_URL` or add a Volume mounted at `/app/storage`) → Generate domain.

**Heroku:** `git push heroku main` (uses `Procfile`) + Heroku Postgres add-on (sets `DATABASE_URL`). Heroku dynos restart daily — the database keeps you logged in.

**Website on Vercel (optional):** import the repo in Vercel (`vercel.json` explicitly deploys `public/` as static files, not as the Node bot). First deploy the Node bot separately on an always-on server. Then edit `public/config.js` to set `window.MANSURY_BACKEND = 'https://your-bot.onrender.com';` (use the real public HTTPS URL of your bot), and set `CORS_ORIGIN=https://your-site.vercel.app` on the bot. Redeploy the Vercel site after changing `config.js`. The master or configured owner can send `.key` to the bot and paste the one-time key into the website Sessions panel.

## 🔐 Public site safety
- `PAIR_KEY=secret` → the pairing page asks for this key. **Set it on any public deployment**, otherwise anyone can pair a number on your server.
- `MAX_SESSIONS=10` limits how many numbers one server runs.
- The website's **Sessions** panel lists paired numbers and lets an authorized owner/master disconnect one (keeps its settings) or remove it (also deletes its settings). Send `.key` from the master/owner's private chat; the one-time key expires in five minutes and unlocks the website for 12 hours. `PAIR_KEY` only authorizes pairing and cannot view the list.
- Remove any old `SESSION_ADMIN_KEY` setting; website session access now uses the master-issued one-time `.key`.

## ⚙️ Environment
See `.env.example`. Main ones: `PORT PREFIX BOT_NAME OWNER_NUMBER TIMEZONE` · storage: `STORAGE DATABASE_URL MONGODB_URI STORAGE_DIR PGSSL` ·
safety: `PAIR_KEY MAX_SESSIONS MASTER_NUMBER CORS_ORIGIN KEEP_ALIVE_URL` · features: `AI_API_KEY AI_API_URL AI_MODEL OCR_API_KEY OMDB_KEY PIXABAY_KEY REMOVEBG_KEY REPO_URL`.


## 💼 Customer care (auto-answers your customers)
Turn it on with `.care on`. Anyone who is **not** you / sudo / staff and writes to the bot number in a private chat is treated as a customer:
- Greets with a menu (1 Services · 2 Prices · 3 Location & hours · 4 Contact · 5 Payment · 0 Talk to a person), Swahili or English (auto-detected).
- Answers from your business profile (`.biz`), your FAQs (`.faq add price, bei | answer`) and — if `AI_API_KEY` is set — from an AI that may only use your business info and says it will connect the customer to you when unsure.
- **Notifies you** (and staff) in your own chat: new customers, and a *ticket* whenever a person is needed (customer asks for an agent, bot can't answer, or a file/payment screenshot arrives — the file is forwarded to you).
- You answer from the bot: `.reply 2557… message` (or `.reply #12 message`), close with `.done 12`; see `.tickets`, `.customers`.
- If you reply to a customer yourself on your phone, the bot stays quiet in that chat for 2 hours (`.care takeover 4`, `.care resume <number>`).
- Customers can't run bot commands; at most 12 automatic replies per customer per hour (loop/ban protection).
- Setup: `.biz` shows your profile (pre-filled with Mansury's services — edit with `.biz set prices …`, `hours`, `contact`, `payment`, `location`, `website`, `greeting`, `fallback`; multi-line is fine).
  `.care staff add 2557…` adds a staff member who gets notifications and can use `.reply/.done/.tickets`. `.care test <message>` shows what a customer would see. `.care notify all|new|esc` sets how chatty notifications are.

## 🤖 AI (Google Gemini)
Put your key in `.env` (or the panel / Render / Railway variables) — **not in the code**:
```
GEMINI_API_KEY=your-key
```
Works with both `AIza…` and the newer `AQ.…` keys. The bot picks the newest Gemini *flash* model by itself (old ones get retired; override with `GEMINI_MODEL`)
and tries the Gemini API, then the Agent Platform endpoint. Used by: `.ai .gpt .gemini .qwen .allam` (reply to a photo to ask about it),
`.imagine` (image generation), `.persona`, `.chatbot` (AI replies in private chats) and **customer care** answers.
Check it from WhatsApp with `.aistatus`. Without a Gemini key, an OpenAI-compatible `AI_API_KEY` still works.

## 📱 Several numbers (master number)
The **first number you pair becomes the master** (or set `MASTER_NUMBER` in `.env`). From the master number's chat (or from the master's own phone):
- `.pair 2557xxxxxxxx` — the bot sends you the 8-character pairing code *in the chat*; enter it on that phone (Linked devices → Link with phone number). You get a message when it's connected.
- `.listpair` — all paired numbers, ⭐ master, 🟢 online / 🔴 offline, uptime.
- `.key` — create a one-time website Sessions login key (private chat only; expires in 5 minutes).
- `.remove 2557xxxxxxxx` — logs that number out and deletes its session (`yes` to confirm removing the current chat's number or the master, `all` to also delete its settings). If the number was offline, also remove it from that phone's Linked devices.
The website can link more numbers too (＋ Link another number). Other numbers' owners can't manage numbers — only masters.
Set `OWNER_NUMBER` to your personal WhatsApp number (different from the bot number) to receive connection/disconnection notices in your inbox and use owner/master commands such as `.key`. The first paired number remains the default master for number management. The master can use `.pair`, `.listpair`, `.remove`, and `.key`. Ordinary owner-only commands still require the bot owner number or a sudo number. WhatsApp does not deliver a message from an account to itself, so set `OWNER_NUMBER` to a separate number for inbox notices; undelivered notices are queued for retry when a session reconnects.
Temporary WhatsApp/network disconnects now retry automatically with increasing delays. Keep the Node bot server on an always-on host; Vercel only serves the website. A logged-out session must be paired again.

## 👀 Statuses and view-once media
- `.autostatus on|off` automatically marks contact statuses as viewed. It processes statuses received while the bot is connected; turn on read receipts on the linked WhatsApp account for views to be visible.
- `.autostatus2 on|off [number|emoji]` independently turns automatic status reactions on/off and selects the reaction. Run `.autostatus2` to see the reaction list; choose one with `.autostatus2 1` or an emoji. The previous `.autoviewstatusreact` and `.statusreact` names remain available as aliases. Status commands are available to the configured owner or master number.
- Reply to view-once media with `.vv` to resend it in the current chat, or `.vv2` (owner only) to save it to the bot's own chat.

## 📖 Command menu
Run `.menu` for the categorized command list, or `.menu owner`, `.menu tools`, etc. to show a single category.

## ⚙️ Website message automations
After unlocking the website Sessions panel with `.key`, use **WhatsApp Automations** to select a paired number and create an exact-message trigger/reply. Web automations match case-insensitively in private chats only; each number has its own rules, up to 50. You can edit, enable/disable, and delete rules. Existing `.autoreply` commands remain supported.

## 🛡 Group link warnings
Group admins can enable `.antilink on` and set a per-group warning threshold with `.setwarn 3` (valid range: 1–10). Each link posted by a non-admin is deleted and counts as one warning; reaching the limit removes the member. The bot must be a group admin to delete links and remove members. `.warn`, `.warnings`, `.checkwarn`, and `.resetwarn` use the same group warning limit.

## 🛡 Anti-ban · 🚫 Bans
`.antiban` (paced replies, typing, cooldown, flood mute, slow reconnects) — no tool can guarantee a WhatsApp number is never banned,
so use a secondary number and don't bulk-message. `.ban @user 7d reason`, `.unban`, `.banlist`, `.gban @user`, `.block`.

## Commands
`.menu`, `.menu group`, `.menu tools`, `.menu2` (compact), `.menutag` … (355, generated automatically). Add your own in `bot/commands/*.js`:
`module.exports = [{ name:'hello', category:'FUN', run: async (c) => c.reply('Hi ' + c.pushName) }]`.

## Troubleshooting
- Logged out after every deploy → the store is not persistent: set `DATABASE_URL`/`MONGODB_URI` or mount a disk.
- `Postgres selected but "pg" is missing` → `npm install pg` (it is an optional dependency).
- Blank text on logo/brat images → install fonts (`fonts-dejavu-core`) on the server.
- Pairing page can't connect from Vercel → check `config.js` URL (https) and `CORS_ORIGIN`.
