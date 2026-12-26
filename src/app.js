// Android アプリの中だけで使う、端末の機能。Web 版では何もしない。
const cap = window.Capacitor, P = cap?.isNativePlatform?.() ? cap.Plugins : null;
export const inApp = !!P;
export const onBack = f => P?.App.addListener('backButton', f);
export const exitApp = () => P?.App.exitApp();

const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
/** 端末の共有メニューを出す。出せたら（途中でやめたときも）true */
export async function shareApp(text, photo) {
  let files = [];
  if (photo) try { files = [(await P.Filesystem.writeFile({ path: 'yukigassen.jpg', data: await base64(photo), directory: 'CACHE' })).uri]; } catch (e) { console.warn(e); }   // 写真を渡せなければ文だけ送る
  try { await P.Share.share({ text, files }); return true; } catch (e) { return /cancel/i.test(e?.message || ''); }
}
