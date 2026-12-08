import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/premium-controls';
import { primaryPreviewForm } from '@/components/features/role-preview/preview-action-policy';
import {
  PREVIEW_ROLES,
  previewGroups,
  roleDefinition,
} from '@/components/features/role-preview/role-preview-model';
import { HTML_SCREEN_SCHEMA } from '@/components/features/role-preview/html-preview-schema';

describe('Action & Interaction System V3', () => {
  it.each(['default', 'outline', 'success', 'warning', 'destructive'] as const)(
    'renders explicit %s intent without changing form semantics',
    (variant) => {
      const markup = renderToStaticMarkup(
        <Button variant={variant} type="submit">
          Thao tác
        </Button>,
      );
      expect(markup).toContain('data-ui-button="' + variant + '"');
      expect(markup).toContain('type="submit"');
    },
  );
  it('keeps row action trigger compact, keyboard accessible, and inactive items disabled', () => {
    const markup = renderToStaticMarkup(
      <Dropdown
        compact
        label="Thao tác hồ sơ"
        items={[
          {
            label: 'Xóa',
            danger: true,
            disabled: true,
            onSelect: () => {
              throw Error('not allowed');
            },
          },
        ]}
      />,
    );
    expect(markup).toContain('aria-haspopup="menu"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain('role="menuitem"');
    expect(markup).toContain('data-danger="true"');
    expect(markup).toContain('disabled=""');
    expect(markup).toContain('hidden=""');
  });
  it.each(PREVIEW_ROLES)(
    'never presents a primary write action for an unavailable %s page',
    (role) => {
      for (const page of previewGroups(role).flatMap((g) => g.pages)) {
        if (page.id === 'workspace') continue;
        const forms = HTML_SCREEN_SCHEMA[page.id]?.forms ?? [];
        expect(primaryPreviewForm(role, page.id, forms, false)).toBeUndefined();
        const primary = primaryPreviewForm(role, page.id, forms, page.current);
        if (primary) expect(forms).toContain(primary);
        if (!roleDefinition(role).currentRole) expect(primary).toBeUndefined();
      }
    },
  );
  it('prioritizes actual intake for permitted staff, not the first generic reference form', () => {
    const forms = HTML_SCREEN_SCHEMA.students!.forms!;
    expect(primaryPreviewForm('DIRECTOR', 'students', forms, true)?.title).toBe('Tiếp nhận hồ sơ');
    expect(primaryPreviewForm('ADMIN_STAFF', 'students', forms, true)).toBeUndefined();
    expect(primaryPreviewForm('ACCOUNTANT', 'students', forms, true)).toBeUndefined();
    expect(primaryPreviewForm('BOARD_CHAIRMAN', 'students', forms, true)).toBeUndefined();
  });
  it('does not advertise unimplemented financial modules as available writes', () => {
    expect(
      primaryPreviewForm('ACCOUNTANT', 'payroll', HTML_SCREEN_SCHEMA.payroll!.forms!, true),
    ).toBeUndefined();
    expect(
      primaryPreviewForm('DIRECTOR', 'transactions', HTML_SCREEN_SCHEMA.transactions!.forms!, true),
    ).toBeUndefined();
  });
});
