import type { CharacterProfile } from '../types';
import type { ZipFileReader } from './backupFormat';

export interface SystemModelFile { id: string; size: number; type: string }
type CharacterModels = Pick<CharacterProfile, 'videoAvatar' | 'videoAvatarWardrobe'>;

export function collectSystemModelIds(character: CharacterModels, ids: Set<string>) {
    for (const config of [character.videoAvatar, ...(character.videoAvatarWardrobe || [])]) {
        if (config?.assetId && !(config.format === 'live2d' && config.builtIn)) ids.add(config.assetId);
    }
}

// Numeric paths keep user-provided IDs out of ZIP paths and older importers can ignore the directory.
export const systemModelPath = (index: number) => `model-files/${index}.bin`;

export async function restoreSystemModelFiles(files: SystemModelFile[] | undefined, zip: ZipFileReader | null,
    characters: CharacterModels[], save: (id: string, bytes: Uint8Array, type: string) => Promise<void>) {
    if (files === undefined) return;
    if (!Array.isArray(files) || !zip) throw new Error('模型备份清单无效');
    const referenced = new Set<string>();
    for (const character of characters) collectSystemModelIds(character, referenced);
    for (const [index, file] of files.entries()) {
        if (!file || !/^[a-zA-Z0-9_-]{1,160}$/.test(file.id) || !referenced.delete(file.id) || !Number.isSafeInteger(file.size) || file.size < 1
            || typeof file.type !== 'string' || !zip.file(systemModelPath(index))) throw new Error('模型备份索引或文件无效');
    }
    for (const [index, file] of files.entries()) {
        const bytes = await zip.file(systemModelPath(index))!.async('uint8array');
        if (bytes.byteLength !== file.size) throw new Error('模型备份文件大小不符');
        await save(file.id, bytes, file.type);
    }
}
