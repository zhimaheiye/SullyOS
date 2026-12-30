import { listStudioRecords, editStudioRecord, type StudioRecord } from '../../utils/studioRecords';
import { dataUrlToBlob, getBlobForRef, isBlobRef, putImageBlobDeduped } from '../../utils/blobRef';
import type { GoodsDesign } from './artwork';

const prefix = 'studio:goods:work:';
export interface GoodsWork extends StudioRecord {
  kind: 'goods_work';
  title: string;
  design: GoodsDesign;
  sourceRef: string;
  previewRef: string;
  updatedAt: number;
}

export async function listGoodsWorks(): Promise<GoodsWork[]> {
  const rows = await listStudioRecords('goods_works', prefix);
  return rows.filter((row): row is GoodsWork => row.kind === 'goods_work')
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function readGoodsWork(id: string, expectedUpdatedAt: number): Promise<GoodsWork> {
  if (!id.startsWith(prefix)) throw Error('找不到这件作品');
  const rows = await listStudioRecords('goods_works', id);
  const row = rows.find((entry): entry is GoodsWork => entry.id === id && entry.kind === 'goods_work');
  if (!row) throw Error('这件作品已移除，请重新打开作品集');
  if (row.updatedAt !== expectedUpdatedAt) throw Error('作品已在别处修改，请重新打开作品集');
  return row;
}

export async function saveGoodsWork(input: {
  id?: string; title: string; design: GoodsDesign; sourceImage: string; previewImage: Blob; expectedUpdatedAt?: number;
}): Promise<GoodsWork> {
  const id = input.id || prefix + crypto.randomUUID();
  if (!id.startsWith(prefix)) throw Error('这件作品无法保存，请重新打开作品');
  const original = isBlobRef(input.sourceImage) ? await getBlobForRef(input.sourceImage) : dataUrlToBlob(input.sourceImage);
  if (!original?.size || !input.previewImage.size) throw Error('作品图片缺失，请重新导入');
  const sourceRef = isBlobRef(input.sourceImage) ? input.sourceImage : (await putImageBlobDeduped(original)).token;
  const previewRef = (await putImageBlobDeduped(input.previewImage)).token;
  return editStudioRecord('goods_works', id, rows => {
    const current = rows.find(row => row.id === id);
    if (input.id && !current) throw Error('这件作品已移除');
    if (input.expectedUpdatedAt !== undefined && current?.updatedAt !== input.expectedUpdatedAt)
      throw Error('作品已在别处修改，请重新打开');
    const work: GoodsWork = {
      id, kind: 'goods_work', title: input.title, design: input.design, sourceRef, previewRef,
      updatedAt: Math.max(Date.now(), Number(current?.updatedAt || 0) + 1),
    };
    return { put: [work], value: work };
  });
}

export async function deleteGoodsWork(id: string, expectedUpdatedAt?: number) {
  if (!id.startsWith(prefix)) throw Error('找不到这件作品');
  return editStudioRecord('goods_works', id, rows => {
    const current = rows.find(row => row.id === id);
    if (!current || current.kind !== 'goods_work') throw Error('这件作品已移除，请重新打开作品集');
    if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt)
      throw Error('作品已在别处修改，请重新打开');
    return { remove: [id], value: undefined };
  });
}
