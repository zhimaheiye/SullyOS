import {BEAUTY_SHARE_URL} from './beautyShareConfig';
// Private personal-backup data. Never attach this to a public beauty package.
const KEY='sully-beauty-author-identity-v1';
export interface BeautyAuthorBackup {version:1;service:string;authorCode:string;password:string}
function checked(value:unknown):BeautyAuthorBackup {
 const v=value as Partial<BeautyAuthorBackup>|null;
 if(v?.version!==1||v.service!==BEAUTY_SHARE_URL||typeof v.authorCode!=='string'||!/^A-[A-F0-9]{16}$/.test(v.authorCode)||typeof v.password!=='string'||v.password.length<12||v.password.length>128)throw Error('作者身份备份无效或不属于当前美化服务');
 return {version:1,service:BEAUTY_SHARE_URL,authorCode:v.authorCode,password:v.password};
}
export function readRememberedBeautyAuthor():BeautyAuthorBackup|null {try{const raw=localStorage.getItem(KEY);return raw?checked(JSON.parse(raw)):null;}catch{return null;}}
export function rememberBeautyAuthor(authorCode:string,password:string){localStorage.setItem(KEY,JSON.stringify(checked({version:1,service:BEAUTY_SHARE_URL,authorCode,password})));}
export function forgetBeautyAuthor(){localStorage.removeItem(KEY);}
export function exportBeautyAuthorBackup(){return readRememberedBeautyAuthor()||undefined;}
export function importBeautyAuthorBackup(value:unknown){if(value===undefined)return;const identity=checked(value);localStorage.setItem(KEY,JSON.stringify(identity));localStorage.removeItem('sully-beauty-author-session-v1');}

export const BEAUTY_AUTHOR_KEY = 'sully-beauty-author-identity-v1';
const _baIdentityOf = (value: unknown): { authorCode: string; password: string; service?: string } | null => {
    let v = value as any;
    if (typeof v === 'string') try { v = JSON.parse(v); } catch { return null; }
    return typeof v?.authorCode === 'string' && typeof v.password === 'string' ? v : null;
};
export interface BeautyAuthorConflict { local: string; backup: string }
export function beautyAuthorConflict(theirs: unknown, mine: unknown): BeautyAuthorConflict | null {
    const local = _baIdentityOf(mine), backup = _baIdentityOf(theirs);
    return local && backup && (local.authorCode !== backup.authorCode || local.password !== backup.password || local.service !== backup.service)
        ? { local: local.authorCode, backup: backup.authorCode }
        : null;
}
