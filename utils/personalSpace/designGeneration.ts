import { AppID, type APIConfig } from '../../types';
import { splitInlineThinking } from '../assistantThinking';
import { isManualRelayEnabled } from '../manualModelRelay';
import { extractContent } from '../safeApi';
import { completeTextTask } from '../textTaskCompletion';
import { canRunTextTask } from '../textTaskRoutes';
import { parseSpacePackageText, sampleDesign, SPACE_FORMAT, SPACE_ITEM_LABELS, SPACE_VERSION } from './design';
import { SPACE_ITEM_VARIANTS } from './itemVariants';
import { SELF, type SpaceDesign } from './model';

const { name, theme, door, description, rooms } = sampleDesign('home', SELF);
export const spaceDesignSample = JSON.stringify({ format: SPACE_FORMAT, version: SPACE_VERSION, kind: 'space', design: { name, theme, door, description, rooms } }, null, 2);
const variantDimensions = Object.entries(SPACE_ITEM_VARIANTS)
    .map(([variant, { kind, dimensions }]) => `${variant}（${kind}，${dimensions.join(' × ')}）`)
    .join('、');

export const spaceDesignInstructions = `为糯米机的个人空间制作一份严格 JSON，可整套制作，或按用户要求只制作一件物品。不要输出真人身份、地点坐标、权限、服务配置、联网地址或行动脚本。只使用示例与说明中的字段。以用户从门口看到的布局为先，分配房间和走道，再摆成组物件。按照片或草图制作时，优先还原可见陈设、材质、相对位置和近景顺序，用样板间的立体物件和原生镜头导航。原图和具体地址留在包外。只有用户明确委托创作时，才补写人设、物品来历、情节或未提供的内文。

坐标单位是米。站在门外向屋内看时右为 X 正，门在正 Z 的墙，向屋内为负 Z。房间基本尺寸 width、depth 2.6–16，height 2.3–5。可用 doorWidth（0.65–2.4）、doorOffset（沿门墙 x）、doorSwing（left/right）。窗作为 window 物件摆在墙边，y 约 1.1；床、桌、墙、家具保持实体关系并留出转弯空间。每个房间独立有入口。theme 取 home/office/ancient/fantasy，door 取 wood/glass/paper，light 取 day/sunset/night，墙地和颜色填 #RRGGBB，purpose 可写房间用途。房间和物件 ID 使用英文字母、数字、下划线或连字符，物件 ID 全空间唯一，避开 door、room。空间更新时保持原有 ID 及房间归属。

用户需要单独绘制图案的物件可在 image 字段放入静态 SVG 源码字符串，使用简单几何形状、路径与填色，保留 viewBox，遵守 JSON 转义，避免外链、脚本、事件和动画。其他物件可省略 image。

物件基于中心落点，y 为相对地面的高度，角度为度数、正面默认为 +z，rotation 和 camera.angle 填 -180 至 180，scale 取 0.15–3。桌上物件在各自的绝对坐标定位，以 parentId 指向桌子，之后在制作器中能一起移动。默认 desk 台面约 0.79 高，默认 table 台面约 0.70 高。camera 的 height 是在物件基座之上、distance 是距离物件水平偏移，angle 相对于物件正面。走近的路线可填 camera.via（房间内绝对坐标列表，每项 {x,z}），确保门口、经由点到最终视点没有家具阻挡。可用物件类型为 ${Object.entries(SPACE_ITEM_LABELS).map(([id, label]) => `${id}（${label}）`).join('、')}。

物件可选 variant 以使用固定立体外形，省略时使用 kind 的默认外形。variant 必须与目录中的 kind 配对，以下尺寸按未缩放的宽 × 深 × 高排列，单位为米。目录为 ${variantDimensions}。物件最小写法为 {"id":"low-table","kind":"table","variant":"writingTable","name":"矮案","x":-0.6,"y":0,"z":-1.4,"rotation":0,"scale":1}。平面承托物使用自己的实际尺寸，面上物件的 y 为承托物 y 加上表面高度乘承托物 scale。例中的矮案桌面 y 为 0.39，桌上物件还需以 parentId 引用 low-table。

pages 是作者指定的初始纯文字页。参考图中的账册、书和卷轴如果没有可用的原文且用户未委托写作，省略 pages，纸面可留白或使用无字纹样。手机、电脑和屏幕为可选物件，app 取 none/box/feed/both，box 只为用户选定的设备引用本机旧提问箱。互动由宿主提供。html 是静态片段，只使用常规结构文字标签，css 独立填静态样式，不用脚本、链接或外部资源。单件包使用 {"format":"sullyos-personal-space","version":1,"kind":"item","item":{…}}，item 使用同样字段并省略 parentId。图片可留空，导入后由用户用本机素材替换。`;

export const spaceDesignGuide = `${spaceDesignInstructions}\n\n请只输出一份 JSON 制作包，可用单个 json 代码围栏：\n${spaceDesignSample}`;

export async function generateSpaceDesign(api: APIConfig, description: string, reference: string | undefined, ownerId: string, theme: SpaceDesign['theme'], signal: AbortSignal) {
    const relay = isManualRelayEnabled();
    if (relay && reference) throw new Error('文字接力只能发送描述。可以移除参考图，或关闭接力后使用支持看图的主 API。');
    if (!relay && !canRunTextTask('personalSpaceDesign', api)) throw new Error('主 API 当前不可用');
    const prompt = `参考风格：${theme}\n本次设计需求：\n${description}`;
    const response = await completeTextTask({
        id: 'personalSpaceDesign', api, privateTransient: true, signal,
        meta: { appId: AppID.PERSONAL_SPACE, appName: '个人空间', purpose: '设计空间', relayPriority: 'user' },
        body: { stream: false, max_tokens: 6500, temperature: api.temperature },
        messages: [
            { role: 'system', content: spaceDesignGuide },
            { role: 'user', content: reference ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: reference } }] : prompt },
        ],
    });
    signal.throwIfAborted();
    if (response?.__sullySseComplete === false || response?.__sullySseInvalid === true
        || ['length', 'content_filter'].includes(response?.choices?.[0]?.finish_reason)) throw new Error('模型返回的设计未完成');
    const source = splitInlineThinking(extractContent(response)).content.trim();
    try { return parseSpacePackageText(source, ownerId); }
    catch (error) { throw new Error(`设计无法导入：${(error as Error).message}`); }
}
