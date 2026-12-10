import { z } from 'zod';

export const studentSchema = z.object({
  code: z.string().trim().min(1, 'Vui lòng nhập mã học viên').max(50),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(150),
  cccd_number: z.string().trim().max(20, 'Tối đa 20 ký tự'),
  birth_year: z.string(),
  phone: z.string().max(20, 'Tối đa 20 ký tự'),
  address: z.string(),
});

export type StudentFormValues = z.infer<typeof studentSchema>;
