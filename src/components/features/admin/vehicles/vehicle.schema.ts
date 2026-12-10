import { z } from 'zod';

export const formSchema = z.object({
  plate_number: z.string().trim().min(1, 'Vui lòng nhập biển số').max(20),
  license_class: z.string().trim().min(1, 'Chọn hạng đào tạo').max(10),
  ownership_type: z.string().min(1, 'Chọn loại sở hữu'),
  investor_id: z.string(),
  permit_no: z.string().max(50),
  permit_expires_at: z.string(),
  inspection_expires_at: z.string(),
  insurance_expires_at: z.string(),
  rental_expires_at: z.string(),
  dat_imei: z.string().max(30),
  dat_status: z.string().max(20),
  brand: z.string().max(50),
  permit_issued_at: z.string(),
  status: z.string(),
  note: z.string(),
});
export type FormValues = z.infer<typeof formSchema>;
