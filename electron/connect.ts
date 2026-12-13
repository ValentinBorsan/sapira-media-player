import { BrowserWindow, dialog } from 'electron';
import { networkInterfaces } from 'node:os';
import { createTransfer } from './connectServer';

const qr: { toDataURL(text: string): Promise<string> } = require('qrcode');
let panel: BrowserWindow | undefined;

export async function showConnect(parent: BrowserWindow) {
  if (panel) return panel.focus();
  const addresses = Object.values(networkInterfaces()).flat().filter(entry =>
    entry?.family === 'IPv4' && !entry.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address)
  ).map(entry => entry!.address);
  if (!addresses.length) return dialog.showErrorBox('Sapira Connect', 'Join a private Wi-Fi network first.');
  const selection = await dialog.showMessageBox(parent, {
    message: 'Sapira Connect · Choose a private network',
    detail: 'Only use trusted Wi-Fi. HTTP is unencrypted. Anyone with the QR link can download selected files for 10 minutes. You approve each incoming file.',
    buttons: [...addresses, 'Cancel'], cancelId: addresses.length,
  });
  const host = addresses[selection.response];
  if (!host) return;
  const choice = await dialog.showMessageBox(parent, {
    message: 'Share files with your phone?', buttons: ['Choose files', 'Receive only', 'Cancel'], cancelId: 2,
  });
  if (choice.response === 2) return;
  const files = choice.response === 0 ? (await dialog.showOpenDialog(parent, {
    properties: ['openFile', 'multiSelections'],
  })).filePaths : [];
  if ((!files.length && choice.response === 0) || panel || parent.isDestroyed()) return;
  const win = new BrowserWindow({ parent, width: 430, height: 565, title: 'Sapira Connect',
    backgroundColor: '#101420', autoHideMenuBar: true, webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true } });
  panel = win;
  const { server, route } = createTransfer(host, files, async (name, size) => {
    const result = await dialog.showOpenDialog(win, {
      title: 'Receive ' + name + ' (' + Math.ceil(size / 1024) + ' KB)',
      message: 'Save ' + name + ' (' + Math.ceil(size / 1024) + ' KB) to this folder? Existing files are never replaced.',
      buttonLabel: 'Receive file', properties: ['openDirectory', 'createDirectory'],
    });
    return result.filePaths[0];
  });
  const expiry = setTimeout(() => win.close(), 600_000);
  win.once('closed', () => {
    clearTimeout(expiry);
    server.close();
    server.closeAllConnections();
    panel = undefined;
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, host, resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw Error();
    const image = await qr.toDataURL('http://' + host + ':' + address.port + route);
    if (!win.isDestroyed()) await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
      <style>body{font:16px system-ui;color:white;text-align:center;padding:20px}img{width:265px;image-rendering:pixelated;border-radius:12px}p{color:#c1cada}</style>
      <h2>Sapira Connect</h2><p>Scan with your phone on the same Wi-Fi</p><img src="${image}">
      <p>${files.length} shared · ${host}</p><p>Closing this window stops transfers.<br>Session expires in 10 minutes.</p>`));
  } catch {
    if (!win.isDestroyed()) {
      win.close();
      dialog.showErrorBox('Sapira Connect', 'Could not start the local transfer.');
    }
  }
}
