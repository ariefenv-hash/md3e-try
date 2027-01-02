/** 第 62 轮第 3 项浏览器验收夹具：只渲染 drop-in 组件，不引入任何官方 Web 组件。 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme } from '../../../drop-in/aosp/dynamicColor';
import {
  M3NestedMenuGallery, M3_SEGMENTED_MENU_TOKENS, M3_MENU_SHAPE_VALUES,
  M3_MENU_ROLE_TOKENS, M3_MENU_FAST_SPATIAL, menuGroupCorners, menuItemCorners,
} from '../../../drop-in/components/M3NestedMenu';

const theme = buildM3Theme('#6750A4', 'expressive', false);
Object.assign(window as unknown as Record<string, unknown>, {
  __MENU_TOKENS__: M3_SEGMENTED_MENU_TOKENS,
  __MENU_SHAPES__: M3_MENU_SHAPE_VALUES,
  __MENU_ROLES__: M3_MENU_ROLE_TOKENS,
  __MENU_SPRING__: M3_MENU_FAST_SPATIAL,
  __MENU_CORNERS__: { group: menuGroupCorners, item: menuItemCorners },
  __MENU_THEME__: theme,
});
createRoot(document.getElementById('root')!).render(<M3NestedMenuGallery theme={theme} />);
