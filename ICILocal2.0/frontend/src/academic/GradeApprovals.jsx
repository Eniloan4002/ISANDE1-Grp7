import {useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router';
import {Confirm,Failure,Pager} from '../EnrollmentWorkspace.jsx';
import {useAuth} from '../auth/AuthContext.jsx';
import {decideGradeCorrection,downloadEvidence,getGradeCorrection,gradeCorrectionCounts,listGradeCorrections} from '../api/gradeCorrections.js';
import './grade-approvals.css';

const tabs=[['pending','Pending'],['applied','Approved'],['rejected','Rejected'],['all','All']];
const show=value=>value==null?'No recorded mark':typeof value==='number'?value.toFixed(2):String(value);
const when=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Not recorded';
function useLoad(key,loader){
 const [state,setState]=useState({key,data:null,loading:true,error:''}),[revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;setState(previous=>({key,data:previous.key===key?previous.data:null,loading:true,error:''}));loader().then(data=>{if(active)setState({key,data,loading:false,error:''});}).catch(error=>{if(active)setState({key,data:null,loading:false,error:error.message||'Records could not be loaded.'});});return()=>{active=false;};},[key,revision]);
 return {...(state.key===key?state:{data:null,error:'',loading:true}),reload:()=>setRevision(value=>value+1)};
}
function Review({id,onClose,onSaved}){
 const {user}=useAuth(),detail=useLoad(id,()=>getGradeCorrection(id));
 const [remarks,setRemarks]=useState(''),[decision,setDecision]=useState(''),[confirming,setConfirming]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const heading=useRef(null),data=detail.data;
 useEffect(()=>{if(window.matchMedia('(max-width: 1000px)').matches)heading.current?.focus();},[]);
 const reviewer=Boolean(data&&user?.grants?.some(grant=>grant.role==='ROLE_REGISTRAR'&&String(grant.campusId)===String(data.campusId)));
 const self=String(user?.userId)===String(data?.requestedBy);
 const canDecide=reviewer&&data?.status==='pending';
 async function decide(){
  if(!data||detail.loading||!canDecide||!remarks.trim()||(decision==='approve'&&self))return;
  setBusy(true);setError('');
  try{await decideGradeCorrection(id,{decision,reason:remarks.trim(),version:data.version,gradeVersion:data.gradeVersion});setConfirming(false);setRemarks('');setNotice(decision==='approve'?'Correction approved. The grade and audit record were updated.':'Correction rejected. The recorded grade was retained.');detail.reload();onSaved();}
  catch(failure){setConfirming(false);setError(failure.message||'The decision could not be saved.');}
  finally{setBusy(false);}
 }
 async function download(file){setBusy(true);setError('');try{await downloadEvidence(id,file);}catch(failure){setError(failure.message||'Evidence could not be downloaded.');}finally{setBusy(false);}}
 const difference=typeof data?.currentGrade==='number'?data.requestedGrade-data.currentGrade:null;
 return <section className="approval-review" aria-labelledby="correction-review-title">
  <div className="approval-review-heading"><div><h2 ref={heading} tabIndex={-1} id="correction-review-title">{data?.studentName||`Correction request #${id}`}</h2>{data&&<p>{data.studentNumber} · Request {data.requestNumber}</p>}</div><button type="button" className="approval-icon-button" disabled={busy||confirming} aria-label="Close correction review" onClick={onClose}>×</button></div>
  <Failure error={detail.error} reload={detail.reload}/><Failure error={error}/>{notice&&<p className="notice" role="status">{notice}</p>}
  {detail.loading&&<p role="status">Loading request details…</p>}
  {data&&<><p className="approval-subject">{data.subject} · {data.section} · {data.gradingPeriod}</p>
   <div className="approval-comparison" aria-label="Requested grade change"><div><span>Original recorded mark</span><strong>{show(data.currentGrade)}</strong></div><span className="approval-arrow" aria-hidden="true">→</span><div><span>Requested grade</span><strong>{show(data.requestedGrade)}</strong></div>{difference!==null&&<small>{difference>0?'+':''}{difference.toFixed(2)} points</small>}</div>
   <dl className="approval-request-meta"><div><dt>Reason</dt><dd>{data.reason}</dd></div><div><dt>Requested by</dt><dd>{data.requestedByName} · {when(data.submittedAt)}</dd></div></dl>
   <section className="approval-evidence" aria-label="Supporting evidence"><h3>Supporting evidence</h3>{data.evidence.length?data.evidence.map(file=><div className="approval-file" key={file.filename}><span className="approval-file-icon" aria-hidden="true">↧</span><div><strong>{file.filename}</strong><small>{file.mediaType} · {Math.max(1,Math.round(file.byteLength/1024))} KB</small></div><button className="button button-outline" type="button" disabled={busy||detail.loading} onClick={()=>download(file)}>Download evidence</button></div>):<p className="approval-helper">No evidence attachment is available for this request.</p>}<p className="approval-helper">Evidence downloads are protected. Open the downloaded file with your document viewer.</p></section>
   {data.status==='pending'&&!reviewer&&<p className="notice">You can view this request, but your current campus grants do not permit a decision.</p>}
   {canDecide&&<form className="approval-decision" onSubmit={event=>event.preventDefault()}>
    {self&&<p className="notice">A different authorized Registrar must approve your request.</p>}
    <label><span>Decision remarks <span aria-hidden="true" className="approval-required">*</span></span><textarea required maxLength={2000} value={remarks} disabled={busy||detail.loading||confirming} onChange={event=>setRemarks(event.target.value)} placeholder="Record the verification and reason for your decision."/></label>
    <div className="approval-decision-actions"><button className="button" type="button" disabled={busy||detail.loading||!remarks.trim()||self} onClick={()=>{setDecision('approve');setConfirming(true);}}>Review approval</button><button className="button button-outline approval-reject" type="button" disabled={busy||detail.loading||!remarks.trim()} onClick={()=>{setDecision('reject');setConfirming(true);}}>Review rejection</button></div>
   </form>}
   {data.status!=='pending'&&<div className="approval-terminal"><strong>{data.statusLabel}</strong><p>Current recorded mark: {show(data.recordedGrade)}</p>{data.reviewReason&&<p>{data.reviewReason}</p>}</div>}
   <div className="approval-detail-tools"><button type="button" className="approval-text-button" disabled={busy||detail.loading||confirming} onClick={detail.reload}>Reload request details</button></div>
   <details className="approval-history"><summary>Request history</summary><ol>{data.history.map(event=><li key={event.id}><strong>{event.status}</strong><small>{event.actor} · {when(event.occurredAt)}</small><p>{event.reason}</p></li>)}</ol></details>
  </>}
  {confirming&&data&&<Confirm title={decision==='approve'?'Approve grade correction?':'Reject grade correction?'} busy={busy} onCancel={()=>setConfirming(false)} onConfirm={decide}><p>{data.studentName} · {data.subject} · {data.gradingPeriod}</p><p>{decision==='approve'?`Change the original mark ${show(data.currentGrade)} to ${show(data.requestedGrade)}.`:'Keep the current recorded grade unchanged.'}</p><p>{remarks}</p></Confirm>}
 </section>;
}
export default function GradeApprovals(){
 const [params,setParams]=useSearchParams(),[status,setStatus]=useState('pending'),[search,setSearch]=useState(''),[page,setPage]=useState(0);
 const selected=params.get('requestId'),validSelected=selected&&/^[1-9]\d*$/.test(selected);
 const list=useLoad(`${status}:${page}`,()=>listGradeCorrections({status,page})),counts=useLoad('counts',gradeCorrectionCounts);
 const rows=(list.data?.items??[]).filter(row=>`${row.studentName} ${row.studentNumber} ${row.requestNumber} ${row.subject}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 function choose(id){setParams(current=>{const next=new URLSearchParams(current);if(id)next.set('requestId',id);else next.delete('requestId');return next;});}
 function refresh(){list.reload();counts.reload();}
 return <div className="grade-approvals-workspace">
  <header className="page-heading approvals-heading"><div><p className="eyebrow">Academic records</p><h1>Grade Approvals</h1><p>Review grade corrections and supporting evidence.</p></div><button className="button button-outline" type="button" disabled={list.loading||counts.loading} onClick={refresh}>↻ Refresh queue</button></header>
  <div className="approval-status-tabs" role="group" aria-label="Filter correction status">{tabs.map(([value,label])=><button type="button" key={value} aria-pressed={status===value} onClick={()=>{setStatus(value);setPage(0);setSearch('');}}>{label} <span>{counts.data?.[value]??'—'}</span></button>)}</div>
  <Failure error={counts.error} reload={counts.reload}/>
  <div className="approval-search"><label htmlFor="correction-search">Search this page</label><input id="correction-search" type="search" maxLength={150} value={search} onChange={event=>setSearch(event.target.value)} placeholder="Student, subject or request number"/><p>{list.data?.total??0} requests in the selected status. Search filters this page.</p></div>
  <div className={`approval-workspace-grid${validSelected?' has-selection':''}`}>
   <section className="approval-queue" aria-labelledby="approval-queue-title"><h2 id="approval-queue-title">{tabs.find(([value])=>value===status)?.[1]} requests <span>· {list.data?.total??'—'}</span></h2><Failure error={list.error} reload={list.reload}/>{list.loading&&<p role="status" className="approval-loading">Loading correction requests…</p>}
    <div className="approval-table-scroll" tabIndex={0} role="region" aria-label="Correction request queue, scroll horizontally if needed"><table className="approval-table"><thead><tr><th scope="col">Student</th><th scope="col">Subject / section</th><th scope="col">Request</th></tr></thead><tbody>{rows.map(row=><tr key={row.id} className={String(row.id)===selected?'is-selected':''}><th scope="row"><button className="approval-student-button" type="button" aria-label={`Review correction ${row.requestNumber} for ${row.studentName}`} aria-pressed={String(row.id)===selected} disabled={list.loading} onClick={()=>choose(String(row.id))}>{row.studentName}</button><small>{row.studentNumber}</small></th><td>{row.subject}<small>{row.section} · {row.gradingPeriod}</small></td><td><strong>{row.requestNumber}</strong><small>{row.status==='pending'?`${show(row.currentGrade)} → ${show(row.requestedGrade)}`:`Requested ${show(row.requestedGrade)}`}</small><span className={`status ${row.status==='applied'?'status-success':row.status==='rejected'?'status-danger':'status-warning'}`}>{row.statusLabel}</span></td></tr>)}</tbody></table></div>
    {!list.loading&&!list.error&&!rows.length&&<p className="approval-empty">No matching correction requests on this page.</p>}
    <Pager page={page} size={25} total={list.data?.total??0} onChange={next=>{setPage(next);setSearch('');}} disabled={list.loading}/>
   </section>
   {validSelected?<Review key={selected} id={selected} onClose={()=>choose('')} onSaved={refresh}/>:<section className="approval-review-empty"><h2>Choose a request to review</h2><p>Select a student in the queue to compare grades, download evidence and record a decision.</p></section>}
  </div>
 </div>;
}
