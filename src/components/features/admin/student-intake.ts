import type { CreateEnrollmentRequest, CreateStudentRequest } from '@/api/models';

interface IntakeOperations {
  createStudent: (data: CreateStudentRequest) => Promise<string | undefined>;
  createEnrollment: (data: CreateEnrollmentRequest) => Promise<unknown>;
  onStudentSaved: (id: string) => void;
}

/** Keep the confirmed student ID even when the second request fails. */
export async function completeIntake(
  existingStudentId: string | null,
  student: CreateStudentRequest,
  enrollment: Omit<CreateEnrollmentRequest, 'student_id'>,
  operations: IntakeOperations,
) {
  let id = existingStudentId;
  if (!id) {
    id = (await operations.createStudent(student)) ?? null;
    if (!id)
      throw new Error('Không xác định được hồ sơ vừa tạo. Kiểm tra danh sách trước khi thử lại.');
    operations.onStudentSaved(id);
  }
  await operations.createEnrollment({ ...enrollment, student_id: id });
}
