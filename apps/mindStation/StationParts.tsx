import React, { useEffect, useRef } from 'react';
import { CaretDown, Pause, Play, PushPin, Square, X, UserCircle } from '@phosphor-icons/react';
import { useLocalBackHandler } from '../../hooks/useLocalBackHandler';
import type { CharacterProfile } from '../../types';
import { useBlobRefUrl } from '../../utils/blobRef';
import type { DecisionOption, MeditationRecipe, MeditationSegment, Playbook, StationFeedback } from '../../utils/mindStationTypes';
import { stripFishMarkupForDisplay } from '../../utils/fishAudioTts';
import type { useStationPlayer } from './useStationPlayer';

export function StationNarratorSelect({ characters, value, disabled, onChange }: {
  characters: CharacterProfile[]; value: string; disabled: boolean; onChange: (character: CharacterProfile) => void;
}) {
  return <label className="station-field"><span>朗读角色</span>
    <select value={value} disabled={disabled} onChange={event => {
      const narrator = characters.find(row => row.id === event.target.value);
      if (narrator) onChange(narrator);
    }}>
      {!characters.some(row => row.id === value) && <option value={value}>原角色已移除</option>}
      {characters.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
    </select>
  </label>;
}

export function StationAvatar({ char }: { char?: CharacterProfile }) {
  const image = useBlobRefUrl(char?.avatar);
  return <span className="station-avatar">{image ? <img alt="" src={image} /> : <UserCircle size={26} />}</span>;
}

export function StationSectionTitle({ children, detail }: { children: React.ReactNode; detail?: React.ReactNode }) {
  return <div className="station-section-title">
    <h2>{children}</h2>
    {detail}
  </div>;
}

export function StationDrawer({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLocalBackHandler(() => { onClose(); return true; }, 90);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => { if (node?.open) node.close(); };
  }, []);
  return <dialog ref={dialog} className="station-drawer" aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="station-row"><h2>{title}</h2><button className="station-icon" aria-label="关闭" onClick={onClose}><X size={20} /></button></header>
    {children}
  </dialog>;
}

export function StationField({ label, value, onChange, maxLength = 800, multiline = false }: {
  label: string; value: string; onChange: (value: string) => void; maxLength?: number; multiline?: boolean;
}) {
  const props = { value, maxLength, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value) };
  return <label className="station-field"><span>{label}</span>{multiline ? <textarea rows={3} {...props} /> : <input {...props} />}</label>;
}

const toneOptions = <><option value="">平常</option><option value="soft">轻柔</option><option value="breathy">轻气声</option><option value="whispering">低语</option></>;

export function SegmentFields({ part, onChange, children, maxGapSeconds = 30 }: {
  part: MeditationSegment; onChange: (part: MeditationSegment) => void; children?: React.ReactNode; maxGapSeconds?: number;
}) {
  return <fieldset className="station-inset">
    <legend>{part.label}</legend>
    <StationField label="正文" value={part.text} maxLength={700} multiline onChange={text => onChange({ ...part, text })} />
    <div className="station-columns">
      <label className="station-field">语气<select value={part.toneCue} onChange={e => onChange({ ...part, toneCue: e.target.value })}>{toneOptions}</select></label>
      <label className="station-field">语速<input type="number" min="0.65" max="1.2" step="0.01" value={Number.isNaN(part.speed) ? '' : part.speed} onChange={e => onChange({ ...part, speed: e.target.valueAsNumber })} /></label>
      <label className="station-field">停顿（秒）<input type="number" min="0" max={maxGapSeconds} step={maxGapSeconds === 60 ? "0.001" : "0.1"} value={Number.isNaN(part.gapMs) ? '' : part.gapMs / 1000} onChange={e => onChange({ ...part, gapMs: Math.round(e.target.valueAsNumber * 1000), ...(maxGapSeconds === 60 && { manualGap: true }) })} /></label>
    </div>
    {children && <div className="station-actions">{children}</div>}
  </fieldset>;
}

export function RecipeFields({ recipe, onChange, onSave }: {
  recipe: MeditationRecipe; onChange: (recipe: MeditationRecipe) => void; onSave: () => void;
}) {
  return <details className="station-details">
    <summary>配方参数 <CaretDown size={16} /></summary>
    <StationField label="配方名称" value={recipe.name} onChange={name => onChange({ ...recipe, name })} maxLength={80} />
    <StationField label="适用方向" value={recipe.directionHint} onChange={directionHint => onChange({ ...recipe, directionHint })} maxLength={100} />
    {recipe.segments.map((part, index) => {
      const change = (value: Partial<typeof part>) => onChange({ ...recipe, segments: recipe.segments.map((row, i) => i === index ? { ...row, ...value } : row) });
      return <fieldset className="station-inset" key={part.role}>
        <legend>{part.label}</legend>
        <StationField label="段名" value={part.label} onChange={label => change({ label })} maxLength={45} />
        <StationField label="引导方向" multiline value={part.guideInstruction} onChange={guideInstruction => change({ guideInstruction })} maxLength={600} />
        <div className="station-columns">
          <label className="station-field">目标字数<input type="number" min="20" max="300" value={Number.isNaN(part.targetChars) ? '' : part.targetChars} onChange={e => change({ targetChars: e.target.valueAsNumber })} /></label>
          <label className="station-field">默认语气<select value={part.defaultToneCue} onChange={e => change({ defaultToneCue: e.target.value })}>{toneOptions}</select></label>
          <label className="station-field">慢语系数<input type="number" min="0.65" max="1.2" step="0.01" value={Number.isNaN(part.defaultSpeed) ? '' : part.defaultSpeed} onChange={e => change({ defaultSpeed: e.target.valueAsNumber })} /></label>
          <label className="station-field">停顿（秒）<input type="number" min="0" max="30" step="0.1" value={Number.isNaN(part.defaultGapMs) ? '' : part.defaultGapMs / 1000} onChange={e => change({ defaultGapMs: Math.round(e.target.valueAsNumber * 1000) })} /></label>
        </div>
      </fieldset>;
    })}
    <button onClick={onSave}>另存配方</button>
  </details>;
}

