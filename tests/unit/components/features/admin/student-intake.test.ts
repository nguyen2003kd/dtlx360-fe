import { describe, expect, it, vi } from 'vitest';
import { completeIntake } from '@/components/features/admin/student-intake';

const student = { code: 'TEST-001', full_name: 'Test Student' };
const enrollment = { course_id: 'course-fixture' };

describe('student intake recovery', () => {
  it('creates the master record then enrolls using its confirmed ID', async () => {
    const createStudent = vi.fn(async () => 'student-fixture');
    const createEnrollment = vi.fn(async () => undefined);
    const onStudentSaved = vi.fn();
    await completeIntake(null, student, enrollment, {
      createStudent,
      createEnrollment,
      onStudentSaved,
    });
    expect(createStudent).toHaveBeenCalledWith(student);
    expect(onStudentSaved).toHaveBeenCalledWith('student-fixture');
    expect(createEnrollment).toHaveBeenCalledWith({ ...enrollment, student_id: 'student-fixture' });
  });
  it('retries only enrollment after the first enrollment fails', async () => {
    let savedId: string | null = null;
    const createStudent = vi.fn(async () => 'student-fixture');
    const createEnrollment = vi
      .fn()
      .mockRejectedValueOnce(new Error('quota full'))
      .mockResolvedValueOnce(undefined);
    const operations = {
      createStudent,
      createEnrollment,
      onStudentSaved: (id: string) => {
        savedId = id;
      },
    };
    await expect(completeIntake(savedId, student, enrollment, operations)).rejects.toThrow(
      'quota full',
    );
    await completeIntake(savedId, student, { course_id: 'another-course' }, operations);
    expect(createStudent).toHaveBeenCalledTimes(1);
    expect(createEnrollment).toHaveBeenLastCalledWith({
      course_id: 'another-course',
      student_id: 'student-fixture',
    });
  });
  it('does not create another master record for an existing student', async () => {
    const createStudent = vi.fn(async () => 'unexpected');
    const createEnrollment = vi.fn(async () => undefined);
    await completeIntake('existing', student, enrollment, {
      createStudent,
      createEnrollment,
      onStudentSaved: vi.fn(),
    });
    expect(createStudent).not.toHaveBeenCalled();
    expect(createEnrollment).toHaveBeenCalledWith({ ...enrollment, student_id: 'existing' });
  });
  it('does not enroll if creation returned no confirmed ID', async () => {
    const createEnrollment = vi.fn();
    await expect(
      completeIntake(null, student, enrollment, {
        createStudent: async () => undefined,
        createEnrollment,
        onStudentSaved: vi.fn(),
      }),
    ).rejects.toThrow('Không xác định');
    expect(createEnrollment).not.toHaveBeenCalled();
  });
  it('does not enroll after failed student creation', async () => {
    const createEnrollment = vi.fn();
    await expect(
      completeIntake(null, student, enrollment, {
        createStudent: async () => {
          throw new Error('conflict');
        },
        createEnrollment,
        onStudentSaved: vi.fn(),
      }),
    ).rejects.toThrow('conflict');
    expect(createEnrollment).not.toHaveBeenCalled();
  });
});
