import type {FriendPost} from './friendFeed';
import {friendPublication, validFriendTime} from './friendFeedTime';

/** Treat punctuation/spacing variants as the same line; retain emoji-only reactions. */
export function friendCommentKey(authorId: string, text: string) {
    const folded = text.normalize('NFKC').toLowerCase().replace(/[\s\u200b\ufe0f]+/gu, '');
    const words = folded.replace(/\p{P}/gu, '') || folded;
    // Short reactions may legitimately come from different people on the same post.
    return JSON.stringify([Array.from(words).length < 12 ? authorId : '', words]);
}

/** Only the comparison fingerprint of a removed line stays on its own post. */
export function removedCommentFingerprint(key: string) {
    let hash = 2166136261;
    for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
    return key.length.toString(36) + '-' + (hash >>> 0).toString(36);
}

/** Input excerpts only; publication limits and explicit share snapshots are separate. */
export const FRIEND_FEED_EXCERPT_LIMIT = 1200;
export const friendFeedExcerpt = (text: string) => text.length > FRIEND_FEED_EXCERPT_LIMIT
    ? `${text.slice(0, FRIEND_FEED_EXCERPT_LIMIT)}…` : text;

/** Keep every local contribution, including replies quoting an original comment. */
export const friendLocalComments = (post: Pick<FriendPost,'comments'|'weiboComments'>, timeZone?: string) => post.comments.map(c => ({
    id: c.id, authorId:c.authorId, accountId:c.accountId, accountBio:c.accountBio, author: c.authorName, text: friendFeedExcerpt(c.text),
    ...friendPublication(c.createdAt, timeZone),
    ...(c.localReply ? {localReply:{...c.localReply, ...friendPublication(validFriendTime(c.localReply.createdAt)
        ? c.localReply.createdAt : post.comments.find(original=>original.id===c.localReply!.id)?.createdAt, timeZone)}} : {}),
    ...(c.sourceReply ? {sourceReply: {...c.sourceReply, ...friendPublication(validFriendTime(c.sourceReply.createdAt)
        ? c.sourceReply.createdAt : post.weiboComments?.rows.find(original=>original.id===c.sourceReply!.id)?.createdAt, timeZone)}} : {}),
}));

/** Time-only attachment for an existing behavior note; never adds another memory write. */
export function friendCommentTimes(post: FriendPost, ids: string[], timeZone?: string) {
    return friendLocalComments(post,timeZone).filter(c=>ids.includes(c.id)).map(c=>({
        id:c.id,createdAt:c.createdAt,publishedAtText:c.publishedAtText,
        ...(c.localReply?{localReply:{id:c.localReply.id,...friendPublication(c.localReply.createdAt,timeZone)}}:{}),
        ...(c.sourceReply?{sourceReply:{id:c.sourceReply.id,...friendPublication(c.sourceReply.createdAt,timeZone)}}:{}),
    }));
}
