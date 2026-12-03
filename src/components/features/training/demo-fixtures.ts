import { EMPTY_RECORDS, REQUIRED_DOCS, localDate, type RecordRow, type Records } from './domain';
function row(id:string,values:Record<string,string>):RecordRow{return {id,values};}
function day(offset:number){const date=new Date();date.setDate(date.getDate()+offset);return localDate(date);}
// Entirely fictional identifiers. Never import production data into this adapter.
export function sampleRecords():Records {
 const docs=Object.fromEntries(REQUIRED_DOCS.map((_,i)=>['doc'+i,'Có']));
 return {
  ...EMPTY_RECORDS,
  investors:[row('demo-i1',{code:'NDT-M01',name:'Nhà đầu tư mẫu 01',phone:'',carry:'0'}),row('demo-i2',{code:'NDT-M02',name:'Nhà đầu tư mẫu 02',phone:'',carry:'0'})],
  vehicles:[row('demo-v1',{plate:'DEMO001',brand:'Xe mẫu 01',hang:'B',investor:'demo-i1',source:'Hợp đồng',permitExpiry:day(150),inspectionExpiry:day(20),insuranceExpiry:day(120),contractExpiry:day(180),datStatus:'Đang hoạt động'}),row('demo-v2',{plate:'DEMO002',brand:'Xe mẫu 02',hang:'B',investor:'demo-i2',source:'Chính chủ',permitExpiry:day(150),inspectionExpiry:day(100),insuranceExpiry:day(100),datStatus:'Đang hoạt động'})],
  teachers:[row('demo-t1',{code:'GV-M01',name:'Giáo viên mẫu 01',hang:'B',kind:'Thực hành',vehicle:'demo-v1',status:'Đang dạy',employment:'Thỉnh giảng',certificateExpiry:day(180)}),row('demo-t2',{code:'GV-M02',name:'Giáo viên mẫu 02',hang:'B',kind:'Thực hành',vehicle:'demo-v2',status:'Đang dạy',employment:'Biên chế',certificateExpiry:day(180)})],
  courses:[row('demo-c1',{code:'K-M01',name:'Khoá B mẫu 01',hang:'B',capacity:'20',start:day(-120),end:day(-5),status:'Đang học',theoryStart:day(-120),theoryEnd:day(-90),yardStart:day(-89),yardEnd:day(-40),roadStart:day(-39),roadEnd:day(-8),graduationDate:day(-5)}),row('demo-c2',{code:'K-M02',name:'Khoá B mẫu 02',hang:'B',capacity:'20',start:day(14),end:day(120),status:'Sắp khai giảng'})],
  students:[row('demo-s1',{...docs,code:'HV-M01',name:'Học viên mẫu 01',identity:'000000000001',birth:'2000',course:'demo-c1',investor:'demo-i1',teacher:'demo-t1',healthDate:day(-120),stage:'Đạt – chờ cấp GPLX',lt:'152',cabin:'2',km:'810',night:'3',automatic:'4',verified:'Có',licenseIssued:'Không'}),row('demo-s2',{...docs,code:'HV-M02',name:'Học viên mẫu 02',identity:'000000000002',birth:'2001',course:'demo-c1',investor:'demo-i2',teacher:'demo-t2',healthDate:day(-100),stage:'Xét tốt nghiệp',lt:'152',cabin:'2',km:'810',night:'3',automatic:'4',verified:'Có',licenseIssued:'Không'}),row('demo-s3',{...docs,doc0:'Không',code:'HV-M03',name:'Học viên mẫu 03',identity:'000000000003',birth:'2002',course:'demo-c2',investor:'demo-i1',teacher:'demo-t1',healthDate:day(-10),stage:'Tiếp nhận hồ sơ',lt:'0',cabin:'0',km:'0',night:'0',automatic:'0',verified:'Không',licenseIssued:'Không'})],
  report1:[row('demo-r1',{code:'BC1-M01',course:'demo-c1',date:day(-125),status:'Đã gửi Sở',sentDate:day(-123)})],
  graduationSessions:[row('demo-g1',{code:'TN-M01',name:'Kỳ tốt nghiệp mẫu 01',hang:'B',date:day(-5),time:'08:00',status:'Hoàn thành'})],
  graduationResults:[row('demo-gr1',{session:'demo-g1',student:'demo-s1',fee:'0',theory:'Đạt',simulation:'Đạt',yard:'Đạt',road:'Đạt',status:'Đạt tốt nghiệp'}),row('demo-gr2',{session:'demo-g1',student:'demo-s2',fee:'0',theory:'Chưa thi',simulation:'Chưa thi',yard:'Chưa thi',road:'Chưa thi',status:'Chưa kết luận'})],
  report2:[row('demo-r2',{code:'BC2-M01',student:'demo-s1',date:day(-4),status:'Đã gửi'})],
  exams:[row('demo-e1',{code:'SH-M01',name:'Kỳ sát hạch mẫu 01',date:day(-1),registrationDate:day(-3),place:'Địa điểm minh hoạ',status:'Đã thi'})],
  candidates:[row('demo-ca1',{exam:'demo-e1',student:'demo-s1',number:'M001',fee:'0',feeStatus:'Đã đóng',theory:'Đạt',yard:'Đạt',road:'Đạt'})],
  evaluations:[row('demo-ev1',{student:'demo-s1',teacher:'demo-t1',date:day(-1),satisfied:'Có',note:'Phản hồi minh hoạ'})],
  accounts:[row('demo-a1',{username:'demo-manager',name:'Quản lý mẫu',role:'Giám đốc trung tâm',status:'Hoạt động'}),row('demo-a2',{username:'demo-teacher',name:'Giáo viên mẫu 01',role:'Giáo viên',teacher:'demo-t1',status:'Hoạt động'})],
  submissions:[row('demo-sub1',{code:'PN-M01',investor:'demo-i1',course:'demo-c1',student:'demo-s1',feeItems:'Khoản thu minh hoạ',amount:'0',date:day(-120)})],
  documents:[row('demo-doc1',{name:'Giáo án mẫu',kind:'Giáo án',subject:'Lý thuyết',fileName:'giao-an-mau.pdf'})],
  certificates:[row('demo-cert1',{student:'demo-s1',kind:'Chứng chỉ',code:'DEMO-CC01',date:day(-4),status:'Bản nháp'})],
 };
}
