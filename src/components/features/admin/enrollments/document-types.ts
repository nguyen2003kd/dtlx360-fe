export type DocType =
  | 'portrait'
  | 'cccd'
  | 'health_check'
  | 'application_form'
  | 'commitment'
  | 'training_contract'
  | 'dat_photo'
  | 'gplx'
  | 'other';

export const DOC_TYPES: Array<[DocType, string]> = [
  ['portrait', 'Ảnh chân dung'],
  ['cccd', 'Căn cước công dân'],
  ['health_check', 'Giấy khám sức khoẻ'],
  ['application_form', 'Đơn đề nghị học lái xe'],
  ['commitment', 'Bản cam kết'],
  ['training_contract', 'Hợp đồng đào tạo'],
  ['dat_photo', 'Hình nhận dạng DAT'],
  ['gplx', 'GPLX đã có'],
  ['other', 'Khác'],
];
