import { z } from 'zod';

export const formSchema = z.object({
  code: z.string().trim().min(1, 'Vui lòng nhập mã giáo viên').max(50),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(150),
  instructor_type: z.string().min(1, 'Chọn loại giáo viên'),
  license_class: z.string().max(10),
  vehicle_id: z.string(),
  cert_expires_at: z.string(),
  phone: z.string().max(20),
  has_zalo: z.boolean(),
  employment_type: z.string().max(20),
  status: z.string(),
  hired_at: z.string(),
  history_note: z.string().max(500, 'Tối đa 500 ký tự'),
});
export type FormValues = z.infer<typeof formSchema>;
