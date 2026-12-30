import React from 'react';
import { ClockCounterClockwise, MapPin, Notebook, Plus, SlidersHorizontal, Trash, User, UsersThree, type Icon } from '@phosphor-icons/react';
import type { LifeReplayBlueprint, LifeReplayNpc } from '../../types';
import './LifeReplayEditor.css';

const Field: React.FC<{
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; rows?: number;
}> = ({ label, value, onChange, placeholder, rows }) => (
  <label className="lr-editor-field">
    <span>{label}</span>
    {rows
      ? <textarea value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} rows={rows} className="lr-input" />
      : <input value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} className="lr-input" />}
  </label>
);

const Section: React.FC<{
  icon: Icon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ icon: SectionIcon, title, description, action, children }) => (
  <section className="lr-editor-section">
    <div className="lr-editor-section-top">
      <div className="lr-editor-section-heading">
        <SectionIcon size={21} aria-hidden="true" />
        <h2>{title}</h2>
      </div>
      {action}
    </div>
    {description && <p className="lr-editor-section-description">{description}</p>}
    {children}
  </section>
);

const AddButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button type="button" className="lr-editor-add" onClick={onClick}>
    <Plus size={18} aria-hidden="true" />{label}
  </button>
);

const RemoveButton: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <button type="button" className="lr-editor-remove" onClick={onClick} aria-label={label}>
    <Trash size={18} aria-hidden="true" />
  </button>
);

export const LifeReplayEditor: React.FC<{
  sourceText: string;
  blueprint: LifeReplayBlueprint;
  onSourceChange: (value: string) => void;
  onChange: (value: LifeReplayBlueprint) => void;
}> = ({ sourceText, blueprint, onSourceChange, onChange }) => {
  const set = <K extends keyof LifeReplayBlueprint>(key: K, value: LifeReplayBlueprint[K]) => onChange({ ...blueprint, [key]: value });
  const setPast = (key: keyof LifeReplayBlueprint['pastSelf'], value: string) => set('pastSelf', { ...blueprint.pastSelf, [key]: value });
  const updateNpc = (index: number, patch: Partial<LifeReplayNpc>) => set('npcs', blueprint.npcs.map((npc, i) => i === index ? { ...npc, ...patch } : npc));

  return (
    <div className="lr-editor">
      <Section icon={Notebook} title="原始叙述" description="修改原文后不会自动重新解析，可继续手动调整场景。">
        <textarea value={sourceText} onChange={event => onSourceChange(event.target.value)} rows={8} className="lr-input" aria-label="原始叙述" />
      </Section>

      <Section icon={MapPin} title="事件轮廓">
        <div className="lr-editor-fields">
          <Field label="档案标题" value={blueprint.title} onChange={value => set('title', value)} placeholder="例如：初二那场雨" />
          <div className="lr-editor-pair">
            <Field label="当时的时期" value={blueprint.period} onChange={value => set('period', value)} placeholder="年龄、年级或年份" />
            <Field label="主要地点" value={blueprint.location} onChange={value => set('location', value)} placeholder="教室、家里……" />
          </div>
          <Field label="前因与背景" value={blueprint.background} onChange={value => set('background', value)} rows={4} />
          <Field label="事件触发点" value={blueprint.trigger} onChange={value => set('trigger', value)} rows={3} />
        </div>
      </Section>

      <Section icon={ClockCounterClockwise} title="事情经过"
        action={<AddButton label="增加一步" onClick={() => set('chronology', [...blueprint.chronology, ''])} />}>
        {blueprint.chronology.length > 0
          ? <ol className="lr-editor-timeline">
              {blueprint.chronology.map((item, index) => (
                <li key={index} className="lr-editor-step">
                  <span className="lr-editor-step-number" aria-hidden="true">{index + 1}</span>
                  <textarea value={item} onChange={event => set('chronology', blueprint.chronology.map((entry, i) => i === index ? event.target.value : entry))}
                    rows={3} className="lr-input" aria-label={`第 ${index + 1} 步`} />
                  <RemoveButton label={`删除第 ${index + 1} 步`} onClick={() => set('chronology', blueprint.chronology.filter((_, i) => i !== index))} />
                </li>
              ))}
            </ol>
          : <p className="lr-editor-empty">暂无步骤</p>}
      </Section>

      <Section icon={User} title={blueprint.pastSelf.label || '过去的我'} description="由导演依据当时的认知和心态演绎，在现场是独立人物。">
        <div className="lr-editor-fields">
          <div className="lr-editor-pair">
            <Field label="场景称呼" value={blueprint.pastSelf.label} onChange={value => setPast('label', value)} />
            <Field label="年龄 / 阶段" value={blueprint.pastSelf.ageStage} onChange={value => setPast('ageStage', value)} />
          </div>
          <Field label="当时的情绪状态" value={blueprint.pastSelf.emotionalState} onChange={value => setPast('emotionalState', value)} rows={3} />
          <Field label="当时相信什么" value={blueprint.pastSelf.beliefs} onChange={value => setPast('beliefs', value)} rows={3} />
          <Field label="当时真正需要什么" value={blueprint.pastSelf.needs} onChange={value => setPast('needs', value)} rows={3} />
          <Field label="害怕什么" value={blueprint.pastSelf.fears} onChange={value => setPast('fears', value)} rows={3} />
          <Field label="外在表现" value={blueprint.pastSelf.behavior} onChange={value => setPast('behavior', value)} rows={3} />
        </div>
      </Section>

      <Section icon={UsersThree} title="现场人物" description="每个人只知道当时能知道的事。"
        action={<AddButton label="增加人物" onClick={() => set('npcs', [...blueprint.npcs, { id: `npc-${Date.now()}`, name: '', role: '', persona: '', knowledge: '' }])} />}>
        {blueprint.npcs.length > 0
          ? <div className="lr-editor-npcs">
              {blueprint.npcs.map((npc, index) => (
                <div key={npc.id} className="lr-editor-npc">
                  <div className="lr-editor-npc-heading">
                    <User size={18} aria-hidden="true" />
                    <h3>{npc.name || `人物 ${index + 1}`}</h3>
                    <RemoveButton label={`删除${npc.name || `人物 ${index + 1}`}`} onClick={() => set('npcs', blueprint.npcs.filter((_, i) => i !== index))} />
                  </div>
                  <div className="lr-editor-fields">
                    <div className="lr-editor-pair">
                      <Field label="姓名" value={npc.name} onChange={value => updateNpc(index, { name: value })} />
                      <Field label="身份 / 关系" value={npc.role} onChange={value => updateNpc(index, { role: value })} />
                    </div>
                    <Field label="性格和当时的态度" value={npc.persona} onChange={value => updateNpc(index, { persona: value })} rows={3} />
                    <Field label="当时知道的信息" value={npc.knowledge} onChange={value => updateNpc(index, { knowledge: value })} rows={3} />
                  </div>
                </div>
              ))}
            </div>
          : <p className="lr-editor-empty">暂无现场人物</p>}
      </Section>

      <Section icon={SlidersHorizontal} title="重映规则">
        <div className="lr-editor-fields">
          <Field label="抵达时的第一幕" value={blueprint.openingScene} onChange={value => set('openingScene', value)} rows={4} />
          <Field label="希望改变的方向" value={blueprint.desiredChange} onChange={value => set('desiredChange', value)} rows={3} />
          <Field label="不希望出现的内容" value={blueprint.boundaries} onChange={value => set('boundaries', value)} rows={3} />
          <Field label="场景导演提示词" value={blueprint.scenePrompt} onChange={value => set('scenePrompt', value)} rows={7} />
        </div>
      </Section>
    </div>
  );
};
