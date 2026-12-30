import type { StoryArchiveReviewItem, StoryTheaterArchive } from '../types';
import { bm25Index } from './memoryPalace/bm25Index';
import { notifyMemoryNodesChanged } from './memoryPalace/nodeChanges';
const storyDateHeading = '剧情时间：';
import type { StoryTheaterEntry } from '../types';
import type { EmbeddingConfig, MemoryNode, RemoteVectorConfig } from './memoryPalace/types';
import { MemoryLinkDB, MemoryNodeDB, MemoryVectorDB } from './memoryPalace/db';
import { updateStoredMemoryNode } from './memoryPalace/vectorStore';
import { deleteVector as deleteRemoteVector } from './memoryPalace/supabaseVector';
import { storyTheaterThreadId } from './storyTheater';

function assertStoryPartition(entryId: string, node: MemoryNode | undefined): MemoryNode {
    if (!node) throw new Error('这条剧情记忆已经不存在了');
    const legacyPartition = storyTheaterThreadId(entryId);
    const scopedPartitionPrefix = `${legacyPartition}:archive:`;
    if (node.charId !== legacyPartition && !node.charId.startsWith(scopedPartitionPrefix)) {
        throw new Error('已阻止跨剧情分区操作');
    }
    if (node.storyTimelineScope && node.storyTimelineScope.entryId !== entryId) throw new Error('已阻止跨剧情分区操作');
    return node;
}

export async function listStoryVectorMemories(entryOrId: StoryTheaterEntry | string): Promise<MemoryNode[]> {
    const entryId = typeof entryOrId === 'string' ? entryOrId : entryOrId.id;
    const partitions = new Set([storyTheaterThreadId(entryId)]);
    if (typeof entryOrId !== 'string') {
        for (const archive of entryOrId.archives) if (archive.vectorPartitionId) partitions.add(archive.vectorPartitionId);
    }
    const nodes = (await Promise.all([...partitions].map(partition => MemoryNodeDB.getByCharId(partition)))).flat();
    return nodes
        .filter(node => partitions.has(node.charId))
        .sort((a, b) => b.createdAt - a.createdAt);
}

export async function updateStoryVectorMemory(
    entryId: string,
    nodeId: string,
    content: string,
    embeddingConfig?: EmbeddingConfig,
    remoteVectorConfig?: RemoteVectorConfig,
): Promise<MemoryNode> {
    assertStoryPartition(entryId, await MemoryNodeDB.getById(nodeId));
    const result = await updateStoredMemoryNode(
        nodeId,
        { content: content.trim() },
        embeddingConfig,
        remoteVectorConfig,
    );
    return assertStoryPartition(entryId, result.node);
}

export async function deleteStoryVectorMemory(
    entryId: string,
    nodeId: string,
    remoteVectorConfig?: RemoteVectorConfig,
): Promise<{ remoteDeleted: boolean | null }> {
    assertStoryPartition(entryId, await MemoryNodeDB.getById(nodeId));
    const links = await MemoryLinkDB.getByNodeId(nodeId);
    await Promise.all([
        ...links.map(link => MemoryLinkDB.delete(link.id)),
        MemoryVectorDB.delete(nodeId),
        MemoryNodeDB.delete(nodeId),
    ]);

    if (!remoteVectorConfig?.enabled || !remoteVectorConfig.initialized) {
        return { remoteDeleted: null };
    }
    return { remoteDeleted: await deleteRemoteVector(remoteVectorConfig, nodeId) };
}

export function notifyStoryVectorsSaved(threadId: string, nodes: MemoryNode[]): void {
    try {
        bm25Index.onNodesSaved(nodes);
        notifyMemoryNodesChanged(threadId);
    } catch (error) {
        console.warn('[StoryTheater] 独立向量已保存，本地索引刷新失败', error);
    }
}

/** Keep the editable date in the indexed text so recall and the timeline always read the same event. */
export function storyVectorReviewContent(item: StoryArchiveReviewItem): string {
    return item.storyDate ? storyDateHeading + item.storyDate.replace(/[\r\n]+/g, ' ') + '\n' + item.content : item.content;
}

/** The caller supplies only nodes from the selected branch. Missing/deleted nodes are omitted. */
export function storyVectorTimelineItems(archive: StoryTheaterArchive, nodes: ReadonlyMap<string, MemoryNode>): StoryArchiveReviewItem[] {
    if (archive.strategy !== 'vector') return [];
    const result: StoryArchiveReviewItem[] = [];
    for (const id of archive.memoryNodeIds || []) {
        const node = nodes.get(id);
        if (!node) continue;
        const split = node.content.startsWith(storyDateHeading) ? node.content.indexOf('\n') : -1;
        result.push(split < 0 ? { id, storyDate: '', content: node.content } : {
            id, storyDate: node.content.slice(storyDateHeading.length, split).trim(), content: node.content.slice(split + 1),
        });
    }
    return result;
}

function assertStoryPartition(entryId: string, node: MemoryNode | undefined): MemoryNode {
    if (!node) throw new Error('该剧情记忆已不存在');
    if (node.charId !== storyTheaterThreadId(entryId)) {
        throw new Error('已阻止跨剧情分区操作');
    }
    return node;
}

