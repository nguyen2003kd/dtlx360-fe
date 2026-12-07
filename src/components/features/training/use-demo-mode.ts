import { useMatch } from 'react-router-dom';
import { appConfig } from '@/configs/base';

export function useDemoMode() {
  const match = useMatch('/admin/demo/:page?');
  return appConfig.adminDemo && !!match;
}
