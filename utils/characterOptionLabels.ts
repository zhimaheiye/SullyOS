import type { CharacterGroup, CharacterProfile } from '../types';

type NamedCharacter = Pick<CharacterProfile, 'id' | 'name' | 'groupId'>;

export function characterOptionLabels(roster: readonly NamedCharacter[], groups: readonly Pick<CharacterGroup, 'id' | 'name'>[]): Map<string, string> {
    const groupNames = new Map(groups.map(group => [group.id, group.name]));
    const byName = new Map<string, NamedCharacter[]>();
    for (const person of roster) {
        const name = person.name?.trim() || '未命名角色';
        const matches = byName.get(name);
        if (matches) matches.push(person);
        else byName.set(name, [person]);
    }

    const labels = new Map<string, string>();
    for (const [name, people] of byName) {
        if (people.length === 1) {
            labels.set(String(people[0].id), name);
            continue;
        }
        const byGroupName = new Map<string, NamedCharacter[]>();
        for (const person of people) {
            const group = groupNames.get(person.groupId || '')?.trim() || '未分组';
            const members = byGroupName.get(group);
            if (members) members.push(person);
            else byGroupName.set(group, [person]);
        }
        for (const [group, members] of byGroupName) {
            members.forEach((person, i) => {
                const qualifier = members.length === 1 ? group : group + ' · ' + (i + 1);
                labels.set(String(person.id), name + '（' + qualifier + '）');
            });
        }
    }
    return labels;
}
