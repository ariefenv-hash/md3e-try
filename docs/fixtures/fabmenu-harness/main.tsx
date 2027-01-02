/** 第 62 轮 FAB Menu 浏览器验收夹具：只渲染 drop-in 组件，不引入任何官方 Web 组件。 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme } from '../../../drop-in/aosp/dynamicColor';
import {
  M3FabMenuGallery,
  M3_FAB_MENU_TOKENS,
  M3_FAB_MENU_SPRINGS,
} from '../../../drop-in/components/M3FabMenu';
import { lerpHexOklab, oklabToSrgbHex, srgbHexToOklab, OKLAB_SOURCES } from '../../../drop-in/aosp/oklab';

const theme = buildM3Theme('#6750A4', 'expressive', false);
Object.assign(window as unknown as Record<string, unknown>, {
  __FAB_TOKENS__: M3_FAB_MENU_TOKENS,
  __FAB_SPRINGS__: M3_FAB_MENU_SPRINGS,
  __FAB_THEME__: theme,
  __OKLAB__: { lerpHexOklab, oklabToSrgbHex, srgbHexToOklab, OKLAB_SOURCES },
});

createRoot(document.getElementById('root')!).render(<M3FabMenuGallery theme={theme} />);
