import { z } from 'zod';

export const formSchema = z.object({
  code: z.string().trim().max(50, 'Tối đa 50 ký tự'),
  full_name: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(150),
  phone: z.string().max(20, 'Tối đa 20 ký tự'),
  email: z.string().max(150, 'Tối đa 150 ký tự'),
  id_number: z.string().max(20, 'Tối đa 20 ký tự'),
  address: z.string(),
  joined_at: z.string(),
  note: z.string(),
  is_active: z.boolean(),
});
export type FormValues = z.infer<typeof formSchema>;
