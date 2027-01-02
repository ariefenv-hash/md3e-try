/** 第 66 轮第 1 项：Carousel 真实 keyline 算法浏览器验收夹具（只渲染 drop-in，零官方 Web 组件） */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme } from '../../../drop-in/aosp/dynamicColor';
import { CAROUSEL_KEYLINE_TOKENS, multiBrowseKeylineList } from '../../../drop-in/aosp/carouselKeylines';
import { CarouselDemo } from '../../../drop-in/components/M3StructuralComponentsGallery';

const theme = buildM3Theme('#6750A4', 'expressive', false);
Object.assign(window as unknown as Record<string, unknown>, {
  __CAROUSEL_ALGO__: { multiBrowseKeylineList, CAROUSEL_KEYLINE_TOKENS },
  __CAROUSEL_THEME__: theme,
});
createRoot(document.getElementById('root')!).render(<CarouselDemo theme={theme} />);
