import React, { useEffect, useMemo, useRef, useState } from 'react';
import './academic-setup.css';
import {apiRequest} from './api.js';

const definitions = {
  subjects: {label:'Subjects',singular:'subject',endpoint:'subjects',fields:[
    {key:'code',label:'Subject code',maxLength:40},{key:'name',label:'Subject name',maxLength:200},
    {key:'units',label:'Units',type:'number',min:'0.01',max:'999.99',step:'.01'},
    {key:'active',label:'Availability',type:'active'},
  ]},
  years: {label:'Academic years',singular:'academic year',endpoint:'academic-years',fields:[
    {key:'label',label:'Year label',maxLength:20},{key:'startsOn',column:'starts_on',label:'Start date',type:'date'},
    {key:'endsOn',column:'ends_on',label:'End date',type:'date'},
  ]},
  terms: {label:'Terms',singular:'term',endpoint:'terms',fields:[
    {key:'academicYearId',column:'academic_year_id',label:'Academic year',type:'parent',source:'years'},
    {key:'code',label:'Term code',maxLength:20},{key:'name',label:'Term name',maxLength:200},
    {key:'startsOn',column:'starts_on',label:'Start date',type:'date'},
    {key:'endsOn',column:'ends_on',label:'End date',type:'date'},
  ]},
  periods: {label:'Grading periods',singular:'grading period',endpoint:'grading-periods',fields:[
    {key:'termId',column:'term_id',label:'Term',type:'parent',source:'terms'},
    {key:'code',label:'Period code',maxLength:20},
    {key:'sequence',label:'Sequence',type:'number',min:1,max:32767,step:1},
    {key:'startsOn',column:'starts_on',label:'Start date',type:'date'},
    {key:'endsOn',column:'ends_on',label:'End date',type:'date'},
  ]},
};

async function request(path, options) {
  return apiRequest(`/api/setup/${path}`,options);
}

