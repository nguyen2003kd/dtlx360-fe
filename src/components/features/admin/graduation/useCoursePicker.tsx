import { useState } from 'react';
import { Field, Select } from '@/components/shared/Field';
import { useListCourses } from '@/api/endpoints/courses/courses';

export function useCoursePicker() {
  const courses = useListCourses({ per_page: 100 });
  const [courseId, setCourseId] = useState('');
  const picker = (
    <Field label="Khoá học" required>
      <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
        <option value="">— Chọn khoá —</option>
        {(courses.data?.data ?? []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.code} · {c.license_class}
          </option>
        ))}
      </Select>
    </Field>
  );
  return { courseId, picker, courses };
}

// ============================ Điều kiện tốt nghiệp ====================
