/** 第 55 轮浏览器验证夹具：只渲染 drop-in 组件，不引入任何官方 Web 组件。 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme } from '../../../drop-in/aosp/dynamicColor';
import { M3ExpressiveToolbarsGallery, M3_TOOLBAR_TOKENS, M3_TOOLBAR_SYSTEM_INSETS } from '../../../drop-in/components/M3ExpressiveToolbars';

const theme = buildM3Theme('#6750A4', 'expressive', false);
(window as unknown as { __TOOLBAR_TOKENS__: typeof M3_TOOLBAR_TOKENS }).__TOOLBAR_TOKENS__ = M3_TOOLBAR_TOKENS;
(window as unknown as { __TOOLBAR_INSETS__: typeof M3_TOOLBAR_SYSTEM_INSETS }).__TOOLBAR_INSETS__ = M3_TOOLBAR_SYSTEM_INSETS;
(window as unknown as { __TOOLBAR_THEME__: typeof theme }).__TOOLBAR_THEME__ = theme;
createRoot(document.getElementById('root')!).render(<M3ExpressiveToolbarsGallery theme={theme} />);