const fresh=definition=>Object.fromEntries(definition.fields.map(field=>[field.key,field.type==='active'?'true':'']));
export default function AcademicSetup() {
  const [tab,setTab]=useState('subjects');
  const definition=definitions[tab];
  const [data,setData]=useState({subjects:[],years:[],terms:[],periods:[]});
  const [form,setForm]=useState(()=>fresh(definitions.subjects));
  const [editing,setEditing]=useState(null),[editorOpen,setEditorOpen]=useState(false);
  const [search,setSearch]=useState(''),[availability,setAvailability]=useState('all');
  const [menuId,setMenuId]=useState(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(''),[errors,setErrors]=useState({}),[notice,setNotice]=useState('');
  const [deleting,setDeleting]=useState(null);
  const dialog=useRef(null),returnFocus=useRef(null),editor=useRef(null),addButton=useRef(null);
  const tabButtons=useRef({}),moreButtons=useRef({}),mounted=useRef(true),loadSequence=useRef(0);

  async function load() {
    const sequence=++loadSequence.current;
    setLoading(true);setError('');
    try {
      const values=await Promise.all(Object.values(definitions).map(item=>request(item.endpoint)));
      if(mounted.current&&sequence===loadSequence.current) setData(Object.fromEntries(Object.keys(definitions).map((key,index)=>[key,values[index]])));
    }catch(failure){if(mounted.current&&sequence===loadSequence.current)setError(failure.message);}
    finally {if(mounted.current&&sequence===loadSequence.current)setLoading(false);}
  }
  useEffect(()=>{mounted.current=true;load();return()=>{mounted.current=false;loadSequence.current++;};},[]);
  useEffect(()=>{if(notice){const timer=setTimeout(()=>setNotice(''),5000);return()=>clearTimeout(timer);}},[notice]);
  useEffect(()=>{
    if(!editorOpen)return;
    editor.current?.querySelector('input:not(:disabled), select:not(:disabled)')?.focus();
  },[editorOpen,editing,tab]);
  useEffect(()=>{
    if(!deleting)return;
    const element=dialog.current;element.showModal();
    return()=>{element.close();const target=returnFocus.current?.isConnected?returnFocus.current:addButton.current;target?.focus();};
  },[deleting]);

  function reset(next=tab){setEditing(null);setForm(fresh(definitions[next]));setErrors({});setError('');setMenuId(null);}
  function closeEditor(){if(busy)return;setEditorOpen(false);reset();const target=returnFocus.current?.isConnected?returnFocus.current:addButton.current;target?.focus();}
  function chooseTab(next){if(busy)return;setTab(next);setEditorOpen(false);reset(next);setNotice('');setSearch('');setAvailability('all');}
  function parentLabel(source,id){
    const row=data[source].find(item=>String(item.id)===String(id));
    if(!row)return 'Unavailable';
    return source==='years'?row.label:`${parentLabel('years',row.academic_year_id)} / ${row.name} (${row.code})`;
  }
  function display(row,field){
    const value=row[field.column||field.key];
    if(field.type==='parent')return parentLabel(field.source,value);
    if(field.type==='active')return value?'Active':'Inactive';
    return value??'Not recorded';
  }
  const filtered=useMemo(()=>{
    const query=search.trim().toLocaleLowerCase();
    return data[tab].filter(row=>(tab!=='subjects'||availability==='all'||row.active===(availability==='active'))&&(!query||definition.fields.some(field=>String(display(row,field)).toLocaleLowerCase().includes(query))));
  },[data,tab,search,availability]);
  function openEditor(row,trigger){
    if(busy)return;
    returnFocus.current=trigger;setMenuId(null);setError('');setErrors({});setEditing(row);
    setForm(row?Object.fromEntries(definition.fields.map(field=>[field.key,String(row[field.column||field.key]??'')])):fresh(definition));
    setEditorOpen(true);
  }
  async function save(event){
    event.preventDefault();if(busy)return;setError('');setErrors({});
    if(form.startsOn&&form.endsOn&&form.endsOn<form.startsOn){setError('End date must be on or after start date.');return;}
    if(tab==='years'&&form.startsOn===form.endsOn){setError('An academic year must end after its start date.');return;}
    const parent=tab==='terms'?data.years.find(row=>String(row.id)===form.academicYearId):tab==='periods'?data.terms.find(row=>String(row.id)===form.termId):null;
    if(parent&&(form.startsOn<parent.starts_on||form.endsOn>parent.ends_on)){setError('Choose dates within the selected parent’s start and end dates.');return;}
    const payload=Object.fromEntries(definition.fields.map(field=>[field.key,field.type==='number'||field.type==='parent'?Number(form[field.key]):field.type==='active'?form[field.key]==='true':form[field.key].trim()]));
    if(editing)payload.version=editing.version;
    setBusy(true);
    try{
      await request(definition.endpoint+(editing?`/${editing.id}`:''),{method:editing?'PUT':'POST',body:JSON.stringify(payload)});
      const message=`${definition.singular[0].toUpperCase()+definition.singular.slice(1)} ${editing?'updated':'created'}.`;
      reset();setEditorOpen(false);await load();setNotice(message);addButton.current?.focus();
    }catch(failure){setError(failure.message);setErrors(failure.fields||{});}
    finally{setBusy(false);}
  }
  async function remove(){
    if(busy||!deleting)return;setBusy(true);setError('');
    try{
      await request(`${definition.endpoint}/${deleting.id}?version=${deleting.version}`,{method:'DELETE'});
      if(editing?.id===deleting.id){reset();setEditorOpen(false);}
      setDeleting(null);await load();setNotice('Record deleted.');
    }catch(failure){setDeleting(null);setError(failure.message);}
    finally{setBusy(false);}
  }
  const missingParent=definition.fields.find(field=>field.type==='parent'&&!data[field.source].length);
  const count=data[tab].length;
  function escape(event){
    if(event.key!=='Escape'||busy||deleting)return;
    if(menuId!==null){event.preventDefault();moreButtons.current[menuId]?.focus();setMenuId(null);}
    else if(editorOpen){event.preventDefault();closeEditor();}
  }
  return <div className="academic-setup-workspace" onKeyDown={escape}>
    <header className="page-heading setup-page-heading"><div><h1>Academic setup</h1><p>Configure subjects and the academic calendar.</p></div><div className="setup-page-actions"><button type="button" className="button button-outline" disabled={busy||loading} onClick={load}>Refresh</button><button ref={addButton} type="button" className="button" disabled={busy||loading} onClick={event=>openEditor(null,event.currentTarget)}><span aria-hidden="true">＋ </span>Add {definition.singular}</button></div></header>
    <div className="setup-catalog-tabs" role="tablist" aria-label="Academic configuration">{Object.entries(definitions).map(([key,item],index,items)=><button ref={node=>{tabButtons.current[key]=node;}} key={key} id={`tab-${key}`} type="button" role="tab" tabIndex={tab===key?0:-1} aria-selected={tab===key} aria-controls="setup-panel" disabled={busy} onClick={()=>chooseTab(key)} onKeyDown={event=>{
      let next;if(event.key==='ArrowRight')next=items[(index+1)%items.length][0];else if(event.key==='ArrowLeft')next=items[(index+items.length-1)%items.length][0];else if(event.key==='Home')next=items[0][0];else if(event.key==='End')next=items.at(-1)[0];
      if(next){event.preventDefault();chooseTab(next);tabButtons.current[next]?.focus();}
    }}>{item.label} <span>{data[key].length}</span></button>)}</div>
    <p className="setup-calendar-relationship">Calendar records: Academic year <span aria-hidden="true">→</span> Term <span aria-hidden="true">→</span> Grading period</p>
    <div id="setup-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
      {error&&<div className="notice notice-error" role="alert">{error}<button type="button" className="button button-outline retry-button" onClick={load} disabled={busy||loading}>Reload records</button></div>}
      {loading&&<p role="status" className="setup-loading">Loading setup records…</p>}
      <div className="setup-catalog-toolbar"><label className="setup-catalog-search"><span className="setup-visually-hidden">Search {definition.label.toLowerCase()}</span><input type="search" maxLength={200} value={search} onChange={event=>setSearch(event.target.value)} placeholder={tab==='subjects'?'Search subject code or name':`Search ${definition.label.toLowerCase()}`} disabled={busy}/></label>{tab==='subjects'&&<label className="setup-availability-filter">Availability<select value={availability} onChange={event=>setAvailability(event.target.value)} disabled={busy}><option value="all">All</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>}</div>
      <div className={`setup-catalog-layout${editorOpen?' has-editor':''}`}>
        <section className="setup-catalog" aria-labelledby="setup-catalog-title" aria-busy={loading}>
          <div className="setup-catalog-heading"><h2 id="setup-catalog-title">{tab==='subjects'?'Subject catalog':definition.label} <span>· {count}</span></h2><span>{filtered.length===count?`${count} ${count===1?'record':'records'}`:`Showing ${filtered.length} of ${count}`}</span></div>
          {filtered.length>0?<div className="setup-catalog-scroll" tabIndex={0} role="region" aria-label={`${definition.label}, scroll horizontally if needed`}><table className="setup-catalog-table"><thead><tr>{definition.fields.map(field=><th key={field.key} scope="col">{field.label}</th>)}<th scope="col">Action</th></tr></thead><tbody>{filtered.map(row=>{
            const label=row.name||row.label||row.code;
            return <tr key={row.id} className={editorOpen&&editing?.id===row.id?'is-selected':''}>{definition.fields.map(field=><td key={field.key}>{field.type==='active'?<span className={`status ${row.active?'status-success':'setup-inactive'}`}>{display(row,field)}</span>:display(row,field)}</td>)}<td><div className="setup-catalog-row-actions"><button type="button" className="setup-edit-action" disabled={busy} aria-label={`Edit ${label}`} onClick={event=>openEditor(row,event.currentTarget)}>Edit</button><div className="setup-overflow" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setMenuId(current=>current===row.id?null:current);}}><button ref={node=>{moreButtons.current[row.id]=node;}} type="button" className="setup-more-action" disabled={busy} aria-label={`More actions for ${label}`} aria-expanded={menuId===row.id} aria-controls={`setup-actions-${row.id}`} onClick={()=>setMenuId(current=>current===row.id?null:row.id)}>⋮</button>{menuId===row.id&&<div className="setup-overflow-actions" id={`setup-actions-${row.id}`} role="group" aria-label={`Actions for ${label}`}><button type="button" className="setup-delete-action" aria-label={`Delete ${label}`} onClick={()=>{returnFocus.current=moreButtons.current[row.id];setMenuId(null);setDeleting(row);}}>Delete</button></div>}</div></div></td></tr>;
          })}</tbody></table></div>:!loading&&<div className="setup-catalog-empty"><h3>{count?'No matching records':`No ${definition.label.toLowerCase()} yet`}</h3><p>{count?'Try another search or reset the filters.':`Add the first ${definition.singular} to get started.`}</p>{count>0&&<button type="button" className="button button-outline" onClick={()=>{setSearch('');setAvailability('all');}}>Reset filters</button>}</div>}
        </section>
        {editorOpen&&<aside ref={editor} className="setup-editor" aria-labelledby="setup-editor-title"><div className="setup-editor-heading"><h2 id="setup-editor-title">{editing?'Edit':'Add'} {definition.singular}</h2><button type="button" className="setup-close-editor" aria-label="Close editor" disabled={busy} onClick={closeEditor}>×</button></div><form className="setup-editor-form" onSubmit={save}>
          {missingParent&&<p className="notice">Create {missingParent.source==='years'?'an academic year':'a term'} before adding {definition.label.toLowerCase()}.</p>}
          {definition.fields.map(field=><div key={`${tab}-${field.key}`} className="setup-editor-field"><label htmlFor={`setup-${field.key}`}>{field.label} <span className="setup-required" aria-hidden="true">*</span></label>{field.type==='parent'||field.type==='active'?<select id={`setup-${field.key}`} required value={form[field.key]??''} disabled={busy||Boolean(editing&&field.type==='parent')} aria-invalid={Boolean(errors[field.key])} aria-describedby={errors[field.key]?`setup-error-${field.key}`:undefined} onChange={event=>setForm({...form,[field.key]:event.target.value})}>
            {field.type==='active'?<><option value="true">Active</option><option value="false">Inactive</option></>:<><option value="">Select {field.label.toLowerCase()}…</option>{data[field.source].map(row=><option key={row.id} value={row.id}>{parentLabel(field.source,row.id)}</option>)}</>}
          </select>:<input id={`setup-${field.key}`} type={field.type||'text'} required maxLength={field.maxLength} min={field.min} max={field.max} step={field.step} value={form[field.key]??''} disabled={busy} aria-invalid={Boolean(errors[field.key])} aria-describedby={errors[field.key]?`setup-error-${field.key}`:field.key==='code'&&tab==='subjects'?'setup-code-help':undefined} onChange={event=>setForm({...form,[field.key]:event.target.value})}/>} {field.key==='code'&&tab==='subjects'&&<p className="setup-field-help" id="setup-code-help">Subject codes must be unique.</p>}{errors[field.key]&&<p className="setup-field-error" id={`setup-error-${field.key}`}>{errors[field.key]}</p>}</div>)}
          {editing&&definition.fields.some(field=>field.type==='parent')&&<p className="setup-field-help">The parent is fixed to preserve historical assignments. Create a new record for a different parent.</p>}
          <div className="setup-editor-actions"><button className="button" disabled={busy||Boolean(missingParent)}>{busy?'Saving…':editing?'Save changes':`Create ${definition.singular}`}</button><button className="button button-outline" type="button" disabled={busy} onClick={closeEditor}>Cancel</button></div>
        </form></aside>}
      </div>
      <p className="setup-protection-note">Referenced records are protected from deletion.{tab==='subjects'?' Deactivate a subject to preserve its history.':' Edit their details to preserve history.'}</p>
    </div>
    <div className="setup-notice" role="status" aria-live="polite">{notice}</div>
    {deleting&&<dialog className="setup-delete-dialog" ref={dialog} aria-labelledby="delete-title" onCancel={event=>{event.preventDefault();if(!busy)setDeleting(null);}}><h2 id="delete-title">Delete {definition.singular}?</h2><p>Delete {deleting.name||deleting.label||deleting.code}? Referenced records will be kept and the service will explain why deletion is blocked.</p><div className="setup-dialog-actions"><button className="button button-outline" disabled={busy} onClick={()=>setDeleting(null)}>Keep record</button><button className="button" disabled={busy} onClick={remove}>Confirm deletion</button></div></dialog>}
  </div>;
}
