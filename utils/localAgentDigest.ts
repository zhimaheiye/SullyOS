// History headers can precede the text on the same line or occupy their own lines.
const messageId = /^\[消息\s*ID\s*[:：]\s*\d+(?:[；;]本条气泡上的回应[:：][^\]\r\n]*)?\](?!\()[ \t]*/i;
export const agentDigestTimestamp = /^\[\d{4}-\d{2}-\d{2}[ \t]+\d{2}:\d{2}\](?!\()[ \t]*/;

export function splitAgentDigestBubbles(text: string): string[] {
    const bubbles: string[] = [];
    let lines: string[] = [];
    let fence = '';
    const finish = () => {
        const content = lines.join('\n').trim();
        if (content) bubbles.push(content);
        lines = [];
    };
    for (const line of text.split(/\r?\n/)) {
        const start = line.trimStart();
        if (fence) {
            lines.push(line);
            if (start.trimEnd().startsWith(fence) && /^(`+|~+)$/.test(start.trimEnd())) fence = '';
            continue;
        }
        let body = start;
        while (messageId.test(body) || agentDigestTimestamp.test(body)) {
            body = body.replace(messageId, '').replace(agentDigestTimestamp, '');
        }
        const separator = body.trimEnd() === '[下一条消息]';
        if (body !== start || separator) finish();
        if (separator || (body !== start && !body)) continue;
        lines.push(body === start ? line : body);
        fence = body.match(/^(?:`{3,}|~{3,})/)?.[0] ?? '';
    }
    finish();
    return bubbles;
}
