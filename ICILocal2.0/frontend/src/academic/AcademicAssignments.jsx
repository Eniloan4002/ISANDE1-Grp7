import {useEffect,useMemo,useRef,useState} from 'react';
import {Failure} from '../EnrollmentWorkspace.jsx';
import {assignAdviser,assignTeacher,createClassOffering,loadAssignmentCatalog,loadAssignments} from './assignmentApi.js';
import './assignments.css';
const val=value=>value==null?'':String(value);
const contextKey=f=>[f.academicYearId,f.termId,f.campusId].join(':');
const messageFor=e=>e?.status===409?'This assignment was changed by another user. Reload the records and review your unsaved choice.':e?.status===403?'You are not authorized to manage academic assignments.':e?.message||'The academic assignment request failed.';
function Field({label,ariaLabel,value,children,onChange,disabled,required=false}){return <label className="assignment-field"><span>{label}{required&&<span aria-hidden="true" className="assignment-required"> *</span>}</span><select aria-label={ariaLabel} value={value} onChange={e=>onChange(e.target.value)} disabled={disabled} required={required}>{children}</select></label>;}
export default function AcademicAssignments(){
 const [catalog,setCatalog]=useState({years:[],terms:[],campuses:[]});
 const [filters,setFilters]=useState({academicYearId:'',termId:'',campusId:''});
 const [data,setData]=useState(null),[loadingCatalog,setLoadingCatalog]=useState(true),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[retryRequired,setRetryRequired]=useState(false);
 const [tab,setTab]=useState('teachers'),[search,setSearch]=useState(''),[sectionId,setSectionId]=useState('');
 const [editor,setEditor]=useState(null),[choice,setChoice]=useState(''),[offering,setOffering]=useState({sectionId:'',subjectId:'',teacherId:''});
 const requestId=useRef(0),mounted=useRef(true),editorHeading=useRef(null),tabRefs=useRef({});
 const currentContext=useRef(contextKey(filters));currentContext.current=contextKey(filters);
 async function loadCatalog(){
  setLoadingCatalog(true);setError('');
  try{const result=await loadAssignmentCatalog();if(!mounted.current)return;setCatalog(result);setFilters(current=>{
   const year=current.academicYearId||val(result.years[0]?.id);
   const term=result.terms.find(item=>val(item.academic_year_id??item.academicYearId)===year);
   return {academicYearId:year,termId:current.termId||val(term?.id),campusId:current.campusId||val(result.campuses[0]?.id)};
  });}catch(e){if(mounted.current)setError(messageFor(e));}finally{if(mounted.current)setLoadingCatalog(false);}
 }
 async function load({preserveEditor=false}={}){
  const context={...filters},key=contextKey(context),id=++requestId.current;
  if(!context.academicYearId||!context.termId||!context.campusId){setData(null);setLoading(false);return;}
  setLoading(true);setError('');
  try{const result=await loadAssignments(context);if(!mounted.current||id!==requestId.current||key!==currentContext.current)return;
   setData(result);setRetryRequired(false);
   if(preserveEditor&&editor&&editor.kind!=='create'){
    const row=editor.kind==='teacher'?result.classes.find(item=>item.classId===editor.row.classId):result.sections.find(item=>item.id===editor.row.id);
    if(row){setEditor({...editor,row});setNotice('Records reloaded. Review your unsaved choice before saving.');}
    else{setEditor(null);setNotice('The selected assignment is no longer available.');}
   }
  }catch(e){if(mounted.current&&id===requestId.current&&key===currentContext.current){setData(null);setError(messageFor(e));setRetryRequired(true);}}
  finally{if(mounted.current&&id===requestId.current&&key===currentContext.current)setLoading(false);}
 }
 useEffect(()=>{mounted.current=true;loadCatalog();return()=>{mounted.current=false;requestId.current++;};},[]);
 useEffect(()=>{load();return()=>{requestId.current++;};},[filters.academicYearId,filters.termId,filters.campusId]);
 useEffect(()=>{if(editor)editorHeading.current?.focus();},[editor?.kind,editor?.row?.classId,editor?.row?.id]);
 const terms=useMemo(()=>catalog.terms.filter(term=>val(term.academic_year_id??term.academicYearId)===filters.academicYearId),[catalog,filters.academicYearId]);
 const disabled=loadingCatalog||loading||busy;
 function changeContext(key,value){requestId.current++;setData(null);setEditor(null);setSearch('');setSectionId('');setError('');setNotice('');setRetryRequired(false);setFilters(current=>{const next={...current,[key]:value};if(key==='academicYearId')next.termId=val(catalog.terms.find(term=>val(term.academic_year_id??term.academicYearId)===value)?.id);return next;});}
 function chooseTab(next,focus=false){setTab(next);setEditor(null);setSearch('');setSectionId('');setError('');if(focus)tabRefs.current[next]?.focus();}
 function tabKey(e){if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();chooseTab(e.key==='Home'?'teachers':e.key==='End'?'advisers':tab==='teachers'?'advisers':'teachers',true);}}
 function edit(kind,row){setEditor({kind,row});setChoice(val(kind==='teacher'?row.teacherId:row.adviserId));setNotice('');setError('');}
 function create(){setEditor({kind:'create'});setOffering({sectionId:val(data.sections[0]?.id),subjectId:val(data.subjects[0]?.id),teacherId:val(data.teachers[0]?.id)});setError('');setNotice('');}
 async function save(event){
  event.preventDefault();if(!editor||disabled||retryRequired||!data)return;
  const selected=editor,context={academicYearId:Number(filters.academicYearId),termId:Number(filters.termId)};
  setBusy(true);setError('');setNotice('');
  try{
   if(selected.kind==='create')await createClassOffering({...context,sectionId:Number(offering.sectionId),subjectId:Number(offering.subjectId),teacherId:Number(offering.teacherId)});
   else if(selected.kind==='teacher')await assignTeacher(selected.row.classId,{...context,teacherId:Number(choice),version:selected.row.version});
   else await assignAdviser(selected.row.id,{...context,adviserId:choice?Number(choice):null,version:selected.row.version});
   if(!mounted.current)return;setEditor(null);await load();setNotice(selected.kind==='create'?'Class offering created.':selected.kind==='teacher'?'Subject Teacher assignment saved.':'Teacher Adviser assignment saved.');
  }catch(e){if(mounted.current){setError(messageFor(e));if(e.status===409||e.status===403)setRetryRequired(true);}}
  finally{if(mounted.current)setBusy(false);}
 }
 const rows=(tab==='teachers'?data?.classes:data?.sections)??[];
 const filtered=rows.filter(row=>{const match=tab==='teachers'?`${row.section} ${row.subjectCode} ${row.subject} ${row.teacher||''}`:`${row.name} ${row.gradeLevel} ${row.adviser||''}`;return (!sectionId||val(tab==='teachers'?row.sectionId:row.id)===sectionId)&&match.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());});
 const selectedSection=editor?.kind==='teacher'?data?.sections.find(row=>row.id===editor.row.sectionId):editor?.row;
 const options=editor?.kind==='teacher'?data?.teachers:data?.advisers;
 const availableChoice=!choice||options?.some(person=>val(person.id)===choice);
 const createValid=data&&data.sections.some(row=>val(row.id)===offering.sectionId)&&data.subjects.some(row=>val(row.id)===offering.subjectId)&&data.teachers.some(row=>val(row.id)===offering.teacherId);
 return <div className="academic-workspace assignments-workspace">
  <header className="page-heading assignments-heading"><div><p className="eyebrow">Academic records</p><h1>Teacher &amp; Adviser Assignments</h1><p>Manage assignments for the selected campus and academic period.</p></div><button type="button" className="button" onClick={create} disabled={disabled||!data}>+ Add class offering</button></header>
  {notice&&<p className="notice" role="status">{notice}</p>}{error&&<Failure error={error} reload={!catalog.years.length||!catalog.campuses.length?loadCatalog:()=>load({preserveEditor:true})}/>}
  <section className="assignment-context" aria-label="Academic context"><div className="assignment-filter-grid">
   <Field label="Academic year" value={filters.academicYearId} disabled={disabled} onChange={v=>changeContext('academicYearId',v)}><option value="">Select academic year</option>{catalog.years.map(y=><option key={y.id} value={y.id}>{y.label}</option>)}</Field>
   <Field label="Term" value={filters.termId} disabled={disabled} onChange={v=>changeContext('termId',v)}><option value="">Select term</option>{terms.map(t=><option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}</Field>
   <Field label="Campus" value={filters.campusId} disabled={disabled} onChange={v=>changeContext('campusId',v)}><option value="">Select campus</option>{catalog.campuses.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</Field>
  </div></section>
  {loadingCatalog&&<p role="status">Loading academic context…</p>}{loading&&<p role="status">Loading assignments…</p>}
  <div className="assignment-tabs" role="tablist" aria-label="Assignment type">{[['teachers','Subject teachers'],['advisers','Section advisers']].map(([id,label])=><button key={id} type="button" ref={node=>{tabRefs.current[id]=node;}} role="tab" id={`assignment-tab-${id}`} aria-selected={tab===id} aria-controls="assignment-records" tabIndex={tab===id?0:-1} disabled={busy} onClick={()=>chooseTab(id)} onKeyDown={tabKey}>{label}</button>)}</div>
  {!loadingCatalog&&!loading&&data&&<>
   <div className="assignment-toolbar"><label>Search assignments<input type="search" value={search} maxLength={150} onChange={e=>{setSearch(e.target.value);setEditor(null);}} placeholder="Search section, subject or teacher" disabled={busy}/></label><Field label="Section" value={sectionId} onChange={v=>{setSectionId(v);setEditor(null);}} disabled={busy}><option value="">All sections</option>{data.sections.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Field></div>
   <div className={`assignment-layout${editor?' has-editor':''}`}>
    <section className="assignment-records" id="assignment-records" role="tabpanel" aria-labelledby={`assignment-tab-${tab}`}>
     <div className="assignment-list-heading"><h2>{tab==='teachers'?'Class offerings':'Section assignments'}</h2><span>{filtered.length} of {rows.length}</span></div>
     <div className="assignment-table-scroll" tabIndex={0} role="region" aria-label="Assignments, scroll horizontally if needed"><table className="assignment-table"><thead><tr>{tab==='teachers'?<><th scope="col">Subject</th><th scope="col">Section</th><th scope="col">Assigned teacher</th></>:<><th scope="col">Section</th><th scope="col">Room / capacity</th><th scope="col">Assigned adviser</th></>}<th scope="col">Action</th></tr></thead><tbody>
      {filtered.map(row=><tr key={tab==='teachers'?row.classId:row.id} className={editor?.row===row?'selected-row':''}>{tab==='teachers'?<><th scope="row"><strong>{row.subjectCode}</strong><small>{row.subject}</small></th><td>{row.section}</td><td>{row.teacher||'Unassigned'}</td></>:<><th scope="row"><strong>{row.name}</strong><small>{row.gradeLevel}</small></th><td>{row.room||'Room not recorded'}<small>Capacity {row.capacity}</small></td><td>{row.adviser||'Unassigned'}</td></>}<td><button type="button" className="assignment-text-action" disabled={busy} aria-label={tab==='teachers'?`Edit teacher for ${row.section} ${row.subjectCode}`:`Edit adviser for ${row.name}`} onClick={()=>edit(tab==='teachers'?'teacher':'adviser',row)}>Edit</button></td></tr>)}
     </tbody></table></div>
     {!filtered.length&&<div className="assignment-empty"><h3>{rows.length?'No matching assignments':tab==='teachers'?'No class offerings found for this academic context.':'No sections found for this academic context.'}</h3><p>{rows.length?'Try another search or section filter.':'Ask the Registrar to configure the required sections and subjects.'}</p></div>}
    </section>
    {editor&&<section className="assignment-editor" aria-labelledby="assignment-editor-heading"><div className="assignment-editor-heading"><h2 ref={editorHeading} tabIndex={-1} id="assignment-editor-heading">{editor.kind==='create'?'Create class offering':editor.kind==='teacher'?'Edit teacher assignment':'Edit adviser assignment'}</h2><button type="button" className="assignment-close" aria-label="Close assignment editor" onClick={()=>setEditor(null)} disabled={busy}>×</button></div>
     <form onSubmit={save}>{editor.kind==='create'?<>
      <Field label="Section" value={offering.sectionId} required disabled={disabled} onChange={v=>setOffering(current=>({...current,sectionId:v}))}><option value="">Select section</option>{data.sections.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Field>
      <Field label="Subject" value={offering.subjectId} required disabled={disabled} onChange={v=>setOffering(current=>({...current,subjectId:v}))}><option value="">Select subject</option>{data.subjects.map(row=><option key={row.id} value={row.id}>{row.code} — {row.name}</option>)}</Field>
      <Field label="Subject Teacher" value={offering.teacherId} required disabled={disabled} onChange={v=>setOffering(current=>({...current,teacherId:v}))}><option value="">Select teacher</option>{data.teachers.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</Field>
     </>:<><dl className="assignment-editor-context">{editor.kind==='teacher'&&<div><dt>Subject</dt><dd>{editor.row.subject} ({editor.row.subjectCode})</dd></div>}<div><dt>Section</dt><dd>{selectedSection?.name||editor.row.section}{selectedSection?.gradeLevel?` · ${selectedSection.gradeLevel}`:''}</dd></div><div><dt>Room</dt><dd>{selectedSection?.room||'Not recorded'}</dd></div></dl>
      <Field label={editor.kind==='teacher'?'Subject teacher':'Section adviser'} ariaLabel={editor.kind==='teacher'?`Subject Teacher for ${editor.row.section} ${editor.row.subjectCode}`:`Teacher Adviser for ${editor.row.name}`} value={choice} disabled={disabled} required={editor.kind==='teacher'} onChange={setChoice}><option value="">{editor.kind==='teacher'?'Select teacher':'Unassigned'}</option>{!availableChoice&&<option value={choice} disabled>Previously assigned staff unavailable</option>}{options?.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</Field>
     </>}
      <p className="assignment-helper">Assignments apply to {data.academicYear} / {data.term}.</p>{retryRequired&&<p className="assignment-conflict" role="status">Reload the records before saving this assignment again.</p>}
      <div className="assignment-editor-actions"><button type="submit" className="button" disabled={disabled||retryRequired||(editor.kind==='create'?!createValid:!availableChoice||(editor.kind==='teacher'&&!choice))}>{busy?'Saving…':editor.kind==='create'?'Create offering':'Save changes'}</button><button type="button" className="assignment-text-action" disabled={busy} onClick={()=>setEditor(null)}>Cancel</button></div>
      <p className="assignment-history-note">Previous academic-year assignments are retained.</p>
     </form>
    </section>}
   </div>
  </>}
 </div>;
}
