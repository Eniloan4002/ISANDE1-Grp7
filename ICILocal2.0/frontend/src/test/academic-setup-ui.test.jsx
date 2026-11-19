import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import AcademicSetup from '../AcademicSetup.jsx';
import {apiRequest} from '../api.js';

vi.mock('../api.js',()=>({apiRequest:vi.fn()}));
let records,nextId,nextFailure;
beforeEach(()=>{
  nextId=100;nextFailure=null;
  records={
    subjects:[{id:1,code:'MATH11',name:'General Mathematics',units:3,active:true,version:4},{id:2,code:'ENG11',name:'Oral Communication',units:3,active:false,version:2}],
    'academic-years':[{id:10,label:'2026–2027',starts_on:'2026-06-01',ends_on:'2027-04-30',version:2}],
    terms:[{id:20,academic_year_id:10,code:'SEM1',name:'First semester',starts_on:'2026-06-01',ends_on:'2026-10-31',version:3}],
    'grading-periods':[{id:30,term_id:20,code:'Q1',sequence:1,starts_on:'2026-06-01',ends_on:'2026-08-15',version:1}],
  };
  apiRequest.mockReset();
  apiRequest.mockImplementation(async(path,options)=>{
    const [key,id]=path.replace('/api/setup/','').split('/');
    if(!options)return structuredClone(records[key]);
    if(nextFailure){const failure=nextFailure;nextFailure=null;throw failure;}
    if(options.method==='DELETE'){records[key]=records[key].filter(row=>String(row.id)!==id.split('?')[0]);return null;}
    const input=JSON.parse(options.body);
    const payload=Object.fromEntries(Object.entries(input).map(([key,value])=>[{startsOn:'starts_on',endsOn:'ends_on',academicYearId:'academic_year_id',termId:'term_id'}[key]||key,value]));
    if(options.method==='POST')records[key].push({...payload,id:nextId++,version:0});
    else records[key]=records[key].map(row=>String(row.id)===id?{...row,...payload,version:row.version+1}:row);
    return null;
  });
  HTMLDialogElement.prototype.showModal=vi.fn(function(){this.open=true;});
  HTMLDialogElement.prototype.close=vi.fn(function(){this.open=false;});
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
const writes=()=>apiRequest.mock.calls.filter(([,options])=>options);
const field=(name,role='textbox',scope=screen)=>role==='date'?scope.getByLabelText(new RegExp(`^${name}\\b`)):scope.getByRole(role,{name,exact:true});
const change=(name,value,role='textbox',scope=screen)=>fireEvent.change(field(name,role,scope),{target:{value}});
async function show(){render(<AcademicSetup/>);await screen.findByRole('button',{name:'Edit General Mathematics'});}
function open(singular){fireEvent.click(screen.getByRole('button',{name:`Add ${singular}`,exact:true}));return within(screen.getByRole('complementary',{name:`Add ${singular}`,exact:true}));}
function tab(name){fireEvent.click(screen.getByRole('tab',{name:new RegExp(`^${name} `)}));}
async function saved(message){await screen.findByText(message);await waitFor(()=>expect(screen.queryByRole('complementary')).not.toBeInTheDocument());}

describe('Academic setup catalog and editor',()=>{
  it('opens catalog-first, filters real records and preserves unfiltered tab counts',async()=>{
    await show();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(screen.getByRole('tab',{name:'Subjects 2'})).toHaveAttribute('aria-selected','true');
    change('Search subjects','math','searchbox');
    expect(screen.getByRole('button',{name:'Edit General Mathematics'})).toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Edit Oral Communication'})).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('tab',{name:'Subjects 2'})).toBeInTheDocument();
    change('Availability','inactive','combobox');
    expect(screen.getByRole('heading',{name:'No matching records'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));
    expect(screen.getByRole('button',{name:'Edit Oral Communication'})).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it('creates a subject and deactivates it with its current version',async()=>{
    await show();const editor=open('subject');
    expect(field('Subject code','textbox',editor)).toBeRequired();
    expect(field('Units','spinbutton',editor)).toBeRequired();
    change('Subject code',' SCI11 ','textbox',editor);change('Subject name',' Earth Science ','textbox',editor);change('Units','2.5','spinbutton',editor);
    fireEvent.click(editor.getByRole('button',{name:'Create subject',exact:true}));await saved('Subject created.');
    expect(JSON.parse(writes()[0][1].body)).toEqual({code:'SCI11',name:'Earth Science',units:2.5,active:true});
    fireEvent.click(screen.getByRole('button',{name:'Edit Earth Science'}));
    const editing=within(screen.getByRole('complementary',{name:'Edit subject'}));change('Availability','false','combobox',editing);
    fireEvent.click(editing.getByRole('button',{name:'Save changes'}));await saved('Subject updated.');
    expect(writes()[1][0]).toBe('/api/setup/subjects/100');
    expect(JSON.parse(writes()[1][1].body)).toEqual({code:'SCI11',name:'Earth Science',units:2.5,active:false,version:0});
  });

  it('creates all calendar levels with parent/date validation and exact numeric identifiers',async()=>{
    await show();tab('Academic years');let editor=open('academic year');
    change('Year label','2027–2028','textbox',editor);change('Start date','2027-06-01','date',editor);change('End date','2027-06-01','date',editor);
    fireEvent.click(editor.getByRole('button',{name:'Create academic year'}));
    expect(screen.getByRole('alert')).toHaveTextContent('must end after');expect(writes()).toHaveLength(0);
    change('End date','2028-04-30','date',editor);fireEvent.click(editor.getByRole('button',{name:'Create academic year'}));await saved('Academic year created.');
    tab('Terms');editor=open('term');change('Academic year','100','combobox',editor);change('Term code','SEM1','textbox',editor);change('Term name','First semester','textbox',editor);change('Start date','2027-05-01','date',editor);change('End date','2027-10-31','date',editor);
    fireEvent.click(editor.getByRole('button',{name:'Create term'}));expect(screen.getByRole('alert')).toHaveTextContent('within the selected parent');expect(writes()).toHaveLength(1);
    change('Start date','2027-06-01','date',editor);fireEvent.click(editor.getByRole('button',{name:'Create term'}));await saved('Term created.');
    tab('Grading periods');editor=open('grading period');change('Term','101','combobox',editor);change('Period code','Q1','textbox',editor);change('Sequence','1','spinbutton',editor);change('Start date','2027-06-01','date',editor);change('End date','2027-08-15','date',editor);fireEvent.click(editor.getByRole('button',{name:'Create grading period'}));await saved('Grading period created.');
    expect(writes().map(([path,options])=>[path,JSON.parse(options.body)])).toEqual([
      ['/api/setup/academic-years',{label:'2027–2028',startsOn:'2027-06-01',endsOn:'2028-04-30'}],
      ['/api/setup/terms',{academicYearId:100,code:'SEM1',name:'First semester',startsOn:'2027-06-01',endsOn:'2027-10-31'}],
      ['/api/setup/grading-periods',{termId:101,code:'Q1',sequence:1,startsOn:'2027-06-01',endsOn:'2027-08-15'}],
    ]);
    expect(screen.getByRole('cell',{name:'2027–2028 / First semester (SEM1)'})).toBeInTheDocument();
  });

  it('keeps fixed calendar parents and sends the edited record version',async()=>{
    await show();tab('Terms');fireEvent.click(screen.getByRole('button',{name:'Edit First semester'}));
    const editor=within(screen.getByRole('complementary',{name:'Edit term'}));
    expect(field('Academic year','combobox',editor)).toBeDisabled();
    change('Term name','Updated first semester','textbox',editor);fireEvent.click(editor.getByRole('button',{name:'Save changes'}));await saved('Term updated.');
    expect(JSON.parse(writes()[0][1].body)).toEqual({academicYearId:10,code:'SEM1',name:'Updated first semester',startsOn:'2026-06-01',endsOn:'2026-10-31',version:3});
  });

  it('retains edits and field errors after rejection; reopens current version after a conflict',async()=>{
    await show();fireEvent.click(screen.getByRole('button',{name:'Edit General Mathematics'}));
    let editor=within(screen.getByRole('complementary',{name:'Edit subject'}));change('Subject code','EXISTS','textbox',editor);
    nextFailure=Object.assign(new Error('Subject code already exists.'),{status:400,fields:{code:'Choose a unique code.'}});
    fireEvent.click(editor.getByRole('button',{name:'Save changes'}));await screen.findByText('Choose a unique code.');
    expect(field('Subject code','textbox',editor)).toHaveValue('EXISTS');expect(field('Subject code','textbox',editor)).toHaveAttribute('aria-invalid','true');
    change('Subject code','MATH11','textbox',editor);change('Subject name','My unsaved edit','textbox',editor);
    records.subjects[0]={...records.subjects[0],name:'Other staff edit',version:5};
    nextFailure=Object.assign(new Error('Record changed. Reload before editing.'),{status:409});
    fireEvent.click(editor.getByRole('button',{name:'Save changes'}));await screen.findByText('Record changed. Reload before editing.');
    fireEvent.click(screen.getByRole('button',{name:'Reload records'}));await screen.findByRole('button',{name:'Edit Other staff edit'});
    expect(field('Subject name','textbox',editor)).toHaveValue('My unsaved edit');
    fireEvent.click(editor.getByRole('button',{name:'Cancel',exact:true}));fireEvent.click(screen.getByRole('button',{name:'Edit Other staff edit'}));
    editor=within(screen.getByRole('complementary',{name:'Edit subject'}));change('Subject name','Reviewed update','textbox',editor);fireEvent.click(editor.getByRole('button',{name:'Save changes'}));await saved('Subject updated.');
    expect(JSON.parse(writes().at(-1)[1].body).version).toBe(5);
  });

  it('confirms a versioned delete and retains referenced records when the backend rejects it',async()=>{
    await show();tab('Academic years');const more=screen.getByRole('button',{name:'More actions for 2026–2027'});
    fireEvent.click(more);fireEvent.click(screen.getByRole('button',{name:'Delete 2026–2027'}));
    const dialog=screen.getByRole('dialog',{name:'Delete academic year?'});
    expect(writes()).toHaveLength(0);nextFailure=Object.assign(new Error('This academic year is referenced by existing terms.'),{status:409});
    fireEvent.click(within(dialog).getByRole('button',{name:'Confirm deletion'}));await screen.findByText('This academic year is referenced by existing terms.');
    expect(writes()[0]).toEqual(['/api/setup/academic-years/10?version=2',{method:'DELETE'}]);
    expect(screen.getByRole('button',{name:'Edit 2026–2027'})).toBeInTheDocument();expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(more).toHaveFocus();
  });

  it('supports keyboard tabs, intentional editor dismissal and prevents missing-parent writes',async()=>{
    records['academic-years']=[];records.terms=[];records['grading-periods']=[];
    await show();const subjectTab=screen.getByRole('tab',{name:'Subjects 2'});fireEvent.keyDown(subjectTab,{key:'ArrowRight'});
    expect(screen.getByRole('tab',{name:'Academic years 0'})).toHaveFocus();
    tab('Terms');const add=screen.getByRole('button',{name:'Add term',exact:true});let editor=open('term');
    expect(editor.getByText('Create an academic year before adding terms.')).toBeInTheDocument();expect(editor.getByRole('button',{name:'Create term'})).toBeDisabled();
    fireEvent.keyDown(field('Academic year','combobox',editor),{key:'Escape'});expect(screen.queryByRole('complementary')).not.toBeInTheDocument();expect(add).toHaveFocus();
    expect(writes()).toHaveLength(0);
  });
});
