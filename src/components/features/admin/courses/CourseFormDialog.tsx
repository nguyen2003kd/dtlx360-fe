import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/shared/Field';
import { FormDialog } from '@/components/shared/FormDialog';
import { applyServerValidation } from '@/lib/api-validation';
import { toApiError } from '@/lib/api-error';
import { getErrorMessage } from '@/utils/error';
import { queryClient } from '@/lib/query-client';
import { useCreateCourse, useUpdateCourse } from '@/api/endpoints/courses/courses';
import type { Course, CreateCourseRequest, UpdateCourseRequest } from '@/api/models';
import { formSchema, type FormValues } from '@/components/features/admin/courses/course.schema';
import { useLicenseClasses } from '@/components/features/admin/courses/useLicenseClasses';

export function CourseFormDialog({
  course,
  onClose,
}: {
  course: Course | null | 'new';
  onClose: () => void;
}) {
  const isNew = course === 'new';
  const editing = isNew ? null : course;
  const classes = useLicenseClasses();
  const create = useCreateCourse();
  const update = useUpdateCourse();
  const pending = create.isPending || update.isPending;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: editing?.code ?? '',
      name: editing?.name ?? '',
      license_class: editing?.license_class ?? '',
      start_date: editing?.start_date?.slice(0, 10) ?? '',
      end_date: editing?.end_date?.slice(0, 10) ?? '',
      target_students: editing?.target_students ? String(editing.target_students) : '',
      status: editing?.status ?? 'OPEN',
    },
  });

  const onSubmit = handleSubmit((values) => {
    if (pending) return;
    const onError = (err: unknown) => {
      const apiErr = toApiError(err);
      if (apiErr.code === 'CONFLICT') {
        setError('code', { type: 'server', message: 'Mã khoá đã tồn tại.' });
        return;
      }
      const mapped = applyServerValidation(err, setError);
      if (!mapped) setError('root', { type: 'server', message: getErrorMessage(err) });
    };
    if (isNew) {
      const data: CreateCourseRequest = {
        code: values.code.trim(),
        name: values.name.trim(),
        license_class: values.license_class.trim(),
        ...(values.start_date ? { start_date: values.start_date } : {}),
        ...(values.end_date ? { end_date: values.end_date } : {}),
        ...(values.target_students ? { target_students: Number(values.target_students) } : {}),
      };
      create.mutate(
        { data },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
            toast.success(`Đã tạo khoá ${values.code}`);
            onClose();
          },
          onError,
        },
      );
    } else if (editing?.id) {
      const data: UpdateCourseRequest = {
        name: values.name.trim(),
        license_class: values.license_class.trim(),
        start_date: values.start_date || null,
        end_date: values.end_date || null,
        ...(values.target_students ? { target_students: Number(values.target_students) } : {}),
        status: values.status,
      };
      update.mutate(
        { id: editing.id, data },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['/api/v1/courses'] });
            toast.success('Đã cập nhật khoá học');
            onClose();
          },
          onError,
        },
      );
    }
  });

  return (
    <FormDialog
      open={course !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      title={isNew ? 'Thêm khoá học' : `Sửa khoá ${editing?.code ?? ''}`}
      description={
        isNew
          ? 'Định mức giờ học và quãng đường sẽ được áp dụng cố định vào khoá theo hạng xe tại thời điểm tạo.'
          : 'Định mức đào tạo của khoá đã được cố định — việc đổi thông tin không ghi đè định mức ban đầu.'
      }
    >
      <form onSubmit={onSubmit} className="ops-dialog-form space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mã khoá" required={isNew} error={errors.code?.message}>
            <Input disabled={!isNew} placeholder="K-B2-2026-01" {...register('code')} />
          </Field>
          <Field label="Tên khoá" required error={errors.name?.message}>
            <Input {...register('name')} />
          </Field>
          <Field
            label="Hạng đào tạo"
            required
            error={errors.license_class?.message}
            hint={
              classes.length
                ? 'Mã hạng lấy từ cấu hình chương trình đào tạo (B số sàn / B số tự động / C1… tuỳ cấu hình trung tâm).'
                : 'Chưa có hạng đào tạo trong mục Cài đặt — nhập mã hạng thủ công.'
            }
          >
            {classes.length ? (
              <Select {...register('license_class')}>
                <option value="">Chọn hạng</option>
                {classes.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            ) : (
              <Input placeholder="B2" {...register('license_class')} />
            )}
          </Field>
          <Field label="Chỉ tiêu học viên" error={errors.target_students?.message}>
            <Input type="number" min={1} {...register('target_students')} />
          </Field>
          <Field label="Ngày khai giảng" error={errors.start_date?.message}>
            <Input type="date" {...register('start_date')} />
          </Field>
          <Field label="Ngày bế giảng" error={errors.end_date?.message}>
            <Input type="date" {...register('end_date')} />
          </Field>
          {!isNew && (
            <Field label="Trạng thái khoá" error={errors.status?.message}>
              <Select {...register('status')}>
                <option value="OPEN">Đang mở</option>
                <option value="CLOSED">Đã đóng</option>
              </Select>
            </Field>
          )}
        </div>
        {errors.root?.message && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-destructive">
            {errors.root.message}
          </p>
        )}
        <div className="ops-dialog-actions">
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" loading={pending}>
            {pending ? 'Đang lưu...' : isNew ? 'Tạo khoá' : 'Lưu thay đổi'}
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}