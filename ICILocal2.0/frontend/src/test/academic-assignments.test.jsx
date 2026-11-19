import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import AcademicAssignments from '../academic/AcademicAssignments.jsx';
import {pages} from '../routes/routeConfig.js';
const catalog={years:[{id:1,label:'2026-2027'}],terms:[{id:2,academic_year_id:1,name:'First Term',code:'T1'}],campuses:[{id:3,name:'Iligan Campus'}]};
const assignments={academicYear:'2026-2027',term:'First Term',sections:[{id:10,name:'STEM 11-A',gradeLevel:'Grade 11',room:'Room 1',capacity:40,adviserId:20,adviser:'Ana Adviser',version:4}],classes:[{classId:30,sectionId:10,section:'STEM 11-A',subjectId:40,subjectCode:'MATH',subject:'Mathematics',teacherId:50,teacher:'Tom Teacher',version:6}],teachers:[{id:50,name:'Tom Teacher'},{id:51,name:'New Teacher'}],advisers:[{id:20,name:'Ana Adviser'},{id:21,name:'New Adviser'}],subjects:[{id:40,code:'MATH',name:'Mathematics',units:3}]};
const mocks=vi.hoisted(()=>({loadAssignmentCatalog:vi.fn(),loadAssignments:vi.fn(),createClassOffering:vi.fn(),assignTeacher:vi.fn(),assignAdviser:vi.fn()}));
vi.mock('../academic/assignmentApi.js',()=>mocks);
beforeEach(()=>{vi.resetAllMocks();mocks.loadAssignmentCatalog.mockResolvedValue(catalog);mocks.loadAssignments.mockResolvedValue(assignments);});
afterEach(()=>cleanup());
const ready=async()=>{render(<AcademicAssignments/>);await screen.findByRole('heading',{name:'Class offerings'});};
const teacher=()=>screen.getByRole('combobox',{name:'Subject Teacher for STEM 11-A MATH'});
const editTeacher=()=>fireEvent.click(screen.getByRole('button',{name:'Edit teacher for STEM 11-A MATH'}));
const save=()=>screen.getByRole('button',{name:'Save changes'});
describe('Academic Assignments',()=>{
 it('is registered for Registrar users only',()=>{expect(pages.find(p=>p.path==='/academic/assignments').allowedRoles).toEqual(['registrar']);});
 it('renders real context, section assignments, subjects and staff through focused editors',async()=>{
  await ready();expect(screen.getByRole('heading',{name:'Teacher & Adviser Assignments'})).toBeInTheDocument();expect(screen.getByText('MATH')).toBeInTheDocument();expect(screen.getByText('Mathematics')).toBeInTheDocument();
  expect(screen.queryByRole('combobox',{name:/Subject Teacher for/})).not.toBeInTheDocument();editTeacher();expect(teacher()).toHaveValue('50');expect(screen.getByRole('option',{name:'New Teacher'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab',{name:'Section advisers'}));fireEvent.click(screen.getByRole('button',{name:'Edit adviser for STEM 11-A'}));expect(screen.getByRole('option',{name:'New Adviser'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'+ Add class offering'}));expect(screen.getByRole('option',{name:/MATH — Mathematics/})).toBeInTheDocument();
 });
 it('sends exact offering and teacher/adviser assignment payloads including versions',async()=>{
  await ready();fireEvent.click(screen.getByRole('button',{name:'+ Add class offering'}));mocks.createClassOffering.mockResolvedValue({});fireEvent.click(screen.getByRole('button',{name:'Create offering'}));
  await waitFor(()=>expect(mocks.createClassOffering).toHaveBeenCalledWith({academicYearId:1,termId:2,sectionId:10,subjectId:40,teacherId:50}));
  await waitFor(()=>expect(screen.queryByRole('heading',{name:'Create class offering'})).not.toBeInTheDocument());editTeacher();fireEvent.change(teacher(),{target:{value:'51'}});mocks.assignTeacher.mockResolvedValue({});fireEvent.click(save());
  await waitFor(()=>expect(mocks.assignTeacher).toHaveBeenCalledWith(30,{academicYearId:1,termId:2,teacherId:51,version:6}));
  await waitFor(()=>expect(screen.queryByRole('heading',{name:'Edit teacher assignment'})).not.toBeInTheDocument());fireEvent.click(screen.getByRole('tab',{name:'Section advisers'}));fireEvent.click(screen.getByRole('button',{name:'Edit adviser for STEM 11-A'}));fireEvent.change(screen.getByRole('combobox',{name:'Teacher Adviser for STEM 11-A'}),{target:{value:'21'}});mocks.assignAdviser.mockResolvedValue({});fireEvent.click(save());
  await waitFor(()=>expect(mocks.assignAdviser).toHaveBeenCalledWith(10,{academicYearId:1,termId:2,adviserId:21,version:4}));
 });
 it('retains an unchanged adviser and only clears it after explicit unassignment',async()=>{
  await ready();fireEvent.click(screen.getByRole('tab',{name:'Section advisers'}));fireEvent.click(screen.getByRole('button',{name:'Edit adviser for STEM 11-A'}));mocks.assignAdviser.mockResolvedValue({});fireEvent.click(save());
  await waitFor(()=>expect(mocks.assignAdviser).toHaveBeenLastCalledWith(10,{academicYearId:1,termId:2,adviserId:20,version:4}));
  await waitFor(()=>expect(screen.queryByRole('heading',{name:'Edit adviser assignment'})).not.toBeInTheDocument());fireEvent.click(screen.getByRole('button',{name:'Edit adviser for STEM 11-A'}));fireEvent.change(screen.getByRole('combobox',{name:'Teacher Adviser for STEM 11-A'}),{target:{value:''}});fireEvent.click(save());
  await waitFor(()=>expect(mocks.assignAdviser).toHaveBeenLastCalledWith(10,{academicYearId:1,termId:2,adviserId:null,version:4}));
 });
 it('shows loading and empty states in each assignment tab',async()=>{
  let resolveCatalog;mocks.loadAssignmentCatalog.mockReturnValue(new Promise(r=>{resolveCatalog=r;}));mocks.loadAssignments.mockResolvedValue({...assignments,sections:[],classes:[]});render(<AcademicAssignments/>);expect(screen.getByRole('status')).toHaveTextContent('Loading academic context');
  await act(async()=>resolveCatalog(catalog));expect(await screen.findByText('No class offerings found for this academic context.')).toBeInTheDocument();fireEvent.click(screen.getByRole('tab',{name:'Section advisers'}));expect(screen.getByText('No sections found for this academic context.')).toBeInTheDocument();
 });
 it('preserves a conflicting draft, requires reload, and submits the refreshed version',async()=>{
  await ready();editTeacher();fireEvent.change(teacher(),{target:{value:'51'}});mocks.assignTeacher.mockRejectedValueOnce(Object.assign(new Error('conflict'),{status:409}));fireEvent.click(save());
  expect(await screen.findByRole('alert')).toHaveTextContent('changed by another user');expect(teacher()).toHaveValue('51');expect(save()).toBeDisabled();expect(screen.getByRole('heading',{name:'Class offerings'})).toBeInTheDocument();
  mocks.loadAssignments.mockResolvedValue({...assignments,classes:[{...assignments.classes[0],version:9}]});fireEvent.click(screen.getByRole('button',{name:'Reload records'}));await waitFor(()=>expect(save()).toBeEnabled());expect(teacher()).toHaveValue('51');mocks.assignTeacher.mockResolvedValue({});fireEvent.click(save());
  await waitFor(()=>expect(mocks.assignTeacher).toHaveBeenLastCalledWith(30,{academicYearId:1,termId:2,teacherId:51,version:9}));
 });
 it('supports search and keyboard assignment tabs without hidden stale editors',async()=>{
  await ready();editTeacher();fireEvent.change(screen.getByRole('searchbox',{name:'Search assignments'}),{target:{value:'not found'}});expect(screen.getByRole('heading',{name:'No matching assignments'})).toBeInTheDocument();expect(screen.queryByRole('heading',{name:'Edit teacher assignment'})).not.toBeInTheDocument();
  fireEvent.keyDown(screen.getByRole('tab',{name:'Subject teachers'}),{key:'ArrowRight'});expect(screen.getByRole('tab',{name:'Section advisers'})).toHaveAttribute('aria-selected','true');expect(screen.getByRole('tab',{name:'Section advisers'})).toHaveFocus();expect(screen.getByRole('button',{name:'Edit adviser for STEM 11-A'})).toBeInTheDocument();
 });
 it('selects the new year’s matching term and clears old assignment drafts',async()=>{
  mocks.loadAssignmentCatalog.mockResolvedValue({...catalog,years:[...catalog.years,{id:4,label:'2027-2028'}],terms:[...catalog.terms,{id:5,academic_year_id:4,name:'Next Term',code:'T1'}]});await ready();editTeacher();fireEvent.change(teacher(),{target:{value:'51'}});
  mocks.loadAssignments.mockResolvedValue({...assignments,academicYear:'2027-2028',term:'Next Term',classes:[]});fireEvent.change(screen.getByRole('combobox',{name:'Academic year'}),{target:{value:'4'}});
  await waitFor(()=>expect(mocks.loadAssignments).toHaveBeenLastCalledWith({academicYearId:'4',termId:'5',campusId:'3'}));expect(await screen.findByText('No class offerings found for this academic context.')).toBeInTheDocument();expect(screen.queryByRole('heading',{name:'Edit teacher assignment'})).not.toBeInTheDocument();
 });
 it('prevents edits/context switches while saving and preserves draft on forbidden response',async()=>{
  await ready();editTeacher();fireEvent.change(teacher(),{target:{value:'51'}});let reject;mocks.assignTeacher.mockReturnValue(new Promise((_,r)=>{reject=r;}));fireEvent.click(save());
  expect(teacher()).toBeDisabled();expect(screen.getByRole('combobox',{name:'Academic year'})).toBeDisabled();expect(screen.getByRole('button',{name:'Close assignment editor'})).toBeDisabled();
  await act(async()=>reject(Object.assign(new Error('forbidden'),{status:403})));expect(screen.getByRole('alert')).toHaveTextContent('not authorized');expect(teacher()).toHaveValue('51');expect(save()).toBeDisabled();
 });
 it('retries failed catalog loading without substituting sample records',async()=>{
  mocks.loadAssignmentCatalog.mockRejectedValueOnce(new Error('Catalog unavailable'));render(<AcademicAssignments/>);expect(await screen.findByRole('alert')).toHaveTextContent('Catalog unavailable');expect(screen.queryByText('Mathematics')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Reload records'}));expect(await screen.findByRole('heading',{name:'Class offerings'})).toBeInTheDocument();
 });
});
