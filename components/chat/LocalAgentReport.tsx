import React from 'react';
import type {AgentReport} from '../../utils/localAgentBridge';
import {reportStatus} from '../../utils/localAgentObservation';
export default function LocalAgentReport({report}:{report:AgentReport}){
  return <div className="min-w-0 space-y-3 text-sm leading-6 text-slate-700"><div className="flex flex-wrap items-center gap-x-2"><strong>{reportStatus[report.status]||'执行报告'}</strong><span className="text-xs text-slate-500">外部观察 · 未独立核实</span></div>
    <ul className="space-y-3">{report.facts?.map((fact,index)=><li key={index} className="whitespace-pre-wrap break-words">{fact.text}<span className="block text-xs text-slate-500">{fact.sourceIds?.length?'来源：'+fact.sourceIds.join('、'):'未提供来源，不能当成已核实事实'}</span></li>)}</ul>
    {!!report.limitations?.length&&<div className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">{report.limitations.map((line,index)=><p key={index} className="whitespace-pre-wrap break-words">{line}</p>)}</div>}
    {!!report.sources?.length&&<details><summary className="cursor-pointer text-xs">查看来源与时间</summary><ul className="mt-2 space-y-3 text-xs">{report.sources.map(source=><li key={source.id} className="break-all"><span>{source.id} · {source.location}</span><p className="text-slate-500">取得：{source.obtainedAt}<br/>发表：{source.publishedAt||'未知'}</p></li>)}</ul></details>}
  </div>;
}
