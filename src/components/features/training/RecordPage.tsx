import { useMemo, useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DataTable } from '@/components/shared/DataTable';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { MODULES, type Module, type Field } from './modules';
import type { RecordRow, Records } from './domain';
import { usePreviewStore } from './preview-store';
function labelFor(records:Records,field:Field,value:string) {
  if (field.relation) { const mod=MODULES.find(m=>m.key===field.relation); const record=records[field.relation].find(r=>r.id===value); return mod&&record?record.values[mod.labelKey]:'—'; }
  if (field.key==='identity') return value?'••••'+value.slice(-4):'—';
  if (field.key==='amount') return Number(value||0).toLocaleString('vi-VN')+' đ';
  if (field.type==='date' && value) return value.split('-').reverse().join('/');
  return value||'—';
}
export default function RecordPage({module}:{module:Module}) {
  const records=usePreviewStore(s=>s.records);
  const save=usePreviewStore(s=>s.save);const remove=usePreviewStore(s=>s.remove);
  const [editing,setEditing]=useState<RecordRow|null>(null);
  const [deleting,setDeleting]=useState<RecordRow|null>(null);
  const [error,setError]=useState('');
  const columns=useMemo<ColumnDef<RecordRow>[]>(()=>[
    ...module.columns.map(key=>{const f=module.fields.find(x=>x.key===key)!;return {id:key,header:f.label,accessorFn:(r:RecordRow)=>labelFor(records,f,r.values[key])};}),
    {id:'actions',header:'Thao tác',enableSorting:false,cell:({row})=><div className="flex gap-1"><Button variant="ghost" aria-label="Chỉnh sửa" onClick={()=>{setError('');setEditing(row.original);}}><Pencil className="h-4 w-4"/></Button><Button variant="ghost" aria-label="Xoá" onClick={()=>setDeleting(row.original)}><Trash2 className="h-4 w-4 text-destructive"/></Button></div>},
  ],[module,records]);
  function openNew(){setError('');setEditing({id:crypto.randomUUID(),values:Object.fromEntries(module.fields.map(f=>[f.key,f.options?.[0]??'']))});}
  function submit(e:FormEvent){e.preventDefault();if(!editing)return;const message=save(module.key,editing);if(message){setError(message);return;}toast.success('Đã lưu dữ liệu thử nghiệm');setEditing(null);}
  return <section className="space-y-5"><header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-semibold">{module.title}</h1><p className="mt-1 text-sm text-muted-foreground">{module.description}</p></div><Button onClick={openNew}><Plus className="h-4 w-4"/>{module.add}</Button></header><DataTable data={records[module.key]} columns={columns}/>
  <Dialog.Root open={!!editing} onOpenChange={open=>{if(!open)setEditing(null);}}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-40 bg-black/40"/><Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-card p-6 shadow-xl"><Dialog.Title className="text-xl font-semibold">{editing&&records[module.key].some(r=>r.id===editing.id)?'Chỉnh sửa':module.add}</Dialog.Title><Dialog.Description className="mb-4 mt-1 text-sm text-muted-foreground">Chỉ nhập dữ liệu giả lập, không sử dụng thông tin cá nhân thực tế.</Dialog.Description>{editing&&<form onSubmit={submit} className="space-y-4"><div className="grid gap-4 sm:grid-cols-2">{module.fields.map(f=>{const value=editing.values[f.key]??'';const change=(v:string)=>setEditing(old=>old?{...old,values:{...old.values,[f.key]:v}}:old);const related=f.relation?MODULES.find(m=>m.key===f.relation):undefined;return <label key={f.key} className="space-y-1.5 text-sm font-medium"><span>{f.label}{f.required?' *':''}</span>{f.type==='select'?<select className="h-10 w-full rounded-md border border-input bg-card px-3" required={f.required} value={value} onChange={e=>change(e.target.value)}><option value="">-- Chọn --</option>{f.relation?records[f.relation].map(r=><option key={r.id} value={r.id}>{r.values[related?.labelKey||'name']}</option>):f.options?.map(o=><option key={o}>{o}</option>)}</select>:<Input type={f.type||'text'} required={f.required} min={f.min} step={f.type==='number'?'any':undefined} value={value} onChange={e=>change(e.target.value)}/>}</label>;})}</div>{error&&<p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}<div className="flex justify-end gap-2"><Dialog.Close asChild><Button variant="outline">Huỷ</Button></Dialog.Close><Button type="submit">Lưu</Button></div></form>}</Dialog.Content></Dialog.Portal></Dialog.Root>
  <ConfirmDialog open={!!deleting} onOpenChange={open=>{if(!open)setDeleting(null);}} title="Xoá bản ghi?" description="Bản ghi đã xoá không thể khôi phục trong bản xem thử." onConfirm={()=>{if(!deleting)return;const message=remove(module.key,deleting.id);if(message)toast.error(message);else{toast.success('Đã xoá');setDeleting(null);}}}/></section>;
}
