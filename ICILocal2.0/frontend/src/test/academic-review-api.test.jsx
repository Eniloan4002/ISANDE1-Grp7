import {beforeEach,describe,expect,it,vi} from 'vitest';
import {apiRequest} from '../api.js';
import {api} from '../api/client.js';
import {decideGradeCorrection,downloadEvidence,getGradeCorrection,gradeCorrectionCounts,listGradeCorrections} from '../api/gradeCorrections.js';
import {finalizeGradingScope,getGradingScope,listGradingScopes,lockGradingScope,updateGradingDeadline} from '../academic/gradeFinalizationApi.js';
vi.mock('../api.js',()=>({apiRequest:vi.fn()}));
vi.mock('../api/client.js',()=>({api:{get:vi.fn()}}));
beforeEach(()=>{apiRequest.mockReset();api.get.mockReset();});
const raw={window:{sectionId:10,gradingPeriodId:4,version:2,status:'open'},classes:[{classId:8,subject:'Mathematics',students:3,submitted:1,finalized:1,submittedInc:1}]};
describe('real academic review contracts',()=>{
 it('uses actual correction paths/statuses, preserves original INC, and exposes just real attachment metadata',async()=>{
  apiRequest.mockResolvedValueOnce({items:[{id:7,value:null,mark:'INC',proposedValue:88,requestedAt:'2026-11-19'}],total:1});
  const list=await listGradeCorrections({status:'applied',page:2});
  expect(apiRequest).toHaveBeenLastCalledWith('/api/academic/grade-corrections?status=applied&page=2&size=25');
  expect(list.items[0]).toMatchObject({currentGrade:'INC',requestedGrade:88,requestNumber:'#7'});
  apiRequest.mockResolvedValueOnce({id:7,version:2,status:'applied',originalValue:null,originalMark:'INC',proposedValue:88,requestedBy:3,requestedByName:'Teacher',requestedAt:'2026-11-18',reviewedBy:9,reviewedAt:'2026-11-19',reviewReason:'Verified',grade:{gradeVersion:5,value:88,mark:null,studentName:'Student'},evidence:{filename:'record.pdf',mediaType:'application/pdf',byteLength:80}});
  expect(await getGradeCorrection(7)).toMatchObject({currentGrade:'INC',recordedGrade:88,gradeVersion:5,evidence:[{filename:'record.pdf',byteLength:80}],history:[{status:'Requested'},{status:'Approved'}]});
 });
 it('sends both record versions and no client actor; request errors never fall back to mock records',async()=>{
  apiRequest.mockResolvedValue({});await decideGradeCorrection(7,{decision:'approve',reason:'Verified',version:2,gradeVersion:5,actor:'Spoofed'});
  expect(apiRequest).toHaveBeenCalledWith('/api/academic/grade-corrections/7/review',{method:'POST',body:JSON.stringify({decision:'approve',reason:'Verified',version:2,gradeVersion:5})});
  apiRequest.mockRejectedValue(new Error('Forbidden'));await expect(listGradeCorrections()).rejects.toThrow('Forbidden');
 });
 it('uses actual all-status total rather than assuming only three legacy states exist',async()=>{
  apiRequest.mockImplementation(path=>Promise.resolve({total:path.includes('status=pending')?2:path.includes('status=all')?5:1}));
  expect(await gradeCorrectionCounts()).toEqual({pending:2,applied:1,rejected:1,all:5});
 });
 it('loads every authorized grading page, configured year labels and true readiness counts',async()=>{
  apiRequest.mockImplementation(path=>Promise.resolve(path.includes('grading-windows?page=0')?{items:[{sectionId:10,gradingPeriodId:4,termId:2,period:'Q1',campus:'Iligan Main'}],total:2}:path.includes('grading-windows?page=1')?{items:[{sectionId:11,gradingPeriodId:4,termId:99,period:'Q1',campus:'Kapatagan'}],total:2}:path.endsWith('academic-years')?[{id:1,label:'2026–2027'}]:[{id:2,academic_year_id:1,name:'First semester'}]));
  const result=await listGradingScopes();expect(result.items.map(item=>item.id)).toEqual(['10:4','11:4']);expect(result.items[0]).toMatchObject({academicYear:'2026–2027',campus:'Iligan Main'});expect(result.items[1]).toMatchObject({campus:'Kapatagan',term:'Term unavailable'});
  apiRequest.mockResolvedValue(raw);expect((await getGradingScope('10:4')).offerings[0]).toMatchObject({totalRecords:3,submittedRecords:2,finalizedRecords:1,submittedInc:1,submissionStatus:'In progress'});
 });
 it('keeps lock and finalization distinct with reasons and optimistic versions',async()=>{
  apiRequest.mockResolvedValue(raw);
  await updateGradingDeadline('10:4','2026-11-28T09:00:00Z',2,'Approved deadline');
  expect(apiRequest).toHaveBeenLastCalledWith('/api/academic/sections/10/grading-periods/4/deadline',{method:'PUT',body:JSON.stringify({deadline:'2026-11-28T09:00:00Z',version:2,reason:'Approved deadline'})});
  await lockGradingScope('10:4',2,'Freeze edits');expect(apiRequest.mock.lastCall[0]).toBe('/api/academic/sections/10/grading-periods/4/lock');
  await finalizeGradingScope('10:4',3,'All reviewed');expect(apiRequest).toHaveBeenLastCalledWith('/api/academic/sections/10/grading-periods/4/finalize',{method:'POST',body:JSON.stringify({version:3,reason:'All reviewed'})});
 });
 it('refuses silent directory truncation and ignores arbitrary evidence URLs',async()=>{
  apiRequest.mockResolvedValue({items:[],total:10001});await expect(listGradingScopes()).rejects.toThrow('10,000');
  const originalCreate=URL.createObjectURL,originalRevoke=URL.revokeObjectURL;URL.createObjectURL=vi.fn(()=> 'blob:test');URL.revokeObjectURL=vi.fn();const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
  api.get.mockResolvedValue({data:new Blob(['%PDF-test'],{type:'application/pdf'})});
  try{await downloadEvidence(7,{filename:'record.pdf',url:'https://untrusted.invalid/file'});expect(api.get).toHaveBeenCalledWith('/academic/grade-corrections/7/evidence',{responseType:'blob'});expect(click).toHaveBeenCalledOnce();await new Promise(resolve=>setTimeout(resolve,0));}finally{URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;click.mockRestore();}
 });
});
