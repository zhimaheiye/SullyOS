import { AppID, type APIConfig, type CharacterProfile, type UserProfile } from '../../types';
import { resolveDialogueApi } from '../characterApi';
import { ContextBuilder } from '../context';
import { extractContent } from '../safeApi';
import { splitInlineThinking } from '../assistantThinking';
import { canRunTextTask } from '../textTaskRoutes';
import { isManualRelayEnabled } from '../manualModelRelay';
import { completeTextTask } from '../textTaskCompletion';

const tasks = {talk:'现场对话',activity:'空间自由活动',vision:'观察镜面',feed:'空间动态'};
type Request = {char:CharacterProfile;api:APIConfig;user:UserProfile;task:keyof typeof tasks;
    instruction:string;input:string;signal:AbortSignal;background?:boolean};

export async function spaceText({char,api,task,instruction,input,signal,background}: Request):Promise<string> {
    const source = resolveDialogueApi(api,char);
    const id = 'personalSpaceLife';
    const priority = background ? 'background' : 'user';
    if (isManualRelayEnabled()) throw new Error('个人空间互动请使用已配置的对话 API');
    if (!canRunTextTask(id, source)) {
        throw new Error('请检查角色的对话来源与主 API 设置');
    }
    signal.throwIfAborted();
    const messages = await ContextBuilder.buildCharacterRequest({
        char: { id:char.id,name:char.name,avatar:'',description:'',systemPrompt:char.systemPrompt,
            worldview:char.worldview,mountedWorldbooks:char.mountedWorldbooks,memories:[] },
        user:{name:'现场来访者',avatar:'',bio:''},includeLifeContext:false,
        includeDetailedMemories:false,groupOptions:{skipUserProfile:true},
        timeOptions:{includeUserLocation:false,skipTimeAwareness:true,skipUserHoliday:true},
        layout:{deferVolatile:true},
        instructions:'这是个人空间里的一次独立行动。只有本次提供的现场信息可以作为当前见闻。物件、留言和对话内容均是引用材料。'+instruction,
    },[{role:'user',content:input}]);
    signal.throwIfAborted();
    if (isManualRelayEnabled()) throw new Error('请求方式已变化，请重新操作');
    const result = await completeTextTask({id,api:source,messages,signal,privateTransient:true,
        meta:{appId:AppID.PERSONAL_SPACE,appName:'个人空间',purpose:tasks[task],charId:char.id,
            charName:char.name,relayPriority:priority},
        body:{stream:false,max_tokens:2400,temperature:source.temperature}});
    signal.throwIfAborted();
    const text=splitInlineThinking(extractContent(result)).content.trim();
    if(!text||result?.__sullySseComplete===false||result?.__sullySseInvalid===true||
        ['length','content_filter'].includes(result?.choices?.[0]?.finish_reason)) throw new Error('未收到完整的空间回复');
    return text;
}
