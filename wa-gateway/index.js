import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import makeWASocket, {
    DisconnectReason,
    fetchLatestBaileysVersion,
    getInteractiveResponse,
    useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import qrcode from 'qrcode-terminal';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR =
    process.env.BAILEYS_AUTH_DIR || path.join(__dirname, 'auth_info');

const HOST = process.env.BAILEYS_HOST || '127.0.0.1';
const PORT = Number(process.env.BAILEYS_PORT || 3001);
const SECRET = process.env.BAILEYS_GATEWAY_SECRET || 'local-baileys-secret';
const LARAVEL_WEBHOOK_URL =
    process.env.LARAVEL_WEBHOOK_URL || 'http://127.0.0.1:8000/webhooks/baileys';

let sock = null;
let isConnected = false;

function extractText(message) {
    if (!message) return '';
    if (message.conversation) return message.conversation;
    if (message.extendedTextMessage?.text)
        return message.extendedTextMessage.text;
    if (message.imageMessage?.caption) return message.imageMessage.caption;
    if (message.documentMessage?.caption)
        return message.documentMessage.caption;
    if (message.ephemeralMessage?.message) {
        return extractText(message.ephemeralMessage.message);
    }
    if (message.viewOnceMessage?.message) {
        return extractText(message.viewOnceMessage.message);
    }
    return '';
}

const lidToPhone = new Map();

function normalizePhoneFromJid(jid) {
    if (typeof jid !== 'string' || !jid) return '';
    if (jid.endsWith('@s.whatsapp.net')) {
        return jid.replace('@s.whatsapp.net', '').split(':')[0];
    }
    return '';
}

async function extractPhoneNumber(key) {
    const candidates = [
        key?.remoteJidAlt,
        key?.senderPn,
        key?.participantPn,
        key?.remoteJid,
    ].filter(Boolean);

    for (const jid of candidates) {
        const pn = normalizePhoneFromJid(jid);
        if (pn) return pn;
    }

    const remoteJid = key?.remoteJid || '';
    if (remoteJid.endsWith('@lid')) {
        if (lidToPhone.has(remoteJid)) {
            return lidToPhone.get(remoteJid);
        }
        try {
            const mapped =
                await sock?.signalRepository?.lidMapping?.getPNForLID(
                    remoteJid,
                );
            const pn =
                normalizePhoneFromJid(mapped) ||
                String(mapped || '').replace(/\D+/g, '');
            if (pn) {
                lidToPhone.set(remoteJid, pn);
                return pn;
            }
        } catch {
            // ignore lookup error
        }
    }

    return '';
}

async function forwardToLaravel(payload) {
    try {
        const res = await fetch(LARAVEL_WEBHOOK_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-Baileys-Secret': SECRET,
            },
            body: JSON.stringify(payload),
        });

        const text = await res.text();
        const btnInfo = payload.button_payload
            ? ` [btn=${payload.button_payload}]`
            : '';
        console.log(
            `[IN -> Laravel] ${payload.from}: "${payload.text}"${btnInfo} => HTTP ${res.status} ${text}`,
        );
    } catch (err) {
        console.error('[IN -> Laravel] Gagal meneruskan pesan:', err.message);
    }
}

async function startWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
        version,
        auth: state,
        logger: pino({ level: 'silent' }),
        browser: ['PasokIN ERP', 'Chrome', '1.0.0'],
        syncFullHistory: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('contacts.upsert', (contacts) => {
        for (const c of contacts) {
            const pn =
                normalizePhoneFromJid(c.id) ||
                normalizePhoneFromJid(c.phoneNumber);
            if (c.lid && pn) {
                lidToPhone.set(c.lid, pn);
            }
        }
    });

    sock.ev.on('lid-mapping.update', (mapping) => {
        if (mapping && typeof mapping === 'object') {
            for (const [lid, pn] of Object.entries(mapping)) {
                const digits = String(pn || '').replace(/\D+/g, '');
                if (lid && digits) lidToPhone.set(lid, digits);
            }
        }
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            console.log(
                '\nScan QR Code ini di WhatsApp (Perangkat Tertaut / Linked Devices):\n',
            );
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'open') {
            isConnected = true;
            console.log(
                `\n[Baileys] Terhubung ke WhatsApp sebagai ${sock.user?.id || 'unknown'}\n`,
            );
        }

        if (connection === 'close') {
            isConnected = false;
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            console.log(
                `[Baileys] Koneksi terputus (code=${statusCode}). Reconnect=${shouldReconnect}`,
            );

            if (shouldReconnect) {
                setTimeout(startWhatsApp, 3000);
            } else {
                console.log(
                    '[Baileys] Sesi logged out. Hapus folder wa-gateway/auth_info lalu jalankan ulang untuk scan QR baru.',
                );
            }
        }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        for (const msg of messages) {
            if (!msg.message || msg.key.fromMe) continue;

            const remoteJid = msg.key.remoteJid || '';
            if (remoteJid === 'status@broadcast' || remoteJid.endsWith('@g.us'))
                continue;

            const interactive = getInteractiveResponse(msg);
            const buttonPayload =
                typeof interactive?.id === 'string'
                    ? interactive.id.trim()
                    : '';
            const interactiveText =
                typeof interactive?.text === 'string'
                    ? interactive.text.trim()
                    : typeof interactive?.title === 'string'
                      ? interactive.title.trim()
                      : '';
            const text = extractText(msg.message).trim() || interactiveText;
            if (!text && !buttonPayload) continue;

            const from = await extractPhoneNumber(msg.key);
            if (!from) {
                console.log(
                    '[Baileys] Abaikan pesan tanpa nomor HP. key=',
                    JSON.stringify(msg.key),
                );
                continue;
            }

            await forwardToLaravel({
                from,
                text: text || buttonPayload,
                button_payload: buttonPayload || null,
                message_id: msg.key.id || null,
                raw: {
                    remoteJid,
                    pushName: msg.pushName || null,
                    timestamp: msg.messageTimestamp || null,
                    interactive_type: interactive?.type || null,
                },
            });
        }
    });
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (chunk) => {
            data += chunk;
        });
        req.on('end', () => {
            try {
                resolve(data ? JSON.parse(data) : {});
            } catch (e) {
                reject(e);
            }
        });
        req.on('error', reject);
    });
}

