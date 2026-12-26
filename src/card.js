// シェア用の画像。決着の写真の下に、題名と結果を入れる。
const W = 1080, H = 1080, PHOTO = 810;
/** 幅に収まるまで文字を小さくして書く */
function line(g, text, x, y, size, max, weight = 900) {
  do { g.font = `${weight} ${size}px system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", "Noto Sans", sans-serif`; } while (g.measureText(text).width > max && (size -= 2) > 18);
  g.fillText(text, x, y);
}
export async function makeCard({ photo, title, head, score, where, team, rtl }) {
  const img = new Image(); img.src = photo; await img.decode();
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.drawImage(img, 0, 0, W, PHOTO);
  g.fillStyle = '#14365f'; g.fillRect(0, PHOTO, W, H - PHOTO); g.fillStyle = team < 0 ? '#e2382f' : '#1f6fe0'; g.fillRect(0, PHOTO, W, 12);
  g.textBaseline = 'middle'; g.direction = rtl ? 'rtl' : 'ltr';
  const near = rtl ? W - 48 : 48, far = rtl ? 48 : W - 48;
  g.fillStyle = '#fff'; g.textAlign = rtl ? 'right' : 'left'; line(g, title, near, PHOTO + 84, 74, 590); line(g, where, near, PHOTO + 156, 34, 590, 700);
  g.textAlign = rtl ? 'left' : 'right'; line(g, head, far, PHOTO + 74, 52, 370);
  g.direction = 'ltr'; line(g, score.replace('-', ' - '), far, PHOTO + 150, 92, 370);
  g.textAlign = 'center'; g.fillStyle = '#ffd23e'; line(g, '#techgym   techgymjp.github.io/yukigassen', W / 2, PHOTO + 230, 34, 980, 700);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
  return new File([blob], 'yukigassen.jpg', { type: 'image/jpeg' });
}
