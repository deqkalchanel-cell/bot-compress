const { default: makeWASocket, useMultiFileAuthState, downloadMediaMessage, DisconnectReason } = require('@whiskeysockets/baileys');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const express = require('express');
const fs = require('fs');
const pino = require('pino');
ffmpeg.setFfmpegPath(ffmpegPath);

const app = express();
app.get('/', (req, res) => res.send('Bot Compress Jalan!'));
app.listen(process.env.PORT || 3000);

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth');
    const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }) });
    sock.ev.on('creds.update', saveCreds);

    if (!sock.authState.creds.registered) {
        setTimeout(async () => {try {
            const number = process.env.BOT_NUMBER;
            const code = await sock.requestPairingCode(number);
            console.log('KOD PAIRING KAMU: ' + code);
            `} catch (e) { console.log('Pairing kena limit: ' + e.message); }`
        }, 3000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            if (lastDisconnect.error?.output?.statusCode !== DisconnectReason.loggedOut) startBot();
        } else if (connection === 'open') {
            console.log('BOT DAH CONNECT!');
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        const videoMsg = msg.message.videoMessage || msg.message.documentMessage;
        if (videoMsg && videoMsg.mimetype?.includes('video')) {
            const jid = msg.key.remoteJid;
            await sock.sendMessage(jid, { text: 'Okay dapat video. Tengah compress 1080p, tunggu sat...' });
            const buffer = await downloadMediaMessage(msg, 'buffer', {});
            fs.writeFileSync('input.mp4', buffer);
            ffmpeg('input.mp4')
                .videoCodec('libx264')
                .size('?x1080')
                .outputOptions(['-crf 28', '-preset ultrafast'])
                .audioCodec('aac').audioBitrate('128k')
                .save('output.mp4')
                .on('end', async () => {
                    await sock.sendMessage(jid, {
                        document: fs.readFileSync('output.mp4'),
                        mimetype: 'video/mp4',
                        fileName: 'compressed_1080p.mp4',
                        caption: 'Siap! Ni versi compress 1080p'
                    });
                })
                .on('error', async () => {
                    await sock.sendMessage(jid, { text: 'Alamak error compress. Cuba video lain.' });
                });
        }
    });
}
startBot();
