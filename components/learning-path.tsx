'use client';

import { useState } from 'react';
import { BookOpen,Check,ChevronDown,Layers3,Printer,Search,SlidersHorizontal } from 'lucide-react';

type Activity={id:string;title:string;trainer:string;section:string;sectionId:string;sectionTitle:string;subsection:string|null;available:boolean;priority:string};
type Section={id:string;section:string;title:string;shortTitle:string;description:string;subsections:string[]};

export default function LearningPath({catalog,structure,department,section,onSectionChange,subsection,setSubsection,onOpen}:{catalog:Activity[];structure:Section[];department:string;section:string;onSectionChange:(value:string)=>void;subsection:string;setSubsection:(value:string)=>void;onOpen:(activity:Activity)=>void}){
  const [search,setSearch]=useState('');
  const [collapsed,setCollapsed]=useState<string[]>([]);
  const normalized=search.trim().toLowerCase();
  const topics=structure.filter(s=>section==='All sections'||s.section===section).flatMap(s=>s.subsections);
  const activeSubsection=topics.includes(subsection)?subsection:'All topics';
  const visible=catalog.filter(m=>(section==='All sections'||m.section===section)&&(activeSubsection==='All topics'||m.subsection===activeSubsection)&&(!normalized||[m.title,m.trainer,m.sectionTitle,m.subsection||''].some(value=>value.toLowerCase().includes(normalized))));
  const reset=()=>{setSearch('');setSubsection('All topics');onSectionChange('All sections');};
  function activityRow(m:Activity){return <button key={m.id} className={`catalog-row ${m.available?'available':''}`} onClick={()=>onOpen(m)}><span className="catalog-row-icon">{m.available?<Printer size={22}/>:<BookOpen size={21}/>}</span><span className="catalog-title"><strong>{m.title}</strong><small>{m.trainer}</small></span><span className={`priority-label ${m.priority==='Department priority'?'department':''}`}>{m.priority==='Department priority'?`${department} priority`:'Core curriculum'}</span><span className={`pill ${m.available?'green':'neutral'}`}>{m.available?'Open module':'Preview'}</span></button>;}
  return <>
    <div className="page-heading"><div><div className="eyebrow"><span className="section-line"/>YOUR FULL CURRICULUM</div><h1>A clear path forward<span className="heading-dot">.</span></h1><p>Explore your onboarding by section and topic. Every activity is required.</p></div><span className="pill green">51 activities · 3 sections</span></div>
    <div className="path-section-cards" aria-label="Curriculum sections"><button className={section==='All sections'?'selected':''} onClick={()=>{onSectionChange('All sections');setSubsection('All topics');}}><Layers3 size={20}/><span><strong>All sections</strong><small>The complete learning journey</small></span><span className="path-card-count">51</span></button>{structure.map(s=><button key={s.id} className={section===s.section?'selected':''} onClick={()=>{onSectionChange(s.section);setSubsection('All topics');}}><BookOpen size={20}/><span><strong>{s.shortTitle}</strong><small>{s.subsections.length} topics</small></span><span className="path-card-count">{catalog.filter(m=>m.section===s.section).length}</span></button>)}</div>
    <div className="catalog-controls path-controls"><label className="search-field"><Search size={18}/><input aria-label="Search curriculum" placeholder="Search activities, topics, or trainers" value={search} onChange={e=>setSearch(e.target.value)}/></label><label className="section-select"><SlidersHorizontal size={17}/><select aria-label="Filter curriculum section" value={section} onChange={e=>{onSectionChange(e.target.value);setSubsection('All topics');}}><option>All sections</option>{structure.map(s=><option value={s.section} key={s.id}>{s.title}</option>)}</select><ChevronDown size={15}/></label><label className="section-select topic-filter"><select aria-label="Filter curriculum topic" value={topics.includes(subsection)?subsection:'All topics'} onChange={e=>setSubsection(e.target.value)}><option>All topics</option>{topics.map(t=><option key={t}>{t}</option>)}</select><ChevronDown size={15}/></label></div>
    <div className="path-results-heading"><span>{visible.length} {visible.length===1?'activity':'activities'} shown</span><span><Check size={15}/>{department} priorities highlighted</span>{(search||section!=='All sections'||subsection!=='All topics')&&<button className="text-link" onClick={reset}>Clear filters</button>}</div>
    <div className="catalog-notice"><BookOpen size={20}/><p><strong>One active module in this validation.</strong> Label &amp; Mobile Printers is ready to learn. Other activities show the curriculum structure.</p></div>
    <div className="path-groups">{structure.map(s=>{
      const activities=visible.filter(m=>m.section===s.section);if(!activities.length)return null;
      const isCollapsed=!normalized&&collapsed.includes(s.id);
      const introductions=activities.filter(m=>!m.subsection);
      return <section className="path-section" key={s.id} aria-labelledby={`path-title-${s.id}`}><button className="path-section-heading" aria-expanded={!isCollapsed} aria-controls={`path-content-${s.id}`} onClick={()=>setCollapsed(current=>current.includes(s.id)?current.filter(id=>id!==s.id):[...current,s.id])}><span className="path-section-symbol"><Layers3 size={22}/></span><span><h2 id={`path-title-${s.id}`}>{s.title}</h2><span className="path-section-description">{s.description}</span></span><span className="path-heading-count">{activities.length} activities</span><ChevronDown className={isCollapsed?'collapsed':''} size={20}/></button><div id={`path-content-${s.id}`} hidden={isCollapsed}>{introductions.length>0&&<div className="path-introduction catalog-list">{introductions.map(activityRow)}</div>}{s.subsections.map(topic=>{
        const children=activities.filter(m=>m.subsection===topic);if(!children.length)return null;
        return <section className="path-topic" key={topic}><div className="path-topic-heading"><h3>{topic}</h3><span>{children.length} {children.length===1?'activity':'activities'}</span></div><div className="catalog-list">{children.map(activityRow)}</div></section>;
      })}</div></section>;
    })}{!visible.length&&<div className="empty-state"><Search size={30}/><h3>No matching activities</h3><p>Try a different topic, trainer, or activity name.</p><button className="button secondary" onClick={reset}>Clear filters</button></div>}</div>
  </>;
}
