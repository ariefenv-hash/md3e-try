/** 第 63 轮：buildM3Theme 派生角色与 MCU 对比度抽查（零依赖、零外链） */
import { createRoot } from 'react-dom/client';
import { buildM3Theme, contrastRatioHex, hexWithAlpha } from '../../../drop-in/aosp/dynamicColor';

const theme = buildM3Theme('#6750A4', 'expressive', false);
Object.assign(window as unknown as Record<string, unknown>, {
  __R63_THEME__: theme,
  __R63_BUILD__: buildM3Theme,
  __R63_CONTRAST__: contrastRatioHex,
  __R63_HEX_ALPHA__: hexWithAlpha,
});
createRoot(document.getElementById('root')!).render(<div data-r63="" />);
