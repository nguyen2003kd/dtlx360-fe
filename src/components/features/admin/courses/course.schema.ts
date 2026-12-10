import { z } from 'zod';

export const formSchema = z
  .object({
    name: z.string().trim().min(1, 'Vui lòng nhập tên khoá').max(200),
    license_class: z.string().trim().min(1, 'Chọn hạng đào tạo').max(30),
    campus_code: z.string().max(20).optional(),
    start_date: z.string(),
    end_date: z.string(),
    target_students: z.string(),
    status: z.enum(['OPEN', 'CLOSED']),
  })
  .refine(
    (v) => !v.start_date || !v.end_date || v.end_date >= v.start_date,
    { path: ['end_date'], message: 'Ngày bế giảng phải sau ngày khai giảng' },
  );

export type FormValues = z.infer<typeof formSchema>;
