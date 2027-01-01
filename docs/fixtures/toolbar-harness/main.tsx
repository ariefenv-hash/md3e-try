/** 第 55 轮浏览器验证夹具：只渲染 drop-in 组件，不引入任何官方 Web 组件。 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme } from '../../../drop-in/aosp/dynamicColor';
import {
  M3ExpressiveToolbarsGallery, M3_TOOLBAR_TOKENS, M3_TOOLBAR_SYSTEM_INSETS,
  M3_DOCKED_TOOLBAR_SYSTEM_INSETS, M3_TOOLBAR_LAYOUT_GUARD, M3_TOOLBAR_CSS,
  shouldShowToolbar,
} from '../../../drop-in/components/M3ExpressiveToolbars';

const theme = buildM3Theme('#6750A4', 'expressive', false);
Object.assign(window as unknown as Record<string, unknown>, {
  __TOOLBAR_TOKENS__: M3_TOOLBAR_TOKENS,
  __TOOLBAR_INSETS__: M3_TOOLBAR_SYSTEM_INSETS,
  __DOCKED_INSETS__: M3_DOCKED_TOOLBAR_SYSTEM_INSETS,
  __TOOLBAR_GUARD__: M3_TOOLBAR_LAYOUT_GUARD,
  __TOOLBAR_CSS__: M3_TOOLBAR_CSS,
  __SHOULD_SHOW_TOOLBAR__: shouldShowToolbar,
  __TOOLBAR_THEME__: theme,
});
createRoot(document.getElementById('root')!).render(<M3ExpressiveToolbarsGallery theme={theme} />);