const server = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');

    if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200);
        res.end(
            JSON.stringify({
                ok: true,
                connected: isConnected,
                user: sock?.user?.id || null,
            }),
        );
        return;
    }

    if (req.method === 'POST' && req.url === '/send') {
        const providedSecret = req.headers['x-baileys-secret'] || '';
        if (providedSecret !== SECRET) {
            res.writeHead(401);
            res.end(JSON.stringify({ ok: false, error: 'Unauthorized' }));
            return;
        }

        if (!sock || !isConnected) {
            res.writeHead(503);
            res.end(
                JSON.stringify({
                    ok: false,
                    error: 'WhatsApp belum terhubung. Scan QR di terminal wa-gateway.',
                }),
            );
            return;
        }

        try {
            const body = await readJsonBody(req);
            const digits = String(body.to || '').replace(/\D+/g, '');
            const text = String(body.text || '').trim();
            const buttons = Array.isArray(body.buttons)
                ? body.buttons
                      .map((b) => ({
                          id: String(b?.id ?? '').trim(),
                          text: String(b?.title ?? b?.text ?? '')
                              .trim()
                              .slice(0, 20),
                      }))
                      .filter((b) => b.id && b.text)
                      .slice(0, 3)
                : [];
            const footer = String(body.footer || '').trim();
            const fallbackText =
                String(body.fallback_text || '').trim() || text;
            const doc =
                body.document &&
                typeof body.document === 'object' &&
                typeof body.document.base64 === 'string' &&
                body.document.base64.trim() !== ''
                    ? {
                          base64: body.document.base64.trim(),
                          mimetype:
                              String(
                                  body.document.mimetype || 'application/pdf',
                              ).trim() || 'application/pdf',
                          filename:
                              String(
                                  body.document.filename || 'document.pdf',
                              ).trim() || 'document.pdf',
                      }
                    : null;

            if (!digits || !text) {
                res.writeHead(422);
                res.end(
                    JSON.stringify({
                        ok: false,
                        error: 'Field to dan text wajib diisi.',
                    }),
                );
                return;
            }

            const jid = `${digits}@s.whatsapp.net`;
            let sent = null;
            let mode = 'text';

            if (doc) {
                try {
                    sent = await sock.sendMessage(jid, {
                        document: Buffer.from(doc.base64, 'base64'),
                        mimetype: doc.mimetype,
                        fileName: doc.filename,
                        caption: text,
                    });
                    mode = 'document';
                } catch (docErr) {
                    console.warn(
                        '[Laravel -> OUT] Gagal kirim dokumen, fallback ke teks:',
                        docErr?.message || docErr,
                    );
                    sent = await sock.sendMessage(jid, { text: fallbackText });
                    mode = 'text_fallback';
                }
            } else if (buttons.length > 0) {
                try {
                    sent = await sock.sendMessage(jid, {
                        replyButtons: {
                            body: text,
                            ...(footer ? { footer } : {}),
                            buttons,
                        },
                    });
                    mode = 'reply_buttons';
                } catch (btnErr) {
                    console.warn(
                        '[Laravel -> OUT] Gagal kirim replyButtons, fallback ke teks:',
                        btnErr?.message || btnErr,
                    );
                    sent = await sock.sendMessage(jid, { text: fallbackText });
                    mode = 'text_fallback';
                }
            } else {
                sent = await sock.sendMessage(jid, { text });
            }

            console.log(
                `[Laravel -> OUT] ${digits}: terkirim (${mode}, id=${sent?.key?.id || '-'})`,
            );

            res.writeHead(200);
            res.end(
                JSON.stringify({ ok: true, id: sent?.key?.id || null, mode }),
            );
        } catch (err) {
            console.error('[Laravel -> OUT] Gagal kirim pesan:', err);
            res.writeHead(500);
            res.end(JSON.stringify({ ok: false, error: err.message }));
        }
        return;
    }

    res.writeHead(404);
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});

server.listen(PORT, HOST, () => {
    console.log(
        `[Baileys Gateway] HTTP server aktif di http://${HOST}:${PORT}`,
    );
    console.log(`[Baileys Gateway] Webhook Laravel: ${LARAVEL_WEBHOOK_URL}`);
    startWhatsApp().catch((err) => {
        console.error('[Baileys] Gagal inisialisasi:', err);
    });
});
