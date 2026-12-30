import { blobToDataUrl, dataUrlToBlob, getBlobForRef, isBlobRef, putImageBlobDeduped } from '../../utils/blobRef';
import { DB, idbRequest } from '../../utils/db';
import { announceFriendFeedHistory } from '../../utils/friendFeedNotes';
import { fetchBlobForShare } from '../../utils/shareExport';

async function readImageSource(input: string) {
  if (!input) throw Error('作品缺少原图，请从整合或媒体备份补回图片');
  if (isBlobRef(input)) {
    const blob = await getBlobForRef(input);
    if (!blob) throw Error('找不到原图，可从整合或媒体备份补回后再打开');
    return blob;
  }
  if (/^data:image\//i.test(input)) return dataUrlToBlob(input);
  let url: URL;
  try { url = new URL(input, /^\/(?!\/)/.test(input) ? location.href : undefined); }
  catch { throw Error('请输入完整的图片链接'); }
  if (!['https:', 'http:', 'blob:'].includes(url.protocol)) throw Error('请输入 HTTP 或 HTTPS 图片链接');
  try {
    return await fetchBlobForShare(url.href, 'image/png', {
      credentials: 'omit', referrerPolicy: 'no-referrer', __sullyHandlesFailure: true,
    });
  } catch {
    throw Error('无法读取图片，请检查地址和图床的跨域权限，也可以下载后从本地上传');
  }
}

export async function importGoodsImage(input: Blob | string): Promise<string> {
  const blob = typeof input === 'string' ? await readImageSource(input.trim()) : input;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = objectUrl;
    try { await image.decode(); } catch { throw Error('图片无法打开，请选择浏览器支持的图片原件'); }
    if (/^image\/(?:png|jpeg|webp)$/i.test(blob.type)) return await blobToDataUrl(blob);
    // Freeze animated inputs and rasterize other browser-readable formats for the editable canvas.
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d');
    if (!context) throw Error('无法读取图片画面');
    context.drawImage(image, 0, 0);
    const result = canvas.toDataURL('image/png');
    if (!result.startsWith('data:image/')) throw Error('图片尺寸超过当前设备可以处理的范围');
    return result;
  } finally { URL.revokeObjectURL(objectUrl); }
}

export async function sendGoodsImage(characterId: string, image: Blob, work?: { id: string; updatedAt: number }): Promise<void> {
  if (!image.size || !image.type.startsWith('image/')) throw Error('请先生成成品图');
  const { token } = await putImageBlobDeduped(image);
  await DB.saveMessageOnce('goods-image:' + crypto.randomUUID(), {
    charId: characterId, role: 'user', type: 'image', content: token,
  }, undefined, {
    stores: work ? ['characters', 'goods_works'] : ['characters'],
    async check(tx) {
      if (work) {
        const current = await idbRequest(tx.objectStore('goods_works').get(work.id));
        if (current?.kind !== 'goods_work' || current.updatedAt !== work.updatedAt) throw Error('作品已变化，请重新打开作品集');
      }
      if (!await idbRequest(tx.objectStore('characters').getKey(characterId))) throw Error('接收角色已不存在');
    },
  });
  announceFriendFeedHistory([characterId]);
}