const optionFields = { title: '做法', nextTenMinScene: '接下来十分钟', gain: '可能得到', cost: '可能付出' } as const;
export function DecisionCard({ option, label, tone, onChange, onSave }: {
  option: DecisionOption; label: string; tone: 'sage' | 'terra' | 'neutral'; onChange: (option: DecisionOption) => void; onSave: () => void;
}) {
  return <article className="station-option" data-tone={tone}>
    <div className="station-option-head"><span className="station-badge">{label}</span><h3>{option.title || '折中做法'}</h3></div>
    <dl>{(['nextTenMinScene', 'gain', 'cost'] as const).map(key => <div key={key}><dt>{optionFields[key]}</dt><dd>{option[key] || '—'}</dd></div>)}</dl>
    <details className="station-details"><summary>编辑 <CaretDown size={15} /></summary>
      {(Object.keys(optionFields) as Array<keyof DecisionOption>).map(key => <StationField key={key} label={optionFields[key]} value={option[key]} multiline={key !== 'title'}
        maxLength={key === 'title' ? 90 : 500} onChange={value => onChange({ ...option, [key]: value })} />)}
    </details>
    <button disabled={!option.title.trim()} onClick={onSave}>存为办法</button>
  </article>;
}

export function PlaybookFields({ value, onChange }: { value: Playbook; onChange: (value: Playbook) => void }) {
  return <div className="station-stack">
    <StationField label="标题" value={value.title} onChange={title => onChange({ ...value, title })} maxLength={90} />
    <StationField label="关键字（用逗号隔开）" value={value.keywords.join('，')} onChange={text => onChange({ ...value, keywords: text.split(/[，,]/) })} maxLength={240} />
    <StationField label="什么情况下用" value={value.condition} onChange={condition => onChange({ ...value, condition })} multiline />
    <StationField label="怎么做" value={value.defaultAction} onChange={defaultAction => onChange({ ...value, defaultAction })} multiline />
    <StationField label="可以先做的一步" value={value.firstStep} onChange={firstStep => onChange({ ...value, firstStep })} multiline />
    <StationField label="什么情况下改用别的办法" value={value.exception} onChange={exception => onChange({ ...value, exception })} multiline />
  </div>;
}

export const formatStationTime = (seconds: number) => {
  const time = Math.max(0, Math.floor(seconds));
  return Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0');
};

export function StationPlayer({ player, char, saved, saving, onSave, onFeedback, feedback }: {
  player: ReturnType<typeof useStationPlayer>; char?: CharacterProfile; saved: boolean; saving: boolean; onSave: () => void;
  onFeedback: (value: StationFeedback) => void; feedback?: StationFeedback;
}) {
  if (!player.track) return null;
  const { recording, sessionId, preview } = player.track;
  const ms = player.position * 1000;
  const part = recording.segments.find(row => ms < row.endMs) ?? recording.segments.at(-1);
  const speaking = !!part && ms < part.speechEndMs && player.status === 'playing';
  return <section className={'station-card station-player' + (part ? ' is-meditation' : '')} aria-label="播放条">
    <div className="station-row station-player-title">
      <span className={'station-ring' + (speaking ? ' speaking' : '')}><StationAvatar char={char} /></span>
      <div className="station-grow"><h3>{recording.title}</h3><p className="station-muted">{recording.charName}{part ? ' · ' + part.label : ''}</p></div>
      <button className="station-icon" onClick={player.status === 'ended' ? player.clear : player.finish} aria-label={player.status === 'ended' ? '关闭播放条' : '结束播放'}>{player.status === 'ended' ? <X size={18} /> : <Square size={18} />}</button>
    </div>
    {part && <p className="station-speaking-text" key={part.id}>{stripFishMarkupForDisplay(part.text)}</p>}
    <input className="station-progress" type="range" aria-label="播放进度" min="0" max={player.duration || 1} step="0.1"
      value={Math.min(player.position, player.duration)} disabled={!player.duration} onChange={e => player.seek(e.target.valueAsNumber)} />
    <div className="station-row station-time"><span>{formatStationTime(player.position)}</span><span>{formatStationTime(player.duration)}</span></div>
    <div className="station-actions">
      <button className="station-primary" onClick={player.status === 'playing' ? player.pause : player.resume}>
        {player.status === 'playing' ? <Pause size={17} /> : <Play size={17} />}
        {player.status === 'playing' ? '暂停' : player.status === 'blocked' ? '声音好了 · 点一下播放' : player.status === 'ended' ? '再听一次' : part ? '继续' : '播放'}
      </button>
      {!saved && !preview && <button disabled={saving} onClick={onSave}><PushPin size={16} />{part ? '收进声音架' : '收藏这段原声'}</button>}
      {saved && <span className="station-muted">已在声音架</span>}
    </div>
    {part && sessionId && player.status === 'ended' && <div className="station-actions station-feedback" aria-label="静坐反馈">
      {(['松了点', '差不多', '还想再待会儿'] as const).map(value => <button key={value} aria-pressed={feedback === value} onClick={() => onFeedback(value)}>{value}</button>)}
    </div>}
  </section>;
}
