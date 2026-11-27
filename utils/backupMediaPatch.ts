export type MediaPatchStore = 'messages' | 'daily_schedule' | 'user_profile';

export function mediaPatchRow(store: MediaPatchStore, row: any) {
    if (store === 'daily_schedule') return { id: row.id, charId: row.charId, coverImage: row.coverImage };
    if (store === 'user_profile') return {
        id: row.id, avatar: row.avatar, perCharAvatars: row.perCharAvatars, chibiStudio: row.chibiStudio,
    };
    const { id, charId, role, type, timestamp, metadata } = row;
    return {
        id, charId, role, type, timestamp,
        ...(type === 'image' || type === 'emoji' ? { content: row.content } : {}),
        ...(metadata?.cameraSnapshotRef || metadata?.cameraSnapshotExpired ? {
            metadata: { cameraSnapshotRef: metadata.cameraSnapshotRef, cameraSnapshotExpired: metadata.cameraSnapshotExpired },
        } : {}),
    };
}

export function mergeMediaPatch(store: MediaPatchStore, current: any, media: Record<string, any>) {
    if (!current || (media.charId != null && media.charId !== current.charId)) return null;
    if (store === 'daily_schedule') return media.coverImage ? { ...current, coverImage: media.coverImage } : null;
    if (store === 'user_profile') return {
        ...current,
        ...(media.avatar ? { avatar: media.avatar } : {}),
        ...(media.perCharAvatars ? { perCharAvatars: { ...current.perCharAvatars, ...media.perCharAvatars } } : {}),
        ...(media.chibiStudio ? { chibiStudio: { ...current.chibiStudio, ...media.chibiStudio } } : {}),
    };
    if (current.type !== media.type || current.role !== media.role || current.timestamp !== media.timestamp) return null;
    return {
        ...current,
        ...(media.content ? { content: media.content } : {}),
        ...(media.metadata ? { metadata: { ...current.metadata, ...media.metadata } } : {}),
    };
}
